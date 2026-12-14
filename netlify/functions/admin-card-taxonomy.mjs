import { timingSafeEqual } from 'node:crypto';
import { ownerCatalogReport } from '../function-libs/master-card-catalog.mjs';

const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function createOwnerTaxonomyHandler({token=()=>process.env.HUGS_ADMIN_TOKEN,report=ownerCatalogReport}={}){
 return request=>{
  if(request.method!=='GET')return response({ok:false,error:'Method not allowed.'},405);
  const authorization=request.headers.get('Authorization')||'', secret=token();
  if(!secret||!authorization.startsWith('Bearer ')||authorization.length>2048)return response({ok:false,error:'Owner Workspace sign-in required.'},401);
  const supplied=Buffer.from(authorization.slice(7).trim()),expected=Buffer.from(secret);
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return response({ok:false,error:'Owner Workspace sign-in required.'},401);
  return response({ok:true,...report()});
 };
}
export default createOwnerTaxonomyHandler();
