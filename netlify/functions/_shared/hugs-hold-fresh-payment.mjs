import {isHoldUuid} from './hugs-hold-effects.mjs';

const amount=x=>Number.isSafeInteger(x)&&x>0&&x<=2_000_000;
const stripeId=(prefix,x)=>typeof x==='string'&&x.startsWith(prefix)&&/^[A-Za-z0-9]+$/.test(x.slice(prefix.length));
const ref=x=>typeof x==='string'?x:x?.id;
const liveTag='hugs-hold-comfort-live-v1';

// A current, read-only safety check immediately before irreversible work. The
// verified payment-event row and charged total come from the server ledger.
export function makeComfortFreshPayment({sql,stripe}){
 return async orderId=>{
  if(!isHoldUuid(orderId))return false;
  const [order]=await sql`
   SELECT o.stripe_session_id AS session, (o.subtotal_cents+o.tax_cents)::int AS total
   FROM hugs_hold.orders o
   WHERE o.id=${orderId}::uuid AND o.sku='comfort' AND o.mode='live' AND o.merchandise_cents=3999
     AND o.card_amount_cents=0 AND o.state IN ('paid','in_fulfillment','shipped','delivered')
     AND EXISTS(SELECT 1 FROM hugs_hold.payment_events p WHERE p.order_id=o.id)
  `;
  if(!stripeId('cs_live_',order?.session)||!amount(order?.total))return false;
  const s=await stripe.checkout.sessions.retrieve(order.session);
  if(s?.id!==order.session||s.livemode!==true||s.mode!=='payment'||s.status!=='complete'||s.payment_status!=='paid'||
    s.currency!=='usd'||s.amount_total!==order.total||s.client_reference_id!==orderId||s.metadata?.integration!==liveTag)
    return false;
  const pi=ref(s.payment_intent);
  if(!stripeId('pi_',pi))return false;
  const intent=await stripe.paymentIntents.retrieve(pi);
  const ch=ref(intent?.latest_charge);
  if(intent?.id!==pi||intent.livemode!==true||intent.status!=='succeeded'||intent.currency!=='usd'||
     intent.amount!==order.total||intent.amount_received!==order.total||!stripeId('ch_',ch))return false;
  const charge=await stripe.charges.retrieve(ch);
  if(charge?.id!==ch||charge.livemode!==true||ref(charge.payment_intent)!==pi||charge.currency!=='usd'||
     charge.status!=='succeeded'||charge.paid!==true||charge.captured!==true||charge.amount!==order.total||
     charge.amount_captured!==order.total||charge.refunded!==false||charge.amount_refunded!==0||
     charge.disputed!==false)return false;
  // An outstanding refund can precede an updated refunded total; also hold on ambiguity.
  const refunds=await stripe.refunds.list({charge:ch,limit:1});
  return refunds?.has_more===false&&Array.isArray(refunds.data)&&refunds.data.length===0;
 };
}
