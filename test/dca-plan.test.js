import { test } from "node:test";
import assert from "node:assert/strict";
import { previewDcaPlan, readDcaPlanInputs } from "../packages/agent-modules/dca-plan.js";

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
