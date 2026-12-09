import {createHash,timingSafeEqual} from 'node:crypto';

const expires=1796854333898;
const proofHash=Buffer.from('c79f51869035d087aa532658810c1ccddf60b50ec4c2cafa952f32695d33232c','hex');
const site='87e6d732-ba69-413e-a912-35550c6e5106';
const origins=new Set(['https://hugslinks.com','https://hugslinks-web-build.netlify.app']);
const price='price_1UkrzeAgUYqcdQzuxESBB0oz';
const product='prod_hugslinks_comfort_hug';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'}});

export function makeStripeReadiness({env=process.env,clock=Date.now,request=fetch,proof=proofHash}={}){
 return async(req,ctx)=>{
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization')??'')?.[1];
  if(clock()>=expires||req.method!=='POST'||req.body!==null||!token||
    ctx?.site?.id!==site||ctx?.deploy?.context!=='production'||!origins.has(new URL(req.url).origin)||
    !timingSafeEqual(createHash('sha256').update(token).digest(),proof))return reply(404,{error:'unavailable'});
  if(env.HUGS_HOLD_COMFORT_STRIPE_PRICE_ID!==price)return reply(409,{error:'configured_price_mismatch'});
  const key=env.HUGS_HOLD_STRIPE_LIVE_KEY;
  if(!/^rk_live_[a-zA-Z0-9]+$/.test(key??''))return reply(409,{error:'restricted_live_key_missing'});
  try{
   const response=await request('https://api.stripe.com/v1/prices/'+price,{method:'GET',redirect:'error',
     headers:{Authorization:'Bearer '+key,Accept:'application/json','Stripe-Version':'2026-11-18.endive'},
     cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)return reply(502,{error:response.status===401?'stripe_key_rejected':
    response.status===403?'stripe_price_read_not_permitted':'stripe_price_unavailable'});
   const p=await response.json();
   if(p?.id!==price||p.product!==product||p.livemode!==true||p.currency!=='usd'||p.unit_amount!==3999||
     p.type!=='one_time'||p.tax_behavior!=='exclusive')return reply(409,{error:'stripe_price_mismatch'});
   return reply(200,{verified:true,mode:'live_price_read_only',amountCents:p.unit_amount,
     currency:p.currency,checkoutCreated:false,orderCreated:false});
  }catch{return reply(502,{error:'stripe_read_unavailable'});}
 };
}
export default makeStripeReadiness();
