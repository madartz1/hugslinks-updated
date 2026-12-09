import {createHash,timingSafeEqual} from 'node:crypto';
const expires=1796855303725;
const proof=Buffer.from('d912f5ad5bfce8621c3a0a00afd0333a0167f984703d1d11033c1269485c2b50','hex');
const origins=new Set(['https://hugslinks.com','https://hugslinks-web-build.netlify.app']);
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
export default async function(req,ctx){
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('Authorization')??'')?.[1];
 if(Date.now()>=expires||req.method!=='POST'||req.body!==null||!token||
   ctx?.site?.id!=='87e6d732-ba69-413e-a912-35550c6e5106'||ctx?.deploy?.context!=='production'||
   !origins.has(new URL(req.url).origin)||!timingSafeEqual(createHash('sha256').update(token).digest(),proof))
   return reply(404,{error:'unavailable'});
 const env=process.env;
 if(['HUGS_HOLD_OWNER_CHECKOUT_ENABLED','HUGS_HOLD_PAYMENT_HANDOFF_ENABLED','HUGS_HOLD_PILOT_DISPATCH_ENABLED'].some(k=>env[k]==='true'))
   return reply(409,{error:'standby_required'});
 if(!env.HUGS_HOLD_DATABASE_URL)return reply(503,{error:'database_connection_missing'});
 try{
   const {neon}=await import('@neondatabase/serverless');
   const sql=neon(env.HUGS_HOLD_DATABASE_URL,{fetchOptions:{signal:AbortSignal.timeout(8000)}});
   const [r]=await sql`SELECT current_user AS role,current_database() AS db,(SELECT count(*)::int FROM hugs_hold.orders) AS orders,(SELECT count(*)::int FROM hugs_hold.outbox) AS jobs`;
   if(r?.role!=='hugs_hold_service'||r.db!=='hugs_cards')return reply(409,{error:'database_identity_mismatch'});
   return reply(200,{connectionVerified:true,orders:r.orders,jobs:r.jobs,checkoutEnabled:false,dispatchEnabled:false});
 }catch{return reply(502,{error:'database_read_unavailable'});}
}
