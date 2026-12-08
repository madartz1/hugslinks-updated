import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makePreviewHandler} from '../netlify/functions/_shared/hugs-hold-preview.mjs';

const origin='https://deploy-preview-99--hugslinks-web-build.netlify.app';
function rig(){
  let state, seq=0, points=Date.UTC(2026,11,8);
  const db={
    async getWithMetadata(key){return state?{data:structuredClone(state),etag:String(seq)}:null;},
    async setJSON(key,data,condition){
      if((condition.onlyIfNew&&state)||(condition.onlyIfMatch&&condition.onlyIfMatch!==String(seq)))return {modified:false};
      state=structuredClone(data);seq++;return {modified:true};
    }
  };
  const app=makePreviewHandler({getStore:()=>db,now:()=>points});
  return {step(ms){points+=ms;}, async hit({body,bearer,host=origin,src=origin,path='',ctx='deploy-preview'}={}){
    const headers={origin:src};
    if(body!==undefined)headers['Content-Type']='application/json';
    if(bearer)headers.Authorization='Bearer '+bearer;
    const response=await app(new Request(host+'/api'+path,{headers,method:body===undefined?'GET':'POST',
      ...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),{deploy:{context:ctx}});
    return {response,status:response.status,data:await response.json()};
  }};
}

test('catalog preserves the five approved prices and cards do not imply paid fulfillment or VIP',async()=>{
  const {hit}=rig();
  const {data,response}=await hit({path:'?catalog=1'});
  assert.deepEqual(data.products.map(x=>x.subtotalCents),[2499,2999,3999,4999,5999]);
  assert.deepEqual(data.products.map(x=>x.items.some(y=>y.type==='digital')),[true,false,true,true,true]);
  assert.equal(data.limitations.vip,'not_called');
  assert.equal(data.salesEnabled,false);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
});

test('rejects prod, wrong host, absent/wrong origin and injected order data',async()=>{
  const {hit}=rig();
  const body={action:'create',sku:'signature-bear'};
  assert.equal((await hit({body,ctx:'production'})).status,404);
  assert.equal((await hit({body,host:'https://hugslinks.com'})).status,404);
  assert.equal((await hit({body,host:'https://deploy-preview-99--hugslinks-web-build.netlify.app.example.com'})).status,404);
  assert.equal((await hit({body,src:''})).status,403);
  assert.equal((await hit({body,src:'https://example.com'})).status,403);
  assert.equal((await hit({body:{...body,email:'fixture@example.test'}})).status,400);
  assert.equal((await hit({body:JSON.stringify({...body,x:'z'.repeat(1600)})})).status,400);
  assert.equal((await hit({body:{action:'create',sku:'personalized-bear',personalization:{sample:'actual text'}}})).status,400);
});

test('private order, sequenced fixture transitions, replay safety and expiry',async()=>{
  const {hit,step}=rig();
  const start=await hit({body:{action:'create',sku:'personalized-bear',personalization:{sample:'sample-name'},addCard:true}});
  assert.equal(start.status,201);
  const bearer=start.data.trackingToken;
  assert.equal(bearer.length,43);
  assert.equal(start.data.order.status,'created');
  assert.equal(start.data.order.shippingCents,null);
  assert.equal(start.data.order.taxCents,null);
  assert.equal(start.data.order.totalCents,null);
  assert.ok(start.data.order.items.some(x=>x.type==='requested'));
  assert.equal((await hit({path:'?trackingToken='+bearer})).status,401);
  assert.equal((await hit({bearer:'a'.repeat(43)})).status,404);
  const advance=event=>hit({bearer,body:{action:'advance',event}});
  assert.equal((await advance('fixture-shipment')).status,409);
  const paid=await Promise.all([advance('fixture-payment'),advance('fixture-payment')]);
  for(const a of paid){assert.equal(a.status,200);assert.equal(a.data.order.events.length,2);}
  for(const [event,status] of [['fixture-fulfillment','fulfillment_simulated'],['fixture-shipment','shipment_simulated'],['fixture-delivery','delivery_simulated']]){
    assert.equal((await advance(event)).data.order.status,status);
  }
  assert.equal((await hit({bearer})).data.order.events.length,5);
  assert.equal((await advance('fixture-payment')).data.order.events.length,5);
  step(24*60*60*1000);
  assert.equal((await hit({bearer})).status,404);
});
