import {readSession} from './_shared/hugs-card-links.mjs';
import {comfortSite} from './_shared/hugs-hold-owner-checkout.mjs';
import {createHoldPrintfulAdapter} from './_shared/hugs-hold-printful.mjs';
import {makeComfortOwnerShippingQuote} from './_shared/hugs-hold-owner-shipping-quote.mjs';
const off=()=>Response.json({error:'unavailable'},{status:404,headers:{'Cache-Control':'no-store'}});
export default async(req,ctx)=>{
 const env=process.env;
 if(env.HUGS_HOLD_OWNER_QUOTE_ENABLED!=='true'||ctx?.site?.id!==comfortSite||ctx?.deploy?.context!=='production')return off();
 try{
  const c=JSON.parse(env.HUGS_HOLD_PILOT_CONFIG||'null'),secret=env.HUGS_CARDS_AUTH_SECRET||env.HL_STUDIO_AUTH_SECRET;
  if(!secret||secret.length<24||!env.PRINTFUL_API_TOKEN||!Number.isSafeInteger(c?.storeId)||c.storeId<1||
     !Array.isArray(c?.lines)||c.lines.length!==2||c.lines[0]?.catalogVariantId!==20425||c.lines[1]?.catalogVariantId!==1320||
     c.lines[0].quantity!==1||c.lines[1].quantity!==1||c.lines[0].syncVariantId===c.lines[1].syncVariantId)return off();
  const pf=createHoldPrintfulAdapter({token:env.PRINTFUL_API_TOKEN,storeId:c.storeId});
  return await makeComfortOwnerShippingQuote({config:{enable:true,owner:c.owner,maxShipping:c.maxShipping},
    identify:r=>readSession((r.headers.get('authorization')??'').replace(/^Bearer /,''),secret),
    quote:async input=>{
     const q=await pf.quote({...input,shipping:'STANDARD',lines:c.lines});
     return {currency:q.currency,shipping:q.shippingCents};
    }})(req,ctx);
 }catch{return off();}
};
