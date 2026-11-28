import { sealDocument } from './integrity.js';
export function createPublicVenueReceipt(observation) {
  const schema=observation?.schema==='cofferhouse.robinhood.lighter-observation.v1'?'cofferhouse.robinhood.lighter-receipt.v1':observation?.schema==='cofferhouse.solana.gateway-pool-observation.v1'?'cofferhouse.solana.gateway-pool-receipt.v1':null;
  if(!schema||!Number.isFinite(Date.parse(observation.observedAt))||!['enabled','signed','submitted'].every(k=>observation.execution?.[k]===false))throw Error('Invalid read-only venue observation');
  return sealDocument({schema,generatedAt:observation.observedAt,observation:structuredClone(observation),execution:{enabled:false,signed:false,submitted:false}},'public-venue');
}
