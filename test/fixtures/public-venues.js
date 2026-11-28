export const venuePool='5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6';
export const venueBase='So11111111111111111111111111111111111111112';
export const venueQuote='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const marketRow=(id=2058,type='spot',changes={})=>({market_id:id,market_type:type,symbol:type==='spot'?'TEST/USDG':'TEST',status:'active',is_frozen:false,daily_quote_token_volume:1000,last_trade_price:100,...changes});
export const venueCatalog=()=>({code:200,order_book_details:[marketRow(6,'perp')],spot_order_book_details:[marketRow()]});
export const venueBook=()=>({code:200,asks:[{order_id:'1',price:'100.10',remaining_base_amount:'2.000000000000000001'}],bids:[{order_id:'2',price:'99.90',remaining_base_amount:'3'}],total_asks:1,total_bids:1});
export const gatewayPool=()=>({address:venuePool,baseTokenAddress:venueBase,quoteTokenAddress:venueQuote,price:'100.10',feePct:'0.3',baseTokenAmount:'1',quoteTokenAmount:'500000',activeBinId:12,bins:[{binId:12,price:'100.10',baseTokenAmount:'0.1',quoteTokenAmount:'10'}]});
