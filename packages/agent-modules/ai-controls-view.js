import { escapeHtml as h } from '../shared/index.js';
import { AI_AGENTS, updateAiBudget, aiBudgetTotals, stepHash } from './ai-budget.js';
import { AI_REHEARSAL_MODELS, AI_TASK_MINIMUMS, selectAiModel } from './ai-model-router.js';
import { sealDocument } from '../evidence/integrity.js';

export function createAiControlsState(){return {agent:'scout',books:{},values:{periodUsd:'1',taskUsd:'0.01',maxCalls:'10',repeatLimit:'3',taskKind:'summary',taskId:'research-1',step:'Summarize public evidence'},sequence:0,receipt:null,error:false,readiness:null,checking:false,generation:0};}
export function resetAiControls(state){const generation=state.generation+1;Object.assign(state,createAiControlsState(),{generation});}
export function createAiControlsReceipt(state,now=Date.now()){
 const book=state.books[state.agent];if(!book)throw Error('No rehearsal policy');
 return sealDocument({schema:'cofferhouse.ai.controls-rehearsal-receipt.v1',generatedAt:new Date(now).toISOString(),mode:'LOCAL_REHEARSAL',agent:state.agent,budget:structuredClone(book),modeledTotals:aiBudgetTotals(book),actualSpendUsd:null,providerCalled:false,holderOwnershipVerified:false,execution:{enabled:false,signed:false,submitted:false},notice:'This tab models estimated inference costs using sample models. Actual spend is unmeasured. Market data, gas and investments are excluded. Receipt hashing checks consistency, not ownership or source authentication.'},'ai-controls');
}
export function aiControlsHtml(state){
 const book=state.books[state.agent],t=book?aiBudgetTotals(book):null,v=state.values,r=state.readiness;
 const pick=selectAiModel(AI_REHEARSAL_MODELS,v.taskKind);
 const taskLabels={summary:'Summary',explanation:'Explanation',analysis:'Analysis'};
 const status=state.checking?'CHECKING ROUTER':!r?'ROUTER NOT CHECKED':r.status==='SETUP_REQUIRED'?'MODEL CATALOG REQUIRED':r.status==='OPERATOR_ONLY'?'OPERATOR ROUTING ONLY':'COFFERHOUSE ROUTING DISABLED';
 return `<section class="gateway-panel ai-controls" aria-labelledby="ai-controls-title"><p class="eyebrow">HOLDER AI CONTROLS</p><h3 id="ai-controls-title">Agent budgets and task controls</h3><p>Rehearse routing budgets in this tab. These preferences do not activate paid services or prove holder access.</p><p><b>${status}</b> <button type="button" class="ai-check" ${state.checking?'disabled':''}>CHECK ROUTER STATUS</button></p><p>CofferHouse selects models with its own rules. Rehearsals use sample prices.</p>
 <label><span>Research agent</span><select class="ai-agent">${AI_AGENTS.map(a=>`<option value="${a}" ${a===state.agent?'selected':''}>${a}</option>`).join('')}</select></label>
 <form class="ai-policy public-venue-form"><label><span>24-hour AI cap (USD)</span><input name="periodUsd" inputmode="decimal" maxlength="10" value="${h(v.periodUsd)}" required></label><label><span>AI cap per task (USD)</span><input name="taskUsd" inputmode="decimal" maxlength="10" value="${h(v.taskUsd)}" required></label><label><span>Maximum calls per task</span><input name="maxCalls" type="number" min="1" max="100" value="${h(v.maxCalls)}" required></label><label><span>Repeated-step limit (10 minutes)</span><input name="repeatLimit" type="number" min="1" max="20" value="${h(v.repeatLimit)}" required></label><button type="submit">SAVE REHEARSAL LIMITS</button></form>
 <div class="ai-budget-summary"><p><span>Rehearsal state</span>: <b>${!book?'NO POLICY':book.paused?'PAUSED':'REHEARSAL READY'}</b></p><p><span>Estimated model cost (USD)</span>: <code>${t?t.spentUsd:'—'}</code></p><p><span>Unresolved reservations (USD)</span>: <code>${t?t.heldUsd:'—'}</code></p><p><span>Modeled remaining budget (USD)</span>: <code>${t?t.remainingUsd:'—'}</code></p><p><span>Actual paid usage</span>: <b>—</b></p>${book?`<p><span>Budget expires at</span>: <time data-no-translate>${h(book.expiresAt)}</time></p><button type="button" class="ai-pause">${book.paused?'RESUME REHEARSAL':'PAUSE REHEARSAL'}</button>`:''}</div>
 <form class="ai-step public-venue-form"><label><span>Task type</span><select name="taskKind">${Object.keys(AI_TASK_MINIMUMS).map(kind=>`<option value="${kind}" ${kind===v.taskKind?'selected':''}>${taskLabels[kind]}</option>`).join('')}</select></label><label><span>Task identifier</span><input name="taskId" maxlength="64" value="${h(v.taskId)}" required></label><label><span>Rehearsal step label</span><input name="step" maxlength="100" value="${h(v.step)}" required></label><button type="submit" ${!book?'disabled':''}>REHEARSE ONE ROUTING STEP</button></form><p><span>Sample model</span>: <code data-no-translate>${pick.model}</code> · <span>Estimated model cost (USD)</span>: <code>${pick.estimatedUsd}</code></p><p>Data, gas and investment capital have separate budgets.</p>
 <output class="ai-message" aria-live="polite">${state.error?'Request blocked. Check limits, pause state, repeated steps and expiry.':state.receipt?'Rehearsal recorded. No provider call or payment was made.':''}</output>${state.receipt?'<button type="button" class="ai-download">DOWNLOAD CONTROL REHEARSAL</button>':''}
 <details class="ai-records"><summary>Routing rehearsal history</summary>${book?Object.values(book.operations).map(row=>`<p data-no-translate>${h(row.taskId)} · ${h(row.createdAt)} · ${h(row.model??'—')} · USD ${(Number(row.estimatedUnits??0)/1e6).toFixed(6)}</p>`).join(''):''}</details>
 <details class="ai-plan"><summary>CofferHouse implementation plan</summary><ul><li>Available: bounded research, evidence and local control rehearsals.</li><li>Operator setup: model catalog, explicit activation and durable budgets.</li><li>Next: verified holder authorization and isolated spending accounts.</li><li>Later: paid research distribution, execution modules and independent reviews.</li></ul><p>Research networks: Arc, Solana, Base, Ethereum and Robinhood Chain. Coverage differs by provider.</p><a href="https://github.com/CofferHouse/cofferhouse-agent-suite/blob/main/docs/ROADMAP.md" target="_blank" rel="noreferrer">VIEW IMPLEMENTATION PLAN</a></details></section>`;
}
export function mountAiControls(root,state,{fetcher=globalThis.fetch,now=Date.now,download=()=>{}}={}){
 const panel=root.querySelector('.ai-controls');if(!panel)return;
 const redraw=()=>{const p=root.querySelector('.ai-controls');if(p){p.outerHTML=aiControlsHtml(state);mountAiControls(root,state,{fetcher,now,download});}};
 const clear=()=>{state.receipt=null;state.error=false;panel.querySelector('.ai-download')?.remove();panel.querySelector('.ai-message').textContent='';};
 panel.querySelector('.ai-agent').addEventListener('change',event=>{
   state.agent=event.target.value;const p=state.books[state.agent]?.policy;
   Object.assign(state.values,p??{periodUsd:'1',taskUsd:'0.01',maxCalls:'10',repeatLimit:'3'});state.receipt=null;state.error=false;redraw();
 });
 for(const form of panel.querySelectorAll('form'))form.addEventListener('input',event=>{if(event.target.name)state.values[event.target.name]=event.target.value;clear();});
 panel.querySelector('.ai-policy').addEventListener('submit',event=>{event.preventDefault();try{
   const p={periodUsd:state.values.periodUsd,taskUsd:state.values.taskUsd,maxCalls:Number(state.values.maxCalls),repeatLimit:Number(state.values.repeatLimit)};
   state.books[state.agent]=updateAiBudget(state.books[state.agent]??null,{agent:state.agent,action:state.books[state.agent]?'configure':'initialize',policy:p},now());state.error=false;state.receipt=createAiControlsReceipt(state,now());
 }catch{state.error=true;state.receipt=null;}redraw();});
 panel.querySelector('.ai-pause')?.addEventListener('click',()=>{try{const b=state.books[state.agent];state.books[state.agent]=updateAiBudget(b,{agent:state.agent,action:b.paused?'resume':'pause'},now());state.receipt=createAiControlsReceipt(state,now());state.error=false;}catch{state.receipt=null;state.error=true;}redraw();});
 panel.querySelector('[name=taskKind]').addEventListener('change',event=>{state.values.taskKind=event.target.value;redraw();});
 panel.querySelector('.ai-step').addEventListener('submit',event=>{event.preventDefault();try{
   if(!state.values.step.trim())throw Error();
   const operationId=`rehearsal-${++state.sequence}`,agent=state.agent;
   const taskKind=state.values.taskKind;
   const {model,tier,estimatedUsd}=selectAiModel(AI_REHEARSAL_MODELS,taskKind);
   state.books[agent]=updateAiBudget(state.books[agent],{agent,action:'record-estimate',operationId,taskKind,model,tier,taskId:state.values.taskId,estimateUsd:estimatedUsd,fingerprint:stepHash(state.values.step)},now());state.receipt=createAiControlsReceipt(state,now());state.error=false;
 }catch{state.receipt=null;state.error=true;}redraw();});
 panel.querySelector('.ai-download')?.addEventListener('click',()=>{if(state.receipt)download(state.receipt);});
 panel.querySelector('.ai-check').addEventListener('click',async()=>{
   if(state.checking)return;const generation=++state.generation;state.checking=true;redraw();
   try{const response=await fetcher('/api/agent/ai-controls',{method:'GET',cache:'no-store',signal:AbortSignal.timeout(10000)}),body=await response.json();if(!response.ok||body.schema!=='cofferhouse.ai.controls-readiness.v1'||body.holderPaidAccess!==false||!['SETUP_REQUIRED','DISABLED','OPERATOR_ONLY'].includes(body.status))throw Error();if(generation===state.generation)state.readiness=body;
   }catch{if(generation===state.generation)state.readiness=null;}
   if(generation===state.generation){state.checking=false;redraw();}
 });
}
