import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { makeAdminGiftRehearsals } from "../netlify/functions/admin-gift-stack-rehearsals.mjs";

const siteId = "87e6d732-ba69-413e-a912-35550c6e5106";
const origin = "https://deploy-preview-80--hugslinks-web-build.netlify.app";
const other = "https://deploy-preview-81--hugslinks-web-build.netlify.app";
const preview = {site:{id:siteId},deploy:{context:"deploy-preview"}};
const tokenFixture = "mock-owner-token";
const hash = value => createHash("sha256").update(value).digest("hex");
const prefix = "stripe-preview-v1/" + hash(origin) + "/";
const req = (method="GET", host=origin, auth=tokenFixture) => new Request(host+"/.netlify/functions/admin-gift-stack-rehearsals",{
  method,headers:auth ? {authorization:"Bearer "+auth} : {}
});
const seeded = (fields = {}) => ({
  schema:1, reference:"DEMO-ABCDEF012345", sessionHash:"must-not-leak", previewOrigin:origin,
  selection:{sku:"little-hug",cardId:"winter-hug",items:[{key:"mug",variantId:123,quantity:1}]},
  status:"draft_rehearsed_not_submitted",supplier:"printful",supplierOrderCreated:false,physicalShipment:false,
  cardDelivered:false,trackingCreated:false,createdAt:"2026-12-06T12:00:00.000Z",...fields
});
const eventRow=(type,outcome,status)=>({type,outcome,status,at:"2026-12-07T00:00:00.000Z",rawUrl:"must-not-leak-tracking-url"});
const fixtureRows={
  normal:[eventRow("shipment_sent","applied","demo_shipped"),eventRow("shipment_delivered","applied","demo_delivered")],
  duplicate:[eventRow("shipment_sent","applied","demo_shipped"),eventRow("shipment_sent","duplicate_ignored","demo_shipped"),eventRow("shipment_delivered","applied","demo_delivered")],
  "out-of-order":[eventRow("shipment_delivered","applied","demo_delivered"),eventRow("shipment_sent","out_of_order_ignored","demo_delivered")],
  malformed:[eventRow("invalid_event","malformed_rejected","demo_waiting"),eventRow("invalid_event","signature_rejected","demo_waiting")]
};
const demoTracking=scenario=>({
  mode:"simulation",status:fixtureRows[scenario].at(-1).status,events:fixtureRows[scenario],
  realShipment:false,liveEventAccepted:false,demoTrackingReference:"must-not-leak-tracking-reference"
});
const kit = input => {
  const reads = [];
  let opened=0, trackingLoaded=0;
  const store = {
    async *list(options) {
      assert.deepEqual(options,{prefix,paginate:true});
      const blobs = input.map(([key])=>({key}));
      yield {blobs:blobs.slice(0,3)};
      yield {blobs:blobs.slice(3)};
    },
    get(key,options) {
      assert.deepEqual(options,{type:"json",consistency:"strong"});
      reads.push(key);
      return input.find(([found])=>found===key)?.[1];
    },
    setJSON(){assert.fail("Rehearsal admin must not write.")}
  };
  const handler=makeAdminGiftRehearsals({open:async value=>{
    opened++;
    assert.equal(value,origin);
    return {store,prefix};
  },token:()=>tokenFixture,loadTracking:async()=>{trackingLoaded++;return demoTracking;}});
  return {handler,reads,opened:()=>opened,trackingLoaded:()=>trackingLoaded};
};

test("auth, site, context, method and origin must pass before Blobs access",async()=>{
  const {handler,opened}=kit([]);
  for (const [request,context,status] of [
    [req("GET",origin,""),preview,401],
    [req("GET",origin,"wrong"),preview,401],
    [req("GET","https://hugslinks.com"),preview,404],
    [req("GET","https://deploy-preview-80--other.netlify.app"),preview,404],
    [req("GET","http://deploy-preview-80--hugslinks-web-build.netlify.app"),preview,404],
    [req(),{site:{id:siteId},deploy:{context:"production"}},404],
    [req(),{site:{id:"another-site"},deploy:{context:"deploy-preview"}},404],
    [req("POST"),preview,405]
  ]) assert.equal((await handler(request,context)).status,status);
  assert.equal(opened(),0);
});

