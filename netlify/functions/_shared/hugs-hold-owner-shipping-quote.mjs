import {randomUUID} from 'node:crypto';
import {comfortAddress,comfortLiveOrigin,comfortSite} from './hugs-hold-owner-checkout.mjs';

const seenEmail=x=>typeof x==='string'&&x.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(x);
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
async function readQuoteInput(req){
 if(!req.body||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))throw Error();
 const reader=req.body.getReader(),parts=[];let size=0;
 try{for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;if(size>2400){await reader.cancel();throw Error();}
  parts.push(value);
 }}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

// Only a carrier estimate; no Stripe credentials, order repository or write effect.
export function makeComfortOwnerShippingQuote({config,identify,quote,now=Date.now}){
 return async(req,ctx)=>{
  const {enable,owner,maxShipping}=config??{};
  if(enable!==true||ctx?.site?.id!==comfortSite||ctx?.deploy?.context!=='production'||
   new URL(req.url).origin!==comfortLiveOrigin||!seenEmail(owner)||!Number.isSafeInteger(maxShipping)||maxShipping<1||maxShipping>100000)
    return reply(404,{error:'unavailable'});
  if(req.method!=='POST'||req.headers.get('origin')!==comfortLiveOrigin)return reply(403,{error:'unavailable'});
  const buyer=await identify(req);
  if(!seenEmail(buyer)||buyer.toLowerCase()!==owner.toLowerCase())return reply(403,{error:'unavailable'});
  let p=null;
  try{p=await readQuoteInput(req);}catch{return reply(400,{error:'invalid_request'});}
  if(!p||Object.keys(p).length!==2||p.requestShippingEstimate!==true||
     !p.shipping||Object.keys(p.shipping).some(k=>!['address1','address2','city','state_code','zip','country_code'].includes(k)))
   return reply(400,{error:'invalid_destination'});
  const destination=comfortAddress({...p.shipping,name:'HUGSLinks shipping estimate'});
  if(!destination)return reply(400,{error:'invalid_destination'});
  try{
   const q=await quote({recipient:destination,orderId:randomUUID()});
   if(q?.currency!=='USD'||!Number.isSafeInteger(q.shipping)||q.shipping<1||q.shipping>maxShipping)
    return reply(409,{error:'shipping_needs_review'});
   return reply(200,{merchandiseCents:3999,shippingCents:q.shipping,
    beforeTaxCents:3999+q.shipping,taxCents:null,currency:'USD',estimatedUntil:new Date(now()+1800000).toISOString(),
    checkoutCreated:false,paid:false,orderCreated:false});
  }catch{return reply(502,{error:'shipping_estimate_unavailable'});}
 };
}
