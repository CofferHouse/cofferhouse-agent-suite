import { readBoundedPublicJson } from './public-json.js';

export const LIGHTER_ROBINHOOD_ORIGIN = 'https://api.rh.lighter.xyz';
export const LIGHTER_CATALOG_LIMIT = 20, LIGHTER_BOOK_LIMIT = 25;
const SCALE = 10n ** 18n;
const decimal = value => typeof value === 'string' && /^(0|[1-9]\d{0,29})(\.\d{1,18})?$/.test(value);
const units = value => { if (!decimal(value)) throw Error('Invalid book decimal'); const [a,b=''] = value.split('.'); return BigInt(a)*SCALE+BigInt(b.padEnd(18,'0')); };
const formatted = n => { const f=String(n%SCALE).padStart(18,'0').replace(/0+$/,'');return String(n/SCALE)+(f?'.'+f:''); };
const metric = value => (typeof value === 'number' || decimal(value)) && Number.isFinite(Number(value)) && Number(value)>=0 && Number(value)<=Number.MAX_SAFE_INTEGER ? Number(value) : null;
export function lighterMarketId(value) {
  if (typeof value === 'number') { if (!Number.isSafeInteger(value) || value < 0) throw Error('Unsafe market ID'); value=String(value); }
  if (typeof value!=='string' || !/^(0|[1-9]\d{0,19})$/.test(value) || BigInt(value)>18446744073709551615n) throw Error('Invalid market ID');
  return value;
}
export function lighterMarketType(value='spot') { if(!['spot','perp'].includes(value))throw Error('Unsupported market type');return value; }
function marketRows(payload) {
  if(payload?.code!==200 || !Array.isArray(payload.order_book_details) || !Array.isArray(payload.spot_order_book_details) || payload.order_book_details.length+payload.spot_order_book_details.length>2000)throw Error('Invalid market catalog');
  const seen=new Set(), markets=[];let unsupported=0;
  for(const row of [...payload.order_book_details,...payload.spot_order_book_details]) {
    if(!['spot','perp'].includes(row?.market_type)){unsupported++;continue;}
    const marketId=lighterMarketId(row.market_id);
    if(seen.has(marketId)||typeof row.symbol!=='string'||!row.symbol.length||row.symbol.length>64||/[\u0000-\u001f]/.test(row.symbol)||typeof row.status!=='string')throw Error('Ambiguous market identity');
    seen.add(marketId);
    markets.push({targetId:'robinhood:lighter:'+row.market_type+':'+marketId,marketId,marketType:row.market_type,symbol:row.symbol,status:row.status,frozen:typeof row.is_frozen==='boolean'?row.is_frozen:null,lastTradePrice:metric(row.last_trade_price),dailyQuoteVolume:metric(row.daily_quote_token_volume),quoteUnits:row.market_type==='perp'?'USDG':row.symbol.includes('/')?row.symbol.split('/').at(-1):null});
  }
  return {markets,unsupported};
}
const base = observedAt => ({schema:'cofferhouse.robinhood.lighter-observation.v1',source:'Lighter Robinhood public API',network:'Robinhood Chain',venue:'LIGHTER_ROBINHOOD',observedAt,providerAsOf:null,sourceFreshnessVerified:false,investmentEligibilityVerified:false,execution:{enabled:false,signed:false,submitted:false}});
export function normalizeLighterCatalog(payload, marketType='spot', observedAt=new Date().toISOString()) {
  lighterMarketType(marketType);if(!Number.isFinite(Date.parse(observedAt)))throw Error('Invalid observation time');
  const {markets,unsupported}=marketRows(payload), active=markets.filter(m=>m.marketType===marketType&&m.status==='active'&&m.frozen===false);
  const selected=active.sort((a,b)=>(b.dailyQuoteVolume??-1)-(a.dailyQuoteVolume??-1)||a.targetId.localeCompare(b.targetId)).slice(0,LIGHTER_CATALOG_LIMIT);
  return {...base(observedAt),mode:'PUBLIC_MARKET_CATALOG',status:selected.length?'FOUND':'NO_MATCH',marketType,returned:markets.length,unsupported,available:active.length,sampled:selected.length,markets:selected,notice:'Up to 20 active markets ordered by provider-reported 24h quote volume from this response. No exhaustive network scan, return forecast or instrument-rights verification. Perpetuals are derivatives; venue symbols do not establish token identity or share ownership.'};
}
export function normalizeLighterBook(payload, market, observedAt=new Date().toISOString()) {
  if(payload?.code!==200||!Array.isArray(payload.asks)||!Array.isArray(payload.bids)||payload.asks.length>LIGHTER_BOOK_LIMIT||payload.bids.length>LIGHTER_BOOK_LIMIT||!Number.isFinite(Date.parse(observedAt)))throw Error('Invalid order-book response');
  if(!market||market.status!=='active'||market.frozen!==false||!['spot','perp'].includes(market.marketType)||market.marketId!==lighterMarketId(market.marketId)||market.targetId!=='robinhood:lighter:'+market.marketType+':'+market.marketId)throw Error('Invalid market binding');
  const seen=new Set();
  function side(rows, descending) {
    let previous=null, totalBase=0n,totalQuote=0n,best=null,activeOrders=0;const levels=[];
    for(const row of rows){
      if(typeof row?.order_id!=='string'||!/^\d{1,40}$/.test(row.order_id)||seen.has(row.order_id))throw Error('Duplicate or invalid order');seen.add(row.order_id);
      const price=units(row.price),size=units(row.remaining_base_amount);
      if(price<=0n||previous!==null&&(descending?price>previous:price<previous))throw Error('Inconsistent book order');previous=price;
      if(size===0n)continue;
      const last=levels.at(-1);if(last&&last.price===formatted(price))last.base=formatted(units(last.base)+size);else levels.push({price:formatted(price),base:formatted(size)});
      best??=price;totalBase+=size;totalQuote+=price*size;activeOrders++;
    }
    return {best,levels,activeOrders,sampledOrders:rows.length,base:formatted(totalBase),quoteNotional:formatted(totalQuote/SCALE)};
  }
  const asks=side(payload.asks,false),bids=side(payload.bids,true),both=asks.best!==null&&bids.best!==null,crossed=both&&bids.best>=asks.best;
  const spread=both&&!crossed?formatted((asks.best-bids.best)*20000n*SCALE/(asks.best+bids.best)):null;
  const summary=s=>({levels:s.levels,sampledOrders:s.sampledOrders,activeOrders:s.activeOrders,base:s.base,quoteNotional:s.quoteNotional});
  return {...base(observedAt),mode:'PUBLIC_BOOK_SAMPLE',status:crossed?'INCONSISTENT_BOOK':both?'OBSERVED':'INCOMPLETE_BOOK',market:{...market},bestBid:bids.best===null?null:formatted(bids.best),bestAsk:asks.best===null?null:formatted(asks.best),spreadBps:spread,bids:summary(bids),asks:summary(asks),sampleLimitPerSide:LIGHTER_BOOK_LIMIT,completeBookVerified:false,notice:'At most 25 orders per side, not full market liquidity. Spread uses the midpoint and excludes fees, funding, slippage, gas and data costs. Quotes can change before any trade. Snapshot completeness, provider freshness, asset rights and execution outcomes remain unverified. No order is created.'};
}
export async function fetchLighterRobinhood({marketType='spot',marketId}={}, {fetcher=globalThis.fetch,timeoutMs=10000,now=()=>new Date()}={}) {
  lighterMarketType(marketType);if(marketId!==undefined)marketId=lighterMarketId(marketId);
  const signal=AbortSignal.timeout(timeoutMs), options={method:'GET',redirect:'error',headers:{Accept:'application/json'},signal};
  const payload=await readBoundedPublicJson(await fetcher(LIGHTER_ROBINHOOD_ORIGIN+'/api/v1/orderBookDetails',options),1048576);
  if(marketId===undefined)return normalizeLighterCatalog(payload,marketType,now().toISOString());
  const market=marketRows(payload).markets.find(m=>m.marketId===marketId&&m.marketType===marketType);
  if(!market||market.status!=='active'||market.frozen!==false)throw Error('Requested active market not present');
  const book=await readBoundedPublicJson(await fetcher(LIGHTER_ROBINHOOD_ORIGIN+'/api/v1/orderBookOrders?'+new URLSearchParams({market_id:marketId,limit:String(LIGHTER_BOOK_LIMIT)}),options));
  return normalizeLighterBook(book,market,now().toISOString());
}
