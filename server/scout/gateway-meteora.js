import { fetchGatewayMeteoraPool } from '../../packages/arc-data/hummingbot-meteora.js';
import { isSolanaPublicKey } from '../../packages/arc-data/jupiter-lend.js';
export function createGatewayMeteoraHandler({read=fetchGatewayMeteoraPool}={}) {
  return async(request,response)=>{
    response.setHeader('Cache-Control','no-store');
    if(request.method!=='GET')return response.status(405).json({ok:false,error:'Method not allowed'});
    let pool;
    try{
      const p=new URL(request.url,'https://cofferhouse.invalid').searchParams;pool=p.get('pool');
      if(!isSolanaPublicKey(pool)||[...p.keys()].some(k=>!['endpoint','pool'].includes(k)||p.getAll(k).length!==1))throw Error('Invalid query');
    }catch{return response.status(400).json({ok:false,error:'Invalid Solana pool query'});}
    try{return response.status(200).json({ok:true,...await read(pool)});}
    catch{return response.status(502).json({ok:false,error:'Gateway pool observation unavailable'});}
  };
}
export default createGatewayMeteoraHandler();
