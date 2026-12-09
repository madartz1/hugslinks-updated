import {createHash,timingSafeEqual} from 'node:crypto';

const expires=1796854489565;
const proofHash=Buffer.from('ccd6404141257d8a53069fd16c384afce6fe46f11e5e6bee502a9bd22957ae92','hex');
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
   if(!response.ok){
    const data=await response.json().catch(()=>null);
    const code=typeof data?.error?.code==='string'?data.error.code:'';
    const message=typeof data?.error?.message==='string'?data.error.message:'';
    const needed=message.match(/\b[rR][aA][kK]_[a-z_]{1,40}\b/)?.[0]?.toLowerCase();
    const reason=/ip_address|ip restriction|ip address|allowed ips/i.test(code+' '+message)?'ip_restriction':
      /required permissions|permission|access to this resource/i.test(code+' '+message)?'missing_permission':
      /account.*(?:does not match|mismatch|different)|no such price/i.test(message)?'account_or_price_mismatch':
      response.status===401?'key_rejected':'stripe_denied';
    const allowedCode=new Set(['secret_key_required','api_key_expired','resource_missing','permission_missing','invalid_api_key','ip_address_not_allowed']);
    return reply(502,{error:reason,stripeStatus:response.status,
      ...(allowedCode.has(code)?{stripeCode:code}:{}),...(needed?{requiredPermission:needed}:{})});
   }
   const p=await response.json();
   if(p?.id!==price||p.product!==product||p.livemode!==true||p.currency!=='usd'||p.unit_amount!==3999||
     p.type!=='one_time'||p.tax_behavior!=='exclusive')return reply(409,{error:'stripe_price_mismatch'});
   return reply(200,{verified:true,mode:'live_price_read_only',amountCents:p.unit_amount,
     currency:p.currency,checkoutCreated:false,orderCreated:false});
  }catch{return reply(502,{error:'stripe_read_unavailable'});}
 };
}
export default makeStripeReadiness();
