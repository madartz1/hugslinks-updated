import {STREETWEAR_KEYS,streetwearSupplier} from '../function-libs/streetwear-supplier.mjs';
import {createHash, timingSafeEqual} from 'node:crypto';
import {bundleOrderRepository} from '../function-libs/hugs-bundle-order-repository.mjs';
import {prepareBundleStripeSession, startBundleStripeSession, prepareBundleShippingUpdate} from '../function-libs/hugs-bundle-checkout-session.mjs';



const origin='https://hugslinks.com', site='87e6d732-ba69-413e-a912-35550c6e5106';
const path='/.netlify/functions/hugs-streetwear-checkout';
const skus=STREETWEAR_KEYS;
const reply=(status,b)=>Response.json(b,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'}});
const attribute=(v,max)=>typeof v==='string'&&v.trim()&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():'';
const norm=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const requiredTables=['orders','drafts','confirmations','checkout_limits'];
// This access code is only for limiting the first live order, not payment
// authorization. It is submitted in a header and never included in a URL.
function allowed(req,env){
 if(env.HUGS_STREETWEAR_MODE==='public') return true;
 const hashed=env.HUGS_STREETWEAR_PILOT_SHA256??'', code=req.headers.get('x-hugs-streetwear-access')??'';
 return env.HUGS_STREETWEAR_MODE==='pilot'&&/^[a-f0-9]{64}$/.test(hashed)&&/^[a-f0-9]{32,64}$/.test(code)&&
   timingSafeEqual(createHash('sha256').update(code).digest(),Buffer.from(hashed,'hex'));
}
async function smallJson(req){
 if(Number(req.headers.get('content-length'))>5000||!req.body)throw Error('invalid');
 const reader=req.body.getReader(), parts=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;
  if(bytes>5000){await reader.cancel();throw Error('invalid');}parts.push(value);
 }}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
