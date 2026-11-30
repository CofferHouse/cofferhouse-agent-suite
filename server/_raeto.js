import { readBoundedPublicJson } from '../packages/arc-data/public-json.js';
import { AI_AGENTS, aiId, stepHash, ROUTING_FEE_USD, usdUnits } from '../packages/agent-modules/ai-budget.js';
export function raetoConfiguration(env=process.env) {
  const key=env.RAETO_ROUTING_KEY;
  const configured=typeof key==='string'&&key.length>=16&&key.length<=512&&!/\s/.test(key);
  return {configured,enabled:configured&&env.RAETO_ROUTING_ENABLED==='true'};
}
export function validateRaetoRequest(input) {
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||Object.keys(input).some(k=>!['agent','taskId','operationId','messages','models','floor'].includes(k))||!AI_AGENTS.includes(input.agent)||!aiId(input.taskId)||!aiId(input.operationId))throw Error('Invalid route identity');
  if(!Array.isArray(input.messages)||!input.messages.length||input.messages.length>12)throw Error('Invalid messages');
  const messages=input.messages.map(m=>{if(!m||Object.keys(m).some(k=>!['role','content'].includes(k))||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>4000)throw Error('Invalid message');return {role:m.role,content:m.content};});
  if(Buffer.byteLength(JSON.stringify(messages))>16000)throw Error('Routing messages too large');
  if(!input.models||Object.getPrototypeOf(input.models)!==Object.prototype||Object.keys(input.models).length!==3||!['fast','mid','top'].every(k=>typeof input.models[k]==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9/_.:-]{0,99}$/.test(input.models[k])))throw Error('Three explicit model tiers required');
  if(input.floor!==undefined&&!['mid','top'].includes(input.floor))throw Error('Invalid routing floor');
  return {messages,models:{...input.models},...(input.floor?{floor:input.floor}:{})};
}
// Server-only routing. It never calls the selected model or signs/pays onchain.
// Timeout/unknown provider cost retains the reservation; it must not be retried
// with a new operation ID until reconciled by the operator.
export async function routeWithRaeto(input,{env=process.env,fetcher=globalThis.fetch,updateBudget}={}) {
  const request=validateRaetoRequest(input);
  if(!raetoConfiguration(env).enabled||typeof updateBudget!=='function')throw Error('Paid routing is not activated');
  await updateBudget({agent:input.agent,action:'reserve',operationId:input.operationId,taskId:input.taskId,fingerprint:stepHash(JSON.stringify(request))});
  try {
    const response=await fetcher('https://api.raeto.cc/v1/route',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${env.RAETO_ROUTING_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(request)});
    const pick=await readBoundedPublicJson(response,16384);
    if(!['fast','mid','top'].includes(pick.tier)||pick.model!==request.models[pick.tier]||(request.floor==='top'&&pick.tier!=='top')||(request.floor==='mid'&&pick.tier==='fast'))throw Error('Invalid model selection');
    const fee=typeof pick.fee_usd==='number'&&Number.isFinite(pick.fee_usd)?String(pick.fee_usd):pick.fee_usd;
    if(usdUnits(fee)>usdUnits(ROUTING_FEE_USD))throw Error('Unreconciled routing cost');
    await updateBudget({agent:input.agent,action:'settle',operationId:input.operationId,actualUsd:fee});
    return {schema:'cofferhouse.ai.route-decision.v1',agent:input.agent,taskId:input.taskId,operationId:input.operationId,model:pick.model,tier:pick.tier,routingCostUsd:fee,modelCalled:false,modelCostUsd:null,execution:{enabled:false,signed:false,submitted:false}};
  }catch{throw Error('Routing outcome unknown; reservation retained. No selected model was called.');}
}
