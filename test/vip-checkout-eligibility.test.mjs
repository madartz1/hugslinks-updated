import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {issueVipProof,verifiedVipFromEvent,VIP_CHECKOUT_TERMS} from "../netlify/functions/_shared/vip-checkout-proof.mjs";
import {makeVipPurchaseHook} from "../netlify/functions/_shared/vip-purchase-hook.mjs";
import {makeVipWebhook} from "../netlify/functions/stripe-hugs-333-webhook.mjs";
import {makeBinding} from "../netlify/functions/vip-checkout-binding.mjs";

const accountSecret="test-only-domain-separated-key";
const email="owner@example.invalid",time=1796600000,id="75e20241-19c2-4eba-a18a-148321d331e0";
const env={HUGS_VIP_3333_ENABLED:"true",CONTEXT:"production",STRIPE_SECRET_KEY:["rk","live","fixture"].join("_"),
 HUGS_333_STRIPE_WEBHOOK_SECRET:["whsec","fixture"].join("_"),HUGS_CARDS_AUTH_SECRET:accountSecret,HUGS_VIP_DATABASE_URL:"fakeVipDb"};
const qualified={flow:"birthday_hugs_live_v1",orderId:id,amountCents:222,email,termsAccepted:true,termsVersion:VIP_CHECKOUT_TERMS};
const proof=issueVipProof(accountSecret,qualified,time*1000);
const original={object:"checkout.session",id:"cs_live_fixture",livemode:true,mode:"payment",status:"complete",created:time+1,
 payment_status:"paid",payment_intent:"pi_fixture",currency:"usd",amount_total:222,amount_subtotal:222,customer_email:email,
 customer_details:{email},metadata:{hugs_flow:qualified.flow,order:id,owner_test:"0",hugs_vip_v1:proof}};
