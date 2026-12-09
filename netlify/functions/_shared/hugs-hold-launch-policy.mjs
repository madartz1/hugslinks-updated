// Server-only release gates. Quote and payment evidence must come from our own authenticated providers.
const cents=n=>Number.isSafeInteger(n)&&n>=0&&n<=2_000_000;
const restrictedSku=new Set(['signature','personalized','comfort','love','ultimate']);
export function assessHoldLaunch(input,time=Date.now()){
 const blockers=[];
 const q=input?.quote;
 if(input?.liveEnabled!==true)blockers.push('disabled');
 if(input?.accountReady!==true||input?.taxReady!==true)blockers.push('payment_setup');
 if(input?.artworkApproved!==true||input?.supplierVariantsReviewed!==true)blockers.push('supplier_mapping');
 if(!restrictedSku.has(input?.sku)||!q||q.source!=='printful-api'||q.currency!=='USD'||!Number.isFinite(q.expiresAt)||q.expiresAt<=time||!cents(q.production)||!q.production||!cents(q.shipping)||!cents(q.supplierTax))blockers.push('missing_fresh_quote');
 const values=[input?.merchandise,input?.shippingCharged,input?.fees,input?.reserve,input?.minimumContribution];
 if(!values.every(cents)||!input.merchandise||!input.minimumContribution)blockers.push('missing_pricing_approval');
 const valid=values.every(cents)&&[q?.production,q?.shipping,q?.supplierTax].every(cents);
 const contribution=valid?input.merchandise+input.shippingCharged-q.production-q.shipping-q.supplierTax-input.fees-input.reserve:null;
 if(contribution===null||contribution<input.minimumContribution||contribution<=0)blockers.push('margin_below_floor');
 return {allowed:blockers.length===0,blockers,contribution};
}
// Only use after verifying the Stripe webhook signature and fetching all line items with the server key.
export function verifyHoldPayment(event,session,lines,order){
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event?.type)||typeof event.livemode!=='boolean'||session?.livemode!==event.livemode||order?.mode!==(event.livemode?'live':'test')) return false;
 if(session?.id!==order?.stripeSessionId||event?.data?.object?.id!==session.id||session.payment_status!=='paid'||session.status!=='complete'||session.mode!=='payment'||session.currency!=='usd'||session.client_reference_id!==order.id) return false;
 const shipping=order.binding?order.shippingCents:0;
 if(!cents(shipping)||shipping>order.subtotal) return false;
 if(session.total_details?.amount_discount!==0||session.total_details?.amount_shipping!==shipping||!cents(session.total_details?.amount_tax)||!cents(session.amount_total)||!cents(order.subtotal)||session.amount_subtotal!==order.subtotal-shipping||session.amount_total!==order.subtotal+session.total_details.amount_tax) return false;
 if(!Array.isArray(lines)||!Array.isArray(order.lines)||!lines.length||lines.length!==order.lines.length) return false;
 const seen=new Set();
 let total=0;
 for(const e of order.lines){
  if(typeof e.priceId!=='string'||!e.priceId||seen.has(e.priceId)||!cents(e.unit)||e.unit===0||!Number.isInteger(e.quantity)||e.quantity<1||e.quantity>20) return false;
  seen.add(e.priceId);
  const a=lines.filter(x=>x?.price?.id===e.priceId);
  if(a.length!==1||a[0].price.type!=='one_time'||a[0].currency!=='usd'||a[0].quantity!==e.quantity||a[0].amount_subtotal!==e.unit*e.quantity)return false;
  total+=a[0].amount_subtotal;
 }
 return total+shipping===order.subtotal;
}
