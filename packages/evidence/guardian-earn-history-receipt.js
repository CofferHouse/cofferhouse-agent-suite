import { sealDocument } from './integrity.js';
import { validateEarnGuardianHistory, compareEarnGuardianHistory } from '../agent-modules/guardian-earn-history.js';

export function createGuardianEarnHistoryReceipt(history, { now = Date.now() } = {}) {
  const entries = validateEarnGuardianHistory(history, { now });
  if (!entries.length) throw new Error('Record an Earn observation before exporting history.');
  return sealDocument({
    schema:'cofferhouse.guardian.earn-history-receipt.v1', generatedAt:new Date(now).toISOString(),
    mode:'SESSION_RESEARCH_HISTORY', entries, comparison:compareEarnGuardianHistory(entries, { now }),
    retentionLimit:10, delivery:{sent:false}, execution:{prepared:false,signed:false,submitted:false},
    notice:'Locally retained dated observations only. No longer reported is not proof of recovery, profitability or eligibility. Changed scenarios, limits, targets or incomplete evidence prevent comparison. No watch or delivery is registered; no transaction is prepared or submitted.',
  },'guardian-earn-history');
}
