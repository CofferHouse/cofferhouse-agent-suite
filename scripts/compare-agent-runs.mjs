import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const costKeys = ['model', 'services', 'verification', 'search'];
const treatmentKeys = ['baseline', 'toolAccess'];

function scoreRun(run) {
  if (!Array.isArray(run.checks) || !run.checks.length ||
      !run.checks.every(check => typeof check === 'boolean')) {
    throw Error('Each run needs a nonempty array of boolean checks.');
  }
  const costs = Object.fromEntries(costKeys.map(key => {
    const value = run.costMicrousd?.[key];
    if (value === null) return [key, null];
    if (!Number.isSafeInteger(value) || value < 0 || value > 1e9) {
      throw Error('Each cost must be null or an integer from 0 to 1,000,000,000 micro-USD.');
    }
    return [key, value];
  }));
  const known = Object.values(costs).every(value => value !== null);
  return {
    checks: run.checks.length,
    passed: run.checks.filter(Boolean).length,
    costs,
    total: known ? Object.values(costs).reduce((a, b) => a + b, 0) : null,
  };
}

export function compareAgentRuns(pairs) {
  if (!Array.isArray(pairs) || !pairs.length || pairs.length > 10000) {
    throw Error('Provide between 1 and 10,000 paired runs.');
  }
  const seen = new Set();
  const summaries = Object.fromEntries(treatmentKeys.map(key => [key, {
    checksPassed: 0, fullRunsPassed: 0, completeCostRuns: 0, totalKnownMicrousd: 0,
  }]));
  let comparisonsWithCost = 0;
  let pairedCostDelta = 0;
  const pairedCostDeltaByCategory = Object.fromEntries(costKeys.map(key => [key, 0]));
  let totalChecks = 0;
  for (const pair of pairs) {
    if (typeof pair?.id !== 'string' || !pair.id.trim() || seen.has(pair.id)) {
      throw Error('Paired run IDs must be nonempty and unique.');
    }
    seen.add(pair.id);
    const baseline = scoreRun(pair.baseline ?? {});
    const toolAccess = scoreRun(pair.toolAccess ?? {});
    if (baseline.checks !== toolAccess.checks) throw Error('Each pair must use the same checklist.');
    totalChecks += baseline.checks;
    for (const [key, run] of Object.entries({ baseline, toolAccess })) {
      const summary = summaries[key];
      summary.checksPassed += run.passed;
      summary.fullRunsPassed += Number(run.passed === run.checks);
      if (run.total !== null) {
        summary.completeCostRuns++;
        summary.totalKnownMicrousd += run.total;
      }
    }
    if (baseline.total !== null && toolAccess.total !== null) {
      comparisonsWithCost++;
      pairedCostDelta += toolAccess.total - baseline.total;
      for (const key of costKeys) pairedCostDeltaByCategory[key] += toolAccess.costs[key] - baseline.costs[key];
    }
  }
  return {
    pairs: pairs.length,
    checksPerCondition: totalChecks,
    ...summaries,
    checkPassRateDeltaPp: 100 * (summaries.toolAccess.checksPassed - summaries.baseline.checksPassed) / totalChecks,
    comparisonsWithCost,
    meanPairedCostDeltaByCategoryMicrousd: Object.fromEntries(costKeys.map(key => [
      key, comparisonsWithCost ? pairedCostDeltaByCategory[key] / comparisonsWithCost : null,
    ])),
    meanPairedCostDeltaMicrousd: comparisonsWithCost ? pairedCostDelta / comparisonsWithCost : null,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error('Usage: node scripts/compare-agent-runs.mjs <paired-runs.json>');
    const pairs = JSON.parse(await readFile(process.argv[2], 'utf8'));
    console.log(JSON.stringify(compareAgentRuns(pairs), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
