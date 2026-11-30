import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import router from '../api/index.js';
import { createLighterSizeHandler, LIGHTER_SIZE_BODY_LIMIT } from '../server/strategy/lighter-size.js';
import { normalizeLighterCatalog, normalizeLighterBook } from '../packages/arc-data/lighter-robinhood.js';
import { createPublicVenueReceipt, createLighterSizeReceipt, verifyReceiptDocument, sealDocument } from '../packages/evidence/index.js';
import { venueCatalog, venueBook } from './fixtures/public-venues.js';
import { researchCapabilities, researchOpenApi } from '../server/agent/research-contract.js';

const now = Date.parse('2026-11-30T12:00:00Z');
const res = () => ({ headers: {}, setHeader(k,v) { this.headers[k]=v; }, status(code) { this.code=code; return this; }, json(body) { this.body=body; return this; } });
function payload(at=now, type='spot') {
  const date=new Date(at).toISOString(),market=normalizeLighterCatalog(venueCatalog(),type,date).markets[0];
  return { sourceBook:createPublicVenueReceipt(normalizeLighterBook(venueBook(),market,date)), assumptions:{side:'buy',baseAmount:'2',takerFeeBps:'10',extraCostsQuote:'1'} };
}
const handler=createLighterSizeHandler({now:()=>now});
const call=(body,extra={})=>handler({method:'POST',url:'/api/strategy/lighter-size',body,...extra},res());

test('size API produces the exact local source-bound receipt with no network or execution',async()=>{
  const oldFetch=globalThis.fetch;let calls=0;globalThis.fetch=()=>{calls++;throw Error('No network allowed');};
  try {
    for(const side of ['buy','sell']) {
      const input=payload();input.assumptions.side=side;
      const result=await call(input);assert.equal(result.code,200);assert.equal(result.headers['Cache-Control'],'no-store');
      assert.deepEqual(result.body.receipt,createLighterSizeReceipt(input.sourceBook,input.assumptions,{now}));
      assert.equal(verifyReceiptDocument(result.body.receipt).valid,true);assert.equal(result.body.receipt.review.profitabilityMeasured,false);
      assert.deepEqual(result.body.receipt.execution,{enabled:false,signed:false,submitted:false});
    }
    assert.equal(calls,0);
  } finally { globalThis.fetch=oldFetch; }
});
test('HTTP cost unknowns, explicit zeros and partial sampled depth preserve local semantics',async()=>{
  for(const changes of [{takerFeeBps:''},{extraCostsQuote:''},{baseAmount:'4'}]) {
    const p=payload();Object.assign(p.assumptions,changes);const r=await call(p);
    assert.equal(r.code,200);assert.equal(r.body.receipt.review.modeledTotalQuote,null);
  }
  const p=payload();Object.assign(p.assumptions,{takerFeeBps:'0',extraCostsQuote:'0'});
  assert.equal((await call(p)).body.receipt.review.modeledTotalQuote,'200.2');
});
test('body reader supports parsed, string, byte and streamed JSON with bounded UTF-8',async()=>{
  const p=payload(),raw=JSON.stringify(p);
  for(const b of [p,raw,Buffer.from(raw),new Uint8Array(Buffer.from(raw))])assert.equal((await call(b,{headers:{'content-type':'application/json; charset=utf-8'}})).code,200);
  const stream=Readable.from([Buffer.from(raw.slice(0,100)),Buffer.from(raw.slice(100))]);Object.assign(stream,{method:'POST',url:'/api/strategy/lighter-size'});
  assert.equal((await handler(stream,res())).code,200);
  for(const b of ['{',Buffer.from([0xff]),' '.repeat(LIGHTER_SIZE_BODY_LIMIT+1),{...p,padding:'é'.repeat(60000)}])assert.equal((await call(b)).code,400);
  assert.equal((await call(p,{headers:{'content-type':'text/plain'}})).code,400);
  const oversized=Readable.from([Buffer.alloc(50001),Buffer.alloc(50001)]);Object.assign(oversized,{method:'POST',url:'/api/strategy/lighter-size'});
  assert.equal((await handler(oversized,res())).code,400);
});
test('strict request keys, types, quantities and caller clock overrides fail closed',async()=>{
  for(const change of [p=>({...p,now}),p=>({...p,url:'https://example.org'}),p=>({...p,assumptions:{...p.assumptions,privateKey:'never-forward'}}),p=>({...p,assumptions:{...p.assumptions,baseAmount:2}}),p=>({...p,assumptions:{...p.assumptions,baseAmount:'0'}}),p=>({...p,assumptions:{...p.assumptions,takerFeeBps:'10001'}}),p=>({...p,assumptions:{side:'buy',baseAmount:'2'}}),()=>null,()=>[]])assert.equal((await call(change(payload()))).code,400);
});
test('untrusted tree shapes, cycles, forbidden prototype keys and deep evidence reject before hashing',async()=>{
  const cycle=payload();cycle.sourceBook.bad=cycle;
  let deep={};for(let i=0;i<20;i++)deep={next:deep};const p=payload();p.sourceBook.extra=deep;
  const proto=JSON.parse(JSON.stringify(payload()).replace('"sourceBook":{','"sourceBook":{"__proto__":{},'));
  const custom=payload();custom.sourceBook=new Date();
  const getter=payload();Object.defineProperty(getter.sourceBook,'bad',{enumerable:true,get(){throw Error('Should never run getter');}});
  for(const input of [cycle,p,proto,custom,getter])assert.equal((await call(input)).code,400);
});
test('server clock rejects stale/future evidence; tampering, incomplete books and perpetuals reject',async()=>{
  for(const p of [payload(now-60001),payload(now+1),payload(now,'perp')])assert.equal((await call(p)).code,400);
  assert.equal((await call(payload(now-60000))).code,200);
  const altered=payload();altered.sourceBook.observation.asks.levels[0].price='1';assert.equal((await call(altered)).code,400);
  const inconsistent=payload();inconsistent.sourceBook.observation.bestAsk='1';const {receiptId,integrity,...body}=inconsistent.sourceBook;inconsistent.sourceBook=sealDocument(body,'test');assert.equal((await call(inconsistent)).code,400);
});
test('pretty and rewritten routing accept only matching metadata; other methods never evaluate',async()=>{
  for(const url of ['/api/strategy/lighter-size','/api?endpoint=strategy/lighter-size&path=strategy/lighter-size'])assert.equal((await call(payload(),{url})).code,200);
  for(const url of ['/api/strategy/lighter-size?now=1','/api?endpoint=strategy/lighter-size&path=scout/other'])assert.equal((await call(payload(),{url})).code,400);
  for(const method of ['GET','PUT','DELETE','PATCH']){const r=await call(null,{method});assert.equal(r.code,405);assert.equal(r.headers.Allow,'POST');}
  const p=payload(Date.now());const r=await router({method:'POST',url:'/api?endpoint=strategy/lighter-size&path=strategy/lighter-size',query:{endpoint:'strategy/lighter-size'},body:p},res());assert.equal(r.code,200);
});
test('agent discovery advertises the bounded stateless model and source privacy',()=>{
  const cap=researchCapabilities().capabilities.find(x=>x.id==='evaluateLighterSpotSize');assert.equal(cap.method,'POST');assert.match(cap.inputPrivacy,/no provider calls or persistence/);assert.match(cap.inputPrivacy,/do not authenticate/);
  assert.equal(researchOpenApi.info.version,'1.6.0');assert.equal(researchOpenApi.components.schemas.LighterSizeAssumptions.additionalProperties,false);
});
