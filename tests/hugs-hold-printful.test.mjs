import test from 'node:test';
import assert from 'node:assert/strict';
import {createHoldPrintfulAdapter,normalizeHoldShipments,printfulHoldExternalId} from '../netlify/functions/_shared/hugs-hold-printful.mjs';

const orderId='c160960c-0ddf-4444-a026-fd8e04a70442';
const external_id=printfulHoldExternalId(orderId);
const recipient={name:'Hermetic fixture',address1:'100 Example Street',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
const input={orderId,recipient,shipping:'STANDARD',lines:[{syncVariantId:303,catalogVariantId:669,quantity:1,mappingVerified:true}]};
const rawCosts={currency:'USD',total:'35.02',subtotal:'26.53',shipping:'6.49'};
const draft={id:7,external_id,status:'draft',shipping:'STANDARD',recipient,items:[{sync_variant_id:303,variant_id:669,quantity:1}],costs:rawCosts};
const proof={verified:true,livemode:true,paid:true,refunded:false,disputed:false,orderId,currency:'USD',maxSupplierCostCents:3502,fulfillmentAllowed:true};
const route=(...list)=>{
  const calls=[];
  const fetchImpl=async(url,req)=>{
    const actual=new URL(url);
    assert.equal(actual.origin,'https://api.printful.com');assert.equal(req.headers['X-PF-Store-Id'],'900');assert.equal(req.redirect,'error');
    const body=req.body?JSON.parse(req.body):undefined;
    calls.push({method:req.method,path:actual.pathname+actual.search,body});
    const next=list.shift();assert.ok(next);
    if(next==='timeout')throw new Error('mock timeout');
    return new Response(JSON.stringify(next[1]??{code:next[0],error:{message:'not exposed'}}),{status:next[0]});
  };
  return {fetchImpl,calls,remaining:()=>list.length};
};
const ok=x=>[200,{code:200,result:x}];
const variant=(status='active')=>ok({sync_variant:{id:303,variant_id:669,availability_status:status,is_ignored:false}});
const estimate=ok({costs:{...rawCosts,total:35.02,subtotal:26.53,shipping:6.49}});
const adapter=(fetchImpl,overrides={})=>createHoldPrintfulAdapter({fetchImpl,token:'fixture-token-not-real',storeId:900,verifyPaidOrder:async()=>proof,claimWrite:async()=>true,...overrides});
const fail=(p,code)=>assert.rejects(p,{name:'HoldPrintfulError',code});

test('deterministic safe external ID and normalized actual cost quote',async()=>{
  assert.match(external_id,/^HH[a-f0-9]{30}$/);assert.equal(external_id,printfulHoldExternalId(orderId));
  const {fetchImpl,calls}=route(variant(),estimate);
  assert.deepEqual(await adapter(fetchImpl).quote(input),{currency:'USD',totalCents:3502,productionCents:2653,shippingCents:649});
  assert.deepEqual(calls.map(x=>[x.method,x.path]),[['GET','/store/variants/303'],['POST','/orders/estimate-costs']]);
  assert.deepEqual(calls[1].body.items,[{sync_variant_id:303,quantity:1}]);
});
test('unreviewed mappings, customized art, and unavailable variants cannot quote',async()=>{
  const {fetchImpl,calls}=route(variant('out_of_stock'));
  for(const extra of [{mappingVerified:false},{personalized:true}]){
    await fail(adapter(fetchImpl).quote({...input,lines:[{...input.lines[0],...extra}]}),'INVALID_VARIANT_MAPPING');
  }
  await fail(adapter(fetchImpl).quote(input),'SUPPLIER_VARIANT_UNAVAILABLE');
  assert.equal(calls.length,1);
});
test('draft and confirm cannot contact network without separate live permissions',async()=>{
  const {fetchImpl,calls}=route();
  await fail(adapter(fetchImpl).prepareDraft(input),'SUPPLIER_WRITE_DISABLED');
  await fail(adapter(fetchImpl,{permitLiveDraft:true}).confirmDraft(input),'SUPPLIER_WRITE_DISABLED');
  await fail(adapter(fetchImpl,{permitLiveConfirm:true,verifyPaidOrder:async()=>({...proof,livemode:false})}).confirmDraft(input),'ORDER_NOT_AUTHORIZED');
  assert.equal(calls.length,0);
});
test('only a verified JSON 404 allows draft creation; supplier failure stops early',async()=>{
  for(const [response,code] of [[[503],'SUPPLIER_HTTP_ERROR'],[[404,{code:500}],'SUPPLIER_INVALID_RESPONSE']]){
    const {fetchImpl,calls}=route(response);
    await fail(adapter(fetchImpl,{permitLiveDraft:true}).prepareDraft(input),code);
    assert.deepEqual(calls.map(x=>x.method),['GET']);
  }
  const {fetchImpl,calls}=route([404],variant(),estimate,ok(draft));
  assert.equal((await adapter(fetchImpl,{permitLiveDraft:true}).prepareDraft(input)).status,'draft');
  assert.equal(calls[3].path,'/orders?confirm=false&update_existing=false');
});
test('an ambiguous draft response reconciles by external ID instead of posting again',async()=>{
  const {fetchImpl,calls}=route([404],variant(),estimate,'timeout',ok(draft));
  assert.equal((await adapter(fetchImpl,{permitLiveDraft:true}).prepareDraft(input)).id,7);
  assert.equal(calls.filter(x=>x.path.startsWith('/orders?')).length,1);
  assert.equal(calls.at(-1).path,'/orders/@'+external_id);
});
test('confirm requires original recipient and items, cost cap and single-use claim',async()=>{
  const a=route(ok({...draft,recipient:{...recipient,zip:'10002'}}));
  await fail(adapter(a.fetchImpl,{permitLiveConfirm:true}).confirmDraft(input),'SUPPLIER_ORDER_DESTINATION_MISMATCH');
  const b=route(ok(draft),variant(),ok({costs:{...rawCosts,total:'36.00'}}));
  await fail(adapter(b.fetchImpl,{permitLiveConfirm:true}).confirmDraft(input),'SUPPLIER_COST_CAP_EXCEEDED');
  const c=route(ok(draft),variant(),estimate);
  await fail(adapter(c.fetchImpl,{permitLiveConfirm:true,claimWrite:async()=>false}).confirmDraft(input),'SUPPLIER_CONFIRM_RECONCILIATION_REQUIRED');
  for (const l of [a,b,c])assert.equal(l.calls.some(x=>x.path.endsWith('/confirm')),false);
});
test('confirm success is not sent again; ambiguous confirm reads but never reposts',async()=>{
  const pending={...draft,status:'pending'};
  const a=route(ok(draft),variant(),estimate,'timeout',ok(pending),ok(pending));
  const pf=adapter(a.fetchImpl,{permitLiveConfirm:true});
  assert.equal((await pf.confirmDraft(input)).status,'pending');
  assert.equal((await pf.confirmDraft(input)).status,'pending');
  assert.equal(a.calls.filter(x=>x.path.endsWith('/confirm')).length,1);
  const b=route(ok(draft),variant(),estimate,'timeout',ok(draft));
  await fail(adapter(b.fetchImpl,{permitLiveConfirm:true}).confirmDraft(input),'SUPPLIER_CONFIRM_RECONCILIATION_REQUIRED');
  assert.equal(b.calls.filter(x=>x.path.endsWith('/confirm')).length,1);
});
test('tracking link is allowlisted and duplicate or hostile URLs are not sent',()=>{
  let p=normalizeHoldShipments([{id:1,carrier:'UPS',tracking_url:'https://www.ups.com/track',tracking_number:'ABC123',items:[{item_id:91,quantity:1}]},{id:1,carrier:'UPS'},{id:2,carrier:'USPS',tracking_url:'https://www.usps.com.evil.test/'},{id:3,carrier:'DHL',tracking_url:'https://alice@dhl.com/'},{id:4,carrier:'UPS',tracking_url:'javascript:alert(1)'}]);
  assert.equal(p.length,4);assert.equal(p[0].trackingUrl,'https://www.ups.com/track');assert.equal(p[0].items[0].quantity,1);
  assert.deepEqual(p.slice(1).map(x=>x.trackingUrl),[null,null,null]);
});
