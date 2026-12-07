import test from "node:test";
import assert from "node:assert/strict";
import {shipmentFixture,trackingScenarios} from "../netlify/functions/_gift-stack/tracking.mjs";

test("signed synthetic shipment moves from sent to delivered with no real shipment",()=>{
 const demo=shipmentFixture();
 assert.equal(demo.mode,"simulation");
 assert.equal(demo.scenario,"normal");
 assert.equal(demo.status,"demo_delivered");
 assert.equal(demo.realShipment,false);assert.equal(demo.liveEventAccepted,false);
 assert.match(demo.demoTrackingReference,/^TRACK-DEMO-/);
 assert.deepEqual(demo.events.map(x=>[x.type,x.status,x.outcome]),[
  ["shipment_sent","demo_shipped","applied"],["shipment_delivered","demo_delivered","applied"]
 ]);
 assert.ok(demo.events.every(x=>/^2000-01-0[13]T/.test(x.at)));
 assert.ok(!JSON.stringify(demo).includes("https:"));
});
test("redelivery with increased retries does not apply the same fulfillment event twice",()=>{
 const demo=shipmentFixture("duplicate");
 assert.equal(demo.status,"demo_delivered");
 assert.deepEqual(demo.events.map(x=>x.outcome),["applied","duplicate_ignored","applied"]);
 assert.equal(demo.events[1].status,"demo_shipped");
 assert.equal(demo.events[0].at,demo.events[1].at);
});
test("out-of-order sent event cannot regress an already delivered shipment",()=>{
 const demo=shipmentFixture("out-of-order");
 assert.equal(demo.status,"demo_delivered");
 assert.deepEqual(demo.events.map(x=>[x.type,x.status,x.outcome]),[
  ["shipment_delivered","demo_delivered","applied"],["shipment_sent","demo_delivered","out_of_order_ignored"]
 ]);
});
test("malformed reference/JSON/time, unsigned and tampered events do not advance state or leak a tracking reference",()=>{
 const demo=shipmentFixture("malformed");
 assert.equal(demo.status,"demo_waiting");assert.equal(demo.demoTrackingReference,null);
 assert.deepEqual(demo.events.map(x=>x.outcome),[
  "malformed_rejected","malformed_rejected","malformed_rejected","signature_rejected","signature_rejected"
 ]);
 assert.ok(demo.events.every(x=>x.type==="invalid_event"&&x.at===null&&x.status==="demo_waiting"));
});
test("accepts only named fixtures and each run has independent state",()=>{
 assert.deepEqual(trackingScenarios,["normal","duplicate","out-of-order","malformed"]);
 for(const invalid of ["live","constructor","__proto__",{},null,"TRACK-123456789"])
  assert.throws(()=>shipmentFixture(invalid),/listed demo/);
 const one=shipmentFixture("duplicate");one.events[0].outcome="changed";
 assert.equal(shipmentFixture("duplicate").events[0].outcome,"applied");
});
