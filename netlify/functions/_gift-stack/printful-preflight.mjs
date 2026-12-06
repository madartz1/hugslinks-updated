// No customer or artist information. The destination is a public NYC landmark.
const address=Object.freeze({name:"HUGSLinks quote fixture",address1:"350 Fifth Avenue",city:"New York",state_code:"NY",country_code:"US",zip:"10118"});
const itemEnv=Object.freeze({mug:"GIFT_PRINTFUL_MUG_FILE_ID",tee:"GIFT_PRINTFUL_TEE_FILE_ID"});
const estimatePath="orders/estimate-costs";

export function cents(value) {
 const s=String(value??"");
 if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(s))return null;
 const [d,c=""]=s.split(".");
 return Number(d)*100+Number(c.padEnd(2,"0"));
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
  return result("estimate_unavailable",{diagnostic:{category,supplierHttpStatus:code,...(category==="amounts_unusable"?{fields:invalid}:{})}});
 }catch{return result("estimate_unavailable",{diagnostic:{category:"request_failed"}});}
}
