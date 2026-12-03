import test from 'node:test';
import assert from 'node:assert/strict';
import { compareAgentRuns } from '../scripts/compare-agent-runs.mjs';

test('compares paired checks and excludes incomplete costs from paired cost delta', () => {
  const run = (checks, services) => ({ checks, costMicrousd: { model: 1000, services, verification: 0, search: 0 } });
  const paired = { id: 'a', baseline: run([true, false], 0), toolAccess: run([true, true], 2000) };
  const missing = { id: 'b', baseline: run([false], null), toolAccess: run([true], 1000) };
  const result = compareAgentRuns([paired, missing]);
  assert.equal(result.checksPerCondition, 3);
  assert.equal(result.toolAccess.fullRunsPassed, 2);
  assert.equal(result.baseline.completeCostRuns, 1);
  assert.equal(result.comparisonsWithCost, 1);
  assert.equal(result.meanPairedCostDeltaMicrousd, 2000);
  assert.throws(() => compareAgentRuns([paired, paired]), /unique/);
  assert.throws(() => compareAgentRuns([{ ...paired, toolAccess: missing.toolAccess }]), /checklist/);
});
