import { catalogPayload } from '../function-libs/master-card-catalog.mjs';
export default function(request){
 if(request.method!=='GET')return Response.json({ok:false},{status:405,headers:{Allow:'GET','Cache-Control':'no-store'}});
 return Response.json(catalogPayload(),{headers:{'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff'}});
}
