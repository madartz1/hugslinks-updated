import Stripe from 'stripe';
import {randomBytes} from 'node:crypto';
import {readSession} from './_shared/hugs-card-links.mjs';
import {issueVipPaymentLinkReference,productionVipRequest,VIP_LEGACY_CARD_URL,vipAccountSecret,vipCardPaymentLink,vipLaunchEnabled,vipLiveKey} from './_shared/vip-checkout-proof.mjs';
const json=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export function makeLegacyVipCheckout({env=process.env,client=key=>new Stripe(key),read=readSession,nonce=()=>randomBytes(12).toString('hex')}={}){
 return async (req,context)=>{
  if(req.method!=='POST')return json(405,{ok:false});
  const paymentLink=vipCardPaymentLink(env);
  if(!vipLaunchEnabled(env)||!productionVipRequest(req,context,env)||req.headers.get('origin')!=='https://hugslinks.com'||!vipLiveKey(env.STRIPE_SECRET_KEY)||!paymentLink)return json(404,{ok:false});
  const auth=req.headers.get('authorization')||'',secret=vipAccountSecret(env);
  const email=secret&&auth.startsWith('Bearer ')&&auth.length<=8192?read(auth.slice(7),secret):null;
  if(!email)return json(401,{ok:false});
  if(Number(req.headers.get('content-length'))>768)return json(400,{ok:false});
  let payload;
  try{const raw=await req.text();if(raw.length>768)throw Error();payload=JSON.parse(raw);}catch{return json(400,{ok:false});}
  const reference=issueVipPaymentLinkReference(secret,{paymentLink,nonce:nonce(),email,termsAccepted:payload?.vipTermsAccepted,termsVersion:payload?.vipTermsVersion});
  if(!reference)return json(400,{ok:false});
  try{
   const stripe=client(env.STRIPE_SECRET_KEY);
   const [link,lines]=await Promise.all([stripe.paymentLinks.retrieve(paymentLink),stripe.paymentLinks.listLineItems(paymentLink,{limit:2})]);
   const item=lines.data?.[0];
   if(link.id!==paymentLink||link.livemode!==true||link.active!==true||link.url!==VIP_LEGACY_CARD_URL||lines.has_more||lines.data?.length!==1||
    item?.quantity!==1||item.price?.type!=='one_time'||item.price?.currency!=='usd'||item.price?.unit_amount!==699)return json(422,{ok:false});
   const url=new URL(link.url);url.searchParams.set('client_reference_id',reference);
   return json(200,{url:url.href});
  }catch{return json(503,{ok:false});}
 };
}
export default makeLegacyVipCheckout();
