import { getJson, compareAndSetJson } from './_redis.js';
import { updateAiBudget } from '../packages/agent-modules/ai-budget.js';
export function createAiBudgetStore({get=getJson,cas=compareAndSetJson,now=Date.now}={}) {
  return async input=>{
    const key=`cofferhouse:ai-model-estimates:v1:${input.agent}`;
    for(let attempt=0;attempt<12;attempt++){
      const current=await get(key),next=updateAiBudget(current,input,now());
      if(await cas(key,current,next))return next;
    }
    throw Error('AI budget storage contention; no dispatch authorized');
  };
}
