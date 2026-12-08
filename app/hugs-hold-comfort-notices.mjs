const cardPath='/app/winter-hug.html';
const trackingPath='/hugs-you-can-hold#comfort-checkout';
const stages=new Set(['sandbox_paid','supplier_simulated','shipment_simulated','delivery_simulated']);

// A no-network preview. Do not give these demo links to live recipients.
export function comfortSandboxNotices(stage){
 if(!stages.has(stage))return [];
 const payment={kind:'sender',subject:'[TEST] Your Comfort HUG order is confirmed',
  body:'Thank you for sending a Comfort HUG. Your test total was $53.57: $39.99 for the bear, mug, and animated card, plus $13.58 in sample shipping. Nothing was charged.',
  label:'View test order',path:trackingPath};
 const card={kind:'recipient',subject:'[TEST] An animated HUG is waiting for you',
  body:'Someone is thinking of you. Open the sample animated HUG below. The bear and mug can ship separately. This is a demo; no gift will arrive.',
  label:'Open the sample animated HUG',path:cardPath};
 const shipment={kind:'shipment',subject:'[TEST] Your Comfort HUG shipment update',
  body:'A shipment was recorded in the rehearsal. Your bear and mug may ship separately. No parcel or real tracking number was issued in this test.',
  label:'View test tracking',path:trackingPath};
 return stage==='shipment_simulated'||stage==='delivery_simulated'?[payment,card,shipment]:[payment,card];
}
