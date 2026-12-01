import { sha256Hex } from '../evidence/integrity.js';
export const AI_AGENTS = ['scout', 'guardian', 'strategy', 'liquidity'];
export class AiBudgetError extends Error {}
export function usdUnits(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/.test(value)) throw new AiBudgetError('Invalid USD amount');
  const [a,b='']=value.split('.');return BigInt(a)*1000000n+BigInt(b.padEnd(6,'0'));
}
export const usdText = value => `${value/1000000n}.${String(value%1000000n).padStart(6,'0')}`;
export const aiId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) && !['constructor','prototype','__proto__'].includes(value);
export const stepHash = value => sha256Hex(value);
function policyCheck(p) {
  if (!p || Object.keys(p).some(k=>!['periodUsd','taskUsd','maxCalls','repeatLimit'].includes(k)) || usdUnits(p.periodUsd)<=0n || usdUnits(p.periodUsd)>100000000n || usdUnits(p.taskUsd)<=0n || usdUnits(p.taskUsd)>usdUnits(p.periodUsd) || !Number.isInteger(p.maxCalls) || p.maxCalls<1 || p.maxCalls>100 || !Number.isInteger(p.repeatLimit) || p.repeatLimit<1 || p.repeatLimit>20) throw new AiBudgetError('Invalid AI policy');
  return {...p,periodUsd:usdText(usdUnits(p.periodUsd)),taskUsd:usdText(usdUnits(p.taskUsd))};
}
const committedUnits = row => BigInt(row.estimatedUnits ?? row.actualUnits ?? row.reservedUnits);
export function aiBudgetTotals(book) {
  let spent=0n,held=0n;
  for(const row of Object.values(book.operations)) { spent+=BigInt(row.estimatedUnits??row.actualUnits??'0');if(row.status==='RESERVED')held+=BigInt(row.reservedUnits); }
  return {spentUsd:usdText(spent),heldUsd:usdText(held),remainingUsd:usdText(usdUnits(book.policy.periodUsd)-spent-held)};
}
export function updateAiBudget(current, input, now=Date.now()) {
  if (!Number.isFinite(now) || !AI_AGENTS.includes(input?.agent)) throw new AiBudgetError('Invalid agent or clock');
  if (input.action==='initialize') {
    if(current)throw new AiBudgetError('Budget already exists');
    return {schema:'cofferhouse.ai.routing-budget.v1',agent:input.agent,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),paused:true,policy:policyCheck(input.policy),operations:{}};
  }
  if(!current || current.schema!=='cofferhouse.ai.routing-budget.v1' || current.agent!==input.agent)throw new AiBudgetError('Initialize this agent budget first');
  const next=structuredClone(current);
  if(input.action==='pause'){next.paused=true;return next;}
  if(input.action==='configure'){
    next.policy=policyCheck(input.policy);
    if(usdUnits(aiBudgetTotals(current).spentUsd)+usdUnits(aiBudgetTotals(current).heldUsd)>usdUnits(next.policy.periodUsd))throw new AiBudgetError('New cap is below committed spend');
    for(const task of new Set(Object.values(current.operations).map(x=>x.taskId))){const rows=Object.values(current.operations).filter(x=>x.taskId===task);const used=rows.reduce((n,x)=>n+committedUnits(x),0n);if(used>usdUnits(next.policy.taskUsd)||rows.length>next.policy.maxCalls)throw new AiBudgetError('New task limits are below committed usage');}
    return next;
  }
  if(input.action==='resume') {if(now>=Date.parse(next.expiresAt))throw new AiBudgetError('Budget period expired');next.paused=false;return next;}
  if(!aiId(input.operationId))throw new AiBudgetError('Invalid operation ID');
  const old=Object.hasOwn(next.operations,input.operationId)?next.operations[input.operationId]:null;
  if(input.action==='record-estimate') {
    const reserved=updateAiBudget(current,{...input,action:'reserve'},now);
    const row=reserved.operations[input.operationId];
    Object.assign(row, {status:'ESTIMATED', estimatedUnits:row.reservedUnits, model:input.model, tier:input.tier, taskKind:input.taskKind});
    return reserved;
  }
  if(input.action==='settle') {
    if(!old)throw new AiBudgetError('Unknown reservation');
    const actual=usdUnits(input.actualUsd);
    if(old.status==='SETTLED'){if(old.actualUnits!==String(actual))throw new AiBudgetError('Settlement conflict');return next;}
    if(old.status!=='RESERVED')throw new AiBudgetError('Operation is not a charge reservation');
    if(actual>BigInt(old.reservedUnits))throw new AiBudgetError('Reported cost exceeds reservation');
    Object.assign(old,{actualUnits:String(actual),status:'SETTLED'});return next;
  }
  if(input.action!=='reserve'||!aiId(input.taskId)||typeof input.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(input.fingerprint))throw new AiBudgetError('Invalid routing reservation');
  // Duplicate dispatch IDs never grant permission to call the provider again.
  if(old)throw new AiBudgetError('Operation already reserved; do not dispatch again');
  if(next.paused||now>=Date.parse(next.expiresAt))throw new AiBudgetError('Budget paused or expired');
  const rows=Object.values(next.operations),task=rows.filter(x=>x.taskId===input.taskId),fee=usdUnits(input.estimateUsd);
  if(rows.some(x=>x.status==='RESERVED'))throw new AiBudgetError('An unresolved routing reservation blocks new dispatch');
  if(rows.length>=100)throw new AiBudgetError('Period operation limit reached');
  if(task.length>=next.policy.maxCalls)throw new AiBudgetError('Task call limit reached');
  const used=task.reduce((n,x)=>n+committedUnits(x),0n);
  if(used+fee>usdUnits(next.policy.taskUsd)||fee>usdUnits(aiBudgetTotals(next).remainingUsd))throw new AiBudgetError('Routing budget exhausted');
  if(rows.filter(x=>x.fingerprint===input.fingerprint&&now-Date.parse(x.createdAt)<600000).length>=next.policy.repeatLimit)throw new AiBudgetError('Repeated step blocked');
  next.operations[input.operationId]={taskId:input.taskId,fingerprint:input.fingerprint,createdAt:new Date(now).toISOString(),reservedUnits:String(fee),actualUnits:null,status:'RESERVED'};
  return next;
}
