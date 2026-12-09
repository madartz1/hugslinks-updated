const walkthrough=Object.freeze({
 chargedCents:0,
 statuses:Object.freeze([
  'Checkout skipped. No payment session or order was created.',
  'Buyer receipt preview and recipient card email preview prepared on this page only.',
  'Supplier handoff skipped. No Printful order was created or confirmed.',
  'Sample tracking shows two packages. No carrier labels or tracking numbers were issued.',
 ]),
 receipt:'SAMPLE · Your Comfort HUG order is confirmed\n\nThe bear, mug, and complimentary animated card are included in the planned $39.99 bundle. No payment was taken in this walkthrough.',
 card:'SAMPLE · An animated HUG is waiting for you\n\nYour card is a little moment of connection. Open the sample below to see how the animation looks. This example does not use a private recipient link.',
 shipping:'SAMPLE · Your packages may arrive separately\n\nPackage 1: HUGSLinks bear.\nPackage 2: 11 oz mug.\nNothing shipped. These are not carrier notices.',
});

export function initNoPaymentWalkthrough(doc,location){
 const host=location?.hostname;
 if(location?.protocol!=='https:'||host!=='deploy-preview-91--hugslinks-web-build.netlify.app')return false;
 const el=id=>doc.getElementById(id);
 const section=el('walkthrough'),start=el('walk-start'),status=el('walk-status'),result=el('walk-result'),
   steps=el('walk-steps'),receipt=el('walk-receipt'),card=el('walk-card-note'),shipping=el('walk-shipping');
 if(!section||!start||!status||!result||!steps||!receipt||!card||!shipping)return false;
 section.hidden=false;
 start.addEventListener('click',()=>{
  const children=walkthrough.statuses.map(text=>{
   const li=doc.createElement('li');li.textContent=text;return li;
  });
  steps.replaceChildren(...children);
  receipt.textContent=walkthrough.receipt;
  card.textContent=walkthrough.card;
  shipping.textContent=walkthrough.shipping;
  result.hidden=false;
  status.textContent='Walkthrough complete. $0.00 charged. Nothing emailed or shipped.';
  start.textContent='Show the walkthrough again';
 });
 return true;
}
if(typeof document!=='undefined')initNoPaymentWalkthrough(document,location);
