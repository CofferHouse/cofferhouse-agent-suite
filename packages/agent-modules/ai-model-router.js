import { AiBudgetError, usdUnits } from './ai-budget.js';

const tiers = ['fast', 'mid', 'top'];
export const AI_TASK_MINIMUMS = Object.freeze({
  summary: 'fast',
  explanation: 'mid',
  analysis: 'top',
});

export const AI_REHEARSAL_MODELS = Object.freeze([
  { model: 'demo-fast', tier: 'fast', estimatedUsd: '0.0002' },
  { model: 'demo-mid', tier: 'mid', estimatedUsd: '0.0004' },
  { model: 'demo-top', tier: 'top', estimatedUsd: '0.0008' },
].map(Object.freeze));

export function validateAiModelCatalog(catalog) {
  if (!Array.isArray(catalog) || !catalog.length || catalog.length > 24) {
    throw new AiBudgetError('Invalid model catalog');
  }
  const models = new Set();
  for (const entry of catalog) {
    if (!entry || typeof entry.model !== 'string' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9/_.:-]{0,99}$/.test(entry.model) ||
        !tiers.includes(entry.tier) || usdUnits(entry.estimatedUsd) <= 0n ||
        usdUnits(entry.estimatedUsd) > 100000000n || models.has(entry.model)) {
      throw new AiBudgetError('Invalid model catalog entry');
    }
    models.add(entry.model);
  }
  return catalog;
}

export function selectAiModel(catalog, taskKind) {
  if (typeof taskKind !== 'string' || !Object.hasOwn(AI_TASK_MINIMUMS, taskKind)) throw new AiBudgetError('Unknown AI task');
  const minimumTier = AI_TASK_MINIMUMS[taskKind];
  let selected;
  for (const entry of validateAiModelCatalog(catalog)) {
    if (tiers.indexOf(entry.tier) < tiers.indexOf(minimumTier)) continue;
    if (!selected || usdUnits(entry.estimatedUsd) < usdUnits(selected.estimatedUsd)) {
      selected = entry;
    }
  }
  if (!selected) throw new AiBudgetError('No configured model meets the task requirements');
  return { ...selected, minimumTier };
}
