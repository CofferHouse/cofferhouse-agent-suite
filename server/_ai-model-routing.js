import { AI_AGENTS, AiBudgetError, aiId, stepHash } from '../packages/agent-modules/ai-budget.js';
import { selectAiModel, validateAiModelCatalog } from '../packages/agent-modules/ai-model-router.js';

export function aiRoutingConfiguration(env = process.env) {
  try {
    const raw = env.COFFERHOUSE_AI_MODELS;
    if (!raw || raw.length > 10000) return { configured: false, enabled: false };
    const catalog = validateAiModelCatalog(JSON.parse(raw));
    return { catalog, configured: true, enabled: env.COFFERHOUSE_AI_ROUTING_ENABLED === 'true' };
  } catch {
    return { configured: false, enabled: false };
  }
}

export async function routeWithCofferHouse(input, { env = process.env, updateBudget } = {}) {
  if (!input || Object.keys(input).some(key => !['agent', 'taskId', 'operationId', 'taskKind', 'messages'].includes(key)) ||
      !AI_AGENTS.includes(input.agent) || !aiId(input.taskId) || !aiId(input.operationId) ||
      !Array.isArray(input.messages) || !input.messages.length || input.messages.length > 12) {
    throw new AiBudgetError('Invalid route request');
  }
  const messages = input.messages.map(message => {
    if (!message || Object.keys(message).some(key => !['role', 'content'].includes(key)) ||
        !['system', 'user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || message.content.length > 4000) {
      throw new AiBudgetError('Invalid routing message');
    }
    return { role: message.role, content: message.content };
  });
  if (Buffer.byteLength(JSON.stringify(messages)) > 16000) throw new AiBudgetError('Routing messages too large');

  const config = aiRoutingConfiguration(env);
  if (!config.enabled || typeof updateBudget !== 'function') throw new AiBudgetError('Model routing is disabled');

  const { agent, taskId, operationId, taskKind } = input;
  const { model, tier, estimatedUsd, minimumTier } = selectAiModel(config.catalog, taskKind);
  await updateBudget({
    agent, taskId, operationId, taskKind, model, tier, action: 'record-estimate', estimateUsd: estimatedUsd,
    fingerprint: stepHash(JSON.stringify(messages)),
  });

  return {
    schema: 'cofferhouse.ai.route-decision.v1',
    agent, taskId, operationId, taskKind, model, tier, minimumTier,
    estimatedModelCostUsd: estimatedUsd, routingFeeUsd: '0.000000',
    modelCalled: false, actualSpendUsd: null,
    execution: { enabled: false, signed: false, submitted: false },
  };
}
