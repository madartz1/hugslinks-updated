import {createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {assessHoldLaunch} from './hugs-hold-launch-policy.mjs';

export const comfortSite='87e6d732-ba69-413e-a912-35550c6e5106';
export const comfortLiveOrigin='https://hugslinks.com';
export const comfortLiveTag='hugs-hold-comfort-live-v1';
const site=comfortLiveOrigin;
const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=2000000;
const name=x=>typeof x==='string'&&x.trim()&&!/[\x00-\x1f\x7f]/.test(x)&&x.length<=100;
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(x);
const liveSession=x=>typeof x==='string'&&/^cs_live_[A-Za-z0-9]+$/.test(x);
const price=x=>typeof x==='string'&&/^price_[A-Za-z0-9]+$/.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const zip=x=>typeof x==='string'&&/^\d{5}(?:-\d{4})?$/.test(x);
const state=x=>typeof x==='string'&&/^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/.test(x);
const policySku='comfort', merchandise=3999;
const keyBytes=x=>hex(x)?Buffer.from(x,'hex'):null;
const resp=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const hmac=(key,text)=>createHmac('sha256',key).update(text).digest('hex');
const canonical=x=>x.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();

export function comfortAddress(a){
 if(!a||!name(a.name)||!name(a.address1)||!name(a.city)||!state(a.state_code)||!zip(a.zip)||
    a.country_code!=='US'||(a.address2!=null&&a.address2!==''&&!name(a.address2)))return null;
 return {name:a.name.trim(),address1:a.address1.trim(),address2:a.address2?.trim()??'',city:a.city.trim(),
  state_code:a.state_code,zip:a.zip,country_code:'US'};
}
export function comfortDigests(key,buyer,address){
 const fields=[address.name,address.address1,address.address2,address.city,address.state_code,address.zip,address.country_code];
 return {buyer:hmac(key,'comfort-buyer:'+buyer.toLowerCase()),
  destination:hmac(key,'comfort-destination:'+JSON.stringify(fields.map(canonical)))};
}
export function sealComfortCheckout(key,orderId,payload){
 const iv=randomBytes(12), c=createCipheriv('aes-256-gcm',key,iv);
 c.setAAD(Buffer.from('comfort-checkout-v1:'+orderId));
 const data=Buffer.concat([c.update(JSON.stringify(payload),'utf8'),c.final()]);
 return Buffer.concat([iv,c.getAuthTag(),data]).toString('base64url');
}
export function openComfortCheckout(key,orderId,data){
 const bytes=Buffer.from(data,'base64url'),d=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
 d.setAAD(Buffer.from('comfort-checkout-v1:'+orderId));d.setAuthTag(bytes.subarray(12,28));
 return JSON.parse(Buffer.concat([d.update(bytes.subarray(28)),d.final()]).toString('utf8'));
}
export function matchesComfortPaymentDestination({session,binding,key}){
 if(!binding?.buyer||!binding?.destination||!keyBytes(key))return false;
 const shipping=session?.collected_information?.shipping_details;
 const a=shipping?.address;
 const normalized=comfortAddress({name:shipping?.name,address1:a?.line1,address2:a?.line2,city:a?.city,
    state_code:a?.state,zip:a?.postal_code,country_code:a?.country});
 const buyer=session?.customer_details?.email;
 if(!normalized||!email(buyer))return false;
 const digests=comfortDigests(keyBytes(key),buyer,normalized);
 return binding.buyer===digests.buyer&&binding.destination===digests.destination;
}

export function comfortOwnerCheckoutRepository(sql){
 return {async reserve(x){
  const [row]=await sql`
   INSERT INTO hugs_hold.orders(id,account_digest,mode,sku,merchandise_cents,quote_reference,quote_expires_at,
     shipping_cents,supplier_cost_cents,supplier_shipping_cents,stripe_expected_lines,checkout_binding,
     private_checkout,pilot_key,max_supplier_cost_cents)
    VALUES(${x.id}::uuid,${x.binding.buyer},'live','comfort',3999,${x.id},${x.expires.toISOString()}::timestamptz,
      ${x.shipping},${x.supplierBase},${x.shipping},${JSON.stringify(x.lines)}::jsonb,
      ${JSON.stringify(x.binding)}::jsonb,${x.sealed},${x.pilotKey},${x.maxSupplier})
    ON CONFLICT (pilot_key) WHERE pilot_key IS NOT NULL DO NOTHING RETURNING id
  `;
  return Boolean(row);
 },async bind(id,session){
  const [row]=await sql`UPDATE hugs_hold.orders SET stripe_session_id=${session}
     WHERE id=${id}::uuid AND mode='live' AND sku='comfort' AND state='awaiting_payment'
      AND stripe_session_id IS NULL AND quote_expires_at>now()
     RETURNING id`;
  return Boolean(row);
 }};
}
async function read(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??'')||!req.body)throw Error('format');
 const reader=req.body.getReader(),chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
   if(size>4096){await reader.cancel();throw Error('size');}
   chunks.push(value);}
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function sameCheckout(s,id,expires){
 if(!liveSession(s?.id)||s.livemode!==true||s.mode!=='payment'||s.status!=='open'||s.payment_status!=='unpaid'||
   s.client_reference_id!==id||s.metadata?.integration!==comfortLiveTag||s.expires_at!==expires)return false;
 try{
  const u=new URL(s.url);
  return u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&u.pathname==='/c/pay/'+s.id;
 }catch{return false;}
}

