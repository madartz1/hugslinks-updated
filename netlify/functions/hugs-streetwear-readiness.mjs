import {createHash,timingSafeEqual} from 'node:crypto';
import {STREETWEAR_KEYS,STREETWEAR_PINS,streetwearApi,streetwearSupplier} from '../function-libs/streetwear-supplier.mjs';
export function makeStreetwearReadiness({env=process.env,supplierFactory=streetwearSupplier}={}){
 return async(req,ctx)=>{
 const json=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 const auth=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization')??''),hash=env.HUGS_STREETWEAR_READINESS_SHA256??'';
 if(ctx?.site?.id!=='87e6d732-ba69-413e-a912-35550c6e5106'||!['deploy-preview','production'].includes(ctx?.deploy?.context)||req.method!=='POST'||
 !auth||!/^[a-f0-9]{64}$/.test(hash)||!timingSafeEqual(createHash('sha256').update(auth[1]).digest(),Buffer.from(hash,'hex')))return json(404,{error:'unavailable'});
 try{
 const supplier=supplierFactory({token:env.PRINTFUL_API_TOKEN});
 const byProduct={};
 for(const key of STREETWEAR_KEYS){
 const product=key.split(':')[0];(byProduct[product]??=[]).push({variantId:key,quantity:1});
 }
 const results={};
 await Promise.all(Object.entries(byProduct).map(async ([product,lines])=>{
 try{const items=await supplier.resolveVariants(lines);results[product]={verified:items.length,expected:lines.length};}catch(e){results[product]={verified:0,expected:lines.length,error:e.code??'unverified'};}
 }));
 const capFiles={};
 const api=streetwearApi({token:env.PRINTFUL_API_TOKEN});
 for(const [product,pin] of Object.entries(STREETWEAR_PINS))if(results[product]?.error==='SUPPLIER_ARTWORK_NOT_VERIFIED'){
  const r=await api('/store/products/'+pin.product);capFiles[product]=r.sync_variants.flatMap(v=>v.files.map(({id,filename,type,status})=>({id,filename,type,status})));
 }
 const shippingLines=Object.values(byProduct).filter(x=>results[x[0].variantId.split(':')[0]]?.verified>0).map(x=>x[0]);
 let shipping;
 try{
 const destination={country_code:'US',state_code:'NY',city:'New York',address1:'421 8th Avenue',zip:'10001'};
 const q=await supplier.quote({lines:shippingLines,destination,requestKey:'readiness'});
 const est=await supplier.estimate({lines:shippingLines,destination,method:'STANDARD'});
 shipping={standard:true,quoteCents:q.shippingCents,estimateShippingCents:est.shippingCents,supplierCostCents:est.totalCents};
 }catch(e){shipping={standard:false,error:e.code??'unverified'};}
 return json(200,{products:results,capFiles,shipping,checkoutOrOrderCreated:false});
 }catch{return json(503,{error:'supplier_unavailable'});}
 };
}
export default makeStreetwearReadiness();