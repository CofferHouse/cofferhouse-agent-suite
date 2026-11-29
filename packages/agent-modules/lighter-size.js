import { verifySealedDocument } from '../evidence/integrity.js';
import { normalizeLighterBook } from '../arc-data/lighter-robinhood.js';

const S=10n**18n;
const units=value=>{if(typeof value!=='string'||!/^(0|[1-9]\d{0,29})(\.\d{1,18})?$/.test(value))throw Error('Use a nonnegative decimal string.');const [a,b='']=value.split('.');return BigInt(a)*S+BigInt(b.padEnd(18,'0'));};
const ceil=(a,b)=>(a+b-1n)/b;
const display=n=>{const negative=n<0n;if(negative)n=-n;const f=String(n%S).padStart(18,'0').replace(/0+$/,'');return(negative?'-':'')+String(n/S)+(f?'.'+f:'');};
const disabled=e=>['enabled','signed','submitted'].every(k=>e?.[k]===false);

export function captureLighterSizeBook(receipt,{now=Date.now()}={}){
  const o=receipt?.observation,at=Date.parse(o?.observedAt);
  if(!Number.isFinite(now)||receipt?.schema!=='cofferhouse.robinhood.lighter-receipt.v1'||JSON.stringify(receipt).length>80000||!verifySealedDocument(receipt).valid||receipt.generatedAt!==o?.observedAt||!disabled(receipt.execution)||!disabled(o?.execution)||o?.schema!=='cofferhouse.robinhood.lighter-observation.v1'||o.mode!=='PUBLIC_BOOK_SAMPLE'||o.status!=='OBSERVED'||o.network!=='Robinhood Chain'||o.venue!=='LIGHTER_ROBINHOOD'||o.market?.marketType!=='spot'||typeof o.market.quoteUnits!=='string'||!o.market.quoteUnits.length||o.sourceFreshnessVerified!==false||o.investmentEligibilityVerified!==false||o.completeBookVerified!==false||!Number.isFinite(at)||at>now||now-at>60000)throw Error('A recent, consistent, two-sided spot book is required.');
  const rows=(side,offset)=>{
    const x=o[side];if(!Array.isArray(x?.levels)||!x.levels.length||x.levels.length>25||!Number.isInteger(x.sampledOrders)||x.sampledOrders>25||!Number.isInteger(x.activeOrders)||x.levels.length>x.activeOrders||x.activeOrders>x.sampledOrders)throw Error('Book levels are missing.');
    return x.levels.map((l,i)=>({order_id:String(offset+i),price:l.price,remaining_base_amount:l.base}));
  };
  const checked=normalizeLighterBook({code:200,bids:rows('bids',1),asks:rows('asks',101)},o.market,o.observedAt);
  for(const key of ['bestBid','bestAsk','spreadBps','status'])if(o[key]!==checked[key])throw Error('Inconsistent book summary.');
  for(const side of ['bids','asks'])for(const key of ['base','quoteNotional'])if(o[side][key]!==checked[side][key])throw Error('Inconsistent depth totals.');
  return structuredClone(o);
}

export function evaluateLighterSize(receipt,input,{now=Date.now()}={}){
  const o=captureLighterSizeBook(receipt,{now});
  if(!['buy','sell'].includes(input?.side))throw Error('Choose a side.');
  const requested=units(input.baseAmount);if(requested<=0n||requested>1000000000000n*S)throw Error('Enter a positive bounded base quantity.');
  const fee=input.takerFeeBps===''?null:units(input.takerFeeBps),extra=input.extraCostsQuote===''?null:units(input.extraCostsQuote);
  if(fee!==null&&fee>10000n*S||extra!==null&&extra>1000000000000000000n*S)throw Error('Invalid modeled costs.');
  const levels=o[input.side==='buy'?'asks':'bids'].levels;
  let remaining=requested,filled=0n,product=0n,used=0;
  for(const l of levels){const available=units(l.base),take=available<remaining?available:remaining;if(take>0n){filled+=take;product+=take*units(l.price);remaining-=take;used++;}if(remaining===0n)break;}
  const buy=input.side==='buy',full=remaining===0n,average=filled?(buy?ceil(product,filled):product/filled):null;
  const notional=buy?ceil(product,S):product/S,best=units(buy?o.bestAsk:o.bestBid);
  const impact=average===null?null:ceil((buy?average-best:best-average)*10000n*S,best);
  const known=fee!==null&&extra!==null,modeledFee=full&&known?ceil(notional*fee,10000n*S):null;
  const total=modeledFee===null?null:buy?notional+modeledFee+extra:notional-modeledFee-extra;
  return {schema:'cofferhouse.robinhood.lighter-size-review.v1',mode:'LOCAL_SPOT_SIZE_MODEL',evaluatedAt:new Date(now).toISOString(),sourceReceiptId:receipt.receiptId,sourceObservedAt:o.observedAt,targetId:o.market.targetId,symbol:o.market.symbol,quoteUnits:o.market.quoteUnits,assumptions:{side:input.side,baseAmount:input.baseAmount,takerFeeBps:input.takerFeeBps,extraCostsQuote:input.extraCostsQuote},coverage:full?'COVERED_BY_SAMPLE':'PARTIAL_SAMPLE',requestedBase:display(requested),coveredBase:display(filled),uncoveredBase:display(remaining),levelsUsed:used,sampleNotionalQuote:display(notional),averageSamplePrice:average===null?null:display(average),impactVsBestBps:impact===null?null:display(impact),costAssumptionsComplete:known,modeledFeeQuote:modeledFee===null?null:display(modeledFee),modeledTotalQuote:total===null?null:display(total),totalMeaning:buy?'MODELED_OUTLAY':'MODELED_PROCEEDS',sourceFreshnessVerified:false,fillGuaranteed:false,profitabilityMeasured:false,execution:{enabled:false,signed:false,submitted:false},rounding:'18 decimal places: buy notionals/averages and all costs round up; sell notionals/averages round down.',notice:'Hypothetical walk of a dated, bounded spot book sample, not an executable quote or investment approval. Coverage does not prove full market depth or a future fill. Missing depth is unknown. Costs are caller assumptions, not venue-verified fees. Lot sizes, minimums, balances, queue changes, token rights and settlement rules are not checked. No trading decision or order is sent.'};
}
