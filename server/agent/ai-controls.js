import { timingSafeEqual } from 'node:crypto';
import { durableStoreConfigured } from '../_redis.js';
import { createAiBudgetStore } from '../_ai-routing-budget.js';
import { aiRoutingConfiguration, routeWithCofferHouse } from '../_ai-model-routing.js';
import { AI_AGENTS, AiBudgetError } from '../../packages/agent-modules/ai-budget.js';
import { publicVenueQuery } from '../scout/public-query.js';
const authorized=(request,expected)=>{const value=request.headers?.authorization?.replace(/^Bearer\s+/i,'');return typeof expected==='string'&&expected.length>=16&&typeof value==='string'&&Buffer.byteLength(value)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(value),Buffer.from(expected));};
export function createAiControlsHandler({env=process.env,configured=durableStoreConfigured,updateBudget=createAiBudgetStore(),route=routeWithCofferHouse}={}) {
 return async (request,response)=>{
  response.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(request.method))return response.status(405).json({ok:false,error:'Method not allowed'});
  try{publicVenueQuery(request.url??'/api/agent/ai-controls','agent/ai-controls',[]);}catch{return response.status(400).json({ok:false,error:'Invalid query'});}
  const config=aiRoutingConfiguration(env),durable=configured();
  if(request.method==='GET')return response.status(200).json({ok:true,schema:'cofferhouse.ai.controls-readiness.v1',router:'CofferHouse',configured:config.configured,durableBudget:durable,operatorRoutingEnabled:config.enabled&&durable,holderPaidAccess:false,status:!config.configured?'SETUP_REQUIRED':config.enabled&&durable?'OPERATOR_ONLY':'DISABLED',execution:{enabled:false,signed:false,submitted:false}});
  if(!authorized(request,env.SCOUT_OPERATOR_TOKEN))return response.status(401).json({ok:false,error:'Unauthorized'});
  if(!durable)return response.status(503).json({ok:false,error:'Durable AI budget unavailable; no routing authorized'});
  try{
   if(Buffer.byteLength(typeof request.body==='string'?request.body:JSON.stringify(request.body??null))>24000)throw Error();
   const body=typeof request.body==='string'?JSON.parse(request.body):request.body;
   if(!body||!AI_AGENTS.includes(body.agent))throw Error();
   if(body.action==='route'){
    if(!config.enabled)return response.status(503).json({ok:false,error:'Model routing is disabled'});
    const {action,...input}=body;
    return response.status(200).json({ok:true,decision:await route(input,{env,updateBudget})});
   }
   if(!['initialize','configure','pause','resume'].includes(body.action)||Object.keys(body).some(k=>!['agent','action','policy'].includes(k)))throw Error();
   return response.status(200).json({ok:true,budget:await updateBudget(body)});
  }catch(error){return response.status(error instanceof AiBudgetError?409:400).json({ok:false,error:'AI request rejected. Check the task, model catalog and remaining estimate budget.'});}
 };
}
export default createAiControlsHandler();
