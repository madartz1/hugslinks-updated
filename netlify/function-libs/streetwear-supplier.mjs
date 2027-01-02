import {STREETWEAR_PRODUCTS, RETAIL_CENTS, lineDetail} from '../../app/hugs-bundle-model.mjs';
export const STREETWEAR_STORE=18621017;
export const STREETWEAR_KEYS=new Set(STREETWEAR_PRODUCTS.flatMap(p=>p.variants.map(v=>v.id)));
export const STREETWEAR_PINS=Object.freeze({
 'golden-new-york-hoodie':{product:515246040,file:1166358730,filename:'Gold-New-York-Shared-N-Transparent.png',model:'m2580',kind:'print'},
 'my-own-bread-hoodie':{product:515246366,file:1166360543,filename:'My-Own-Bread.png',model:'m2580',kind:'print'},
 'hugs-heart-snapback':{product:515247896,file:1166364791,filename:'HUGSLinks-House-Heart-Cap-Embroidery.png',model:'6089m',kind:'embroidery'},
 'golden-ny-snapback':{product:515249812,file:1166372394,filename:'Golden-NY-Monogram.png',model:'125-978',kind:'embroidery'}
});
const int=x=>Number.isSafeInteger(x)&&x>0;
const norm=x=>String(x??'').trim().toLowerCase();
const error=code=>{throw Object.assign(new Error(code),{code})};
export function streetwearApi({token,fetchImpl=fetch}) {
 if(typeof token!=='string'||token.length<16||/\s/.test(token))error('STREETWEAR_SUPPLIER_NOT_CONFIGURED');
 const reads=new Map();
 return async(path,payload,allowMissing=false)=>{
   if(!payload && !allowMissing && reads.has(path))return reads.get(path);
   if(!/^\/(?:store\/products\/\d+|products\/variant\/\d+|shipping\/rates|orders(?:\?confirm=false&update_existing=false|\/estimate-costs|\/@hgb-[a-f0-9]{28}|\/\d+\/confirm))$/.test(path))error('INVALID_SUPPLIER_ROUTE');
   const reply=await fetchImpl('https://api.printful.com'+path,{method:payload?'POST':'GET',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(7500),headers:{Accept:'application/json',Authorization:'Bearer '+token,'X-PF-Store-Id':String(STREETWEAR_STORE),...(payload?{'Content-Type':'application/json'}:{})},
      ...(payload?{body:JSON.stringify(payload)}:{})});
   const body=await reply.json();
   if(allowMissing&&reply.status===404&&body.code===404)return null;
   if(!reply.ok||body.code!==reply.status||!body.result)error('SUPPLIER_REQUEST_FAILED');
   if(!payload&&!allowMissing)reads.set(path,body.result);
   return body.result;
 };
}
export async function verifiedStreetwearVariants(lines,api){
 if(!Array.isArray(lines)||!lines.length||lines.length>12||new Set(lines.map(x=>x.variantId)).size!==lines.length||
 lines.some(l=>!STREETWEAR_KEYS.has(l.variantId)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>5))error('INVALID_STREETWEAR_CART');
 const requested=lines.map(l=>({l,detail:lineDetail(l),pin:STREETWEAR_PINS[lineDetail(l).product.id]}));
 const records=new Map(await Promise.all([...new Set(requested.map(x=>x.pin.product))].map(async id=>[id,await api('/store/products/'+id)])));
 const catalogIds=new Set();
 for(const {pin} of requested){
   const r=records.get(pin.product);
   if(r?.sync_product?.id!==pin.product||r.sync_product.is_ignored!==false||!Array.isArray(r.sync_variants)||r.sync_variants.length>8)error('SUPPLIER_PRODUCT_INVALID');
   for(const s of r.sync_variants)if(int(s.variant_id))catalogIds.add(s.variant_id);
 }
 const catalog=new Map(await Promise.all([...catalogIds].map(async id=>[id,await api('/products/variant/'+id)])));
 return requested.map(({l,detail,pin})=>{
   const variants=records.get(pin.product).sync_variants;
   const size=norm(detail.variant.size);
   const matches=variants.filter(s=>{
      const c=catalog.get(s.variant_id);
      return c?.variant?.id===s.variant_id&&norm(c.variant.color)==='black'&&(norm(c.variant.size)===size||(size==='one size'&&['one size fits all','one size fits most','osfa'].includes(norm(c.variant.size))))&&
        [c.product?.title,c.product?.model,c.variant.name].some(v=>norm(v).includes(pin.model));
   });
   const s=matches[0];
   if(matches.length!==1||!int(s.id)||s.sync_product_id!==pin.product||s.synced!==true||s.is_ignored!==false||
      s.availability_status!=='active'||(s.currency&&s.currency!=='USD')||s.retail_price!==(RETAIL_CENTS[detail.product.id]/100).toFixed(2)||
      !/^[A-Za-z0-9_-]{6,50}$/.test(s.external_id??''))error('SUPPLIER_VARIANT_UNAVAILABLE');
   const file=s.files?.filter(f=>f.id===pin.file&&f.filename===pin.filename&&f.status==='ok'&&
     (pin.kind==='embroidery'?['embroidery_front','embroidery','front','default'].includes(f.type):['front','default'].includes(f.type)));
   if(file?.length!==1)error('SUPPLIER_ARTWORK_NOT_VERIFIED');
   return {sku:l.variantId,quantity:l.quantity,syncVariantId:s.id,externalId:s.external_id};
 });
}
export function streetwearSupplier(config,{allowConfirmation=false}={}){
 const api=streetwearApi(config),resolveVariants=lines=>verifiedStreetwearVariants(lines,api);
 const cents=x=>{const m=/^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(String(x));return m?Number(m[1])*100+Number((m[2]??'').padEnd(2,'0')):null};
 return {resolveVariants,
   async quote({lines,destination,requestKey}) {
     const items=await resolveVariants(lines);
     const rates=await api('/shipping/rates',{recipient:destination,items:items.map(x=>({external_variant_id:x.externalId,quantity:x.quantity})),currency:'USD'});
     const standard=rates.filter(s=>s.id==='STANDARD'&&s.currency==='USD');
     if(standard.length!==1||!cents(standard[0].rate))error('SHIPPING_UNAVAILABLE');
     return {shippingCents:cents(standard[0].rate),currency:'USD',method:'STANDARD',source:'printful-rates',requestKey,quotedAt:Date.now()};
   },
   async estimate({lines,destination,method}) {
     if(method!=='STANDARD')error('SHIPPING_UNAVAILABLE');
     const items=await resolveVariants(lines),r=await api('/orders/estimate-costs',{shipping:method,recipient:{name:'Shipping estimate',...destination},items:items.map(i=>({sync_variant_id:i.syncVariantId,quantity:i.quantity}))});
     const c=r.costs,totalCents=cents(c?.total),shippingCents=cents(c?.shipping);
     if(c?.currency!=='USD'||!totalCents||!shippingCents||shippingCents>=totalCents)error('SUPPLIER_ESTIMATE_INVALID');
     return {currency:'USD',totalCents,shippingCents};
   },
   lookup:id=>api('/orders/@'+id,undefined,true),
   createDraft:payload=>api('/orders?confirm=false&update_existing=false',payload),
   confirm:id=>{if(!allowConfirmation||!int(id))error('CONFIRMATION_DISABLED');return api('/orders/'+id+'/confirm',{});}
 };
}
