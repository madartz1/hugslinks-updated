import {printfulCatalog,printfulItems} from "../../app/gift-printful-catalog.mjs";
import {createHash,timingSafeEqual} from "node:crypto";
import {cents,preflight} from "./_gift-stack/printful-preflight.mjs";

const siteId="87e6d732-ba69-413e-a912-35550c6e5106";
const productIds=[19,71];
function isOperator(request,env) {
 const expected=env.GIFT_PRINTFUL_PREFLIGHT_TOKEN;
 const previewDigest="a6454507725a314c257c2e3e0113afa2e529853cdb6ea5fb65774dc821c7a691";
 const candidate=(request.headers.get("authorization")??"").match(/^Bearer ([A-Za-z0-9_-]{32,128})$/)?.[1];
 if(expected===undefined&&Date.now()>=Date.parse("2026-12-06T23:30:00Z"))return false;
 if(!candidate||expected!==undefined&&(typeof expected!=="string"||!(/^[A-Za-z0-9_-]{32,128}$/).test(expected)))return false;
 const digest=s=>createHash("sha256").update(s).digest();
 return timingSafeEqual(digest(candidate),expected?digest(expected):Buffer.from(previewDigest,"hex"));
}
function json(body,status=200) {return Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}

async function pf(path,token,storeId,body,fetcher){
 // Allow only fixed catalog/file paths and the two documented estimates. No order endpoint.
 const read=/^(?:products|mockup-generator\/printfiles|files)\/[1-9][0-9]*$/;
 const quote=["shipping/rates","orders/estimate-costs"];
 if(body ? !quote.includes(path) : !read.test(path))throw new Error("Printful endpoint denied");
 const r=await fetcher("https://api.printful.com/"+path,{method:body?"POST":"GET",headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(storeId?{"X-PF-Store-Id":storeId}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000),redirect:"error"});
 if(!r.ok)return {code:r.status};
 let d;try{d=await r.json();}catch{return {code:r.status};}
 return {code:r.status,data:d?.result};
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
async function bundle(token,storeId,pf) {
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
export async function findRegisteredArtworkIds(keys,readCurrent,readPinned){
 const idOf=record=>record?.state==="accepted"&&Number.isSafeInteger(record.id)&&record.id>0?record.id:undefined;
 const pairs=await Promise.all([...new Set(keys)].filter(key=>key==="mug"||key==="tee").map(async key=>{
  const path="register/"+key;
  const current=idOf(await Promise.resolve().then(()=>readCurrent(path)).catch(()=>null));
  return [key,current??idOf(await Promise.resolve().then(()=>readPinned(path)).catch(()=>null))];
 }));
 return Object.fromEntries(pairs);
}
async function readRegisteredFileIds(keys){
 const {getDeployStore}=await import("@netlify/blobs");
 const name="gift-artwork-private-v1", options={type:"json",consistency:"strong"};
 const store=getDeployStore({name,consistency:"strong"});
 // Preview #80 is recreated after commits; read only the original private registrations
 // if the current deploy has none. preflight always revalidates file IDs with Printful.
 return findRegisteredArtworkIds(keys,path=>store.get(path,options),
  path=>getDeployStore(name,{deployID:"6b15cd8a718f7694e825aad9",siteID:siteId,consistency:"strong"}).get(path,options));
}
export function makeHandler({fetcher=fetch,env=process.env,readFileIds=readRegisteredFileIds}={}){
 let cached,inflight;
 const pendingEstimates=new Map();
 const supplier=(path,token,storeId,body)=>pf(path,token,storeId,body,fetcher);
 return async (request,context)=>{
 const u=new URL(request.url);
 if(context?.site?.id!==siteId||context?.deploy?.context!=="deploy-preview"||u.hostname!=="deploy-preview-80--hugslinks-web-build.netlify.app")return json({ok:false},404);
 if(request.method!=="GET")return json({ok:false},405);
 const operator=isOperator(request,env);
 const estimate=u.searchParams.get("estimate")==="1";
 if(estimate&&!operator)return json({ok:false,error:"Operator authorization required."},403);
 const packageId=u.searchParams.get("package"),size=u.searchParams.get("size")??undefined;
 const items=printfulItems(packageId,size);
 if(!items)return json({ok:false,error:"No Printful mapping for that package selection."},400);
 const token=env.PRINTFUL_API_TOKEN?.trim();
 const rawStore=env.PRINTFUL_STORE_ID?.trim();
 const storeId=rawStore&&/^\d+$/.test(rawStore)?rawStore:null;
 if(!cached||cached.until<Date.now()){
  inflight??=bundle(token,storeId,supplier).then(data=>{cached={data,until:Date.now()+300000};}).finally(()=>{inflight=null;});
  await inflight;
 }
 const mapped=items.map(v=>cached.data.variants[v.variantId]).filter(Boolean);
 let quote={status:"not_checked"};
 if(token&&mapped.length===items.length&&mapped.every(v=>v.usAvailability==="in_stock")){
  try{
   const q=await supplier("shipping/rates", token,storeId,{recipient:{country_code:"US",state_code:"NY",city:"New York",zip:"10001"},items:items.map(v=>({variant_id:v.variantId,quantity:1})),currency:"USD"});
   const rates=Array.isArray(q.data)?q.data.filter(x=>x.currency==="USD"&&cents(x.rate)!==null):[];
   const best=rates.sort((a,b)=>cents(a.rate)-cents(b.rate))[0];
   quote=best?{status:"estimated",destination:"New York, NY 10001",shippingCents:cents(best.rate),currency:"USD",minDeliveryDays:best.minDeliveryDays??null,maxDeliveryDays:best.maxDeliveryDays??null}:{status:"unavailable",upstreamStatus:q.code};
  }catch{quote={status:"unavailable"};}
 }
 const verified=mapped.length===items.length && mapped.every(v=>v.baseCents!==null);
 const options={items,mapped,token,storeId,env,pf:supplier,estimate,readFileIds};
 // Deduplicate concurrent public preview checks for the same allowlisted variant set.
 const key=items.map(v=>v.variantId).join(",");
 let readiness;
 if(estimate){
  if(!pendingEstimates.has(key))pendingEstimates.set(key,preflight(options).finally(()=>pendingEstimates.delete(key)));
  readiness=await pendingEstimates.get(key);
 }else readiness=await preflight(options);
 const response={ok:verified,mode:"catalog_preview",provider:"Printful",packageId,items:mapped,templateStatus:cached.data.templateStatus,quote,
  ...(operator?{preflight:readiness}:{mappingReady:verified}),
  storeProductSynced:false,salesEnabled:false};
 return json(response,verified?200:503);
 };
}
export default makeHandler();
