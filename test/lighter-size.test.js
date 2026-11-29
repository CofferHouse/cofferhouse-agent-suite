import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLighterCatalog,normalizeLighterBook } from '../packages/arc-data/lighter-robinhood.js';
import { venueCatalog } from './fixtures/public-venues.js';
import { createPublicVenueReceipt,createLighterSizeReceipt,verifyReceiptDocument,sealDocument } from '../packages/evidence/index.js';
import { evaluateLighterSize,captureLighterSizeBook } from '../packages/agent-modules/lighter-size.js';
import { createLighterSizeState,clearLighterSize,lighterSizeHtml } from '../packages/agent-modules/lighter-size-view.js';
import { translateHolderText } from '../packages/ui/holder-i18n.js';
const now=Date.parse('2026-11-29T12:00:00Z'),at=new Date(now).toISOString(),opts={now};
const order=(id,price,qty)=>({order_id:id,price,remaining_base_amount:qty});
function book(changes={},type='spot'){
 const market=normalizeLighterCatalog(venueCatalog(),type,at).markets[0];
 return createPublicVenueReceipt(normalizeLighterBook({code:200,asks:[order('1','101','1'),order('2','102','2')],bids:[order('3','99','1'),order('4','98','2')],...changes},market,at));
}
const input=(changes={})=>({side:'buy',baseAmount:'2',takerFeeBps:'10',extraCostsQuote:'1',...changes});
const reseal=r=>{const{receiptId,integrity,...body}=r;return sealDocument(body,'test');};
test('book retains aggregated sanitized price levels without public order/account IDs',()=>{
 const r=book({asks:[order('1','101','0.5'),order('2','101','0.5'),order('5','102','2')]});
 assert.deepEqual(r.observation.asks.levels,[{price:'101',base:'1'},{price:'102',base:'2'}]);assert.equal(r.observation.asks.sampledOrders,3);assert.equal(evaluateLighterSize(r,input(),opts).sampleNotionalQuote,'203');assert.ok(!JSON.stringify(r).includes('order_id'));
});
test('buy size walks the actual sample and models outlay with explicit costs',()=>{
 const r=evaluateLighterSize(book(),input(),opts);assert.equal(r.coverage,'COVERED_BY_SAMPLE');assert.equal(r.coveredBase,'2');assert.equal(r.uncoveredBase,'0');assert.equal(r.levelsUsed,2);assert.equal(r.sampleNotionalQuote,'203');assert.equal(r.averageSamplePrice,'101.5');assert.match(r.impactVsBestBps,/^49\.504950/);assert.equal(r.modeledFeeQuote,'0.203');assert.equal(r.modeledTotalQuote,'204.203');assert.equal(r.totalMeaning,'MODELED_OUTLAY');
});
test('sell size uses bids and retains negative net proceeds when costs exceed proceeds',()=>{
 const r=evaluateLighterSize(book(),input({side:'sell'}),opts);assert.equal(r.sampleNotionalQuote,'197');assert.equal(r.averageSamplePrice,'98.5');assert.equal(r.modeledFeeQuote,'0.197');assert.equal(r.modeledTotalQuote,'195.803');assert.equal(r.totalMeaning,'MODELED_PROCEEDS');
 assert.equal(evaluateLighterSize(book(),input({side:'sell',baseAmount:'1',takerFeeBps:'0',extraCostsQuote:'100'}),opts).modeledTotalQuote,'-1');
});
test('insufficient sampled depth is partial and never extrapolates a full trade total',()=>{
 const r=evaluateLighterSize(book(),input({baseAmount:'4'}),opts);assert.equal(r.coverage,'PARTIAL_SAMPLE');assert.equal(r.coveredBase,'3');assert.equal(r.uncoveredBase,'1');assert.equal(r.sampleNotionalQuote,'305');assert.equal(r.averageSamplePrice,'101.666666666666666667');assert.equal(r.modeledFeeQuote,null);assert.equal(r.modeledTotalQuote,null);assert.equal(r.fillGuaranteed,false);
});
test('blank costs remain unknown while explicitly entered zero costs are honored',()=>{
 for(const c of [{takerFeeBps:''},{extraCostsQuote:''},{takerFeeBps:'',extraCostsQuote:''}]){const r=evaluateLighterSize(book(),input(c),opts);assert.equal(r.costAssumptionsComplete,false);assert.equal(r.modeledTotalQuote,null);}
 const r=evaluateLighterSize(book(),input({takerFeeBps:'0',extraCostsQuote:'0'}),opts);assert.equal(r.modeledFeeQuote,'0');assert.equal(r.modeledTotalQuote,'203');
});
test('rounding is conservative for sub-atomic modeled quote amounts without floats',()=>{
 const tiny=book({asks:[order('1','0.000000000000000002','1')],bids:[order('2','0.000000000000000001','1')]});
 const c={baseAmount:'0.000000000000000001',takerFeeBps:'0',extraCostsQuote:'0'};
 assert.equal(evaluateLighterSize(tiny,input(c),opts).modeledTotalQuote,'0.000000000000000001');
 assert.equal(evaluateLighterSize(tiny,input({...c,side:'sell'}),opts).modeledTotalQuote,'0');
});
test('strict decimal quantities, costs, sides and bounds reject ambiguous inputs',()=>{
 for(const baseAmount of ['','0','-1','1e2','NaN','1000000000001','0.0000000000000000001',2,null])assert.throws(()=>evaluateLighterSize(book(),input({baseAmount}),opts));
 for(const c of [{side:'short'},{takerFeeBps:'10001'},{takerFeeBps:0},{extraCostsQuote:'-1'}])assert.throws(()=>evaluateLighterSize(book(),input(c),opts));
});
test('stale, future, invalid, derivative and incomplete books require a new valid spot read',()=>{
 assert.throws(()=>captureLighterSizeBook(book(),{now:now+60001}));assert.throws(()=>captureLighterSizeBook(book(),{now:now-1}));assert.throws(()=>captureLighterSizeBook(book(),{now:NaN}));
 assert.throws(()=>evaluateLighterSize(book({},'perp'),input(),opts));assert.throws(()=>evaluateLighterSize(book({asks:[]}),input(),opts));
 const old=book();delete old.observation.asks.levels;assert.throws(()=>evaluateLighterSize(reseal(old),input(),opts));
});
test('tampering and resealed inconsistent levels, summaries or execution claims fail closed',()=>{
 for(const mutate of [r=>r.observation.asks.levels[0].base='9',r=>r.observation.bestAsk='100',r=>r.observation.asks.quoteNotional='99',r=>r.observation.asks.activeOrders=1,r=>r.observation.execution.submitted=true,r=>r.observation.sourceFreshnessVerified=true,r=>r.observation.market.targetId='other']){
  const r=book();mutate(r);assert.throws(()=>evaluateLighterSize(r,input(),opts));assert.throws(()=>evaluateLighterSize(reseal(r),input(),opts));
 }
});
test('size receipt binds unchanged source evidence, assumptions and disabled execution',()=>{
 const source=book(),before=JSON.stringify(source),r=createLighterSizeReceipt(source,input(),opts);assert.equal(verifyReceiptDocument(r).valid,true);assert.equal(r.sourceBook.receiptId,source.receiptId);assert.equal(r.review.sourceReceiptId,source.receiptId);assert.deepEqual(r.execution,{enabled:false,signed:false,submitted:false});assert.equal(r.review.profitabilityMeasured,false);assert.equal(JSON.stringify(source),before);r.review.modeledTotalQuote='1';assert.equal(verifyReceiptDocument(r).valid,false);
});
test('size UI starts blank, clears saved results and explains derivative/model limits in four translations',()=>{
 const x={book:book().observation,bookReceipt:book(),size:createLighterSizeState()};assert.equal(x.size.values.baseAmount,'');assert.equal(x.size.values.takerFeeBps,'');assert.ok(!lighterSizeHtml(x).includes('lighter-size-download'));
 x.size.receipt=createLighterSizeReceipt(book(),input(),opts);clearLighterSize(x);assert.equal(x.size.receipt,null);clearLighterSize(x,true);assert.equal(x.size.values.baseAmount,'');
 x.book=book({},'perp').observation;assert.ok(!lighterSizeHtml(x).includes('lighter-size-form'));
 for(const language of ['zh','ja','hi','es'])for(const label of ['Review a hypothetical spot size','EVALUATE SPOT SIZE','DOWNLOAD SIZE MODEL','The sample covers only part of the request. Missing depth is unknown, not zero liquidity.'])assert.notEqual(translateHolderText(label,language),label);
});
