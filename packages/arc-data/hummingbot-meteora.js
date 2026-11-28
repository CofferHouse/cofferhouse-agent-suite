import { isSolanaPublicKey } from './jupiter-lend.js';
import { readBoundedPublicJson } from './public-json.js';

export function gatewayReadConfig(env={}) {
  if(!env.HUMMINGBOT_READ_ORIGIN||!env.HUMMINGBOT_READ_TOKEN)return null;
  const u=new URL(env.HUMMINGBOT_READ_ORIGIN);
  if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.port&&u.port!=='443'||!/^[a-z0-9.-]+$/i.test(u.hostname)||u.hostname==='localhost'||u.hostname.endsWith('.localhost')||/^[\d.]+$/.test(u.hostname)||/\r|\n/.test(env.HUMMINGBOT_READ_TOKEN)||env.HUMMINGBOT_READ_TOKEN.length<16||env.HUMMINGBOT_READ_TOKEN.length>1024)throw Error('Invalid operator read proxy configuration');
  return {origin:u.origin,token:env.HUMMINGBOT_READ_TOKEN};
}
const number = (v,positive=false) => {
  if(typeof v==='number'){if(!Number.isFinite(v)||v<0||v>Number.MAX_SAFE_INTEGER||positive&&v===0)throw Error('Invalid provider number');return String(v);}
  if(typeof v!=='string'||!/^(0|[1-9]\d{0,29})(\.\d{1,18})?$/.test(v)||positive&&Number(v)===0)throw Error('Invalid provider decimal');return v;
};
const bin = v => Number.isSafeInteger(v)&&Math.abs(v)<=10000000;
export function normalizeGatewayMeteoraPool(payload,pool,observedAt=new Date().toISOString()) {
  if(!isSolanaPublicKey(pool)||payload?.address!==pool||!isSolanaPublicKey(payload.baseTokenAddress)||!isSolanaPublicKey(payload.quoteTokenAddress)||payload.baseTokenAddress===payload.quoteTokenAddress||!bin(payload.activeBinId)||!Number.isFinite(Date.parse(observedAt)))throw Error('Gateway pool identity mismatch');
  const price=number(payload.price,true),feePct=number(payload.feePct),baseTokenAmount=number(payload.baseTokenAmount),quoteTokenAmount=number(payload.quoteTokenAmount);
  if(Number(feePct)>100)throw Error('Invalid fee');
  if(payload.bins!==undefined&&(!Array.isArray(payload.bins)||payload.bins.length>401))throw Error('Invalid bin sample');
  const seen=new Set(), bins=(payload.bins??[]).map(b=>{if(!bin(b?.binId)||seen.has(b.binId))throw Error('Invalid bin identity');seen.add(b.binId);return{binId:b.binId,price:number(b.price,true),baseTokenAmount:number(b.baseTokenAmount),quoteTokenAmount:number(b.quoteTokenAmount)};});
  return {schema:'cofferhouse.solana.gateway-pool-observation.v1',status:'OBSERVED',mode:'GATEWAY_POOL_READ_ONLY',source:'Operator Hummingbot Gateway read proxy',network:'Solana mainnet-beta',connector:'meteora',observedAt,providerAsOf:null,sourceFreshnessVerified:false,pool,baseMint:payload.baseTokenAddress,quoteMint:payload.quoteTokenAddress,activeBinId:payload.activeBinId,price,feePct,baseTokenAmount,quoteTokenAmount,bins,binCoverage:payload.bins===undefined?'NOT_PROVIDED':'BOUNDED_SAMPLE',withdrawableLiquidityVerified:false,execution:{enabled:false,signed:false,submitted:false},notice:'Gateway provider report for the requested pool. Price is quote token per base token at the active bin, not the ratio of vault balances or an executable swap quote. Balances span all ranges; sampled bins do not establish full liquidity, withdrawal availability, position returns or token safety. Source data age and onchain ownership are not independently verified.'};
}
export async function fetchGatewayMeteoraPool(pool,{env=process.env,fetcher=globalThis.fetch,timeoutMs=10000,now=()=>new Date()}={}) {
  if(!isSolanaPublicKey(pool))throw Error('Invalid pool key');
  const config=gatewayReadConfig(env);if(!config)return {status:'NOT_CONFIGURED',configured:false};
  const url=config.origin+'/trading/clmm/pool-info?'+new URLSearchParams({connector:'meteora',network:'mainnet-beta',poolAddress:pool,binCount:'10'});
  const response=await fetcher(url,{method:'GET',redirect:'error',headers:{Accept:'application/json',Authorization:'Bearer '+config.token},signal:AbortSignal.timeout(timeoutMs)});
  return {status:'OBSERVED',configured:true,observation:normalizeGatewayMeteoraPool(await readBoundedPublicJson(response),pool,now().toISOString())};
}
