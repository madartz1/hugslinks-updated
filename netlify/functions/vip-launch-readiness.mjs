import {createHash,timingSafeEqual} from 'node:crypto';
import {productionVipRequest,vipLiveKey,vipLiveStripeKey,vipAccountSecret,vipCardPaymentLink} from './_shared/vip-checkout-proof.mjs';
import {getStore} from '@netlify/blobs';
import {planVipReconciliation,readVipLegacySources} from '../../scripts/vip-legacy-reconciliation.mjs';
const digest=s=>createHash('sha256').update(s).digest();
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
export default async (request,context)=>{
 const exp=Date.parse('2026-12-07T08:00:00Z');
 const url=new URL(request.url);
 const token=(request.headers.get('authorization')||'').replace(/^Bearer /,'');
 if(request.method!=='POST'||Date.now()>=exp||!timingSafeEqual(digest(token),Buffer.from('2d9f7ae9387004d77597ba899cd8546b72f3a5803bc703bf4a7c180af111244b','hex')))return Response.json({}, {status:404,headers});
 const e=process.env;
 const result={launchFlag:e.HUGS_VIP_3333_ENABLED==='true',hostMatches:url.hostname==='hugslinks.com',https:url.protocol==='https:',productionContext:context?.deploy?.context==='production',originGuard:productionVipRequest(request,context,e),
 buildContextOk:!e.CONTEXT||e.CONTEXT==='production',liveKey:vipLiveKey(e.STRIPE_SECRET_KEY),trimmedLiveKey:vipLiveKey(e.STRIPE_SECRET_KEY?.trim()),
 signingSecret:/^whsec_[A-Za-z0-9]+$/.test(e.HUGS_333_STRIPE_WEBHOOK_SECRET||''),trimmedSigningSecret:/^whsec_[A-Za-z0-9]+$/.test(e.HUGS_333_STRIPE_WEBHOOK_SECRET?.trim()||''),
 accountSigningConfigured:Boolean(vipAccountSecret(e)),paymentLinkConfigured:Boolean(vipCardPaymentLink(e)),databaseConfigured:Boolean(e.HUGS_VIP_DATABASE_URL)};
 result.mainKeyConfigured=Boolean(e.STRIPE_SECRET_KEY);
 result.vipLiveKeyAvailable=Boolean(vipLiveStripeKey(e));
 result.alternateLiveKey=vipLiveKey(e.HL_STUDIO_STRIPE_SECRET_KEY?.trim());
 result.alternateMatchesCheckout=false;
 result.vipLiveKeyMatchesCheckout=false;
 if(result.productionContext&&result.vipLiveKeyAvailable&&vipCardPaymentLink(e)){
  try{
   const stripe=await fetch('https://api.stripe.com/v1/payment_links/'+vipCardPaymentLink(e),{headers:{Authorization:'Bearer '+vipLiveStripeKey(e)},signal:AbortSignal.timeout(3500)});
   if(stripe.ok){
    const row=await stripe.json();
    result.vipLiveKeyMatchesCheckout=row.active===true&&row.livemode===true&&row.url==='https://buy.stripe.com/cNi4gy1yA0s00e30488ww04';
   }
  }catch{}
 }
 if(result.productionContext&&url.searchParams.get('check')==='inventory'){
  const audit=planVipReconciliation(await readVipLegacySources(name=>getStore({name,consistency:'strong'})));
  result.inventory={ready:audit.ready,counts:audit.counts,sourceCounts:audit.sourceCounts};
 }
 return Response.json(result,{headers});
};