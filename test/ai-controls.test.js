import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_AGENTS, usdUnits, updateAiBudget, aiBudgetTotals, stepHash } from '../packages/agent-modules/ai-budget.js';
import { createAiControlsState,resetAiControls,createAiControlsReceipt,aiControlsHtml } from '../packages/agent-modules/ai-controls-view.js';
import { createAiBudgetStore } from '../server/_ai-routing-budget.js';
import { routeWithCofferHouse,aiRoutingConfiguration } from '../server/_ai-model-routing.js';
import { createAiControlsHandler } from '../server/agent/ai-controls.js';
import { verifyReceiptDocument } from '../packages/evidence/index.js';
import { translateHolderText } from '../packages/ui/holder-i18n.js';
import router from '../api/index.js';
const now=Date.parse('2026-11-30T12:00:00Z');
const policy={periodUsd:'0.001',taskUsd:'0.0004',maxCalls:10,repeatLimit:2};
const initialize=(p=policy,agent='scout')=>updateAiBudget(null,{agent,action:'initialize',policy:p},now);
const active=(p=policy)=>updateAiBudget(initialize(p),{agent:'scout',action:'resume'},now);
const reserve=(book,id='op-1',changes={},clock=now)=>updateAiBudget(book,{agent:'scout',action:'reserve',operationId:id,taskId:'task-1',fingerprint:stepHash('same-step'),estimateUsd:'0.0002',...changes},clock);
const settle=(book,id='op-1',actualUsd='0.0002')=>updateAiBudget(book,{agent:'scout',action:'settle',operationId:id,actualUsd},now);
function memory(){let value=null;return {get:async()=>structuredClone(value),cas:async(key,before,next)=>{if(JSON.stringify(before)!==JSON.stringify(value))return false;value=structuredClone(next);return true;},read:()=>structuredClone(value)};}
const catalog=[
 {model:'fixture/fast',tier:'fast',estimatedUsd:'0.0002'},
 {model:'fixture/mid',tier:'mid',estimatedUsd:'0.0003'},
 {model:'fixture/top',tier:'top',estimatedUsd:'0.0005'},
];
const env={COFFERHOUSE_AI_MODELS:JSON.stringify(catalog),COFFERHOUSE_AI_ROUTING_ENABLED:'true',SCOUT_OPERATOR_TOKEN:'operator-fixture-token'};
const routeInput=(changes={})=>({agent:'scout',taskId:'task-1',operationId:'route-1',taskKind:'summary',messages:[{role:'user',content:'Summarize public evidence'}],...changes});
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});

