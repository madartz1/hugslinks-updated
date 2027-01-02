import test from 'node:test';
import assert from 'node:assert/strict';
import {STREETWEAR_PRODUCTS,RETAIL_CENTS} from '../app/hugs-bundle-model.mjs';
import {STREETWEAR_PINS,verifiedStreetwearVariants} from '../netlify/function-libs/streetwear-supplier.mjs';
import {makeStreetwearCheckout} from '../netlify/functions/hugs-streetwear-checkout.mjs';
test('all 18 streetwear variant IDs are unique',()=>assert.equal(new Set(STREETWEAR_PRODUCTS.flatMap(p=>p.variants.map(v=>v.id))).size,18));
test('wrong artwork cannot pass supplier verification',async()=>{
 const p=STREETWEAR_PRODUCTS[3],v=p.variants[0],pin=STREETWEAR_PINS[p.id],line={variantId:v.id,quantity:1};
 const row={id:1,variant_id:2,sync_product_id:pin.product,synced:true,is_ignored:false,availability_status:'active',currency:'USD',retail_price:(RETAIL_CENTS[p.id]/100).toFixed(2),external_id:'test-sku',files:[{id:pin.file,filename:pin.filename,status:'ok',type:'embroidery_front_large'}]};
 const api=async path=>path.startsWith('/store')?{sync_product:{id:pin.product,is_ignored:false},sync_variants:[row]}:{variant:{id:2,color:'Black',size:'One size fits all',name:pin.model}};
 assert.equal((await verifiedStreetwearVariants([line],api)).length,1);
 row.files[0].id=-1;await assert.rejects(verifiedStreetwearVariants([line],api),/ARTWORK/);
});
test('unconfigured live checkout cannot touch payment or suppliers',async()=>{
 const handler=makeStreetwearCheckout({env:{},dependencies:()=>assert.fail('must not run')});
 const response=await handler(new Request('https://hugslinks.com/.netlify/functions/hugs-streetwear-checkout',{method:'POST',headers:{origin:'https://hugslinks.com','content-type':'application/json'},body:'{}'}),{site:{id:'87e6d732-ba69-413e-a912-35550c6e5106'},deploy:{context:'production'}});
 assert.equal(response.status,404);
});
