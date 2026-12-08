import {createHash,timingSafeEqual} from 'node:crypto';
import {productionVipRequest,vipLiveKey,vipLiveStripeKey,vipAccountSecret,vipCardPaymentLink} from './_shared/vip-checkout-proof.mjs';
import {getStore} from '@netlify/blobs';
import {planVipReconciliation,readVipLegacySources} from '../../scripts/vip-legacy-reconciliation.mjs';
const digest=s=>createHash('sha256').update(s).digest();
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
export default async (request,context)=>{
 const exp=Date.parse('2026-12-08T03:36:33.000Z');
 const url=new URL(request.url);
 const token=(request.headers.get('authorization')||'').replace(/^Bearer /,'');
 if(request.method!=='POST'||url.protocol!=='https:'||url.hostname!=='hugslinks.com'||context?.deploy?.context!=='production'||Date.now()>=exp||!timingSafeEqual(digest(token),Buffer.from('dd81419cf93f18a1ce4b814738d90f59bc1114683566ad947fb4c942ddb4ea83','hex')))return Response.json({}, {status:404,headers});
 const e=process.env;
 const result={launchFlag:e.HUGS_VIP_3333_ENABLED==='true',hostMatches:url.hostname==='hugslinks.com',https:url.protocol==='https:',productionContext:context?.deploy?.context==='production',originGuard:productionVipRequest(request,context,e),
 buildContextOk:!e.CONTEXT||e.CONTEXT==='production',liveKey:vipLiveKey(e.STRIPE_SECRET_KEY),trimmedLiveKey:vipLiveKey(e.STRIPE_SECRET_KEY?.trim()),
 signingSecret:/^whsec_[A-Za-z0-9]+$/.test(e.HUGS_333_STRIPE_WEBHOOK_SECRET||''),trimmedSigningSecret:/^whsec_[A-Za-z0-9]+$/.test(e.HUGS_333_STRIPE_WEBHOOK_SECRET?.trim()||''),
 accountSigningConfigured:Boolean(vipAccountSecret(e)),paymentLinkConfigured:Boolean(vipCardPaymentLink(e)),databaseConfigured:Boolean(e.HUGS_VIP_DATABASE_URL)};
 result.mainKeyConfigured=Boolean(e.STRIPE_SECRET_KEY);
 const configured=e.HUGS_VIP_LIVE_STRIPE_KEY;
 result.dedicatedKeyPresent=Boolean(configured);
 result.dedicatedRestrictedLive=/^rk_live_[A-Za-z0-9_-]+$/.test(configured||'');
 result.dedicatedRestrictedLiveAfterTrim=/^rk_live_[A-Za-z0-9_-]+$/.test(configured?.trim()||'');
 result.vipLiveKeyAvailable=Boolean(vipLiveStripeKey(e));
 result.alternateLiveKey=vipLiveKey(e.HL_STUDIO_STRIPE_SECRET_KEY?.trim());
 result.alternateMatchesCheckout=false;
 result.vipLiveKeyMatchesCheckout=false;
 if(result.productionContext&&result.vipLiveKeyAvailable&&vipCardPaymentLink(e)){
  try{
   const stripe=await fetch('https://api.stripe.com/v1/payment_links/'+vipCardPaymentLink(e),{headers:{Authorization:'Bearer '+vipLiveStripeKey(e)},signal:AbortSignal.timeout(3500)});
   result.checkoutReadStatus=stripe.status;
   if(stripe.ok){
    const row=await stripe.json();
    result.vipLiveKeyMatchesCheckout=row.active===true&&row.livemode===true&&row.url==='https://buy.stripe.com/cNi4gy1yA0s00e30488ww04';
    if(result.vipLiveKeyMatchesCheckout){
     const items=await fetch('https://api.stripe.com/v1/payment_links/'+vipCardPaymentLink(e)+'/line_items?limit=2',{headers:{Authorization:'Bearer '+vipLiveStripeKey(e)},signal:AbortSignal.timeout(3500)});
     if(items.ok){const {data,has_more}=await items.json(); const x=data?.[0]; result.vipLineItemMatches=data?.length===1&&!has_more&&x.quantity===1&&x.price?.type==='one_time'&&x.price?.currency==='usd'&&x.price?.unit_amount===699;}
    }
   }
  }catch{}
 }
 if(result.productionContext&&url.searchParams.get('check')==='inventory'){
  const audit=planVipReconciliation(await readVipLegacySources(name=>getStore({name,consistency:'strong'})));
  result.inventory={ready:audit.ready,counts:audit.counts,sourceCounts:audit.sourceCounts, fingerprint:audit.ready ? audit.fingerprint : null};
 }
 return Response.json(result,{headers});
};