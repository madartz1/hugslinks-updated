import { lineDetail } from '../../app/hugs-bundle-model.mjs';
import { bundleSupplier } from './hugs-bundle-supplier.mjs';

// Quote helper only. Never creates or confirms an order.
const states = new Set('AL AZ AR CA CO CT DE DC FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const endpoint='https://api.printful.com/shipping/rates';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const strip=(v,max)=>typeof v==='string'&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():'';
export function printfulShippingInput({lines, destination}={}) {
 const state=strip(destination?.state_code,2).toUpperCase(), zip=strip(destination?.zip,10);
 const address1=strip(destination?.address1,120), city=strip(destination?.city,80);
 if(destination?.country_code!=='US'||!states.has(state)||!/^\d{5}(?:-\d{4})?$/.test(zip)||zip.startsWith('00000')||!city||!address1)fail('INVALID_DESTINATION');
 const recipient={address1,city,state_code:state,zip,country_code:'US'};
 if(destination.address2 != null && destination.address2!=='') {
  const v=strip(destination.address2,120);
  if(!v) fail('INVALID_DESTINATION');
  recipient.address2=v;
 }
 if(!Array.isArray(lines)||lines.length<1||lines.length>12)fail('INVALID_PRODUCTS');
 const found=new Set();
 const items=lines.map(row=>{
  const id=row?.variantId;
  if(!id || !lineDetail(row) || found.has(id) || !Number.isInteger(row.quantity) || row.quantity<1 || row.quantity>5) fail('INVALID_PRODUCTS');
  found.add(id);
  return {sku:id,quantity:row.quantity};
 });
 return {recipient,items,currency:'USD',locale:'en_US'};
}
function resolver(config) {
 const { token, storeId, variants, fetchImpl = fetch } = config;
 return bundleSupplier({token, storeId, variants, request: fetchImpl}).resolveVariants;
}

// Rates only, with verified store variants, never with a client-provided variant ID.
export async function quoteMappedPrintfulBundle(input,config={}) {
 const body=printfulShippingInput(input);
 const resolve=resolver(config);
 const mapped=await resolve(input.lines);
 body.items=mapped.map(({sku,quantity})=>({external_variant_id:config.variants[sku].externalId,quantity}));
 return requestRate(body,config);
}
async function requestRate(body,{token,storeId,fetchImpl=fetch}) {
 let r;
 try {
  r=await fetchImpl(endpoint,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000),
   headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'X-PF-Store-Id':String(storeId)},
   body:JSON.stringify(body)});
 } catch { fail('QUOTE_UNAVAILABLE'); }
 if(!r.ok) fail(r.status===401||r.status===403 ? 'QUOTE_ACCESS_DENIED':'QUOTE_UNAVAILABLE');
 let x;
 try { x=await r.json(); } catch{fail('QUOTE_INVALID');}
 if(x?.code!==200 || !Array.isArray(x.result))fail('QUOTE_INVALID');
 const standard=x.result.filter(a=>a?.id==='STANDARD');
 if(standard.length!==1)fail('STANDARD_UNAVAILABLE');
 const s=standard[0], amount=typeof s.rate==='string'?s.rate.match(/^(\d{1,4})(?:\.(\d{1,2}))?$/):null;
 if(s.currency!=='USD'||!amount)fail('QUOTE_INVALID');
 const shippingCents=Number(amount[1])*100+Number((amount[2]||'').padEnd(2,'0'));
 if(shippingCents<1)fail('QUOTE_INVALID');
 return {shippingCents,currency:'USD',method:'STANDARD',canCheckout:false,source:'printful-rates'};
}

// Printful's estimate-costs API computes merchant production, shipping and tax
// without creating or confirming any order. Only store-backed variants are sent.
export async function estimateMappedPrintfulBundle({lines,destination,method},config={}) {
 if(method!=='STANDARD')fail('STANDARD_UNAVAILABLE');
 const {recipient}=printfulShippingInput({lines,destination});
 const variants=await resolver(config)(lines);
 const {token,storeId,fetchImpl=fetch}=config;
 let response,body;
 try{
  response=await fetchImpl('https://api.printful.com/orders/estimate-costs',{
   method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7500),
   headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,
     'X-PF-Store-Id':String(storeId)},
   body:JSON.stringify({shipping:method,recipient:{name:'Shipping estimate',...recipient},
     items:variants.map(({syncVariantId,quantity})=>({sync_variant_id:syncVariantId,quantity}))})
  });
  body=await response.json();
 }catch{fail('SUPPLIER_ESTIMATE_UNAVAILABLE');}
 if(!response.ok||body?.code!==200)fail('SUPPLIER_ESTIMATE_UNAVAILABLE');
 const cost=body.result?.costs;
 const toCents=value=>typeof value==='string'&&/^\d{1,5}\.\d{2}$/.test(value)
  ? Number(value.replace('.','')) : null;
 const totalCents=toCents(cost?.total), shippingCents=toCents(cost?.shipping);
 if(cost?.currency!=='USD'||!totalCents||shippingCents===null||shippingCents>=totalCents)
  fail('SUPPLIER_ESTIMATE_INVALID');
 return {currency:'USD',totalCents,shippingCents};
}
