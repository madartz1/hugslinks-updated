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

const usStates=new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const validText=x=>x.length>0&&x.length<=100&&!/[\x00-\x1f\x7f]/.test(x);
export function previewDelivery(values){
 const entries=['name','address1','address2','city','state','zip','email'];
 const v=Object.fromEntries(entries.map(k=>[k,typeof values?.[k]==='string'?values[k].trim():'']));
 v.state=v.state.toUpperCase();
 const invalid=['name','address1','address2','city','state','zip','email'].find(k=>{
  if(k==='address2')return v[k]&&!validText(v[k]);
  if(k==='state')return !usStates.has(v[k]);
  if(k==='zip')return !/^\d{5}(?:-\d{4})?$/.test(v[k]);
  if(k==='email')return !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(v[k])||v[k].length>254;
  return !validText(v[k]);
 });
 if(invalid)return {invalid};
 return {address:[v.name,v.address1,v.address2,v.city+', '+v.state+' '+v.zip,'United States'].filter(Boolean).join('\n'),email:v.email};
}

export function initNoPaymentWalkthrough(doc,location){
 const host=location?.hostname;
 if(location?.protocol!=='https:'||host!=='deploy-preview-91--hugslinks-web-build.netlify.app')return false;
 const el=id=>doc.getElementById(id);
 const section=el('walkthrough'),start=el('walk-start'),status=el('walk-status'),result=el('walk-result'),
   steps=el('walk-steps'),receipt=el('walk-receipt'),card=el('walk-card-note'),shipping=el('walk-shipping'),address=el('walk-address'),email=el('walk-card-address');
 const fields=['name','address1','address2','city','state','zip','email'];
 if(!section||!start||!status||!result||!steps||!receipt||!card||!shipping||!address||!email||fields.some(k=>!el('delivery-'+k)))return false;
 section.hidden=false;
 start.addEventListener('click',()=>{
  const input=previewDelivery(Object.fromEntries(fields.map(k=>[k,el('delivery-'+k).value])));
  for(const k of fields)el('delivery-'+k).removeAttribute('aria-invalid');
  if(input.invalid){
   result.hidden=true;address.textContent='';email.textContent='';
   const field=el('delivery-'+input.invalid);field.setAttribute('aria-invalid','true');field.focus();
   const labels={name:'package recipient name',address1:'street address',address2:'apartment or unit',city:'city',state:'two-letter US state',zip:'ZIP code',email:'email for the animated card'};
   status.textContent='Enter a valid sample '+labels[input.invalid]+'. No details were sent.';
   return;
  }
  address.textContent='Bear and mug ship to (sample):\n'+input.address;
  email.textContent='Animated card goes to (sample): '+input.email;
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
