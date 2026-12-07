import {vipAccountDatabase} from './_shared/vip-account-database.mjs';
import {productionVipRequest,vipLaunchEnabled,vipLiveStripeKey} from './_shared/vip-checkout-proof.mjs';
export default async function(request,context){
 let open=false;
 if(request.method==='GET'&&productionVipRequest(request,context,process.env)&&vipLaunchEnabled(process.env)&&vipLiveStripeKey(process.env)){
  try{
   const sql=vipAccountDatabase(request.url);
   if(sql){const [row]=await sql`SELECT reconciled_at IS NOT NULL AS ready FROM hugs_vip_control WHERE singleton`;open=row?.ready===true;}
  }catch{}
 }
 return Response.json({open},{headers:{'Cache-Control':'no-store'}});
}
