import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEarnVaultResponse } from '../packages/agent-modules/arc-app-kits.js';
import { earnLiquiditySource,planIdleUsdcWithEarn } from '../packages/agent-modules/idle-capital-earn.js';
import { idleCapitalExample,idleCapitalInput } from '../packages/agent-modules/idle-capital-view.js';
import { createIdleCapitalReceipt,createIdleSourceReviewReceipt,createGuardianEarnReceipt,createGuardianEarnHistoryReceipt,verifyReceiptDocument,sealDocument } from '../packages/evidence/index.js';
import { appendEarnGuardianHistory,captureEarnGuardianReceipt,compareEarnGuardianHistory,validateEarnGuardianHistory } from '../packages/agent-modules/guardian-earn-history.js';
import { createGuardianEarnState,guardianEarnHistoryHtml } from '../packages/agent-modules/guardian-earn-view.js';
import { translateHolderText } from '../packages/ui/holder-i18n.js';
const time=Date.parse('2026-11-27T12:00:00Z'), address='0x'+'1'.repeat(40);
function data(at,changes={}) {return normalizeEarnVaultResponse({observedAt:new Date(at).toISOString(),vaults:[{vaultAddress:address,name:'<img src=x>',protocol:'TEST',asset:'USDC',status:'active',liquidity:'50000',currentApy:.05,...changes}]});}
function scenario(extra={}) {const d=data(time);return createIdleCapitalReceipt(planIdleUsdcWithEarn({...idleCapitalInput(idleCapitalExample(time),{withdrawalTermsReviewed:true}),...extra},earnLiquiditySource(d,address,{now:time}),d,{now:time}),{generatedAt:new Date(time).toISOString()});}
const a=scenario();
function receipt(at,changes={},limits,slots={a}) {return createGuardianEarnReceipt(createIdleSourceReviewReceipt(slots,changes===null?null:data(at,changes),{now:at}),limits,{now:at});}
const options={now:time+60000};
const reseal=r=>{const {integrity,receiptId,...body}=r;return sealDocument(body,'test');};
test('Earn history holds detached observations and never refreshes source dates',()=>{
 const r=receipt(time+1000),history=appendEarnGuardianHistory([],r,options),before=JSON.stringify(history);
 assert.equal(history[0].signals.sourceReviewAt,new Date(time+1000).toISOString());
 r.signals.targets[0].name='mutated';assert.notEqual(history[0].signals.targets[0].name,'mutated');
 createGuardianEarnHistoryReceipt(history,{now:time+86400000});assert.equal(JSON.stringify(history),before);
});
test('same source report cannot be recorded again after re-evaluation or limit changes',()=>{
 const r=receipt(time+1000),history=appendEarnGuardianHistory([],r,options);
 const next=createGuardianEarnReceipt(r.sourceReview,{liquidityDropPct:'90',apyDropPoints:'2'},{now:time+2000});
 assert.throws(()=>appendEarnGuardianHistory(history,next,options));assert.equal(history.length,1);
});
test('out-of-order and same-time source reviews are rejected without changing history',()=>{
 const r=receipt(time+2000),history=[r],before=JSON.stringify(history);
 for(const next of [receipt(time+1000),receipt(time+2000,{status:'paused'})]) assert.throws(()=>appendEarnGuardianHistory(history,next,options));
 assert.equal(JSON.stringify(history),before);assert.throws(()=>validateEarnGuardianHistory([r,r],options));
});
test('retention keeps the ten newest valid observations in date order',()=>{
 let history=[];for(let i=1;i<=11;i++)history=appendEarnGuardianHistory(history,receipt(time+i*1000),options);
 assert.equal(history.length,10);assert.equal(history[0].signals.sourceReviewAt,new Date(time+2000).toISOString());
 assert.equal(history.at(-1).signals.sourceReviewAt,new Date(time+11000).toISOString());
});
test('comparison distinguishes new, persistent and no-longer-reported signals per slot',()=>{
 const before=receipt(time+1000,{liquidity:'45000',status:'paused'}),after=receipt(time+2000,{liquidity:'45000',currentApy:.03});
 const c=compareEarnGuardianHistory([before,after],options),row=c.targets[0];assert.equal(row.status,'COMPARABLE');
 assert.ok(row.appeared.some(f=>f.code==='APY_DROP_LIMIT'&&f.slot==='a'));
 assert.ok(row.persisted.some(f=>f.code==='LIQUIDITY_DROP_LIMIT'));
 assert.ok(row.noLongerReported.some(f=>f.code==='VAULT_NOT_ACTIVE'));
 assert.equal(c.recoveryVerified,false);assert.equal(c.performanceMeasured,false);assert.equal(c.liveWatchRegistered,false);
});
test('missing evidence never clears previous warnings or implies recovery',()=>{
 const first=receipt(time+1000,{status:'paused'});
 for(const current of [receipt(time+2000,null),receipt(time+2000,{currentApy:null}),receipt(time+2000,{liquidity:null})]){
  const row=compareEarnGuardianHistory([first,current],options).targets[0];assert.equal(row.status,'EVIDENCE_GAP');assert.deepEqual(row.noLongerReported,[]);
 }
 const stale=createGuardianEarnReceipt(first.sourceReview,undefined,{now:time+400000});assert.equal(compareEarnGuardianHistory([receipt(time),stale],{now:time+500000}).targets[0].status,'EVIDENCE_GAP');
});
test('changed limits or scenario baselines prevent comparisons; decimal-equivalent limits match',()=>{
 const first=receipt(time+1000);
 const changed=receipt(time+2000,{}, {liquidityDropPct:'20',apyDropPoints:'1'});
 assert.equal(compareEarnGuardianHistory([first,changed],options).targets[0].status,'CONTEXT_CHANGED');
 const other=receipt(time+2000,{},undefined,{a:scenario({maxAllocationUsdc:'100'})});
 assert.equal(compareEarnGuardianHistory([first,other],options).targets[0].status,'CONTEXT_CHANGED');
 const equivalent=receipt(time+2000,{}, {liquidityDropPct:'10.00',apyDropPoints:'1.0'});
 assert.equal(compareEarnGuardianHistory([first,equivalent],options).targets[0].status,'COMPARABLE');
});
test('first observation and added or removed target do not create false comparisons',()=>{
 assert.equal(compareEarnGuardianHistory([receipt(time)],options).targets[0].status,'FIRST_OBSERVATION');
 const otherAddress='0x'+'2'.repeat(40),d=data(time,{vaultAddress:otherAddress});
 const other=createIdleCapitalReceipt(planIdleUsdcWithEarn(idleCapitalInput(idleCapitalExample(time),{withdrawalTermsReviewed:true}),earnLiquiditySource(d,otherAddress,{now:time}),d,{now:time}),{generatedAt:new Date(time).toISOString()});
 const later=receipt(time+1000,{vaultAddress:otherAddress},undefined,{a:other});
 assert.ok(compareEarnGuardianHistory([receipt(time),later],options).targets.every(t=>t.status==='TARGET_MISMATCH'));
});
test('tampered or resealed false signals, future times and stale evaluations are rejected',()=>{
 const r=receipt(time);r.signals.targets[0].priority='HIGH';assert.throws(()=>captureEarnGuardianReceipt(r,options));assert.throws(()=>captureEarnGuardianReceipt(reseal(r),options));
 assert.throws(()=>captureEarnGuardianReceipt(receipt(time+70000),options));assert.throws(()=>captureEarnGuardianReceipt(receipt(time),{now:NaN}));
 assert.throws(()=>appendEarnGuardianHistory([],receipt(time),{now:time+300001}));
});
test('history exports sealed originals, limits and disabled execution without mutating history',()=>{
 const history=[receipt(time),receipt(time+1000)],before=JSON.stringify(history),r=createGuardianEarnHistoryReceipt(history,options);
 assert.equal(verifyReceiptDocument(r).valid,true);assert.equal(r.entries[0].receiptId,history[0].receiptId);assert.equal(JSON.stringify(history),before);
 assert.deepEqual(r.execution,{prepared:false,signed:false,submitted:false});assert.equal(r.delivery.sent,false);r.entries[0].generatedAt='bad';assert.equal(verifyReceiptDocument(r).valid,false);
 assert.throws(()=>createGuardianEarnHistoryReceipt([],options));
});
test('history renders escaped metadata, dates and translated controls',()=>{
 const state=createGuardianEarnState();assert.match(guardianEarnHistoryHtml(state),/No Earn observations recorded yet/);
 state.history=[receipt(time)];const html=guardianEarnHistoryHtml(state);assert.match(html,/&lt;img/);assert.ok(!html.includes('<img'));assert.match(html,/2026-11-27T12:00:00.000Z/);
 for(const language of ['zh','ja','hi','es'])for(const label of ['Earn observation history','RECORD THIS OBSERVATION','DOWNLOAD EARN HISTORY','CLEAR EARN HISTORY','Incomplete evidence: no recovery conclusion'])assert.notEqual(translateHolderText(label,language),label);
});