const paid=(override={},type="checkout.session.completed")=>({livemode:true,type,created:time+6,id:"evt_fixture",data:{object:{...original,...override}}});
const prepared=(body,opts={})=>new Request((opts.origin||"https://hugslinks.com")+"/.netlify/functions/vip-checkout-binding",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer fixture",...opts.headers},body:JSON.stringify(body)});

test("VIP binding requires existing verified account, explicit exact terms and no preview/live overlap",async()=>{
 const bind=makeBinding({env,verify:(token,secret)=>token==="fixture"&&secret===accountSecret?email:null,now:()=>time*1000});
 const accepted=await bind(prepared(qualified),{deploy:{context:"production"}});
 assert.equal(accepted.status,200);
 assert.equal((await accepted.json()).binding,proof);
 for(const input of [{...qualified,termsAccepted:false},{...qualified,termsVersion:"unknown"},{...qualified,email:"victim@example.invalid"},{...qualified,amountCents:50}])
  assert.equal((await bind(prepared(input),{})).status,400);
 assert.equal((await bind(prepared(qualified,{origin:"https://deploy-preview-82--hugslinks-web-build.netlify.app"}),{})).status,404);
 assert.equal((await bind(prepared(qualified),{deploy:{context:"deploy-preview"}})).status,404);
 assert.equal((await bind(prepared(qualified,{headers:{Authorization:"Bearer other"}}),{})).status,401);
});
test("only complete positive live settled card sessions with a bound matching purchaser qualify; real discounts allowed",()=>{
 assert.deepEqual(verifiedVipFromEvent(accountSecret,paid()),{verifiedAccountEmail:email,checkoutSessionId:"cs_live_fixture",paidAmountCents:222,
  currency:"usd",paidAt:new Date((time+6)*1000),paymentIntentId:"pi_fixture"});
 for(const override of [
   {id:"cs_test_fixture"},{livemode:false},{payment_status:"unpaid"},{payment_status:"no_payment_required",amount_total:0},
   {mode:"subscription"},{status:"open"},{currency:"eur"},{amount_total:0,total_details:{amount_discount:222}},
   {amount_total:111},{amount_subtotal:333},{payment_intent:null},{customer_email:"victim@example.invalid"},
   {customer_details:{email:"victim@example.invalid"}},{payment_link:"plink_legacy"},
   {metadata:{...original.metadata,order:"2d4936ea-3469-46d4-b42f-ffe7787132ee"}},
   {metadata:{...original.metadata,owner_test:"1"}},{metadata:{...original.metadata,hugs_vip_v1:"invalid"}},
   {metadata:{hugs_product_type:"gift-stack",order_id:id,hugs_vip_v1:proof}}
 ])assert.equal(verifiedVipFromEvent(accountSecret,paid(override)),null);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({},"checkout.session.async_payment_failed")),null);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({amount_total:111,total_details:{amount_discount:111}},"checkout.session.async_payment_succeeded")).paidAmountCents,111);
});
function hookHarness({charge={},sessions=[original]}={}){
 const actions=[];
 const intent={id:"pi_fixture",status:"succeeded",currency:"usd",livemode:true,amount_received:222,
  latest_charge:{id:"ch_fixture",payment_intent:"pi_fixture",livemode:true,currency:"usd",paid:true,captured:true,disputed:false,
    refunded:false,amount_captured:222,amount_refunded:0,...charge}};
 const stripe={paymentIntents:{retrieve:async(...args)=>{actions.push(["retrieve",...args]);return intent;}},
  checkout:{sessions:{list:async(values)=>{actions.push(["session-list",values]);return {data:sessions,has_more:false};}}}};
 const hook=makeVipPurchaseHook({env,makeSql:url=>{assert.equal(url,env.HUGS_VIP_DATABASE_URL);return {};},
  allocate:async(sql,value)=>{actions.push(["allocate",value]);return {status:"issued",number:1};},
  reverse:async(sql,value)=>{actions.push(["reverse",value]);return {status:"recorded"};}});
 return {hook,stripe,actions};
}
test("settlement rechecks outstanding Stripe charge; partial refund may qualify but full refund or dispute do not",async()=>{
 const failed=hookHarness();
 assert.equal(await failed.hook(paid({payment_status:"unpaid"}),failed.stripe),null);
 assert.equal(failed.actions.length,0);
 for(const changes of [{refunded:true,amount_refunded:222},{disputed:true},{amount_captured:0},{livemode:false}]){
  const h=hookHarness({charge:changes});
  assert.equal(await h.hook(paid(),h.stripe),null);
  assert.deepEqual(h.actions.map(entry=>entry[0]),["retrieve"]);
 }
 const h=hookHarness({charge:{amount_refunded:100}});
 assert.equal((await h.hook(paid(),h.stripe)).status,"issued");
 assert.deepEqual(h.actions.map(entry=>entry[0]),["retrieve","allocate"]);
 assert.equal(h.actions[1][1].paidAmountCents,222);
});
test("only full refund/fraud events linked to a single bound Checkout are recorded for idempotent reversal",async()=>{
 const refund=(overrides={},type="charge.refunded")=>({livemode:true,id:"evt_refund",created:time+10,type,data:{object:{
  object:"charge",id:"ch_fixture",payment_intent:"pi_fixture",currency:"usd",livemode:true,paid:true,captured:true,refunded:true,
  amount_captured:222,amount_refunded:222,...overrides}}});
 const h=hookHarness();
 assert.equal(await h.hook(refund({amount_refunded:111,refunded:false}),h.stripe),null);
 assert.equal(await h.hook(refund({object:"dispute",id:"dp_fixture",charge:"ch_fixture",reason:"duplicate"},"charge.dispute.created"),h.stripe),null);
 assert.equal(h.actions.length,0);
 assert.equal((await h.hook(refund(),h.stripe)).status,"recorded");
 assert.deepEqual(h.actions[1][1],{checkoutSessionId:"cs_live_fixture",eventId:"evt_refund",kind:"full_refund",occurredAt:new Date((time+10)*1000)});
 const fraud=hookHarness();
 assert.equal((await fraud.hook(refund({object:"dispute",id:"dp_fixture",charge:"ch_fixture",reason:"fraudulent"},"charge.dispute.created"),fraud.stripe)).status,"recorded");
 assert.equal(fraud.actions[1][1].kind,"fraud");
 const ambiguous=hookHarness({sessions:[original,{...original,id:"cs_live_other"}]});
 assert.equal(await ambiguous.hook(refund(),ambiguous.stripe),null);
 assert.equal(ambiguous.actions.some(([action])=>action==="reverse"),false);
});
test("membership webhook rejects bad Stripe signature and preview before DB/network use; shared route does not reveal payout or account",async()=>{
 let awards=0;
 const sign=raw=>createHmac("sha256",env.HUGS_333_STRIPE_WEBHOOK_SECRET).update(raw).digest("hex");
 const req=(sig,origin="https://hugslinks.com")=>new Request(origin+"/.netlify/functions/stripe-hugs-333-webhook",{method:"POST",
  headers:{"stripe-signature":sig},body:JSON.stringify(paid())});
 const hook=makeVipWebhook({env,client:()=>({webhooks:{constructEvent:(raw,sig)=>{
  if(sign(raw)!==sig)throw Error("invalid");return JSON.parse(raw);}}}),
  award:async()=>{awards++;return {status:"issued",number:324};}});
 const valid=sign(JSON.stringify(paid()));
 assert.equal((await hook(req(valid),{deploy:{context:"deploy-preview"}})).status,404);
 assert.equal((await hook(req("not-stripe"),{})).status,400);
 assert.equal(awards,0);
 const result=await hook(req(valid),{deploy:{context:"production"}});
 assert.deepEqual(await result.json(),{received:true});
 assert.equal(awards,1);
});

