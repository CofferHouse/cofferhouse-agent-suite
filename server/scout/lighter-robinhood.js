import { fetchLighterRobinhood,lighterMarketType,lighterMarketId } from '../../packages/arc-data/lighter-robinhood.js';
export function createLighterRobinhoodHandler({read=fetchLighterRobinhood}={}) {
  return async(request,response)=>{
    response.setHeader('Cache-Control','no-store');
    if(request.method!=='GET')return response.status(405).json({ok:false,error:'Method not allowed'});
    let target;
    try {
      const p=new URL(request.url,'https://cofferhouse.invalid').searchParams;
      if([...p.keys()].some(k=>!['endpoint','marketType','marketId'].includes(k)||p.getAll(k).length!==1))throw Error('Invalid query');
      target={marketType:lighterMarketType(p.get('marketType')??'spot')};
      if(p.has('marketId'))target.marketId=lighterMarketId(p.get('marketId'));
    }catch{return response.status(400).json({ok:false,error:'Invalid public market query'});}
    try{return response.status(200).json({ok:true,observation:await read(target)});}
    catch{return response.status(502).json({ok:false,error:'Robinhood market data unavailable'});}
  };
}
export default createLighterRobinhoodHandler();
