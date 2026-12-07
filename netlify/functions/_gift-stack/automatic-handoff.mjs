import {createHash} from "node:crypto";
import {shipmentFixture} from "./tracking.mjs";

export const AUTOMATIC_ORIGIN="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const eventsExpected=Object.freeze(["shipment_sent","shipment_delivered"]);
const checkpoints=["demo_shipped","demo_delivered"];
const demoSelection=record=>record?.previewOrigin===AUTOMATIC_ORIGIN&&record.status==="draft_rehearsed_not_submitted"&&
 /^DEMO-[A-F0-9]{12}$/.test(record.reference??"")&&/^[a-f0-9]{64}$/.test(record.sessionHash??"")&&
 record.selection?.sku==="warm-hug"&&record.selection.size==="M"&&record.selection.cardId==="winter-hug"&&
 record.selection.phoneModel===undefined&&Array.isArray(record.selection.items)&&record.selection.items.length===2&&
 record.selection.items[0]?.key==="tee"&&record.selection.items[0]?.variantId===4012&&record.selection.items[0]?.quantity===1&&
 record.selection.items[1]?.key==="mug"&&record.selection.items[1]?.variantId===1320&&record.selection.items[1]?.quantity===1;
function reference(record){
 return "SIM-GIFT-"+createHash("sha256").update("warm-hug-auto-v1\n"+record.reference+"\n"+record.sessionHash)
  .digest("hex").slice(0,16).toUpperCase();
}
function validEvents(events,giftReference){
 return Array.isArray(events)&&events.length===2&&events.every((x,i)=>
  x?.type===eventsExpected[i]&&x.outcome==="applied"&&x.status===checkpoints[i]&&
  x.simulatedSupplierReference===giftReference&&typeof x.at==="string"&&Number.isFinite(Date.parse(x.at)))&&
  Date.parse(events[0].at)<Date.parse(events[1].at);
}
// These are signed local test events. This module makes no supplier, mail, or shipping calls.
export function buildAutomaticHandoff(record){
 if(!demoSelection(record))return null;
 const giftReference=reference(record);
 const rehearsal=shipmentFixture("duplicate",{correlationReference:giftReference});
 const events=rehearsal.events.filter(e=>e.outcome==="applied").map(e=>({...e,simulatedSupplierReference:giftReference}));
 if(rehearsal.status!=="demo_delivered"||rehearsal.realShipment!==false||rehearsal.liveEventAccepted!==false||
   rehearsal.events.filter(e=>e.outcome==="duplicate_ignored").length!==1||!validEvents(events,giftReference))
  throw Error("automatic_fixture_not_verified");
 return {schema:1,source:"verified_sandbox_payment",supplierOrder:{reference:giftReference,provider:"local_simulation",status:"simulated_created"},
  tracking:{status:rehearsal.status,reference:rehearsal.demoTrackingReference,events},
  supplierApiCalled:false,physicalShipment:false,realTrackingCreated:false,emailSent:false};
}
export function publicAutomaticHandoff(record){
 if(!demoSelection(record))return null;
 const gift=record.automaticHandoff, key=reference(record);
 if(gift?.schema!==1||gift.source!=="verified_sandbox_payment"||gift.supplierOrder?.reference!==key||
  gift.supplierOrder.provider!=="local_simulation"||gift.supplierOrder.status!=="simulated_created"||
  gift.tracking?.reference!=="TRACK-DEMO-"+key.slice("SIM-GIFT-".length)||gift.tracking.status!=="demo_delivered"||
  !validEvents(gift.tracking.events,key)||gift.supplierApiCalled!==false||gift.physicalShipment!==false||
  gift.realTrackingCreated!==false||gift.emailSent!==false)return null;
 return {mode:"sandbox_simulation",status:"simulated_delivered",paidSandboxVerified:true,supplierOrderCount:1,
  simulatedSupplierReference:key,tracking:{status:gift.tracking.status,reference:gift.tracking.reference,
   eventTypes:gift.tracking.events.map(x=>x.type)},supplierApiCalled:false,physicalShipment:false,realTrackingCreated:false,emailSent:false};
}
