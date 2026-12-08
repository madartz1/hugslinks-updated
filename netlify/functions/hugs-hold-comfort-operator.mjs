
import {createHash,timingSafeEqual} from 'node:crypto';
import {COMFORT_ORIGIN,COMFORT_SITE} from './_shared/hugs-hold-comfort-checkout.mjs';
const digest=Buffer.from('9db28d2be75dfb8f35c83b96d5275c830b400c7fec96f81f1fcd12f365c8d796','hex');
const recipient={name:'Comfort Quote Test',address1:'421 8th Avenue',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
const art=new URL('/assets/hugs-hold-comfort-bear-print.png',COMFORT_ORIGIN).href;
const items=[
  {id:'hugslinks-comfort-signature-v1',label:'HUGSLinks Signature Bear - Comfort Package Component',catalog:20425,price:'24.99',files:[{type:'front',url:art}]},
  {id:'hugslinks-comfort-mug-v1',label:'HUGSLinks 11 oz Mug - Comfort Package Component',catalog:1320,price:'18.99',files:[{type:'default',id:1135714435}]},
];
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
const answer=(s,o)=>Response.json(o,{status:s,headers});
function money(n){return /^\d{1,6}(\.\d{1,2})?$/.test(String(n))?Math.round(Number(n)*100):null;}
function pack(a){const cost=a?.costs;return cost?.currency==='USD'?{production:money(cost.subtotal),shipping:money(cost.shipping),supplierTax:money(cost.tax),total:money(cost.total)}:null;}
const pos=n=>Number.isSafeInteger(n)&&n>0;
function safePreview(v){try{const u=new URL(v);return u.protocol==='https:'&&(u.hostname==='files.cdn.printful.com'||u.hostname==='files.printful.com')&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function verify(o,i){
 const product=o?.sync_product, variant=o?.sync_variants?.[0];
 const file=variant?.files?.find(f=>f?.type==='default');
 return product?.external_id===i.id&&pos(product.id)&&o?.sync_variants?.length===1&&pos(variant.id)&&
 variant.variant_id===i.catalog&&variant.is_ignored===false&&variant.synced===true&&
 pos(file?.id)&&(i.files[0].id?file.id===i.files[0].id:file.url===art||file.filename==='hugs-hold-comfort-bear-print.png')?
 {productId:product.id,syncVariantId:variant.id,variantId:i.catalog,fileId:file.id,fileState:file.status,availability:variant.availability_status,mockup:safePreview(product.thumbnail_url)||safePreview(variant.files.find(x=>x.type==='preview')?.preview_url)}:null;
}
export default async function(req,ctx){
 const found=createHash('sha256').update((req.headers.get('Authorization')||'').replace(/^Bearer /,'')).digest();
 const url=new URL(req.url), task=url.searchParams.get('task');
 if(req.method!=='POST'||url.origin!==COMFORT_ORIGIN||ctx?.site?.id!==COMFORT_SITE||ctx?.deploy?.context!=='deploy-preview'||
 !timingSafeEqual(found,digest)||Date.now()>Date.parse('2026-12-08T06:15:00Z')||!['estimate','sync','check'].includes(task))return answer(404,{});
 const token=process.env.PRINTFUL_API_TOKEN;if(!token)return answer(503,{connected:false});
 let storeId;
 const pf=async(path,data)=>{
  try{const res=await fetch('https://api.printful.com'+path,{method:data?'POST':'GET',redirect:'error',
    signal:AbortSignal.timeout(5500),headers:{Authorization:'Bearer '+token,Accept:'application/json',
    ...(storeId?{'X-PF-Store-Id':String(storeId)}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    const result=await res.json();
    return {status:res.status,valid:result.code===res.status,result:res.ok?result.result:null,detail:typeof result?.error?.message==='string'?result.error.message.slice(0,180):null};
  }catch{return {status:0};}
 };
 const all=await pf('/stores');
 const stores=Array.isArray(all.result)?all.result.filter(x=>x.name==="hugslinks's Store"&&pos(x.id)):[];
 if(stores.length!==1)return answer(409,{storeLookup:all.status,exactStore:false});
 storeId=stores[0].id;
 const catalogItems=items.map(i=>({variant_id:i.catalog,quantity:1,files:i.files}));
 const estimate=async(items)=>pf('/orders/estimate-costs',{recipient,items,shipping:'STANDARD'});
 if(task==='estimate'){
  const [raw,mug]=await Promise.all([estimate(catalogItems),pf('/files/1135714435')]);
  return answer(200,{store:'manual-api',estimateStatus:raw.status,providerError:raw.detail,quote:pack(raw.result),
  mugFileStatus:mug.status,mugPrintReady:mug.result?.status==='ok'&&mug.result?.id===1135714435});
 }
 const statuses=await Promise.all(items.map(async i=>{
   const path='/store/products/@'+i.id;
   let res=await pf(path);
   const before=res.status;
   let wrote=false;
   if(task==='sync'&&res.status===404&&res.valid){
    const out=await pf('/store/products',{sync_product:{external_id:i.id,name:i.label},
     sync_variants:[{external_id:i.id+'-s',variant_id:i.catalog,retail_price:i.price,files:i.files}]});
    wrote=out.status===200;
    if(!wrote)return {variant:i.catalog,before,syncStatus:out.status,providerError:out.detail};
    res=await pf(path);
   }
   const v=res.result?.sync_variants?.[0], f=v?.files||[];
   return {variant:i.catalog,before,wrote,readStatus:res.status,mapping:verify(res.result,i),
     diagnostic:res.status===200?{product:res.result?.sync_product?.id,variantId:v?.variant_id,syncVariantId:v?.id,synced:v?.synced,ignored:v?.is_ignored,availability:v?.availability_status,files:f.map(a=>({id:a.id,type:a.type,state:a.status,
       originalMatch:a.url===art,filenameMatch:a.filename==='hugs-hold-comfort-bear-print.png',originalSource:typeof a.url==='string'?new URL(a.url).hostname:null}))}:null};
 }));
 let supplier=null;
 if(statuses.every(i=>i.mapping?.fileState==='ok')){
  const r=await estimate(statuses.map(i=>({sync_variant_id:i.mapping.syncVariantId,quantity:1})));
  supplier={status:r.status,quote:pack(r.result)};
 }
 return answer(200,{store:'manual-api',statuses,supplier,ordersCreated:0});
}
