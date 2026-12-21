import { test } from "node:test";
import assert from "node:assert/strict";
import { previewDcaPlan, readDcaPlanInputs, summarizeDcaPlan, dcaScheduleCsv, dcaFundingSchedule, dcaMonthlyCosts, dcaMonthlyCsv } from "../packages/agent-modules/dca-plan.js";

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
  assert.match(dcaScheduleCsv(plan), /2028-02-29,SKIPPED_MONTHLY_CAP,0,0,0,200002,NOT_APPLICABLE\r\n/);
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

test("DCA funding schedule respects chronological coverage, skips and fees", () => {
  const plan = previewDcaPlan({ ...inputs, feeUsdc: "0.000002", availableUsdc: "0.100003" });
  assert.deepEqual(dcaFundingSchedule(plan).map(row => [row.cost, row.cumulativeCost, row.funding]), [
    [100003n, 100003n, "COVERED"],
    [100003n, 200006n, "INSUFFICIENT_BALANCE"],
    [0n, 200006n, "NOT_APPLICABLE"],
    [100003n, 300009n, "INSUFFICIENT_BALANCE"]
  ]);
  assert.match(dcaScheduleCsv(plan), /2028-03-01,PREVIEWED,100001,2,100003,300009,INSUFFICIENT_BALANCE/);
  assert.equal(dcaFundingSchedule(previewDcaPlan(inputs))[0].funding, "BALANCE_UNKNOWN");
});

test("monthly DCA totals separate fees and carry funding across months", () => {
  const plan = previewDcaPlan({ ...inputs, feeUsdc: "0.000002", availableUsdc: "0.200006" });
  const months = dcaMonthlyCosts(dcaFundingSchedule(plan));
  assert.deepEqual([...months], [
    ["2028-02", { principal: 200002n, fees: 4n, total: 200006n, coveredCost: 200006n }],
    ["2028-03", { principal: 100001n, fees: 2n, total: 100003n, coveredCost: 0n }]
  ]);
  const unknown = dcaMonthlyCosts(dcaFundingSchedule(previewDcaPlan(inputs)));
  assert.equal(unknown.get("2028-02").coveredCost, null);
});

test("monthly CSV exports exact micro-USDC amounts and distinguishes unknown coverage from zero", () => {
  const funded = previewDcaPlan({ ...inputs, feeUsdc: "0.000002", availableUsdc: "0.200006" });
  assert.match(dcaMonthlyCsv(funded), /2028-02,200002,200002,4,200006,200006\r\n/);
  assert.match(dcaMonthlyCsv(funded), /2028-03,100001,200002,2,100003,0\r\n/);
  assert.match(dcaMonthlyCsv(previewDcaPlan(inputs)), /2028-02,200002,200002,0,200002,\r\n/);
});

test("DCA decimal comma inputs produce the same exact plan and CSV as points", () => {
  const comma = previewDcaPlan({
    ...inputs, amountUsdc: "0,100001", monthlyCapUsdc: "0,200002",
    feeUsdc: "0,000002", availableUsdc: "0,200006"
  });
  const point = previewDcaPlan({
    ...inputs, amountUsdc: "0.100001", monthlyCapUsdc: "0.200002",
    feeUsdc: "0.000002", availableUsdc: "0.200006"
  });
  assert.deepEqual(comma, point);
  assert.equal(dcaMonthlyCsv(comma), dcaMonthlyCsv(point));
  assert.throws(() => previewDcaPlan({ ...inputs, amountUsdc: "1,234.56" }), /six decimal/);
  assert.throws(() => previewDcaPlan({ ...inputs, feeUsdc: "0,0000001" }), /six decimal/);
});
