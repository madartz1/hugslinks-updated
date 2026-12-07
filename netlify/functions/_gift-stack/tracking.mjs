import {createHmac,randomBytes,timingSafeEqual} from "node:crypto";

// This file has no HTTP handler, provider SDK, fetch, or environment credentials.
// It generates and validates its own signed synthetic Printful v2-shaped events.
export const trackingScenarios=Object.freeze(["normal","duplicate","out-of-order","malformed"]);
const defaultFixture=Object.freeze({
 storeId:990000001,orderId:990000002,shipmentId:990000003,externalId:"DEMO-HUGS-TRACKING-0001",
 tracking:"TRACK-DEMO-0001",shippedAt:"2000-01-01T12:00:00.000Z",deliveredAt:"2000-01-03T12:00:00.000Z"
});
const states=["demo_waiting","demo_shipped","demo_delivered"];
const eventRank=Object.freeze({shipment_sent:1,shipment_delivered:2});
const MAX_BYTES=4096;
const signedHeaders=Object.freeze({
 key:"x-pf-webhook-public-key",signature:"x-pf-webhook-signature"
});
const knownKeys=(o,allowed)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>allowed.includes(k));
const signature=(body,key)=>createHmac("sha256",key).update(body).digest();
function verify(raw,headers,key,publicKey){
 if(!Buffer.isBuffer(raw)||raw.length>MAX_BYTES||headers?.[signedHeaders.key]!==publicKey)return false;
 const proof=headers?.[signedHeaders.signature];
 if(typeof proof!=="string"||!(/^[0-9a-f]{64}$/i).test(proof))return false;
 return timingSafeEqual(signature(raw,key),Buffer.from(proof,"hex"));
}
function decodeSynthetic(raw,headers,key,publicKey,fixture){
 if(!verify(raw,headers,key,publicKey))return {error:"signature_rejected"};
 let parsed;
 try{parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}catch{return {error:"malformed_rejected"};}
 if(!knownKeys(parsed,["type","occurred_at","retries","store_id","data"])||typeof parsed.type!=="string"||!Object.hasOwn(eventRank,parsed.type)||parsed.store_id!==fixture.storeId||
  !Number.isInteger(parsed.retries)||parsed.retries<0||parsed.retries>10||typeof parsed.occurred_at!=="string"||
  !knownKeys(parsed.data,["order","shipment"]))return {error:"malformed_rejected"};
 const {order,shipment}=parsed.data;
 if(!knownKeys(order,["id","external_id","store_id"])||order.id!==fixture.orderId||order.external_id!==fixture.externalId||order.store_id!==fixture.storeId||
  !knownKeys(shipment,["id","store_id","tracking_number"])||shipment.id!==fixture.shipmentId||shipment.store_id!==fixture.storeId||
  shipment.tracking_number!==fixture.tracking)return {error:"malformed_rejected"};
 const time=Date.parse(parsed.occurred_at);
 if(!Number.isFinite(time)||new Date(time).toISOString()!==parsed.occurred_at)return {error:"malformed_rejected"};
 return {type:parsed.type,at:parsed.occurred_at,time,rank:eventRank[parsed.type],
  // Retries change the provider delivery attempt, not the fulfillment event identity.
  fingerprint:`${fixture.storeId}:${fixture.orderId}:${fixture.shipmentId}:${parsed.type}:${parsed.occurred_at}`};
}
function advance(state,event){
 if(event.error)return {next:state,entry:{type:"invalid_event",outcome:event.error,status:states[state.rank],at:null}};
 const base={type:event.type,at:event.at};
 if(state.seen.has(event.fingerprint))return {next:state,entry:{...base,outcome:"duplicate_ignored",status:states[state.rank]}};
 const seen=new Set(state.seen).add(event.fingerprint);
 const stale=event.rank<=state.rank||event.time<state.time;
 // Delivered may legitimately reach us before "sent". A subsequently arriving older sent
 // event must not downgrade delivery. A stale delivered event cannot advance a newer state.
 const next=stale?{...state,seen}:{rank:event.rank,time:event.time,seen};
 return {next,entry:{...base,outcome:stale?"out_of_order_ignored":"applied",status:states[next.rank]}};
}
function document(fixture,type,retries=0){
 return {type,occurred_at:type==="shipment_sent"?fixture.shippedAt:fixture.deliveredAt,retries,store_id:fixture.storeId,
  data:{order:{id:fixture.orderId,external_id:fixture.externalId,store_id:fixture.storeId},
   shipment:{id:fixture.shipmentId,store_id:fixture.storeId,tracking_number:fixture.tracking}}};
}
export function shipmentFixture(scenario="normal",{correlationReference}={}){
 if(!trackingScenarios.includes(scenario))throw new RangeError("Choose a listed demo tracking scenario.");
 if(correlationReference!==undefined&&(typeof correlationReference!=="string"||!/^SIM-GIFT-[A-F0-9]{16}$/.test(correlationReference)))
  throw new RangeError("Choose a valid simulated gift reference.");
 const suffix=correlationReference?.slice("SIM-GIFT-".length);
 const fixture=suffix?{...defaultFixture,externalId:correlationReference,tracking:"TRACK-DEMO-"+suffix}:defaultFixture;
 const key=randomBytes(32),publicKey=randomBytes(24).toString("base64");
 function envelope(data){
  const raw=Buffer.from(typeof data==="string"?data:JSON.stringify(data),"utf8");
  return {raw,headers:{[signedHeaders.key]:publicKey,[signedHeaders.signature]:signature(raw,key).toString("hex")}};
 }
 const shipped=envelope(document(fixture,"shipment_sent"));
 const delivered=envelope(document(fixture,"shipment_delivered"));
 const attempts=scenario==="duplicate"?[shipped,envelope(document(fixture,"shipment_sent",1)),delivered]:
  scenario==="out-of-order"?[delivered,shipped]:
  scenario==="malformed"?[
   envelope("{"),
   envelope({...document(fixture,"shipment_sent"),occurred_at:"invalid"}),
   envelope({...document(fixture,"shipment_sent"),store_id:fixture.storeId-1}),
   {...shipped,headers:undefined},
   {...shipped,raw:Buffer.concat([shipped.raw,Buffer.from(" ")])}
  ]:[shipped,delivered];
 let state={rank:0,time:Number.NEGATIVE_INFINITY,seen:new Set()};
 const events=attempts.map(attempt=>{
  const {next,entry}=advance(state,decodeSynthetic(attempt.raw,attempt.headers,key,publicKey,fixture));
  state=next;
  return entry;
 });
 return {mode:"simulation",scenario,status:states[state.rank],events,demoTrackingReference:state.rank>0?fixture.tracking:null,
  realShipment:false,liveEventAccepted:false};
}