function validate(body){
 if(!body||!Array.isArray(body.lines)||body.lines.length<1||body.lines.length>12||
    body.lines.some(l=>!skus.has(l?.variantId)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>5)||
    new Set(body.lines.map(l=>l.variantId)).size!==body.lines.length) throw Error('invalid');
 const email=attribute(body.email,254).toLowerCase(), name=attribute(body.name,120);
 if(!emailPattern.test(email)||!name||!body.destination||typeof body.destination!=='object')throw Error('invalid');
 return {email,name,destination:body.destination,cart:{cardId:null,lines:body.lines.map(({variantId,quantity})=>({variantId,quantity}))}};
}
async function production(env){
 const accountId=env.HUGS_STREETWEAR_STRIPE_ACCOUNT, liveKey=env.HUGS_STREETWEAR_STRIPE_LIVE_KEY;
 if(!/^acct_[A-Za-z0-9]{8,64}$/.test(accountId??'')||!/^rk_live_[A-Za-z0-9]+$/.test(liveKey??'')||
    !/^postgres(?:ql)?:\/\//.test(env.HUGS_HOLD_DATABASE_URL??'')||
    !/^whsec_[A-Za-z0-9_-]{16,128}$/.test(env.HUGS_STREETWEAR_WEBHOOK_SECRET??''))throw Error('configuration');
 const [{default:Stripe},{neon}]=await Promise.all([import('stripe'),import('@neondatabase/serverless')]);
 const stripe=new Stripe(liveKey,{apiVersion:'2026-12-16.endive',timeout:6000,maxNetworkRetries:0});
 const sql=neon(env.HUGS_HOLD_DATABASE_URL);
 const supplier=streetwearSupplier({token:env.PRINTFUL_API_TOKEN});
 const [account,schema,tax,registrations]=await Promise.all([stripe.accounts.retrieve(),
   sql`SELECT table_name FROM information_schema.tables WHERE table_schema='hugs_bundle'`,stripe.tax.settings.retrieve(),stripe.tax.registrations.list({status:'active',limit:100})]);
 if(tax.status!=='active'||!registrations.data.some(r=>r.country==='US'&&r.country_options?.us?.state==='NY'))throw Error('tax_not_ready');
 if(account.id!==accountId||account.charges_enabled!==true||account.payouts_enabled!==true||
    account.capabilities?.card_payments!=='active'||requiredTables.some(t=>!schema.some(row=>row.table_name===t)))throw Error('readiness');
 // Bound requests independently per connection and globally, before hitting
 // the quote APIs. A rate database failure leaves payment unavailable.
 const bucket=Math.floor(Date.now()/600000);
 const pepper=env.HUGS_STREETWEAR_LIMIT_SECRET??'';
 if(!/^[a-f0-9]{64}$/.test(pepper))throw Error('configuration');
 async function limit(ip){
  if(typeof ip!=='string'||!ip||ip.length>90)throw Error('readiness');
  const client=createHash('sha256').update(pepper+':'+ip).digest('hex');
  const rows=await sql`INSERT INTO hugs_bundle.checkout_limits(bucket,key,n) VALUES(${bucket},${client},1),(${bucket},'all',1)
    ON CONFLICT(bucket,key) DO UPDATE SET n=hugs_bundle.checkout_limits.n+1 RETURNING key,n`;
  return rows.length===2&&rows.every(r=>Number(r.n)<=(r.key==='all'?100:8));
 }
 return {stripe,saveOrder:order=>bundleOrderRepository(sql).saveQuotedOrder(order),limit,
   quote:supplier.quote,estimateSupplier:supplier.estimate};
}
export function makeStreetwearCheckout({env=process.env,dependencies=production,now=Date.now}={}){
 return async(req,ctx)=>{
  const url=new URL(req.url);
  if(ctx?.site?.id!==site||ctx?.deploy?.context!=='production'||url.origin!==origin||url.pathname!==path||url.search)
   return reply(404,{error:'unavailable'});
  if(req.method!=='POST'||req.headers.get('origin')!==origin||
     !/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))return reply(405,{error:'post_required'});
  if(!allowed(req,env))return reply(404,{error:'unavailable'});
  if(env.HUGS_STREETWEAR_DRAFTS_ENABLED!=='true'||env.HUGS_STREETWEAR_CONFIRM_ENABLED!=='true'||
      !/^pk_live_[A-Za-z0-9]+$/.test(env.HUGS_STREETWEAR_STRIPE_PUBLISHABLE_KEY??'')||
      env.HUGS_STREETWEAR_RELEASE_VERIFIED!=='true')return reply(503,{error:'checkout_not_ready'});
  let input;
  try{input=validate(await smallJson(req));}catch{return reply(400,{error:'Check your items, name, email, and delivery address.'});}
  try{
   const {stripe,saveOrder,quote,estimateSupplier,limit}=await dependencies(env);
   if(!await limit(ctx.ip))return reply(429,{error:'Too many attempts. Please try again shortly.'});
   const prepared=await prepareBundleStripeSession({...input,quote,estimateSupplier,now:now()});
   prepared.params.metadata.hugslinks_merch='streetwear_v1';
   prepared.params.return_url='https://hugslinks.com/app/shop-streetwear.html?result=return';
   prepared.params.integration_identifier='hugslinks-streetwear-kjcmrpng';
   prepared.order.recipientEmail=input.email;
   prepared.params.customer_email=input.email;
   prepared.params.payment_intent_data={receipt_email:input.email};
   const {clientSecret}=await startBundleStripeSession({prepared,stripe,saveOrder,live:true,
     finalize:async(session,order)=>{
      const d=order.destination;
      const settings=prepareBundleShippingUpdate({session,order,now:now(),live:true,
       shipping:{name:input.name,address:{country:d.country_code,state:d.state_code,postal_code:d.zip,
        city:d.city,line1:d.address1,line2:d.address2}}});
      const updated=await stripe.checkout.sessions.update(session.id,settings,{idempotencyKey:'hugs-streetwear-ship-'+order.id});
      const actual=updated?.collected_information?.shipping_details;
      const wanted=settings.collected_information.shipping_details;
      if(updated?.id!==session.id||updated.livemode!==true||updated.status!=='open'||updated.payment_status!=='unpaid'||
        norm(actual?.name)!==norm(wanted.name)||
        !Object.keys(wanted.address).every(k=>norm(actual?.address?.[k])===norm(wanted.address[k]))||
        updated.automatic_tax?.status!=='complete'||
        updated.total_details?.amount_shipping!==order.shippingCents||
        !Number.isSafeInteger(updated.total_details?.amount_tax)||
        updated.amount_total!==updated.amount_subtotal+order.shippingCents+updated.total_details.amount_tax||
        updated.amount_subtotal!==prepared.params.line_items.reduce((n,l)=>n+l.quantity*l.price_data.unit_amount,0))
        throw Error('ADDRESS_OR_TOTAL_NOT_LOCKED');
      order.totals={items:updated.amount_subtotal,shipping:order.shippingCents,
        tax:updated.total_details.amount_tax,total:updated.amount_total};
      prepared.totals=order.totals;
     }});
   return reply(200,{clientSecret,publishableKey:env.HUGS_STREETWEAR_STRIPE_PUBLISHABLE_KEY,totals:prepared.totals});
  }catch(e){
   if(e?.code==='INVALID_DESTINATION')return reply(400,{error:'Enter a complete street address in the contiguous United States.'});
   return reply(503,{error:'Checkout is temporarily unavailable. You were not charged.'});
  }
 };
}
export default makeStreetwearCheckout();