test('AI caps use exact micro-USD and reject ambiguous amounts and policy bounds',()=>{
 assert.equal(usdUnits('0.0002'),200n);
 for(const v of [0.1,'1e-4','-1','01','0.0000001'])assert.throws(()=>usdUnits(v));
 for(const p of [{...policy,periodUsd:'101'},{...policy,taskUsd:'2'},{...policy,maxCalls:101},{...policy,repeatLimit:0},{...policy,enabled:true}])assert.throws(()=>initialize(p));
});
test('each agent initializes paused and cannot bypass pause, expiry or identity',()=>{
 for(const agent of AI_AGENTS)assert.equal(initialize(policy,agent).paused,true);
 assert.throws(()=>reserve(initialize()));assert.throws(()=>reserve(active(),'op-1',{},now+86400000));
 assert.throws(()=>updateAiBudget(active(),{agent:'guardian',action:'resume'},now));
 assert.throws(()=>updateAiBudget(active(),{agent:'scout',action:'resume'},now+86400000));
});
test('routing reservations consume caps before settlement and unknown costs stay held',()=>{
 const b=reserve(active());assert.deepEqual(aiBudgetTotals(b),{spentUsd:'0.000000',heldUsd:'0.000200',remainingUsd:'0.000800'});
 assert.throws(()=>reserve(b,'different',{taskId:'other',fingerprint:stepHash('different')}));
 const c=settle(b);assert.deepEqual(aiBudgetTotals(c),{spentUsd:'0.000200',heldUsd:'0.000000',remainingUsd:'0.000800'});
 assert.equal(b.operations['op-1'].actualUnits,null);
});
test('task and period exhaustion fail closed without changing the source ledger',()=>{
 const a=settle(reserve(active())),b=reserve(a,'op-2');const saved=JSON.stringify(b);assert.throws(()=>reserve(b,'op-3'));assert.equal(JSON.stringify(b),saved);
 const p=settle(reserve(active({...policy,periodUsd:'0.0002',taskUsd:'0.0002'})));assert.throws(()=>reserve(p,'op-2',{taskId:'different',fingerprint:stepHash('other')}));
});
test('repeated steps cannot evade the guard by changing task or operation identifiers',()=>{
 let b=active({...policy,taskUsd:'0.001'});b=settle(reserve(b));b=settle(reserve(b,'op-2',{taskId:'task-2'}),'op-2');assert.throws(()=>reserve(b,'op-3',{taskId:'task-3'}));
 assert.doesNotThrow(()=>reserve(b,'op-3',{taskId:'task-3'},now+600000));
});
test('call count and operation IDs bound dispatch independently of fee refunds',()=>{
 const b=settle(reserve(active({...policy,maxCalls:1})),'op-1','0');assert.throws(()=>reserve(b,'op-2',{fingerprint:stepHash('other')}));assert.throws(()=>reserve(b,'op-1'));
 for(const operationId of ['constructor','__proto__','with space'])assert.throws(()=>reserve(active(),operationId));
});
test('settlement is idempotent, bounded and permitted after pause, with no unverified release',()=>{
 const b=reserve(active());assert.throws(()=>settle(b,'op-1','0.000201'));assert.throws(()=>settle(b,'unknown'));
 const paused=updateAiBudget(b,{agent:'scout',action:'pause'},now);const done=settle(paused);assert.deepEqual(settle(done),done);assert.throws(()=>settle(done,'op-1','0'));
 assert.throws(()=>updateAiBudget(b,{agent:'scout',action:'release',operationId:'op-1'},now));
});
test('editing a policy preserves commitments and never resets the authorization window',()=>{
 const b=settle(reserve(active()));assert.throws(()=>updateAiBudget(b,{agent:'scout',action:'initialize',policy},now));
 assert.throws(()=>updateAiBudget(b,{agent:'scout',action:'configure',policy:{...policy,periodUsd:'0.0001',taskUsd:'0.0001'}},now));
 const c=updateAiBudget(b,{agent:'scout',action:'configure',policy:{...policy,periodUsd:'0.002'}},now+60000);assert.deepEqual(c.operations,b.operations);assert.equal(c.expiresAt,b.expiresAt);
});
test('durable CAS prevents concurrent duplicate dispatch and overspending',async()=>{
 const mem=memory(),update=createAiBudgetStore({...mem,now:()=>now});await update({agent:'scout',action:'initialize',policy:{...policy,periodUsd:'0.0002',taskUsd:'0.0002'}});await update({agent:'scout',action:'resume'});
 const results=await Promise.allSettled(['a','b'].map(operationId=>update({agent:'scout',action:'reserve',operationId,taskId:'task-1',fingerprint:stepHash('step'),estimateUsd:'0.0002'})));
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(Object.keys(mem.read().operations).length,1);
 assert.ok(!JSON.stringify(mem.read()).includes('Summarize public evidence'));
});
test('CofferHouse picks the cheapest eligible model and records an estimate only',async()=>{
 const mem=memory(),update=createAiBudgetStore({...mem,now:()=>now});
 await update({agent:'scout',action:'initialize',policy});
 await update({agent:'scout',action:'resume'});
 const customEnv={...env,COFFERHOUSE_AI_MODELS:JSON.stringify([...catalog,{model:'fixture/lower-mid',tier:'mid',estimatedUsd:'0.00025'}])};
 const decision=await routeWithCofferHouse(routeInput({taskKind:'explanation'}),{env:customEnv,updateBudget:update});
 assert.equal(decision.model,'fixture/lower-mid');
 assert.equal(decision.estimatedModelCostUsd,'0.00025');
 assert.equal(decision.routingFeeUsd,'0.000000');
 assert.equal(decision.modelCalled,false);
 const row=mem.read().operations['route-1'];
 assert.equal(row.status,'ESTIMATED');
 assert.equal(row.actualUnits,null);
 assert.equal(row.estimatedUnits,'250');
 assert.equal(row.model,decision.model);
 assert.ok(!JSON.stringify(mem.read()).includes('Summarize public evidence'));
 await assert.rejects(()=>routeWithCofferHouse(routeInput(),{env,updateBudget:update}),/already reserved/);
 await assert.rejects(()=>routeWithCofferHouse(routeInput({operationId:'route-2'}),{env,updateBudget:update}),/budget exhausted/);
 await assert.rejects(()=>routeWithCofferHouse(routeInput({taskKind:'analysis',operationId:'route-3',taskId:'task-2'}),{env,updateBudget:update}),/budget exhausted/);
 assert.equal(Object.keys(mem.read().operations).length,1);
});
test('operator routing rejects invalid requests and incomplete or disabled catalogs',async()=>{
 const updateBudget=()=>assert.fail('Invalid decision should not write to the budget');
 for(const badEnv of [{},{...env,COFFERHOUSE_AI_ROUTING_ENABLED:'false'},{...env,COFFERHOUSE_AI_MODELS:'invalid'}]) {
  await assert.rejects(()=>routeWithCofferHouse(routeInput(),{env:badEnv,updateBudget}));
 }
 for(const changes of [{models:catalog},{taskKind:'unknown'},{messages:[{role:'tool',content:'x'}]},{messages:[{role:'user',content:'x'.repeat(4001)}]}]){
  await assert.rejects(()=>routeWithCofferHouse(routeInput(changes),{env,updateBudget}));
 }
 await assert.rejects(()=>routeWithCofferHouse(routeInput({taskKind:'analysis'}),{
  env:{...env,COFFERHOUSE_AI_MODELS:JSON.stringify(catalog.slice(0,2))},updateBudget,
 }),/No configured model/);
});
test('public readiness exposes configuration only and rejects operator mutation without authorization',async()=>{
 let changes=0;const handler=createAiControlsHandler({env,configured:()=>true,updateBudget:()=>{changes++;},route:()=>{changes++;}});
 const r=await handler({method:'GET',url:'/api/agent/ai-controls'},response());assert.equal(r.body.status,'OPERATOR_ONLY');assert.equal(r.body.holderPaidAccess,false);assert.equal(r.headers['Cache-Control'],'no-store');assert.ok(!JSON.stringify(r.body).includes(catalog[0].model));
 for(const headers of [{},{authorization:'Bearer wrong'}])assert.equal((await handler({method:'POST',headers,body:{action:'route'}},response())).code,401);
 assert.equal(changes,0);assert.equal((await handler({method:'DELETE'},response())).code,405);assert.equal((await handler({method:'GET',url:'/api/agent/ai-controls?key=secret'},response())).code,400);
});
test('setup, durable-storage and explicit disabled gates are independent',async()=>{
 assert.equal(aiRoutingConfiguration({...env,COFFERHOUSE_AI_MODELS:'invalid catalog'}).configured,false);
 for(const [e,store,status]of [[{},true,'SETUP_REQUIRED'],[{...env,COFFERHOUSE_AI_ROUTING_ENABLED:'false'},true,'DISABLED'],[env,false,'DISABLED']]){
  const handler=createAiControlsHandler({env:e,configured:()=>store});const r=await handler({method:'GET'},response());assert.equal(r.body.status,status);assert.equal(r.body.holderPaidAccess,false);
 }
 const handler=createAiControlsHandler({env,configured:()=>false});assert.equal((await handler({method:'POST',headers:{authorization:`Bearer ${env.SCOUT_OPERATOR_TOKEN}`},body:{}},response())).code,503);
});
test('privileged endpoint accepts bounded policy commands but forbids settlement and clock overrides',async()=>{
 const mem=memory(),update=createAiBudgetStore({...mem,now:()=>now}),handler=createAiControlsHandler({env,configured:()=>true,updateBudget:update});
 const call=body=>handler({method:'POST',headers:{authorization:`Bearer ${env.SCOUT_OPERATOR_TOKEN}`},body},response());
 assert.equal((await call({agent:'scout',action:'initialize',policy})).code,200);
 for(const body of [{agent:'scout',action:'settle',operationId:'a',actualUsd:'0'},{agent:'scout',action:'resume',now:0},'x'.repeat(24001),'{'])assert.equal((await call(body)).code,400);
 assert.equal((await call({agent:'scout',action:'resume'})).code,200);
 const route=await call({action:'route',...routeInput()});
 assert.equal(route.code,200);
 assert.equal(route.body.decision.model,'fixture/fast');
});
test('public catch-all route preserves rewrite metadata without adding paid operations to research tools',async()=>{
 const r=await router({method:'GET',url:'/api?endpoint=agent/ai-controls&path=agent/ai-controls',query:{endpoint:'agent/ai-controls'}},response());assert.equal(r.code,200);assert.equal(r.body.holderPaidAccess,false);
});
test('holder artifact labels modeled usage, clears on identity changes and translates controls',()=>{
 const s=createAiControlsState();s.books.scout=settle(reserve(active()));s.receipt=createAiControlsReceipt(s,now);
 assert.equal(verifyReceiptDocument(s.receipt).valid,true);assert.equal(s.receipt.actualSpendUsd,null);assert.equal(s.receipt.providerCalled,false);assert.equal(s.receipt.holderOwnershipVerified,false);
 s.receipt.modeledTotals.spentUsd='99';assert.equal(verifyReceiptDocument(s.receipt).valid,false);
 assert.match(aiControlsHtml(s),/DOWNLOAD CONTROL REHEARSAL/);s.generation=5;resetAiControls(s);assert.equal(s.generation,6);assert.equal(s.receipt,null);assert.deepEqual(s.books,{});
 for(const lang of ['zh','ja','hi','es'])for(const label of ['Agent budgets and task controls','SAVE REHEARSAL LIMITS','Actual paid usage','CofferHouse implementation plan'])assert.notEqual(translateHolderText(label,lang),label);
});
