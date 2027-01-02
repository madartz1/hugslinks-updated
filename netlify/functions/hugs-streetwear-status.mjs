export default async function(req,ctx){
 const checkout=ctx?.site?.id==='87e6d732-ba69-413e-a912-35550c6e5106' && ctx?.deploy?.context==='production' &&
 new URL(req.url).origin==='https://hugslinks.com' && ['public','pilot'].includes(process.env.HUGS_STREETWEAR_MODE) &&
 process.env.HUGS_STREETWEAR_RELEASE_VERIFIED==='true' && process.env.HUGS_STREETWEAR_DRAFTS_ENABLED==='true' &&
 process.env.HUGS_STREETWEAR_CONFIRM_ENABLED==='true' && /^rk_live_/.test(process.env.HUGS_STREETWEAR_STRIPE_LIVE_KEY??'') &&
 /^pk_live_/.test(process.env.HUGS_STREETWEAR_STRIPE_PUBLISHABLE_KEY??'') && /^whsec_/.test(process.env.HUGS_STREETWEAR_WEBHOOK_SECRET??'');
 return Response.json({checkout:Boolean(checkout&&process.env.HUGS_STREETWEAR_MODE==='public'),pilot:Boolean(checkout&&process.env.HUGS_STREETWEAR_MODE==='pilot')},{headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
}