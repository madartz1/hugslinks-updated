import {printfulCatalog,printfulItems} from "../../app/gift-printful-catalog.mjs";

const siteId="87e6d732-ba69-413e-a912-35550c6e5106";
const productIds=[19,71];
let cached,inflight;

function json(body,status=200) {return Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}

async function pf(path,token,storeId,body){
 // All paths are constructed from fixed known product IDs. POST is used only for the quote, never an order.
 const r=await fetch("https://api.printful.com/"+path,{method:body?"POST":"GET",headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(storeId?{"X-PF-Store-Id":storeId}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000),redirect:"error"});
 if(!r.ok)return {code:r.status};
 const d=await r.json();
 return {code:r.status,data:d.result};
}
function cents(value) {
 const s=String(value??"");
 if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(s))return null;
 return Math.round(Number(s)*100);
}
function selectTemplate(data,variantId,placement){
 const a=data?.available_placements??{};
 const key=[placement,...(placement==="default"?["default","front"]:[])].find(v=>Object.hasOwn(a,v));
 if(!key)return null;
 const id=data?.variant_printfiles?.find(v=>Number(v.variant_id)===variantId)?.placements?.[key];
 const f=data?.printfiles?.find(p=>Number(p.printfile_id)===Number(id));
 if(!f||![f.width,f.height,f.dpi].every(x=>Number.isInteger(Number(x))&&Number(x)>0))return null;
 return {placement:key,widthPx:Number(f.width),heightPx:Number(f.height),dpi:Number(f.dpi)};
}
async function bundle(token,storeId) {
 const catalog=await Promise.all(productIds.map(id=>pf("products/"+id,null,null).catch(()=>({code:0}))));
 const templates=await Promise.all(productIds.map((id,i)=>token?pf("mockup-generator/printfiles/"+id,token,storeId).catch(()=>({code:0})):({code:0})));
 const variants={};
 for(const [i,key] of ["mug","tee"].entries()){
  const spec=printfulCatalog[key], p=catalog[i].data;
  if(Number(p?.product?.id)!==spec.productId||!Array.isArray(p.variants))continue;
  for(const id of Object.values(spec.variants)){
   const v=p.variants.find(v=>Number(v.id)===id && v.color==="White");
   if(v)variants[id]={variantId:id,productId:spec.productId,item:key,size:v.size,baseCents:cents(v.price),usAvailability:v.availability_status?.find(s=>s.region==="US")?.status??"unknown",template:selectTemplate(templates[i].data,id,spec.placement)};
  }
 }
 return {variants,templateStatus:{mug:templates[0].code,tee:templates[1].code}};
}
export default async (request,context)=>{
 const u=new URL(request.url);
 if(context?.site?.id!==siteId||context?.deploy?.context!=="deploy-preview"||u.hostname!=="deploy-preview-80--hugslinks-web-build.netlify.app")return json({ok:false},404);
 if(request.method!=="GET")return json({ok:false},405);
 const packageId=u.searchParams.get("package"),size=u.searchParams.get("size")??undefined;
 const items=printfulItems(packageId,size);
 if(!items)return json({ok:false,error:"No Printful mapping for that package selection."},400);
 const token=process.env.PRINTFUL_API_TOKEN?.trim();
 const rawStore=process.env.PRINTFUL_STORE_ID?.trim();
 const storeId=rawStore&&/^\d+$/.test(rawStore)?rawStore:null;
 if(!cached||cached.until<Date.now()){
  inflight??=bundle(token,storeId).then(data=>{cached={data,until:Date.now()+300000};}).finally(()=>{inflight=null;});
  await inflight;
 }
 const mapped=items.map(v=>cached.data.variants[v.variantId]).filter(Boolean);
 let quote={status:"not_checked"};
 if(token&&mapped.length===items.length&&mapped.every(v=>v.usAvailability==="in_stock")){
  try{
   const q=await pf("shipping/rates", token,storeId,{recipient:{country_code:"US",state_code:"NY",city:"New York",zip:"10001"},items:items.map(v=>({variant_id:v.variantId,quantity:1})),currency:"USD"});
   const rates=Array.isArray(q.data)?q.data.filter(x=>x.currency==="USD"&&cents(x.rate)!==null):[];
   const best=rates.sort((a,b)=>cents(a.rate)-cents(b.rate))[0];
   quote=best?{status:"estimated",destination:"New York, NY 10001",shippingCents:cents(best.rate),currency:"USD",minDeliveryDays:best.minDeliveryDays??null,maxDeliveryDays:best.maxDeliveryDays??null}:{status:"unavailable",upstreamStatus:q.code};
  }catch{quote={status:"unavailable"};}
 }
 const verified=mapped.length===items.length && mapped.every(v=>v.baseCents!==null);
 return json({ok:verified,mode:"catalog_preview",provider:"Printful",packageId,items:mapped,templateStatus:cached.data.templateStatus,quote,storeProductSynced:false,salesEnabled:false},verified?200:503);
};