// This handler is a single owner pilot, not a customer checkout. It is dormant
// unless deployed in production with a specific separately approved pilot ID.
export function makeComfortOwnerCheckout({config,identify,readQuote,verifyCard=async()=>null,stripe,repo,now=Date.now}){
 return async(req,ctx)=>{
  const key=keyBytes(config?.secret), url=new URL(req.url);
  if(config?.enable!==true||ctx?.site?.id!==comfortSite||ctx?.deploy?.context!=='production'||
   url.origin!==site||!key||!email(config?.owner)||!email(config?.recipient)||
   !price(config?.merchandisePrice)||!hex(config?.pilotKey)||config?.marginApproved!==true||
   !cents(config?.maxShipping)||!config.maxShipping||!cents(config?.minimumContribution)||!config.minimumContribution||
   !cents(config?.feeReserve)||!cents(config?.extraReserve))return resp(404,{error:'unavailable'});
  if(req.method!=='POST'||req.headers.get('origin')!==site)return resp(403,{error:'unavailable'});
  let buyer,body;
  try{
   buyer=await identify(req);
   if(!email(buyer)||buyer.toLowerCase()!==config.owner.toLowerCase())return resp(403,{error:'unavailable'});
   body=await read(req);
  }catch{return resp(400,{error:'invalid_request'});}
  const recipient=comfortAddress(body?.shipping);
  if(!recipient||body?.acceptedQuoteAndTerms!==true||!cents(body?.approvedShippingCents)||
    !email(body?.cardRecipientEmail)||body.cardRecipientEmail.toLowerCase()!==config.recipient.toLowerCase())
   return resp(400,{error:'invalid_checkout_details'});
  const id=randomUUID();
  try{
   const q=await readQuote({orderId:id,recipient});
   if(q?.verified!==true||q.currency!=='USD'||!cents(q.total)||!cents(q.production)||!cents(q.shipping)||
      !cents(q.tax)||q.total!==q.production+q.shipping+q.tax||
      q.shipping<1||q.shipping>config.maxShipping||q.shipping!==body.approvedShippingCents)
    return resp(409,{error:'shipping_quote_needs_review'});
   const expires=Math.floor(now()/1000)+31*60;
   const decision=assessHoldLaunch({liveEnabled:true,sku:policySku,accountReady:config.accountReady,
    taxReady:config.taxReady,artworkApproved:config.marginApproved,supplierVariantsReviewed:q.mappingVerified,
    quote:{source:'printful-api',currency:'USD',expiresAt:q.expiresAt,production:q.production,shipping:q.shipping,supplierTax:q.tax},
    merchandise,shippingCharged:q.shipping,fees:config.feeReserve,reserve:config.extraReserve,minimumContribution:config.minimumContribution},now());
   if(!decision.allowed||q.expiresAt<expires*1000||!Array.isArray(q.lines)||q.lines.length!==2)return resp(409,{error:'launch_checks_incomplete'});
   const card=await verifyCard({buyer:buyer.toLowerCase(),recipient:config.recipient.toLowerCase()});
   if(!card)return resp(409,{error:'approved_card_unavailable'});
   const p=await stripe.prices.retrieve(config.merchandisePrice);
   if(p?.id!==config.merchandisePrice||p.livemode!==true||p.active!==true||p.type!=='one_time'||
      p.currency!=='usd'||p.unit_amount!==merchandise||p.tax_behavior!=='exclusive')
    return resp(409,{error:'approved_price_unverified'});
   const binding=comfortDigests(key,buyer,recipient);
   const sealed=sealComfortCheckout(key,id,{buyer:buyer.toLowerCase(),cardRecipient:config.recipient.toLowerCase(),
    recipient,lines:q.lines,card});
   if(!await repo.reserve({id,binding,sealed,expires:new Date(expires*1000),pilotKey:config.pilotKey,
    shipping:q.shipping,supplierBase:q.production+q.tax,maxSupplier:q.total,
    lines:[{priceId:p.id,unit:merchandise,quantity:1}]}))return resp(409,{error:'pilot_already_reserved'});
   const session=await stripe.checkout.sessions.create({
    mode:'payment',customer_email:buyer,payment_method_types:['card'],expires_at:expires,
    client_reference_id:id,metadata:{integration:comfortLiveTag},line_items:[{price:p.id,quantity:1}],
    automatic_tax:{enabled:true},adaptive_pricing:{enabled:false},shipping_address_collection:{allowed_countries:['US']},
    shipping_options:[{shipping_rate_data:{type:'fixed_amount',fixed_amount:{amount:q.shipping,currency:'usd'},
      display_name:'Standard shipping',tax_behavior:'exclusive'}}],allow_promotion_codes:false,
    success_url:site+'/hugs-you-can-hold#checkout-received',cancel_url:site+'/hugs-you-can-hold#comfort-checkout',
   },{idempotencyKey:'hugs-hold-pilot-'+config.pilotKey});
   if(!sameCheckout(session,id,expires)||!await repo.bind(id,session.id))return resp(502,{error:'checkout_reconciliation_required'});
   return resp(200,{checkoutUrl:session.url});
  }catch{return resp(502,{error:'checkout_reconciliation_required'});}
 };
}
