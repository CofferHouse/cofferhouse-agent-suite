import { verifySealedDocument } from "./integrity.js";
export const receiptSchemas = Object.freeze([
  "cofferhouse.ai.controls-rehearsal-receipt.v1",
  "cofferhouse.robinhood.lighter-size-receipt.v1",
  "cofferhouse.robinhood.lighter-receipt.v1",
  "cofferhouse.solana.gateway-pool-receipt.v1",
  "cofferhouse.guardian.earn-history-receipt.v1",
  "cofferhouse.guardian.earn-receipt.v1",
  "cofferhouse.scout.receipt.v2", "cofferhouse.scout.simulation-receipt.v2",
  "cofferhouse.scout.discovery-receipt.v1",
  "cofferhouse.scout.solana-discovery-receipt.v1",
  "cofferhouse.scout.meteora-research-receipt.v1",
  "cofferhouse.meteora.position-receipt.v1",
  "cofferhouse.meteora.comparison-receipt.v1",
  "cofferhouse.meteora.history-receipt.v1",
  "cofferhouse.solana.network-fee-receipt.v1",
  "cofferhouse.liquidity.cashflow-receipt.v1",
  "cofferhouse.liquidity.paper-receipt.v1",
  "cofferhouse.treasury.idle-capital-receipt.v1",
  "cofferhouse.treasury.idle-comparison-receipt.v1",
  "cofferhouse.treasury.idle-source-review-receipt.v1",
  "cofferhouse.opportunity.receipt.v1", "cofferhouse.arc-app-kits.earn-receipt.v1", "cofferhouse.arc-app-kits.earn-strategy-receipt.v1", "cofferhouse.arc-app-kits.borrow-preview-receipt.v1", "cofferhouse.strategy.receipt.v1",
  "cofferhouse.dex.pool-receipt.v1", "cofferhouse.dex.opportunity-receipt.v1",
  "cofferhouse.dex.strategy-receipt.v1", "cofferhouse.action.receipt.v1",
  "cofferhouse.guardian.receipt.v1", "cofferhouse.automation.receipt.v1",
  "cofferhouse.agent-hub.session-receipt.v1", "cofferhouse.interop.receipt.v1",
  "cofferhouse.gateway.receipt.v1",
  "cofferhouse.coinbase.research-receipt.v1",
  "cofferhouse.guardian.vault-watch-receipt.v1",
  "cofferhouse.guardian.network-watch-receipt.v1",
  "cofferhouse.morpho.vault-exposure-receipt.v1"
]);
const supported = new Set(receiptSchemas);
export function isSupportedReceiptSchema(schema) { return supported.has(schema); }
export function verifyReceiptDocument(document) {
  if (!isSupportedReceiptSchema(document?.schema)) return { valid: false, reason: "Unsupported or missing CofferHouse receipt schema." };
  return { ...verifySealedDocument(document), schema: document.schema, receiptId: document.receiptId };
}
