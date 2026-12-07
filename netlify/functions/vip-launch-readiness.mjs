import {createHash,timingSafeEqual} from 'node:crypto';
import {productionVipRequest,vipLiveKey,vipAccountSecret,vipCardPaymentLink} from './_shared/vip-checkout-proof.mjs';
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
 if(result.productionContext&&url.searchParams.get('check')==='inventory'){
  const audit=planVipReconciliation(await readVipLegacySources(name=>getStore({name,consistency:'strong'})));
  result.inventory={ready:audit.ready,counts:audit.counts,sourceCounts:audit.sourceCounts};
 }
 return Response.json(result,{headers});
};