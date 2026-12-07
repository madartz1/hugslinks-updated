import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,timingSafeEqual} from "node:crypto";
import {makeCheckout} from "../netlify/functions/gift-stack-stripe-checkout.mjs";
import {makeWebhook} from "../netlify/functions/gift-stack-stripe-webhook.mjs";
import {SITE_ID,quote} from "../netlify/functions/_gift-stack/stripe.mjs";
import {shipmentFixture} from "../netlify/functions/_gift-stack/tracking.mjs";

const origin="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const context={site:{id:SITE_ID},deploy:{context:"deploy-preview"}};
const stripeSecret="whsec_fixture";
const time=1796594400;
const env={CONTEXT:"deploy-preview",GIFT_STRIPE_SANDBOX_ORIGIN:origin,GIFT_STRIPE_SANDBOX_KEY:"rk_test_fixture",GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:stripeSecret};
const valid={sku:"warm-hug",size:"M",cardId:"winter-hug",attemptId:"1d20d060-c041-4d6c-a640-52742601986c"};
const sign=(raw,key=stripeSecret)=>"t="+time+",v1="+createHmac("sha256",key).update(time+"."+raw).digest("hex");
function h({host=origin}={}){
 const records=new Map(),attempts=[];
 let inserts=0;
 const blobs={get:async k=>records.get(k)??null,setJSON:async (k,v,o)=>{
  assert.equal(o.onlyIfNew,true);
  if(!records.has(k)){records.set(k,structuredClone(v));inserts++;return {modified:true};}
  return {modified:false};
 }};
 const client=async()=>({
  checkout:{sessions:{create:async params=>{
   attempts.push(params);return {livemode:false,url:"https://checkout.stripe.com/c/pay/fixture"};
  }}},
  webhooks:{constructEvent:(raw,signature,key,tolerance)=>{
   assert.equal(tolerance,300);
   const expected=sign(raw.toString(),key);
   if(signature.length!==expected.length||!timingSafeEqual(Buffer.from(expected),Buffer.from(signature)))throw Error("bad signature");
   return JSON.parse(raw);
  }}
 });
 const now=()=>time*1000;
 const checkout=makeCheckout({env:{...env,GIFT_STRIPE_SANDBOX_ORIGIN:host},client,store:async()=>blobs,now});
 const webhook=makeWebhook({env:{...env,GIFT_STRIPE_SANDBOX_ORIGIN:host},client,store:async()=>blobs,now});
 const req=(body,sig)=>new Request(host+"/test",{method:"POST",headers:{origin:host,"Content-Type":"application/json",...(sig?{"stripe-signature":sig}:{})},body:JSON.stringify(body)});
 const send=(body,ctx=context,sig=sign(JSON.stringify(body)))=>webhook(req(body,sig),ctx);
 const open=async(body=valid)=>{const r=await checkout(req(body),context);assert.equal(r.status,200);return r.json();};
 const receipt=receipt=>checkout(req({receipt}),context);
 const paid=(override={},eventType="checkout.session.completed")=>{
  const metadata=attempts.at(-1).metadata;
  return {id:"evt_fixture_"+eventType,type:eventType,livemode:false,data:{object:{id:"cs_test_fixture",livemode:false,mode:"payment",
   payment_status:"paid",currency:"usd",amount_total:quote(metadata.sku).total,metadata,...override}}};
 };
 return {records,send,open,paid,receipt,insertCount:()=>inserts};
}
test("signed paid checkout automatically persists exactly one same-gift simulated supplier order and correlated tracking",async()=>{
 const s=h();
 const {receipt}=await s.open();
 assert.equal((await s.receipt(receipt)).status,202);
 const pending=s.paid({payment_status:"unpaid"});
 assert.equal((await s.send(pending)).status,200);
 assert.equal((await s.send(s.paid(),context,"forged")).status,400);
 assert.equal(s.records.size,0);
 const event=s.paid({customer_details:{email:"hidden@example.invalid"},shipping_details:{name:"HIDDEN_ADDRESS"}});
 const [res,retry,asyncSuccess]=await Promise.all([s.send(event),s.send(event),s.send(s.paid({},"checkout.session.async_payment_succeeded"))]);
 assert.deepEqual([res.status,retry.status,asyncSuccess.status],[200,200,200]);assert.equal(s.insertCount(),1);
 const first=(await res.json()).fulfillment.automaticHandoff;
 assert.deepEqual((await retry.json()).fulfillment.automaticHandoff,first);
 assert.deepEqual((await asyncSuccess.json()).fulfillment.automaticHandoff,first);
 assert.equal(first.mode,"sandbox_simulation");assert.equal(first.status,"simulated_delivered");assert.equal(first.paidSandboxVerified,true);
 assert.equal(first.supplierOrderCount,1);assert.match(first.simulatedSupplierReference,/^SIM-GIFT-[A-F0-9]{16}$/);
 assert.equal(first.tracking.reference,"TRACK-DEMO-"+first.simulatedSupplierReference.slice(9));
 assert.deepEqual(first.tracking.eventTypes,["shipment_sent","shipment_delivered"]);
 for(const key of ["supplierApiCalled","physicalShipment","realTrackingCreated","emailSent"])assert.equal(first[key],false);
 const raw=await(await s.receipt(receipt)).text();
 assert.deepEqual(JSON.parse(raw).automaticHandoff,first);
 const [record]=s.records.values();
 assert.equal(record.automaticHandoff.supplierOrder.reference,first.simulatedSupplierReference);
 assert.ok(record.automaticHandoff.tracking.events.every(e=>e.simulatedSupplierReference===first.simulatedSupplierReference));
 assert.equal(record.automaticHandoff.tracking.events.length,2);
 for(const forbidden of [receipt,"cs_test_fixture",record.sessionHash,"hidden@example.invalid","HIDDEN_ADDRESS"])assert.ok(!raw.includes(forbidden));
 // A later unpaid failure event does not downgrade the paid record or duplicate the supplier handoff.
 await s.send(s.paid({},"checkout.session.async_payment_failed"));
 assert.deepEqual((await(await s.receipt(receipt)).json()).automaticHandoff,first);
});
test("older persisted receipts are not changed by retry, and unsupported selections and origins never gain automatic proof",async()=>{
 const old=h(), o=await old.open();
 assert.equal((await old.send(old.paid(),{site:{id:SITE_ID}})).status,200);
 assert.equal((await old.send(old.paid())).status,200);
 assert.equal(old.records.size,1);
 assert.ok(!Object.hasOwn(await(await old.receipt(o.receipt)).json(),"automaticHandoff"));
 const s=h(), l=await s.open({...valid,size:"L"});
 assert.equal((await s.send(s.paid())).status,200);
 assert.ok(!Object.hasOwn(await(await s.receipt(l.receipt)).json(),"automaticHandoff"));
 const other=h({host:"https://deploy-preview-81--hugslinks-web-build.netlify.app"}), otherReceipt=await other.open();
 assert.equal((await other.send(other.paid())).status,200);
 assert.ok(!Object.hasOwn(await(await other.receipt(otherReceipt.receipt)).json(),"automaticHandoff"));
});
test("another verified paid gift has distinct tracking; different session replay on one receipt fails",async()=>{
 const s=h(),a=await s.open();
 await s.send(s.paid());
 const one=(await(await s.receipt(a.receipt)).json()).automaticHandoff;
 assert.equal((await s.send(s.paid({id:"cs_test_wrong"}))).status,503);
 const b=await s.open({...valid,attemptId:"2d20d060-c041-4d6c-a640-52742601986c"});
 await s.send(s.paid({id:"cs_test_other"}));
 const two=(await(await s.receipt(b.receipt)).json()).automaticHandoff;
 assert.notEqual(one?.simulatedSupplierReference,two?.simulatedSupplierReference);
 assert.notEqual(one?.tracking?.reference,two?.tracking?.reference);
 assert.equal(s.records.size,2);
});
test("per-gift signed fixture rejects duplicate/out-of-order callbacks without lost delivered state",()=>{
 const ref="SIM-GIFT-0123456789ABCDEF";
 const duplicate=shipmentFixture("duplicate",{correlationReference:ref});
 assert.equal(duplicate.demoTrackingReference,"TRACK-DEMO-0123456789ABCDEF");
 assert.deepEqual(duplicate.events.map(e=>e.outcome),["applied","duplicate_ignored","applied"]);
 const early=shipmentFixture("out-of-order",{correlationReference:ref});
 assert.deepEqual(early.events.map(e=>e.outcome),["applied","out_of_order_ignored"]);
 assert.equal(early.status,"demo_delivered");
 assert.throws(()=>shipmentFixture("normal",{correlationReference:"real-carrier-reference"}),/simulated gift/);
});
