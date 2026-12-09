import Stripe from 'stripe';
import {neon} from '@neondatabase/serverless';
import {makePilotCardLookup} from './_shared/hugs-hold-pilot-data.mjs';
import {readSession} from './_shared/hugs-card-links.mjs';
import {createHoldPrintfulAdapter} from './_shared/hugs-hold-printful.mjs';
import {comfortOwnerCheckoutRepository,makeComfortOwnerCheckout,comfortSite} from './_shared/hugs-hold-owner-checkout.mjs';

const off=()=>Response.json({error:'unavailable'},{status:404,headers:{'Cache-Control':'no-store'}});
export default async(req,ctx)=>{
 const env=process.env, cardDb=env.HUGS_CARDS_DATABASE_URL||env.HL_STUDIO_DATABASE_URL;
 if(env.HUGS_HOLD_OWNER_CHECKOUT_ENABLED!=='true'||ctx?.site?.id!==comfortSite||ctx?.deploy?.context!=='production')return off();
 try{
  const c=JSON.parse(env.HUGS_HOLD_PILOT_CONFIG||'null');
  if(c?.storeId<1||!Number.isSafeInteger(c?.storeId)||!Array.isArray(c?.lines)||c.lines.length!==2||
   !/^rk_live_[A-Za-z0-9]+$/.test(env.HUGS_HOLD_STRIPE_LIVE_KEY??'')||
   !env.HUGS_HOLD_DATABASE_URL||!cardDb||!env.PRINTFUL_API_TOKEN||
   c.lines[0]?.catalogVariantId!==20425||c.lines[1]?.catalogVariantId!==1320||
   c.lines[0].quantity!==1||c.lines[1].quantity!==1||c.lines[0].syncVariantId===c.lines[1].syncVariantId)return off();
  const secret=env.HUGS_CARDS_AUTH_SECRET||env.HL_STUDIO_AUTH_SECRET;
  if(typeof secret!=='string'||secret.length<24)return off();
  const stripe=new Stripe(env.HUGS_HOLD_STRIPE_LIVE_KEY,{apiVersion:'2026-11-18.endive',timeout:6500,maxNetworkRetries:0});
  const pf=createHoldPrintfulAdapter({token:env.PRINTFUL_API_TOKEN,storeId:c.storeId});
  const lookupCard=makePilotCardLookup(neon(cardDb));
  const handler=makeComfortOwnerCheckout({
   config:{...c,merchandisePrice:env.HUGS_HOLD_COMFORT_STRIPE_PRICE_ID,enable:true,secret:env.HUGS_HOLD_CHECKOUT_SECRET},
   identify:r=>readSession((r.headers.get('authorization')??'').replace(/^Bearer /,''),secret),
   verifyCard:({buyer,recipient})=>lookupCard({buyer,recipient,card:c.card}),
   readQuote:async input=>{
    const q=await pf.quote({...input,shipping:'STANDARD',lines:c.lines});
    return {verified:true,currency:q.currency,mappingVerified:true,total:q.totalCents,production:q.productionCents,
     shipping:q.shippingCents,tax:q.totalCents-q.productionCents-q.shippingCents,expiresAt:Date.now()+32*60*1000,lines:c.lines};
   },stripe,repo:comfortOwnerCheckoutRepository(neon(env.HUGS_HOLD_DATABASE_URL))
  });
  return handler(req,ctx);
 }catch{return off();}
};
