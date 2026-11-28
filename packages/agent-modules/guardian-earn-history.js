import { canonicalJson, verifySealedDocument } from '../evidence/integrity.js';
import { buildEarnGuardianSignals } from './guardian-earn-signals.js';

export const MAX_EARN_HISTORY = 10;

// Recompute at the original evaluation time; keeping history never refreshes it.
export function captureEarnGuardianReceipt(receipt, { now = Date.now() } = {}) {
  const at = Date.parse(receipt?.generatedAt), sourceAt = Date.parse(receipt?.sourceReview?.generatedAt);
  if (!Number.isFinite(now) || receipt?.schema !== 'cofferhouse.guardian.earn-receipt.v1' || JSON.stringify(receipt).length > 200000 || !verifySealedDocument(receipt).valid || !Number.isFinite(at) || !Number.isFinite(sourceAt) || sourceAt > at || at > now) throw new Error('A valid dated Guardian Earn receipt is required.');
  const signals = buildEarnGuardianSignals(receipt.sourceReview, receipt.signals?.limits, { now: at });
  if (canonicalJson(signals) !== canonicalJson(receipt.signals)) throw new Error('Guardian signals do not match their source review.');
  return structuredClone(receipt);
}

export function validateEarnGuardianHistory(history, options) {
  if (!Array.isArray(history) || history.length > MAX_EARN_HISTORY) throw new Error('History exceeds its ten-observation limit.');
  const copies = history.map(receipt => captureEarnGuardianReceipt(receipt, options));
  for (let i = 1; i < copies.length; i++) {
    if (Date.parse(copies[i].signals.sourceReviewAt) <= Date.parse(copies[i - 1].signals.sourceReviewAt) || copies.slice(0, i).some(item => item.signals.sourceReviewReceiptId === copies[i].signals.sourceReviewReceiptId)) throw new Error('History must contain distinct source reviews in increasing date order.');
  }
  return copies;
}

export function appendEarnGuardianHistory(history, receipt, { now = Date.now() } = {}) {
  const entries = validateEarnGuardianHistory(history, { now }), next = captureEarnGuardianReceipt(receipt, { now });
  if (now - Date.parse(next.generatedAt) > 300000) throw new Error('Evaluate the current review before recording it.');
  if (entries.some(item => item.signals.sourceReviewReceiptId === next.signals.sourceReviewReceiptId) || (entries.length && Date.parse(next.signals.sourceReviewAt) <= Date.parse(entries.at(-1).signals.sourceReviewAt))) throw new Error('Record a newer source review, not another evaluation of the same report.');
  return [...entries, next].slice(-MAX_EARN_HISTORY);
}

const references = target => canonicalJson(target.references.map(ref => [ref.slot, ref.scenarioReceiptId]).sort((a,b) => a[0].localeCompare(b[0])));
const equalLimits = (a,b) => ['liquidityDropPct','apyDropPoints'].every(key => Number(a[key]) === Number(b[key]));
const findings = target => target.findings.flatMap(item => item.slots.map(slot => ({ code:item.code, slot })));
const has = (items, item) => items.some(other => other.code === item.code && other.slot === item.slot);

export function compareEarnGuardianHistory(history, options) {
  const entries = validateEarnGuardianHistory(history, options), current = entries.at(-1), previous = entries.at(-2);
  if (!current) return null;
  const ids = [...new Set([...(current.signals.targets.map(t => t.targetId)), ...(previous?.signals.targets.map(t => t.targetId) ?? [])])].sort();
  return {
    previousReceiptId: previous?.receiptId ?? null, currentReceiptId: current.receiptId,
    previousSourceReviewAt: previous?.signals.sourceReviewAt ?? null, currentSourceReviewAt: current.signals.sourceReviewAt,
    targets: ids.map(targetId => {
      const a = previous?.signals.targets.find(t => t.targetId === targetId), b = current.signals.targets.find(t => t.targetId === targetId);
      const row = { targetId, vaultAddress:(b ?? a).vaultAddress, name:(b ?? a).name, status:'FIRST_OBSERVATION', appeared:[], persisted:[], noLongerReported:[] };
      if (!previous) return row;
      if (!a || !b) return { ...row, status:'TARGET_MISMATCH' };
      if (!equalLimits(previous.signals.limits,current.signals.limits) || references(a) !== references(b)) return { ...row, status:'CONTEXT_CHANGED' };
      if ([a,b].some(t => t.findings.some(f => f.priority === 'DATA_GAP'))) return { ...row, status:'EVIDENCE_GAP' };
      const before = findings(a), after = findings(b);
      return { ...row, status:'COMPARABLE', appeared:after.filter(item => !has(before,item)), persisted:after.filter(item => has(before,item)), noLongerReported:before.filter(item => !has(after,item)) };
    }),
    recoveryVerified:false, performanceMeasured:false, liveWatchRegistered:false,
  };
}
