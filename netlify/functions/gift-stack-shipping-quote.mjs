import {createHmac,randomBytes} from "node:crypto";
import {printfulItems} from "../../app/gift-printful-catalog.mjs";
import {SITE_ID,boundedBody} from "./_gift-stack/stripe.mjs";
import {cents} from "./_gift-stack/printful-preflight.mjs";

const ORIGIN="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const RATE_API="https://api.printful.com/shipping/rates";
const STATES=new Set("AL AZ AR CA CO CT DC DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const SIZES=new Set(["S","M","L","XL","2XL"]);
// Quote only documented consumer shipment services; do not choose a pickup offer.
const SERVICES=new Set(["STANDARD","ECONOMY","EXPRESS","OVERNIGHT"]);
const CITY=/^[\p{L}][\p{L} .’'-]*[\p{L}.]$/u;
const flags=Object.freeze({
 mode:"supplier_shipping_preview",supplier:"Printful",estimateOnly:true,
 finalCheckoutShipping:false,supplierTaxIncluded:false,orderCreated:false,liveCharge:false
});
const reply=(status,value,headers={})=>Response.json(value,{status,headers:{"Cache-Control":"private, no-store",
 "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",...headers}});
const error=(status,code,headers)=>reply(status,{ok:false,error:code},headers);
const exactKeys=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join(",")===keys;

function destination(x){
 if(!exactKeys(x,"city,countryCode,postalCode,stateCode")||x.countryCode!=="US"||!STATES.has(x.stateCode)||
    typeof x.postalCode!=="string"||!(/^[0-9]{5}$/).test(x.postalCode)||typeof x.city!=="string")return null;
 const city=x.city.trim().normalize("NFC").replace(/ {2,}/g," ");
 if(city.length<2||city.length>64||!CITY.test(city))return null;
 const zip=x.postalCode, prefix=Number(zip.slice(0,3));
 // Exclude overseas/territorial, military and Alaska/Hawaii groups even when a caller
 // substitutes a supported state code. This is not an address-validation service.
 if(prefix<5||prefix>=6&&prefix<=9||prefix>=90&&prefix<=99||prefix===340||
    prefix>=962&&prefix<=969||prefix>=995)return null;
 return {country_code:"US",state_code:x.stateCode,zip,city};
}
function parseRate(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>50)return null;
 const amounts=rows.flatMap(r=>{
  if(r?.currency!=="USD"||!SERVICES.has(r.id))return [];
  const shippingCents=cents(r.rate);
  return shippingCents!==null&&shippingCents<=25000?[{r,shippingCents}]:[];
 });
 const best=amounts.sort((a,b)=>a.shippingCents-b.shippingCents)[0];
 if(!best)return null;
 const {minDeliveryDays:min,maxDeliveryDays:max}=best.r;
 const validDays=Number.isSafeInteger(min)&&Number.isSafeInteger(max)&&min>=0&&max<=90&&min<=max;
 return {currency:"USD",shippingCents:best.shippingCents,minDeliveryDays:validDays?min:null,
  maxDeliveryDays:validDays?max:null,method:"lowest_available"};
}
export const config={rateLimit:{windowLimit:6,windowSize:60,aggregateBy:["ip","domain"]}};
export function makeWarmGiftShippingQuote({env=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const salt=randomBytes(32),inflight=new Map();
 let windowStart=0,windowHits=0;
 async function fetchRate(recipient,items,token,storeId){
  try{
   // This POST computes a rate only. No orders or estimates for supplier tax are sent.
   // The destination never enters a URL, application log, or persistent store.
   const upstream=await fetcher(RATE_API,{method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json",
     ...(storeId?{"X-PF-Store-Id":storeId}:{})},
    body:JSON.stringify({recipient,items:items.map(({variantId})=>({variant_id:variantId,quantity:1})),currency:"USD"})});
   if(upstream.status===429)return {status:429,error:"rate_limited"};
   if(upstream.status===400||upstream.status===422)return {status:422,error:"destination_not_quoted"};
   if(!upstream.ok)return {status:503,error:"quote_unavailable"};
   const quote=parseRate((await upstream.json())?.result);
   return quote?{status:200,quote}:{status:422,error:"destination_not_quoted"};
  }catch{return {status:503,error:"quote_unavailable"};}
 }
 return async (req,ctx)=>{
  if(ctx?.site?.id!==SITE_ID||ctx?.deploy?.context!=="deploy-preview"||new URL(req.url).origin!==ORIGIN)
   return error(404,"not_available");
  if(req.method!=="POST")return error(405,"method_not_allowed",{Allow:"POST"});
  if(req.headers.get("origin")!==ORIGIN)return error(403,"same_origin_required");
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??""))return error(415,"json_required");
  let input;
  try{input=JSON.parse((await boundedBody(req,1024)).toString("utf8"));}catch{return error(400,"invalid_payload");}
  if(!exactKeys(input,"destination,size"))return error(400,"invalid_payload");
  if(!SIZES.has(input.size))return error(422,"invalid_size");
  const recipient=destination(input.destination);
  if(!recipient)return error(422,"invalid_destination");
  const items=printfulItems("warm-hug",input.size);
  if(!Array.isArray(items)||items.length!==2||items[0]?.key!=="tee"||items[1]?.key!=="mug"||
   items.some(i=>!Number.isSafeInteger(i.variantId)||i.variantId<=0))return error(503,"supplier_mapping_unavailable");
  const token=env.PRINTFUL_API_TOKEN?.trim(),storeId=env.PRINTFUL_STORE_ID?.trim();
  if(!token||/[\r\n]/.test(token)||storeId&&!/^[1-9][0-9]*$/.test(storeId))return error(503,"quote_unavailable");
  // No raw destination or completed rates kept: project-private, salted in-flight hash only.
  const key=createHmac("sha256",salt).update(JSON.stringify([input.size,recipient])).digest("hex");
  let pending=inflight.get(key);
  if(!pending){
   const time=now();
   if(time-windowStart>=60000||time<windowStart){windowStart=time;windowHits=0;}
   if(inflight.size>=3||windowHits>=18)return error(429,"rate_limited",{"Retry-After":"60"});
   windowHits++;
   pending=fetchRate(recipient,items,token,storeId).finally(()=>inflight.delete(key));
   inflight.set(key,pending);
  }
  const result=await pending;
  return result.quote?reply(200,{ok:true,...flags,...result.quote}):error(result.status,result.error);
 };
}
export default makeWarmGiftShippingQuote();
