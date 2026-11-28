import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLighterCatalog,normalizeLighterBook,fetchLighterRobinhood,lighterMarketId } from '../packages/arc-data/lighter-robinhood.js';
import { gatewayReadConfig,normalizeGatewayMeteoraPool,fetchGatewayMeteoraPool } from '../packages/arc-data/hummingbot-meteora.js';
import { readBoundedPublicJson } from '../packages/arc-data/public-json.js';
import { createLighterRobinhoodHandler } from '../server/scout/lighter-robinhood.js';
import { createGatewayMeteoraHandler } from '../server/scout/gateway-meteora.js';
import apiHandler from '../api/index.js';
import { createPublicVenueReceipt,verifyReceiptDocument } from '../packages/evidence/index.js';
import { createPublicVenueState,publicVenueHtml } from '../packages/agent-modules/public-venue-view.js';
import { researchCapabilities } from '../server/agent/research-contract.js';
import { translateHolderText } from '../packages/ui/holder-i18n.js';
import { venuePool,venueBase,venueCatalog,venueBook,gatewayPool,marketRow } from './fixtures/public-venues.js';
const at='2026-11-28T12:00:00.000Z';
const market=()=>normalizeLighterCatalog(venueCatalog(),'spot',at).markets[0];
const env={HUMMINGBOT_READ_ORIGIN:'https://gateway.example',HUMMINGBOT_READ_TOKEN:'operator-proxy-token-123456'};
const mock=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
test('catalog separates spot/perpetual products and never derives type or rights from symbols',()=>{
 const p=venueCatalog(),spot=normalizeLighterCatalog(p,'spot',at),perp=normalizeLighterCatalog(p,'perp',at);
 assert.equal(spot.markets[0].marketId,'2058');assert.equal(spot.markets[0].marketType,'spot');assert.equal(perp.markets[0].marketType,'perp');assert.equal(spot.network,'Robinhood Chain');assert.equal(spot.providerAsOf,null);assert.equal(spot.investmentEligibilityVerified,false);
 assert.throws(()=>normalizeLighterCatalog(p,'stocks',at));assert.throws(()=>normalizeLighterCatalog({code:200},'spot',at));
});
test('catalog bounds and orders samples, excludes inactive/frozen/unknown and unsupported products',()=>{
 const p=venueCatalog();p.spot_order_book_details=Array.from({length:30},(_,i)=>marketRow(2000+i,'spot',{daily_quote_token_volume:i}));
 p.spot_order_book_details.push(marketRow(9000,'spot',{status:'inactive'}),marketRow(9001,'spot',{is_frozen:true}),marketRow(9002,'spot',{is_frozen:null}),{market_type:'binary'});
 const r=normalizeLighterCatalog(p,'spot',at);assert.equal(r.sampled,20);assert.equal(r.available,30);assert.equal(r.markets[0].marketId,'2029');assert.equal(r.unsupported,1);
});
test('ambiguous IDs, unsafe numeric IDs and malformed catalog identities are rejected',()=>{
 assert.equal(lighterMarketId('18446744073709551615'),'18446744073709551615');
 for(const v of ['18446744073709551616',9007199254740992,'01','-1','1e3','',null])assert.throws(()=>lighterMarketId(v));
 const p=venueCatalog();p.spot_order_book_details.push(p.spot_order_book_details[0]);assert.throws(()=>normalizeLighterCatalog(p));
 p.spot_order_book_details=[marketRow(2058,'spot',{last_trade_price:null,daily_quote_token_volume:null})];const r=normalizeLighterCatalog(p);assert.equal(r.markets[0].dailyQuoteVolume,null);assert.equal(r.markets[0].lastTradePrice,null);
});
test('book uses exact decimal price/quantity math and strips public account identifiers',()=>{
 const p=venueBook();p.asks[0].owner_account_index=123;const r=normalizeLighterBook(p,market(),at);
 assert.equal(r.spreadBps,'20');assert.equal(r.asks.base,'2.000000000000000001');assert.equal(r.asks.quoteNotional,'200.2000000000000001');assert.equal(r.bestAsk,'100.1');assert.equal(r.completeBookVerified,false);assert.ok(!JSON.stringify(r).includes('owner_account_index'));
});
test('one-sided, empty, locked and crossed books never produce a usable spread',()=>{
 for(const p of [{...venueBook(),asks:[]},{...venueBook(),asks:[],bids:[]}]){const r=normalizeLighterBook(p,market(),at);assert.equal(r.status,'INCOMPLETE_BOOK');assert.equal(r.spreadBps,null);}
 for(const price of ['100.10','100.11']){const p=venueBook();p.bids[0].price=price;const r=normalizeLighterBook(p,market(),at);assert.equal(r.status,'INCONSISTENT_BOOK');assert.equal(r.spreadBps,null);}
});
test('invalid book decimals, duplicate orders, sorting errors and excessive samples fail closed',()=>{
 for(const mutation of [p=>p.asks[0].remaining_base_amount='-1',p=>p.asks[0].price=100,p=>p.bids[0].order_id='1',p=>p.asks.push({...p.asks[0],order_id:'3',price:'99'}),p=>p.asks=Array.from({length:26},()=>p.asks[0])]){const p=venueBook();mutation(p);assert.throws(()=>normalizeLighterBook(p,market(),at));}
});
test('Lighter adapter only calls fixed public GET routes without authentication',async()=>{
 const calls=[];const result=await fetchLighterRobinhood({marketType:'spot',marketId:'2058'},{now:()=>new Date(at),fetcher:async(u,o)=>{calls.push([u,o]);return{ok:true,json:async()=>calls.length===1?venueCatalog():venueBook()};}});
 assert.equal(result.status,'OBSERVED');assert.equal(calls.length,2);
 assert.equal(calls[0][0],'https://api.rh.lighter.xyz/api/v1/orderBookDetails');assert.match(calls[1][0],/market_id=2058&limit=25$/);
 for(const [u,o]of calls){assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.deepEqual(o.headers,{Accept:'application/json'});assert.ok(!u.includes('account'));}
});
test('book requests revalidate active target identity/type before requesting depth',async()=>{
 let calls=0;await assert.rejects(()=>fetchLighterRobinhood({marketType:'perp',marketId:'2058'},{fetcher:async()=>{calls++;return{ok:true,json:async()=>venueCatalog()};}}));assert.equal(calls,1);
 await assert.rejects(()=>fetchLighterRobinhood({marketType:'spot',marketId:'bad'},{fetcher:async()=>{throw Error('should not call');}}));
});
test('Gateway read is explicitly unconfigured and makes no external request without operator setup',async()=>{
 let called=false;const r=await fetchGatewayMeteoraPool(venuePool,{env:{},fetcher:async()=>{called=true;}});assert.deepEqual(r,{status:'NOT_CONFIGURED',configured:false});assert.equal(called,false);
});
test('Gateway validates operator origin and token and uses a single fixed authenticated read',async()=>{
 for(const origin of ['http://gateway.example','https://u:p@gateway.example','https://gateway.example/execute','https://gateway.example?url=x','https://127.0.0.1','https://localhost','https://gateway.example:8080'])assert.throws(()=>gatewayReadConfig({...env,HUMMINGBOT_READ_ORIGIN:origin}));
 assert.throws(()=>gatewayReadConfig({...env,HUMMINGBOT_READ_TOKEN:'bad\noperator-token-123456'}));
 let call;const r=await fetchGatewayMeteoraPool(venuePool,{env,now:()=>new Date(at),fetcher:async(u,o)=>{call=[u,o];return{ok:true,json:async()=>gatewayPool()};}});
 const url=new URL(call[0]);assert.equal(url.pathname,'/trading/clmm/pool-info');assert.equal(url.searchParams.get('connector'),'meteora');assert.equal(url.searchParams.get('network'),'mainnet-beta');assert.equal(url.searchParams.get('poolAddress'),venuePool);assert.equal(url.searchParams.get('binCount'),'10');assert.equal(call[1].method,'GET');assert.equal(call[1].redirect,'error');assert.equal(call[1].headers.Authorization,'Bearer '+env.HUMMINGBOT_READ_TOKEN);assert.ok(!JSON.stringify(r).includes(env.HUMMINGBOT_READ_TOKEN));
});
test('Gateway pool evidence binds exact identity and preserves active price rather than reserve ratio',()=>{
 const r=normalizeGatewayMeteoraPool(gatewayPool(),venuePool,at);assert.equal(r.price,'100.10');assert.equal(r.activeBinId,12);assert.equal(r.baseTokenAmount,'1');assert.equal(r.quoteTokenAmount,'500000');assert.equal(r.sourceFreshnessVerified,false);assert.equal(r.withdrawableLiquidityVerified,false);
 const p=gatewayPool();delete p.bins;assert.equal(normalizeGatewayMeteoraPool(p,venuePool,at).binCoverage,'NOT_PROVIDED');
 for(const change of [{address:venueBase},{baseTokenAddress:'bad'},{quoteTokenAddress:venueBase},{activeBinId:1.2},{price:'NaN'},{feePct:'101'},{bins:[gatewayPool().bins[0],gatewayPool().bins[0]]}])assert.throws(()=>normalizeGatewayMeteoraPool({...gatewayPool(),...change},venuePool,at));
});
test('bounded JSON enforces HTTP, UTF-8 and byte limits including streamed cancellation',async()=>{
 await assert.rejects(()=>readBoundedPublicJson({ok:false}));await assert.rejects(()=>readBoundedPublicJson({ok:true,headers:{get:()=>999}},10));
 await assert.rejects(()=>readBoundedPublicJson(new Response(new Uint8Array([255,255]))));
 let cancelled=false;const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(11));},cancel(){cancelled=true;}});await assert.rejects(()=>readBoundedPublicJson(new Response(stream),10));assert.equal(cancelled,true);
 await assert.rejects(()=>readBoundedPublicJson({ok:true,json:async()=>({value:'x'.repeat(100)})},10));
});
test('public endpoints reject writes, arbitrary URLs, credentials, repeated parameters and invalid targets before provider calls',async()=>{
 let calls=0;const lh=createLighterRobinhoodHandler({read:async()=>{calls++;return{};}}),gh=createGatewayMeteoraHandler({read:async()=>{calls++;return{};}});
 for(const [handler,url]of [[lh,'/api/scout/lighter-robinhood?marketId=01'],[lh,'/api/scout/lighter-robinhood?marketType=spot&marketType=perp'],[lh,'/api/scout/lighter-robinhood?url=https://evil.example'],[gh,'/api/scout/gateway-meteora?pool=bad'],[gh,'/api/scout/gateway-meteora?pool='+venuePool+'&token=secret']])assert.equal((await handler({method:'GET',url},mock())).code,400);
 for(const handler of [lh,gh])assert.equal((await handler({method:'POST',url:'/'},mock())).code,405);assert.equal(calls,0);
});
test('endpoint failures do not expose secrets and router resolves both rewritten public routes',async()=>{
 const handler=createGatewayMeteoraHandler({read:async()=>{throw Error(env.HUMMINGBOT_READ_TOKEN);}});const r=await handler({method:'GET',url:'/api/scout/gateway-meteora?pool='+venuePool},mock());assert.equal(r.code,502);assert.ok(!JSON.stringify(r.body).includes(env.HUMMINGBOT_READ_TOKEN));
 for(const endpoint of ['scout/lighter-robinhood','scout/gateway-meteora']){const res=mock();await apiHandler({method:'POST',url:'/api?endpoint='+endpoint},res);assert.equal(res.code,405);assert.equal(res.headers['Cache-Control'],'no-store');}
});
test('Vercel catch-all path metadata is accepted only for the routed operation',async()=>{
 const lighter=createLighterRobinhoodHandler({read:async target=>({target})});
 const gateway=createGatewayMeteoraHandler({read:async pool=>({status:'NOT_CONFIGURED',configured:false,pool})});
 const one=await lighter({method:'GET',url:'/api?endpoint=scout%2Flighter-robinhood&path=scout%2Flighter-robinhood&marketType=spot&marketId=2058'},mock());
 assert.equal(one.code,200);assert.deepEqual(one.body.observation.target,{marketType:'spot',marketId:'2058'});
 const two=await gateway({method:'GET',url:'/api?endpoint=scout%2Fgateway-meteora&path=scout%2Fgateway-meteora&pool='+venuePool},mock());assert.equal(two.code,200);
 for(const query of ['path=scout%2Fother','path=https%3A%2F%2Fevil.example','path=scout%2Flighter-robinhood&marketType=spot&marketType=perp'])assert.equal((await lighter({method:'GET',url:'/api?endpoint=scout%2Flighter-robinhood&'+query},mock())).code,400);
});
test('venue receipts retain non-execution boundaries and detect changed observations',()=>{
 for(const observation of [normalizeLighterCatalog(venueCatalog(),'spot',at),normalizeLighterBook(venueBook(),market(),at),normalizeGatewayMeteoraPool(gatewayPool(),venuePool,at)]){
  const r=createPublicVenueReceipt(observation);assert.equal(verifyReceiptDocument(r).valid,true);assert.deepEqual(r.execution,{enabled:false,signed:false,submitted:false});r.observation.source='changed';assert.equal(verifyReceiptDocument(r).valid,false);
 }
 assert.throws(()=>createPublicVenueReceipt({schema:'unknown'}));
});
test('capabilities distinguish public-ready Lighter from Gateway setup and contain no credentials',()=>{
 const c=researchCapabilities();assert.equal(c.capabilities.find(x=>x.id==='readRobinhoodLighterMarkets').readiness,'READY_TO_QUERY');assert.equal(c.capabilities.find(x=>x.id==='readGatewayMeteoraPool').readiness,'SETUP_REQUIRED');assert.equal(researchCapabilities({gatewayConfigured:true}).capabilities.find(x=>x.id==='readGatewayMeteoraPool').readiness,'READY_TO_QUERY');
});
test('venue UI starts without fabricated balances, escapes symbols and translates user controls',()=>{
 const state=createPublicVenueState();let html=publicVenueHtml(state);assert.ok(!html.includes('venue-book-download'));assert.ok(!html.includes('venue-gateway-download'));
 const p=venueCatalog();p.spot_order_book_details[0].symbol='<img src=x>';state.lighter.catalog=normalizeLighterCatalog(p,'spot',at);html=publicVenueHtml(state);assert.match(html,/&lt;img/);assert.ok(!html.includes('<img'));
 for(const language of ['zh','ja','hi','es'])for(const label of ['Robinhood Chain · Lighter market research','READ ROBINHOOD MARKETS','READ ORDER-BOOK SAMPLE','Solana · Gateway pool evidence','Gateway read service is not configured. Existing Meteora research remains available.'])assert.notEqual(translateHolderText(label,language),label);
});