test("original $6.99 link qualifies only with exact Stripe URL, price, live mode and signed payer binding",async()=>{
 const {makeLegacyVipCheckout}=await import("../netlify/functions/vip-legacy-card-checkout.mjs");
 const {VIP_LEGACY_CARD_URL}=await import("../netlify/functions/_shared/vip-checkout-proof.mjs");
 const pl="plink_FixtureABC",verifyEnv={...env,HUGS_MEMBER_PAYMENT_LINK_ID:pl};
 const make=(linkOverrides={},price=699)=>makeLegacyVipCheckout({env:verifyEnv,nonce:()=>"a".repeat(24),read:()=>email,client:()=>({paymentLinks:{
  retrieve:async()=>({id:pl,livemode:true,active:true,url:VIP_LEGACY_CARD_URL,...linkOverrides}),
  listLineItems:async()=>({data:[{quantity:1,price:{type:"one_time",currency:"usd",unit_amount:price}}],has_more:false})
 }})});
 const request= (accepted=true)=>new Request("https://hugslinks.com/.netlify/functions/vip-legacy-card-checkout",{method:"POST",headers:{origin:"https://hugslinks.com",authorization:"Bearer fixture"},
  body:JSON.stringify({vipTermsAccepted:accepted,vipTermsVersion:VIP_CHECKOUT_TERMS})});
 assert.equal((await make()(request(false))).status,400);
 assert.equal((await make({url:VIP_LEGACY_CARD_URL+"wrong"})(request())).status,422);
 assert.equal((await make({},700)(request())).status,422);
 assert.equal((await make({livemode:false})(request())).status,422);
 const response=await make()(request());
 assert.equal(response.status,200);
 const url=new URL((await response.json()).url);
 assert.equal(url.origin+url.pathname,VIP_LEGACY_CARD_URL);
 assert.deepEqual([...url.searchParams.keys()],["client_reference_id"]);
 const ref=url.searchParams.get("client_reference_id"),created=Number(ref.split("_")[1])+1;
 const event={...paid(),created:created+1,data:{object:{...original,created,payment_link:pl,metadata:{},customer_email:null,client_reference_id:ref,amount_total:699,amount_subtotal:699}}};
 assert.equal(verifiedVipFromEvent(accountSecret,event,pl).verifiedAccountEmail,email);
 assert.equal(verifiedVipFromEvent(accountSecret,event,"plink_Another"),null);
 const altered={...event,data:{object:{...event.data.object,customer_details:{email:"someone-else@example.invalid"}}}};
 assert.equal(verifiedVipFromEvent(accountSecret,altered,pl),null);
});

test("current opt-in emits v2 while existing signed v1 checkout and payment-link receipts still verify",()=>{
 const signing=(parts)=>createHmac("sha256",accountSecret).update(JSON.stringify(parts)).digest("hex");
 const purpose="hugslinks:founding-vip:checkout:v1",v1="founding-vip-3333-v1";
 assert.match(proof,/^v2\./);
 assert.equal(issueVipProof(accountSecret,{...qualified,termsVersion:v1},time*1000),null);
 const old="v1."+time+"."+signing([purpose,v1,true,time,qualified.flow,id,222,"usd",email]);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({metadata:{...original.metadata,hugs_vip_v1:old}})).verifiedAccountEmail,email);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({metadata:{...original.metadata,hugs_vip_v1:old.replace(/^v1/,"v2")}})),null);
 const paymentLink="plink_FixtureABC",nonce="a".repeat(24);
 const ref="vip1_"+time+"_"+nonce+"_"+signing([purpose,v1,"legacy-card-payment-link",paymentLink,699,time,nonce,email]);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({payment_link:paymentLink,client_reference_id:ref,amount_total:699,amount_subtotal:699}),paymentLink).verifiedAccountEmail,email);
});

test("music VIP proof is accepted only for the exact opted-in live $4.44 card",()=>{
 const music={...qualified,flow:"hugs_music_live_v1",amountCents:444};
 const binding=issueVipProof(accountSecret,music,time*1000);
 assert.ok(binding);
 assert.equal(issueVipProof(accountSecret,{...music,amountCents:0},time*1000),null);
 const session={...original,client_reference_id:id,amount_total:444,amount_subtotal:444,metadata:{hugs_flow:music.flow,order:id,hugs_vip_v1:binding}};
 assert.equal(verifiedVipFromEvent(accountSecret,paid(session)).paidAmountCents,444);
 assert.equal(verifiedVipFromEvent(accountSecret,paid({...session,metadata:{...session.metadata,owner_test:"1"}})),null);
});
