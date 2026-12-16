import test from 'node:test';
import assert from 'node:assert/strict';
import { printfulShippingInput, quoteMappedPrintfulBundle, estimateMappedPrintfulBundle } from '../netlify/function-libs/hugs-bundle-shipping.mjs';
const lines=[{variantId:'noodle-tee:black:m',quantity:1}];
const destination={country_code:'US',state_code:'NY',zip:'10001',city:'New York',address1:'100 Example St'};
const config={token:'example_test_only_not_a_real_token',storeId:1,variants:{'noodle-tee:black:m':{
 productId:100,catalogVariantId:122,externalId:'example-test',file:'sample.png',placement:'front'
}}};
function mock(calls,overrides={}){return async (url,opts)=>{
  calls.push(new URL(url).pathname);
  if(url.endsWith('/store/products/100')){
    assert.equal(opts.method,'GET');
    return Response.json({code:200,result:{sync_product:{id:100,is_ignored:false},sync_variants:[{
     id:50,sync_product_id:100,variant_id:122,external_id:'example-test',synced:true,is_ignored:false,
     availability_status:'active',currency:'USD',retail_price:'24.99',files:[{id:123,type:'front',status:'ok',filename:'sample.png'}],
     ...overrides
    }]}});
  }
  const body=JSON.parse(opts.body);
  assert.equal(opts.method,'POST');
  assert.deepEqual(body.items,[url.endsWith('/shipping/rates') ? {external_variant_id:'example-test',quantity:1} : {sync_variant_id:50,quantity:1}]);
  assert.equal('email' in body.recipient,false);
  if(url.endsWith('/shipping/rates')) return Response.json({code:200,result:[{id:'STANDARD',rate:'4.95',currency:'USD'}]});
  if(url.endsWith('/orders/estimate-costs')) return Response.json({code:200,result:{costs:{currency:'USD',total:'16.87',shipping:'4.95'}}});
  assert.fail('Non-quote endpoint accessed');
};}
test('verified variants can request only actual shipping rates and estimates',async()=>{
  const calls=[], settings={...config,fetchImpl:mock(calls)};
  assert.equal((await quoteMappedPrintfulBundle({lines,destination},settings)).shippingCents,495);
  assert.equal((await estimateMappedPrintfulBundle({lines,destination,method:'STANDARD'},settings)).totalCents,1687);
  assert.deepEqual(calls,['/store/products/100','/shipping/rates','/store/products/100','/orders/estimate-costs']);
});
test('unsupported merchandise and non-contiguous addresses cannot reach Printful',()=>{
  assert.throws(()=>printfulShippingInput({lines,destination:{...destination,state_code:'HI'}}),{code:'INVALID_DESTINATION'});
  assert.throws(()=>printfulShippingInput({lines:[{variantId:'bear',quantity:1}],destination}),{code:'INVALID_PRODUCTS'});
});
test('seller product mismatches fail before a supplier quote',async()=>{
  const calls=[];
  await assert.rejects(quoteMappedPrintfulBundle({lines,destination},{...config,fetchImpl:mock(calls,{retail_price:'1.00'})}),
    /PRINTFUL_VARIANT_NOT_VERIFIED/);
  assert.deepEqual(calls,['/store/products/100']);
});

test('the Cozy Bear supplier product cannot be used in place of Born to Be Fluff',async()=>{
  const input={destination:{country_code:'US',state_code:'NY',zip:'10001',city:'New York',address1:'421 8th Avenue'},
    lines:[{variantId:'fluff-mug:white:11-oz',quantity:1}]};
  await assert.rejects(quoteMappedPrintfulBundle(input,{
    token:'example-private-fixture',storeId:18621017,variants:{
      'fluff-mug:white:11-oz':{productId:505542132,catalogVariantId:1320,externalId:'cozy-mug-reference',file:'cozy.png',placement:'default'}
    },fetchImpl:async()=>assert.fail('mismapped variant must fail without supplier activity')
  }),{message:'PRINTFUL_VARIANT_UNMAPPED'});
});

test('accepts Printful numeric dollar quotes without accepting sub-cent amounts',async()=>{
  const responseFor=shipping=>async (url,opts)=>url.endsWith('/orders/estimate-costs')?
    Response.json({code:200,result:{costs:{currency:'USD',total:24.75,shipping}}}):mock([])(url,opts);
  const input={lines,destination,method:'STANDARD'};
  assert.deepEqual(await estimateMappedPrintfulBundle(input,{...config,fetchImpl:responseFor(10.59)}),
    {currency:'USD',totalCents:2475,shippingCents:1059});
  await assert.rejects(estimateMappedPrintfulBundle(input,{...config,fetchImpl:responseFor(10.591)}),{code:'SUPPLIER_ESTIMATE_INVALID'});
});
