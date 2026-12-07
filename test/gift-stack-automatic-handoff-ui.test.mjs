import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read = path => readFileSync(new URL(path,import.meta.url),"utf8");
const source=read("../app/gift-stack.mjs"),html=read("../gift-packages.html"),catalog=read("../app/gift-printful-catalog.mjs");
assert.match(html,/<section id="automatic-handoff-proof"[^>]*hidden>/);
assert.match(html,/Exactly one simulated supplier order/);
assert.match(html,/did not contact a supplier, ship a package, or send an email/);
const asModule=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
class El {
 constructor(tag){Object.assign(this,{tag,attributes:{},children:[],hidden:false,disabled:false,textContent:"",value:"",events:{}})}
 setAttribute(k,v){this.attributes[k]=v;if(k==="value")this.value=v;}
 removeAttribute(k){delete this[k];delete this.attributes[k];}
 append(...nodes){this.children.push(...nodes);if(this.tag==="select"&&!this.value)this.value=this.children[0].value;}
 replaceChildren(...nodes){this.children=nodes;}
 get options(){return this.children;}
 addEventListener(k,fn){this.events[k]=fn;}
}
function setup(){
 const ids=new Map();
 function get(id,tag){if(!ids.has(id))ids.set(id,new El(tag));return ids.get(id);}
 globalThis.document={getElementById:get,createElement:t=>new El(t),createTextNode:t=>t};
 for(const id of ["packageId","cardId","size","phoneModel","scenario"])get(id,"select");
 for(const value of ["winter-hug","thinking-of-you","encouragement"]){const o=new El("option");o.value=value;get("cardId").append(o);}
 get("size").value="M";get("phoneModel").value="iphone-16-pro";get("scenario").value="success";
 get("automatic-handoff-proof").hidden=true;get("recipient-test-action").hidden=true;
 return get;
}
const base={mode:"sandbox",state:"fulfillment_rehearsal_recorded",physicalShipment:false,paidSupplierOrder:false,emailSent:false,rehearsalReference:"DEMO-0123456789AB"};
const good={
 mode:"sandbox_simulation",status:"simulated_delivered",paidSandboxVerified:true,supplierOrderCount:1,
 simulatedSupplierReference:"SIM-GIFT-A123456789012345",
 tracking:{status:"demo_delivered",reference:"TRACK-DEMO-A123456789012345",eventTypes:["shipment_sent","shipment_delivered"]},
 supplierApiCalled:false,physicalShipment:false,realTrackingCreated:false,emailSent:false,
};
const receipt="r".repeat(43),token="A".repeat(122);
const cases=[
 {proof:good,show:true},
 {proof:undefined,show:false},
 {proof:{...good,supplierOrderCount:2},show:false},
 {proof:{...good,tracking:{...good.tracking,reference:"TRACK-DEMO-B123456789012345"}},show:false},
 {proof:{...good,supplierApiCalled:true},show:false},
 {proof:good,show:false,omitReceipt:true},
 {proof:good,show:false,canceled:true},
 {proof:good,show:false,stale:true},
];
test("only a verified sandbox receipt reveals its single linked simulated handoff",async () => {
for(const [i,value] of cases.entries()){
 const get=setup(), calls=[];
 globalThis.location={search:"?stripe_preview="+(value.canceled?"canceled":"completed"),origin:"https://preview.example"};
 globalThis.sessionStorage={getItem:k=>k.includes("receipt")?(value.omitReceipt?null:receipt):JSON.stringify({sku:"warm-hug",cardId:"winter-hug",size:"M"})};
 let finish;
 globalThis.fetch=async(url,opts)=>{
   calls.push([url,opts]);
   if(value.stale) await new Promise(resolve=>finish=resolve);
   return Response.json({...base,automaticHandoff:value.proof,recipientPreview:{fragment:token,expiresAt:new Date(Date.now()+60_000).toISOString()}});
 };
 await import(asModule(source.replace('"./gift-printful-catalog.mjs"',JSON.stringify(asModule(catalog)))+"\n// fixture "+i));
 if(value.stale){
   get("packageId").value="little-hug";
   get("packageId").events.change();
   finish();
 }
 await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
 assert.equal(get("automatic-handoff-proof").hidden,!value.show);
 if(value.omitReceipt||value.canceled)assert.equal(calls.length,0);
 else{
   assert.equal(calls.length,1);
   assert.equal(calls[0][0],"/.netlify/functions/gift-stack-stripe-checkout");
   assert.deepEqual(JSON.parse(calls[0][1].body),{receipt});
 }
 if(value.show){
   assert.equal(get("automatic-handoff-order").textContent,good.simulatedSupplierReference);
   assert.equal(get("automatic-handoff-tracking").textContent,good.tracking.reference);
   assert.equal(get("recipient-test-link").href,"https://preview.example/app/gift-stack-recipient.html#gift="+token);
   get("packageId").value="little-hug";get("packageId").events.change();
   assert.equal(get("automatic-handoff-proof").hidden,true);
 }else{
   assert.equal(get("automatic-handoff-order").textContent,"");
   assert.equal(get("automatic-handoff-tracking").textContent,"");
 }
}
console.log("PASS: one authenticated sandbox receipt lookup, linked synthetic order/tracking, recipient link intact, hidden with missing/invalid/multiple/mismatched/canceled/stale proof.");
});
