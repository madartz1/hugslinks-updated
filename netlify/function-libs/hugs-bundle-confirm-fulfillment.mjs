import { createHash } from 'node:crypto';

const statuses = new Set(['pending','inprocess','partial','fulfilled']);
const positive = n=>Number.isSafeInteger(n) && n>0;
const norm = value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
const blocked = status=>({status});
const cents = price=>typeof price==='string'&&/^\d{1,5}\.\d{2}$/.test(price)
  ? Number(price.replace('.','')) : null;

// An internal worker contract only. The ledger's confirmation claim must be
// durable and unique. The payment reader must freshly retrieve Stripe, including
// the expanded latest charge. No confirmation operation is exposed to browsers.
export async function confirmBundleFromLedger({
  enabled=false,order,ledger,readPayment,lookup,confirm,resolveVariants
}={}) {
 if(enabled!==true) return blocked('disabled');
 if(!order || !/^hgb_[0-9a-f]{32}$/.test(order.id??'') ||
    !/^cs_live_[A-Za-z0-9]{6,150}$/.test(order.sessionId??'') ||
    !positive(order.supplierDraftId) || !positive(order.maxSupplierCents) ||
    !positive(order.supplierTotalCents) || order.supplierTotalCents>order.maxSupplierCents)
   return blocked('unverified_order');
 const externalId='hgb-'+createHash('sha256').update(order.id).digest('hex').slice(0,28);
 const expectedVariants=await resolveVariants(order.lines);
 if(!Array.isArray(expectedVariants) || !Array.isArray(order.lines) ||
    !expectedVariants.length || expectedVariants.length!==order.lines.length ||
    expectedVariants.some((v,i)=>v.sku!==order.lines[i].variantId ||
      v.quantity!==order.lines[i].quantity || !positive(v.syncVariantId)) ||
    new Set(expectedVariants.map(v=>v.syncVariantId)).size!==expectedVariants.length)
   return blocked('variant_unverified');
 const checkedDraft=draft=>draft?.id===order.supplierDraftId && draft.external_id===externalId &&
   (!order.recipientName || norm(draft.recipient?.name)===norm(order.recipientName)) &&
   draft.shipping==='STANDARD' && draft.costs?.currency==='USD' &&
   cents(draft.costs?.total)===order.supplierTotalCents &&
   ['address1','address2','city','state_code','country_code','zip'].every(
     key=>norm(draft.recipient?.[key])===norm(order.destination?.[key])) &&
   Array.isArray(draft.items) && draft.items.length===expectedVariants.length &&
   expectedVariants.every(v=>draft.items.filter(item=>
     item.sync_variant_id===v.syncVariantId && item.quantity===v.quantity).length===1);
 const mark=async draft=>{
  await ledger.recordConfirmation(order.id,draft.id,draft.status);
  return {status:'supplier_accepted',supplierOrderId:draft.id};
 };
 const draft=await lookup(externalId);
 if(!checkedDraft(draft))return blocked('supplier_mismatch');
 if(statuses.has(draft.status))return mark(draft);
 if(draft.status!=='draft')return blocked('supplier_review_required');
 const paid=async()=>{
  const s=await readPayment(order.sessionId), c=s?.payment_intent?.latest_charge;
  return s?.id===order.sessionId && s.livemode===true && s.mode==='payment' && s.status==='complete' &&
    s.payment_status==='paid' && s.client_reference_id===order.id && s.currency==='usd' &&
    s.metadata?.hugslinks_source==='bundle_checkout' && positive(s.amount_total) &&
    s.payment_intent?.livemode===true && s.payment_intent?.status==='succeeded' &&
    c?.livemode===true && c.status==='succeeded' && c.paid===true && c.captured===true &&
    c.refunded===false && c.amount_refunded===0 && c.disputed===false &&
    c.currency==='usd' && c.amount===s.amount_total;
 };
 if(!(await paid()))return blocked('payment_unavailable');
 if(!(await ledger.claimConfirmation(order.id,draft.id)))return blocked('reconcile_only');
 // This second read narrows the refund/dispute race. Never release a claim for
 // another confirmation call after an uncertain outcome.
 if(!(await paid()))return blocked('payment_unavailable');
 let confirmed;
 try{confirmed=await confirm(draft.id);}catch{return blocked('reconcile_only');}
 if(!checkedDraft(confirmed)||!statuses.has(confirmed.status))return blocked('reconcile_only');
 return mark(confirmed);
}
