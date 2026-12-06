// No customer or artist information. The destination is a public NYC landmark.
const address=Object.freeze({name:"HUGSLinks quote fixture",address1:"350 Fifth Avenue",city:"New York",state_code:"NY",country_code:"US",zip:"10118"});
const itemEnv=Object.freeze({mug:"GIFT_PRINTFUL_MUG_FILE_ID",tee:"GIFT_PRINTFUL_TEE_FILE_ID"});
const estimatePath="orders/estimate-costs";

export function cents(value) {
 if(typeof value!=="number"&&typeof value!=="string")return null;
 const s=String(value).trim();
 if(!/^\d{1,5}(?:\.\d{1,16})?$/.test(s))return null;
 const [d,fraction=""]=s.split(".");
 const [a,b,c]=fraction.padEnd(3,"0");
 // Supplier USD prices can carry sub-cent precision. Decimal half-up avoids binary float error.
 return Number(d)*100+Number(a+b)+(c>="5"?1:0);
}
function fileId(value) {
 const s=String(value??'').trim();
 const n=Number(s);
 return /^[1-9][0-9]{0,14}$/.test(s??"")&&Number.isSafeInteger(n)?n:null;
}
function printType(item) {
 // Printful defaults the first print placement when type is omitted for a catalog order.
 return item.key==="tee"?"front":"default";
}
function matchesFile(data,line) {
 const t=line.template;
 return data?.status==="ok"&&data.mime_type==="image/png"&&
   Number(data.width)===t.widthPx&&Number(data.height)===t.heightPx&&Number(data.dpi)>=t.dpi;
}
function shippingFormat(costs){
 if(!Object.hasOwn(costs,"shipping"))return "missing";
 const value=costs.shipping;
 if(value===null)return "null";
 if(typeof value==="number")return Number.isFinite(value)?"unusable_number":"nonfinite_number";
 if(typeof value==="string")return value.trim()?"unusable_string":"empty_string";
 if(Array.isArray(value))return "array";
 return typeof value==="object"?"object":"other";
}
async function sameDestinationShipping({pf,token,storeId,orderItems}){
 try{
  const rate=await pf("shipping/rates",token,storeId,{
   recipient:address,items:orderItems.map(({variant_id,quantity})=>({variant_id,quantity})),currency:"USD"
  });
  if(rate?.code!==200||!Array.isArray(rate.data))return null;
  const usd=rate.data.filter(r=>r?.currency==="USD"&&cents(r?.rate)!==null);
  const selected=usd.sort((a,b)=>cents(a.rate)-cents(b.rate))[0];
  if(!selected)return null;
  const days=value=>Number.isSafeInteger(value)&&value>=0&&value<=365?value:null;
  return {source:"printful_shipping_rates",method:"lowest_available",shippingCents:cents(selected.rate),currency:"USD",
   minDeliveryDays:days(selected.minDeliveryDays),maxDeliveryDays:days(selected.maxDeliveryDays)};
 }catch{return null;}
}
function safeCentiEstimate(data) {
 const costs=data?.costs;
 if(costs?.currency!=="USD")return null;
 const fields={subtotalCents:cents(costs.subtotal),shippingCents:cents(costs.shipping),taxCents:cents(costs.tax),totalCents:cents(costs.total)};
 if(Object.values(fields).some(v=>v===null)||fields.totalCents<fields.subtotalCents)return null;
 return {currency:"USD",...fields};
}

// pf is the fixed-host Printful adapter. The only write-shaped request below is
// the explicitly non-mutating estimate endpoint, never POST /orders.
export async function preflight({items,mapped,token,storeId,env,pf,estimate,readFileIds=async()=>({})}) {
 const base={artworkConfigured:false,orderCreated:false,paymentTaken:false,estimate:null};
 const lines=items.map((item,i)=>({...item,template:mapped[i]?.template}));
 let ids={};
 if(estimate&&token){
  try{ids=await readFileIds(lines.map(item=>item.key));}catch{/* Environment fallback is safe. */}
 }
 const resolveId=key=>Object.hasOwn(itemEnv,key)?fileId(ids?.[key])??fileId(env[itemEnv[key]]):null;
 const artworkConfigured=lines.every(item=>!!resolveId(item.key));
 const result=(status,more={})=>({...base,artworkConfigured,status,...more});
 if(!estimate)return result("not_requested");
 if(!token)return result("supplier_not_configured");
 if(!artworkConfigured)return result("artwork_file_ids_missing");
 if(mapped.length!==items.length||mapped.some((v,i)=>v.variantId!==items[i].variantId||v.usAvailability!=="in_stock"||!v.template))return result("variant_or_template_unavailable");
 // Art stays in the authorized Printful store. No signed source URLs, file IDs, or metadata are returned to the browser.
 let metadata;
 try {
  metadata=await Promise.all(lines.map(item=>pf("files/"+resolveId(item.key),token,storeId)));
 }catch{return result("artwork_validation_unavailable");}
 if(metadata.some(r=>r.code!==200))return result("artwork_validation_unavailable");
 if(metadata.some((r,i)=>Number(r.data?.id)!==resolveId(lines[i].key)||!matchesFile(r.data,lines[i])))return result("artwork_template_mismatch");
 const orderItems=lines.map(item=>({
  variant_id:item.variantId,quantity:1,
  files:[{id:resolveId(item.key),type:printType(item)}],
 }));
 try {
  const response=await pf(estimatePath,token,storeId,{shipping:"STANDARD",recipient:address,items:orderItems});
  const code=response?.code;
  if(!Number.isInteger(code)||code<200||code>299){
   const category=code===401||code===403?"authorization_rejected":code===400||code===422?"request_rejected":code===429?"rate_limited":Number.isInteger(code)&&code>=500?"supplier_service_error":"supplier_response_unavailable";
   return result("estimate_unavailable",{diagnostic:{category,...(Number.isInteger(code)&&code>=100&&code<=599?{supplierHttpStatus:code}:{})}});
  }
  const formatted=safeCentiEstimate(response.data);
  if(formatted)return result("printful_estimate",{estimate:formatted,fixtureDestination:"New York, NY 10118"});
  const costs=response.data?.costs;
  const invalid=costs&&["subtotal","shipping","tax","total"].filter(key=>cents(costs[key])===null);
  const category=!costs?"costs_missing":costs.currency!=="USD"?"currency_unusable":invalid.length?"amounts_unusable":"inconsistent_totals";
  const diagnostic={category,supplierHttpStatus:code,...(category==="amounts_unusable"?{fields:invalid}:{})};
  if(category==="amounts_unusable"&&invalid.includes("shipping")){
   diagnostic.shippingFormat=shippingFormat(costs);
   const quote=await sameDestinationShipping({pf,token,storeId,orderItems});
   if(quote)return result("printful_partial_estimate",{
    diagnostic,fixtureDestination:"New York, NY 10118",
    productionEstimate:cents(costs.subtotal)===null?null:{source:"printful_estimate_costs",subtotalCents:cents(costs.subtotal),currency:"USD"},
    shippingQuote:quote,
    // No amount was calculated for total or tax using a separately quoted shipping option.
   });
  }
  return result("estimate_unavailable",{diagnostic});
 }catch{return result("estimate_unavailable",{diagnostic:{category:"request_failed"}});}
}
