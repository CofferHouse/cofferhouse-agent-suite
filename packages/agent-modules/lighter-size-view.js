import { escapeHtml as h } from '../shared/index.js';
import { createLighterSizeReceipt } from '../evidence/lighter-size-receipt.js';
export const createLighterSizeState=()=>({values:{side:'buy',baseAmount:'',takerFeeBps:'',extraCostsQuote:''},receipt:null,error:false});
export function clearLighterSize(x,clearValues=false){if(clearValues||!x.size)x.size=createLighterSizeState();else{x.size.receipt=null;x.size.error=false;}}
const value=v=>v===null?'—':h(v);
export function lighterSizeResultHtml(s){
  const r=s.receipt?.review;if(!r)return '';
  const rows=[['Requested / covered / uncovered base amount',h(r.requestedBase)+' / '+h(r.coveredBase)+' / '+h(r.uncoveredBase)],['Average price in sampled fills',value(r.averageSamplePrice)],['Impact versus best price (basis points)',value(r.impactVsBestBps)],['Modeled quote notional in covered sample',h(r.sampleNotionalQuote)],['Modeled fee (quote units)',value(r.modeledFeeQuote)],[r.totalMeaning==='MODELED_OUTLAY'?'Modeled total outlay (quote units)':'Modeled net proceeds (quote units)',value(r.modeledTotalQuote)]];
  return '<p>'+(r.coverage==='COVERED_BY_SAMPLE'?'The sample covers the requested base amount. A future fill is not guaranteed.':'The sample covers only part of the request. Missing depth is unknown, not zero liquidity.')+'</p>'+(!r.costAssumptionsComplete?'<p>Enter both cost assumptions to model the full quote amount. Blank costs are unknown, not zero.</p>':'')+'<p data-no-translate>'+h(r.symbol)+' · '+h(r.quoteUnits)+'</p><dl>'+rows.map(([label,v])=>'<div><dt>'+label+'</dt><dd data-no-translate>'+v+'</dd></div>').join('')+'</dl><p><span>Model evaluated at (UTC)</span>: <time data-no-translate>'+h(r.evaluatedAt)+'</time></p><button class="lighter-size-download" type="button">DOWNLOAD SIZE MODEL</button>';
}
export function lighterSizeHtml(x){
  if(!x.book)return '';
  if(x.book.market.marketType!=='spot')return '<p>Size modeling is available for spot only; derivative contract units are not verified.</p>';
  const s=x.size??createLighterSizeState();
  return '<section class="lighter-size-panel"><h4>Review a hypothetical spot size</h4><p>Uses this book sample locally. Book age must be at most 60 seconds at evaluation. Amounts use base and quote units, not assumed USD values.</p><form class="lighter-size-form public-venue-form"><label><span>Hypothetical side</span><select name="side"><option value="buy" '+(s.values.side==='buy'?'selected':'')+'>Buy base</option><option value="sell" '+(s.values.side==='sell'?'selected':'')+'>Sell base</option></select></label>'+[['baseAmount','Base amount to model'],['takerFeeBps','Assumed taker fee (basis points)'],['extraCostsQuote','Other assumed costs (quote units)']].map(([name,label])=>'<label><span>'+label+'</span><input name="'+name+'" type="text" inputmode="decimal" maxlength="49" '+(name==='baseAmount'?'required':'')+' value="'+h(s.values[name])+'"></label>').join('')+'<button type="submit">EVALUATE SPOT SIZE</button></form><p class="lighter-size-status" role="status">'+(s.error?'Check decimal amounts and costs, or refresh a recent two-sided spot book.':'')+'</p><div class="lighter-size-output">'+lighterSizeResultHtml(s)+'</div><p>This is a dated model, not an executable quote. Lot sizes, minimums, balances and settlement rules are not checked. Costs are your assumptions; no profit or fill is promised.</p></section>';
}
export function mountLighterSize(root,x,{now=Date.now,download=()=>{}}={}){
  const panel=root.querySelector('.lighter-size-panel');if(!panel)return;
  x.size??=createLighterSizeState();const s=x.size,form=panel.querySelector('form'),output=panel.querySelector('.lighter-size-output'),status=panel.querySelector('.lighter-size-status');
  const read=()=>{s.values=Object.fromEntries(['side','baseAmount','takerFeeBps','extraCostsQuote'].map(k=>[k,form.elements.namedItem(k).value.trim()]));};
  form.addEventListener('input',()=>{read();s.receipt=null;s.error=false;output.replaceChildren();status.textContent='';});
  form.addEventListener('submit',event=>{event.preventDefault();read();s.receipt=null;s.error=false;try{s.receipt=createLighterSizeReceipt(x.bookReceipt,s.values,{now:now()});}catch{s.error=true;}output.innerHTML=lighterSizeResultHtml(s);status.textContent=s.error?'Check decimal amounts and costs, or refresh a recent two-sided spot book.':'';});
  panel.addEventListener('click',event=>{if(event.target.closest('.lighter-size-download')&&s.receipt)download(s.receipt);});
}
