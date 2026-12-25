import { predictionMarketsHtml, mountPredictionMarkets } from "./prediction-markets-view.js";
import { variationalHtml, mountVariational } from "./variational-view.js";
import { hyperliquidHtml, mountHyperliquid } from "./hyperliquid-view.js";
import { lighterSizeHtml, mountLighterSize, clearLighterSize } from './lighter-size-view.js';
import { escapeHtml as h } from '../shared/index.js';
import { createPublicVenueReceipt } from '../evidence/public-venue-receipt.js';

export function createPublicVenueState(){return{predictions:{mode:'idle',topic:'fed',observation:null},variational:{mode:'idle',observation:null},hyperliquid:{mode:'idle',observation:null},lighter:{marketType:'spot',marketId:'',generation:0,mode:'idle',catalog:null,book:null,catalogReceipt:null,bookReceipt:null},gateway:{pool:'',generation:0,mode:'idle',observation:null,receipt:null}};}
const val=v=>v===null||v===undefined?'—':h(v);
function marketOutput(x){
  return (x.catalog?'<p><span>Active markets in response / displayed sample</span>: <span data-no-translate>'+h(x.catalog.available)+' / '+h(x.catalog.sampled)+'</span></p><button class="venue-catalog-download" type="button">DOWNLOAD MARKET CATALOG</button>':'')+
    (x.book?'<div class="venue-book-output"><p><span>Order-book observation status</span>: <code data-no-translate>'+h(x.book.status)+'</code></p><p data-no-translate>'+h(x.book.market.symbol)+' · '+h(x.book.market.targetId)+'</p><dl>'+[['Best bid / best ask',val(x.book.bestBid)+' / '+val(x.book.bestAsk)],['Midpoint spread (basis points)',val(x.book.spreadBps)],['Sampled bid / ask orders',val(x.book.bids.sampledOrders)+' / '+val(x.book.asks.sampledOrders)],['Sampled bid / ask quote notional',val(x.book.bids.quoteNotional)+' / '+val(x.book.asks.quoteNotional)],['Provider quote units',val(x.book.market.quoteUnits)]].map(([label,value])=>'<div><dt>'+label+'</dt><dd data-no-translate>'+value+'</dd></div>').join('')+'</dl><p><span>Observed at</span>: <time data-no-translate>'+h(x.book.observedAt)+'</time></p><button class="venue-book-download" type="button">DOWNLOAD ORDER-BOOK EVIDENCE</button>'+lighterSizeHtml(x)+'</div>':'');
}
function gatewayOutput(x){
  const o=x.observation;if(!o)return '';
  return '<p data-no-translate>'+h(o.pool)+'</p><dl>'+[['Base mint / quote mint',h(o.baseMint)+' / '+h(o.quoteMint)],['Active bin / sampled bins',h(o.activeBinId)+' / '+h(o.bins.length)],['Active-bin price (quote per base)',h(o.price)],['Whole-pool base / quote balances',h(o.baseTokenAmount)+' / '+h(o.quoteTokenAmount)]].map(([label,value])=>'<div><dt>'+label+'</dt><dd data-no-translate>'+value+'</dd></div>').join('')+'</dl><p><span>Observed at</span>: <time data-no-translate>'+h(o.observedAt)+'</time></p><button type="button" class="venue-gateway-download">DOWNLOAD GATEWAY POOL EVIDENCE</button>';
}
export function publicVenueHtml(state){
  const x=state.lighter,g=state.gateway,busy=['catalog','book'].includes(x.mode);
  return '<div class="public-venue-research"><section class="gateway-panel lighter-research"><h3>Robinhood Chain · Lighter market research</h3><p>Read public market data without connecting an account. Choose spot or perpetual derivatives explicitly.</p><form class="venue-catalog-form public-venue-form"><label><span>Market product type</span><select name="marketType"><option value="spot" '+(x.marketType==='spot'?'selected':'')+'>Spot markets</option><option value="perp" '+(x.marketType==='perp'?'selected':'')+'>Perpetual derivatives</option></select></label><button type="submit" '+(busy?'disabled':'')+'>READ ROBINHOOD MARKETS</button></form>'+
    (x.catalog?.markets.length?'<form class="venue-book-form public-venue-form"><label><span>Exact venue market</span><select name="marketId">'+x.catalog.markets.map(m=>'<option data-no-translate value="'+h(m.marketId)+'" '+(x.marketId===m.marketId?'selected':'')+'>'+h(m.symbol)+' · '+h(m.marketType)+' · '+h(m.marketId)+'</option>').join('')+'</select></label><button type="submit" '+(busy?'disabled':'')+'>READ ORDER-BOOK SAMPLE</button></form>':'')+
    '<p class="venue-market-status" role="status">'+(busy?'Reading public venue data…':x.mode==='error'?'Public market data is unavailable. Previous book evidence was cleared.':x.catalog?.status==='NO_MATCH'?'No active markets matched this product type in the response.':'')+'</p><div class="venue-market-output">'+marketOutput(x)+'</div><p>Books contain at most 25 orders per side. Spread excludes fees, funding, slippage and network costs; it is not a profit estimate. A venue symbol does not verify asset rights or token identity.</p></section>'+
    hyperliquidHtml(state.hyperliquid)+variationalHtml(state.variational)+predictionMarketsHtml(state.predictions)+
    '<section class="gateway-panel gateway-pool-research"><h3>Solana · Gateway pool evidence</h3><p>Query one Meteora pool through the operator-configured Hummingbot read proxy. Only the public pool key is sent.</p><form class="venue-gateway-form public-venue-form"><label><span>Pool public key</span><input name="pool" required minlength="32" maxlength="44" autocomplete="off" spellcheck="false" value="'+h(g.pool)+'"></label><button type="submit" '+(g.mode==='loading'?'disabled':'')+'>READ GATEWAY POOL</button></form><p class="venue-gateway-status" role="status">'+(g.mode==='loading'?'Reading public venue data…':g.mode==='not-configured'?'Gateway read service is not configured. Existing Meteora research remains available.':g.mode==='error'?'Gateway pool evidence is unavailable. Previous evidence was cleared.':'')+'</p><div class="venue-gateway-output">'+gatewayOutput(g)+'</div><p>Active-bin price is not the ratio of pool balances or an executable quote. Pool balances span all ranges; sampled bins do not prove exit liquidity, position returns or token safety.</p></section></div>';
}
export function mountPublicVenue(root,state,{fetcher=globalThis.fetch,download=()=>{}}={}){
  const panel=root.querySelector('.public-venue-research');if(!panel)return;
  const redraw=()=>{const current=root.querySelector('.public-venue-research');if(current){current.outerHTML=publicVenueHtml(state);mountPublicVenue(root,state,{fetcher,download});}};
  const x=state.lighter,g=state.gateway;
  mountLighterSize(panel,x,{download});
  mountHyperliquid(panel,state.hyperliquid,{fetcher,redraw});
  mountVariational(panel,state.variational,{fetcher,redraw});
  mountPredictionMarkets(panel,state.predictions,{fetcher,redraw});
  panel.querySelector('[name="marketType"]').addEventListener('change',event=>{clearLighterSize(x,true);x.marketType=event.target.value;x.generation++;x.catalog=null;x.book=null;x.catalogReceipt=null;x.bookReceipt=null;x.marketId='';x.mode='idle';redraw();});
  panel.querySelector('[name="marketId"]')?.addEventListener('change',event=>{clearLighterSize(x,true);x.marketId=event.target.value;x.generation++;x.book=null;x.bookReceipt=null;x.mode='ready';redraw();});
  async function readMarket(mode){
    if(['catalog','book'].includes(x.mode))return;
    const generation=++x.generation,marketType=x.marketType,marketId=x.marketId;
    clearLighterSize(x,mode==='catalog');x.mode=mode;x.book=null;x.bookReceipt=null;
    if(mode==='catalog'){x.catalog=null;x.catalogReceipt=null;x.marketId='';}redraw();
    try{
      const q=new URLSearchParams({marketType});if(mode==='book')q.set('marketId',marketId);
      const response=await fetcher('/api/scout/lighter-robinhood?'+q,{method:'GET',cache:'no-store',signal:AbortSignal.timeout(15000)}),body=await response.json();
      if(generation!==x.generation)return;
      const o=body.observation;
      if(!response.ok||!body.ok||o?.schema!=='cofferhouse.robinhood.lighter-observation.v1'||o.network!=='Robinhood Chain'||(mode==='catalog'?o.marketType!==marketType||!Array.isArray(o.markets):o.market?.marketType!==marketType||o.market?.marketId!==marketId))throw Error('Invalid observation');
      const receipt=createPublicVenueReceipt(o);
      if(mode==='catalog'){x.catalog=o;x.catalogReceipt=receipt;x.marketId=o.markets[0]?.marketId??'';}else{x.book=o;x.bookReceipt=receipt;}x.mode='ready';
    }catch{if(generation!==x.generation)return;x.mode='error';x.book=null;x.bookReceipt=null;}
    if(generation===x.generation)redraw();
  }
  panel.querySelector('.venue-catalog-form').addEventListener('submit',event=>{event.preventDefault();void readMarket('catalog');});
  panel.querySelector('.venue-book-form')?.addEventListener('submit',event=>{event.preventDefault();void readMarket('book');});
  panel.querySelector('[name="pool"]').addEventListener('input',event=>{g.pool=event.target.value.trim();g.generation++;g.mode='idle';g.observation=null;g.receipt=null;panel.querySelector('.venue-gateway-output').replaceChildren();panel.querySelector('.venue-gateway-status').textContent='';panel.querySelector('.venue-gateway-form button').disabled=false;});
  panel.querySelector('.venue-gateway-form').addEventListener('submit',async event=>{
    event.preventDefault();if(g.mode==='loading')return;
    const generation=++g.generation,pool=g.pool;g.mode='loading';g.observation=null;g.receipt=null;redraw();
    try{
      const response=await fetcher('/api/scout/gateway-meteora?'+new URLSearchParams({pool}),{method:'GET',cache:'no-store',signal:AbortSignal.timeout(15000)}),body=await response.json();
      if(generation!==g.generation)return;
      if(!response.ok||!body.ok)throw Error('Gateway unavailable');
      if(body.status==='NOT_CONFIGURED'){g.mode='not-configured';}
      else if(body.observation?.schema==='cofferhouse.solana.gateway-pool-observation.v1'&&body.observation.pool===pool){g.receipt=createPublicVenueReceipt(body.observation);g.observation=body.observation;g.mode='ready';}
      else throw Error('Mismatched pool');
    }catch{if(generation!==g.generation)return;g.mode='error';g.observation=null;g.receipt=null;}
    if(generation===g.generation)redraw();
  });
  panel.addEventListener('click',event=>{for(const [selector,receipt]of [['.venue-catalog-download',x.catalogReceipt],['.venue-book-download',x.bookReceipt],['.venue-gateway-download',g.receipt]])if(event.target.closest(selector)&&receipt)download(receipt);});
}