test("returns only sanitized records for this preview, ordered newest first",async()=>{
  const keys = Array.from({length:7},(_,i)=>prefix+hash(String(i)));
  const {handler,reads}=kit([
    [keys[0],seeded()],
    [keys[1],seeded({previewOrigin:other})],
    [keys[2],seeded({selection:{sku:"little-hug",cardId:"unexpected"}})],
    ["other/"+hash("other"),seeded()],
    [prefix+"not-a-hash",seeded()],
    [keys[3],seeded({reference:"DEMO-222222222222",createdAt:"2026-12-06T12:05:00.000Z"})],
    [keys[4],seeded({cardDelivered:true})],
    [keys[5],seeded({reference:"DEMO-333333333333",createdAt:"2026-02-31T12:00:00.000Z"})]
  ]);
  const response=await handler(req(),preview);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  const data=await response.json();
  assert.equal(data.mode,"stripe_sandbox_rehearsal");
  assert.deepEqual(data.records.map(v=>v.reference),["DEMO-222222222222","DEMO-ABCDEF012345"]);
  assert.deepEqual(Object.keys(data.records[0]),["reference","packageId","cardId","createdAt","status","supplier","confirmations"]);
  assert(!JSON.stringify(data).includes("must-not-leak"));
  const {sender, recipient}=data.records[0].confirmations;
  assert.equal(sender.state,"not_sent");
  assert.match(sender.body[0],/Stripe test payment was verified/);
  assert.equal(recipient.state,"not_sent");
  assert.equal(recipient.link.path,"/app/winter-hug.html");
  assert.equal(recipient.link.kind,"card");
  assert.equal(reads.length,6);
  assert.equal(data.limited,false);
});
test("bounds reads and identifies a partial result",async()=>{
  const {handler,reads}=kit(Array.from({length:102},(_,i)=>[prefix+hash(String(i)),seeded()]));
  const response=await handler(req(),preview);
  const result=await response.json();
  assert.equal(reads.length,100);
  assert.equal(result.records.length,25);
  assert.equal(result.limited,true);
});
test("admin only requests after sign-in and clears a record on lock",async()=>{
  const text=readFileSync(new URL("../hugs-admin.html",import.meta.url),"utf8");
  for(const match of text.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) if(match[1]) new vm.Script(match[1]);
  const source=text.slice(text.indexOf("let giftStackAdminRequest"),text.indexOf('try { sessionStorage.removeItem("hugslinks-owner-card-test")'));
  const make=()=>({children:[],textContent:"",addEventListener(event,fn){this.listener=fn},append(...args){this.children.push(...args)},replaceChildren(){this.children=[]}});
  const elements={};
  let called=0;
  const scope={AbortController, Date, Number, Array, Error, adminToken:"",dashboard:{style:{display:"none"}},
    g:id=>elements[id]??=make(),
    document:{createElement:make,createTextNode:textContent=>({...make(),textContent})},
    adminFetch:async (route,opts)=>{
      called++;
      assert.equal(route,"/.netlify/functions/admin-gift-stack-rehearsals");
      assert.equal(opts.method,"GET");
      assert.equal(opts.credentials,"omit");
      return {mode:"stripe_sandbox_rehearsal",tracking:{mode:"simulation",realShipment:false,scenarios:[{scenario:"duplicate",finalStatus:"demo_shipped",events:[eventRow("shipment_sent","duplicate_ignored","demo_shipped")]}]},records:[{reference:"DEMO-ABCDEF012345",packageId:"little-hug",cardId:"winter-hug",createdAt:"2026-12-06T12:00:00.000Z",confirmations:{sender:{state:"not_sent",subject:"Test sender",body:["Draft message"]},recipient:{state:"not_sent",subject:"Test recipient",body:["Draft message"],link:{path:"/app/winter-hug.html",kind:"card",label:"Open sample card"}}}}]};
    }
  };
  vm.createContext(scope);vm.runInContext(source,scope);
  const button=scope.g("giftStackRehearsalRefresh"), list=scope.g("giftStackRehearsalList");
  await button.listener();assert.equal(called,0);
  scope.adminToken=tokenFixture;scope.dashboard.style.display="block";
  await button.listener();assert.equal(called,1);
  assert.match(list.children[0].children[0].textContent,/DEMO-[A-F0-9]{12} · A Little HUG/);
  const details=list.children[0].children.slice(-3);
  assert.equal(details[0].children[0].textContent,"Sender confirmation draft · Not sent");
  assert.equal(details[1].children[0].textContent,"Recipient confirmation draft · Not sent");
  assert.equal(details[1].children.at(-1).href,"/app/winter-hug.html");
  assert.equal(details[2].children[0].textContent,"Sample shipment tracking · No shipment");
  assert.match(details[2].children[3].children[0].textContent,/duplicate ignored/);
  vm.runInContext("clearGiftStackAdminPreview()",scope);
  assert.equal(list.children.length,0);
});

test("non-Winter links are labeled as sample collections and never as delivered cards",async()=>{
  const {handler}=kit([ [prefix+hash("thinking"),seeded({selection:{sku:"little-hug",cardId:"thinking-of-you"}})],
    [prefix+hash("encouragement"),seeded({selection:{sku:"little-hug",cardId:"encouragement"}})] ]);
  const data=await (await handler(req(),preview)).json();
  assert.deepEqual(new Set(data.records.map(row=>row.confirmations.recipient.link.path)),new Set(["/app/thinking-of-you.html","/app/anytime-hugs.html"]));
  for (const row of data.records) {
    assert.equal(row.confirmations.recipient.link.kind,"collection");
    assert.match(row.confirmations.recipient.body.join(" "),/not a delivered or personalized card/);
  }
});

test("only projects tracking fixture for saved paid sandbox rehearsals",async()=>{
  const empty=kit([]);
  const emptyData=await (await empty.handler(req(),preview)).json();
  assert.equal(emptyData.tracking,null);
  assert.equal(empty.trackingLoaded(),0);

  const paid=kit([[prefix+hash("paid"),seeded()]]);
  const denied=await paid.handler(req("GET",origin,""),preview);
  assert.equal(denied.status,401);
  assert.equal(paid.trackingLoaded(),0);
  const data=await (await paid.handler(req(),preview)).json();
  assert.equal(paid.trackingLoaded(),1);
  assert.equal(data.tracking.mode,"simulation");
  assert.equal(data.tracking.realShipment,false);
  const scenarios=Object.fromEntries(data.tracking.scenarios.map(row=>[row.scenario,row]));
  assert.deepEqual(scenarios.normal.events.map(row=>row.status),["demo_shipped","demo_delivered"]);
  assert.equal(scenarios.duplicate.events[1].outcome,"duplicate_ignored");
  assert.equal(scenarios["out-of-order"].events[1].outcome,"out_of_order_ignored");
  assert.equal(scenarios["out-of-order"].finalStatus,"demo_delivered");
  assert.equal(scenarios.malformed.finalStatus,"demo_waiting");
  const encoded=JSON.stringify(data.tracking);
  assert(!encoded.includes("must-not-leak"));
  assert(!encoded.includes("demoTrackingReference"));
  assert(!encoded.includes("rawUrl"));
  assert(!encoded.includes("2026-12-07T"));
});
