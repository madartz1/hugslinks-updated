import {createHash} from 'node:crypto';
import {comfortAddress,comfortDigests,openComfortCheckout} from './hugs-hold-owner-checkout.mjs';

const h=x=>createHash('sha256').update(x).digest('hex');
// Reuse a reviewed, already playable private HUGS Cards card for this one pilot.
// Neither workers nor customers can substitute the card after checkout.
export function makePilotCardLookup(cardStoreSql){
 return async({buyer,recipient,card})=>{
  if(!/^[a-f0-9]{32}$/.test(card?.id??'')||!/^[a-f0-9]{64}$/.test(card?.token??''))return null;
  const [r]=await cardStoreSql`
   SELECT id FROM hugs_private_cards WHERE id=${card.id} AND view_hash=${h(card.token)}
    AND owner=${buyer} AND recipient_email=${recipient}
    AND state='ready' AND email_state='pending' AND deleted_at IS NULL AND purged_at IS NULL
    AND (expires_at IS NULL OR expires_at>now()) AND card->'media'->'video' IS NOT NULL
  `;
  return r?{id:card.id,token:card.token}:null;
 };
}
export function makeComfortPilotData({sql,cardStoreSql,secret,pilotKey}){
 if(!/^[a-f0-9]{64}$/.test(secret??'')||!/^[a-f0-9]{64}$/.test(pilotKey??''))throw Error('pilot_not_configured');
 const key=Buffer.from(secret,'hex'),readCard=makePilotCardLookup(cardStoreSql);
 async function load(id){
  const [r]=await sql`
   SELECT id::text,mode,sku,state, merchandise_cents AS "merchandiseCents",
    shipping_cents AS "shippingCents",tax_cents AS "taxCents",(subtotal_cents+tax_cents)::int AS "totalCents",
    checkout_binding AS binding,private_checkout AS sealed,max_supplier_cost_cents AS "maxSupplierCostCents",
    supplier_external_id AS "supplierExternalId",supplier_order_id::text AS provider
   FROM hugs_hold.orders WHERE id=${id}::uuid AND pilot_key=${pilotKey} AND sku='comfort' AND mode='live'
    AND state IN ('paid','in_fulfillment','shipped','delivered')
    AND EXISTS(SELECT 1 FROM hugs_hold.payment_events WHERE order_id=${id}::uuid)
  `;
  if(!r?.sealed)return null;
  const p=openComfortCheckout(key,id,r.sealed),a=comfortAddress(p.recipient);
  if(!a||typeof p.buyer!=='string'||!Array.isArray(p.lines)||p.lines.length!==2)return null;
  const digest=comfortDigests(key,p.buyer,a);
  if(digest.buyer!==r.binding?.buyer||digest.destination!==r.binding?.destination)return null;
  const {binding,sealed,provider,...safe}=r;
  const supplierOrderId=provider===null?null:Number(provider);
  return {...safe,payload:p,recipient:a,supplierOrderId};
 }
 return {
  async loadTrackingOrder(id){
   const order=await load(id);
   if(!order||!Number.isSafeInteger(order.supplierOrderId)||order.supplierOrderId<1)return null;
   const {supplierOrderId,supplierExternalId,mode,sku,state}=order;
   return {id:order.id,supplierOrderId,supplierExternalId,mode,sku,state};
  },
  async loadPaidOrder(id){
   const o=await load(id);
   if(!o||o.state!=='paid'||!await readCard({buyer:o.payload.buyer,recipient:o.payload.cardRecipient,card:o.payload.card}))return null;
   const {payload,...order}=o;
   return {...order,lines:payload.lines,shipping:'STANDARD',paymentVerified:true,refunded:false,disputed:false,fulfillmentAllowed:true};
  },
  async loadNoticeOrder(job){
   const o=await load(job.orderId);
   if(!o)return null;
   const {payload,recipient,...safe}=o;
   const base={...safe,buyerEmail:payload.buyer,buyerEmailVerified:true,paymentVerified:true,refunded:false,disputed:false};
   if(job.kind==='deliver_card'){
    const card=await readCard({buyer:payload.buyer,recipient:payload.cardRecipient,card:payload.card});
    return card?{...base,recipientEmail:payload.cardRecipient,cardRecipientVerified:true,
      privateCardUrl:'https://hugslinks.com/app/view-card.html#'+card.id+'.'+card.token}:null;
   }
   if(job.kind==='shipping_confirmation'){
    if(!/^carrier-[1-9][0-9]{0,15}$/.test(job.dedupeKey??''))return null;
    const key=job.dedupeKey.slice(8);
    const [r]=await sql`SELECT provider_shipment_id AS id,carrier,tracking_number,tracking_url,
     to_char(shipped_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS ship_date FROM hugs_hold.shipments
     WHERE order_id=${job.orderId}::uuid AND provider_shipment_id=${key}`;
    if(!r)return null;
    return {...base,shipment:{...r,id:Number(r.id)}};
   }
   return base;
  }
 };
}
