import { test } from "node:test";
import assert from "node:assert/strict";
import { previewDcaPlan, readDcaPlanInputs, summarizeDcaPlan, dcaScheduleCsv } from "../packages/agent-modules/dca-plan.js";

const inputs = {
  asset: "ETH", cadence: "daily", amountUsdc: "0.100001", monthlyCapUsdc: "0.200002",
  startDate: "2028-02-27", endDate: "2028-03-01"
};

test("DCA preview applies exact monthly caps and resets on the UTC month boundary", () => {
  const plan = previewDcaPlan(inputs);
  assert.deepEqual(plan.schedule.map(({ date, status }) => [date, status]), [
    ["2028-02-27", "PREVIEWED"],
    ["2028-02-28", "PREVIEWED"],
    ["2028-02-29", "SKIPPED_MONTHLY_CAP"],
    ["2028-03-01", "PREVIEWED"]
  ]);
  assert.equal(plan.totalPlannedMicroUsdc, "300003");
});

test("DCA preview rejects impossible dates and sub-micro USDC inputs", () => {
  assert.throws(() => previewDcaPlan({ ...inputs, endDate: "2028-02-30" }), /valid start and end/);
  assert.throws(() => previewDcaPlan({ ...inputs, amountUsdc: "0.0000001" }), /six decimal/);
});

test("opening a saved DCA plan recomputes the schedule and totals from its exact inputs", () => {
  const valid = previewDcaPlan(inputs);
  const edited = { ...valid, schedule: [], totalPlannedMicroUsdc: "0" };
  assert.deepEqual(previewDcaPlan(readDcaPlanInputs(edited)), valid);
  assert.throws(() => readDcaPlanInputs({ ...valid, amountMicroUsdc: "0" }), /Invalid saved USDC/);
  assert.throws(() => readDcaPlanInputs({ ...valid, schema: "unknown" }), /Unknown DCA/);
});

test("DCA review summarizes UTC dates, monthly usage and exact balance gaps", () => {
  const plan = previewDcaPlan({ ...inputs, availableUsdc: "0" });
  const summary = summarizeDcaPlan(plan, "2028-03-02");
  assert.equal(summary.validity, "ended");
  assert.equal(summarizeDcaPlan(plan, "2028-03-01").validity, "within date window");
  assert.equal(summarizeDcaPlan(plan, "2028-02-26").validity, "upcoming");
  assert.deepEqual([...summary.months], [["2028-02", 200002n], ["2028-03", 100001n]]);
  assert.deepEqual([summary.planned, summary.skipped, summary.shortfall], [3, 1, 300003n]);
  assert.deepEqual(previewDcaPlan(readDcaPlanInputs(plan)), plan);
  assert.match(dcaScheduleCsv(plan), /2028-02-29,SKIPPED_MONTHLY_CAP,0\r\n/);
  assert.throws(() => previewDcaPlan({ ...inputs, availableUsdc: "-1" }), /USDC amounts/);
});

test("optional fees affect funding without consuming the principal cap", () => {
  const plan = previewDcaPlan({ ...inputs, feeUsdc: "0.000002", availableUsdc: "0.200006" });
  const result = summarizeDcaPlan(plan);
  assert.equal(result.planned, 3);
  assert.equal(result.fees, 6n);
  assert.equal(result.totalWithFees, 300009n);
  assert.equal(result.shortfall, 100003n);
  assert.equal(result.covered, 2);
  assert.deepEqual(previewDcaPlan(readDcaPlanInputs(plan)), plan);
});
