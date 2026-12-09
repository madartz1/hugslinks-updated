import {vipAccountDatabase} from './_shared/vip-account-database.mjs';
import {productionVipRequest} from './_shared/vip-checkout-proof.mjs';

const LIMIT=3333;
const headers={'Cache-Control':'public, max-age=0, s-maxage=45'};
const unavailable=()=>Response.json({available:false},{status:503,headers:{'Cache-Control':'no-store'}});
export function makeMemberCount({env=process.env,database=vipAccountDatabase}={}){
 return async (request,context)=>{
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET','Cache-Control':'no-store'}});
  if(!productionVipRequest(request,context,env))return unavailable();
  try{
   const sql=database(request.url,env);
   if(!sql)return unavailable();
   const [row]=await sql`SELECT count(*)::integer AS issued FROM hugs_vip_number_claims`;
   const issued=row?.issued;
   if(!Number.isInteger(issued)||issued<0||issued>LIMIT)return unavailable();
   // Counts are lifetime issued numbers, including retired credentials. IDs are never returned.
   return Response.json({issued,limit:LIMIT},{headers});
  }catch{return unavailable();}
 };
}
export default makeMemberCount();
