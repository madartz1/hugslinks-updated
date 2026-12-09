import {printfulHoldExternalId} from './hugs-hold-printful.mjs';

const uuid=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
const supplierId=x=>Number.isSafeInteger(x)&&x>0;
const inProduction=new Set(['pending','inprocess','partial','fulfilled']);
const components=new Set([20425,1320]); // Store-reviewed Comfort bear and 11 oz mug catalog IDs.
const cents=n=>Number.isSafeInteger(n)&&n>0&&n<=2_000_000;

function eligible(order,id){
  return order?.id===id&&order.sku==='comfort'&&order.mode==='live'&&order.state==='paid'&&
    order.paymentVerified===true&&order.refunded===false&&order.disputed===false&&order.fulfillmentAllowed===true&&
    order.merchandiseCents===3999&&order.recipient?.country_code==='US'&&order.shipping==='STANDARD'&&
    cents(order.maxSupplierCostCents)&&Array.isArray(order.lines)&&order.lines.length===2&&
    new Set(order.lines.map(x=>x?.catalogVariantId)).size===2&&new Set(order.lines.map(x=>x?.syncVariantId)).size===2&&
    order.lines.every(l=>components.has(l?.catalogVariantId)&&supplierId(l.syncVariantId)&&l.quantity===1&&
      l.mappingVerified===true&&!l.personalized);
}

function matchesProvider(result,externalId) {
  return supplierId(result?.id)&&result.externalId===externalId;
}

const hardHolds=new Set(['INVALID_DESTINATION','INVALID_SHIPPING_METHOD','INVALID_VARIANT_MAPPING',
  'SUPPLIER_VARIANT_UNAVAILABLE','SUPPLIER_COST_CAP_EXCEEDED','SUPPLIER_COST_CAP_CHANGED',
  'SUPPLIER_ORDER_DESTINATION_MISMATCH','SUPPLIER_ORDER_ITEMS_MISMATCH','ORDER_NOT_AUTHORIZED']);

// This worker is inert until supplied with a claimed outbox job, a server-owned paid order,
// and the separately guarded Printful adapter. Only the orchestration is implemented here.
export function makeComfortFulfillmentWorker({loadPaidOrder,adapter,recordFulfillment,liveWrites=false}){
  return async job=>{
    if(!job||job.kind!=='fulfill'||job.state!=='running'||typeof job.orderId!=='string'||!uuid.test(job.orderId))
      return {state:'ignored'};
    const order=await loadPaidOrder(job.orderId);
    if(!eligible(order,job.orderId))return {state:'needs_review',reason:'payment_or_mapping_unverified'};
    const input={orderId:order.id,recipient:order.recipient,shipping:order.shipping,lines:order.lines};
    const ext=printfulHoldExternalId(order.id);
    try{
      const quote=await adapter.quote(input);
      if(quote?.currency!=='USD'||!cents(quote.totalCents))return {state:'needs_review',reason:'invalid_supplier_quote'};
      if(quote.totalCents>order.maxSupplierCostCents)return {state:'needs_review',reason:'supplier_quote_over_cap'};
      if(!liveWrites)return {state:'dry_run',supplierCostCents:quote.totalCents};
      const draft=await adapter.prepareDraft(input);
      if(!matchesProvider(draft,ext)||!(draft.status==='draft'||inProduction.has(draft.status)))
        return {state:'needs_review',reason:'supplier_draft_not_verified'};
      // Adapter.confirmDraft independently re-checks payment, checks the current quote and
      // takes the durable single-use confirmation claim immediately before the charge.
      const confirmed=draft.status==='draft'?await adapter.confirmDraft(input):draft;
      if(!matchesProvider(confirmed,ext)||confirmed.id!==draft.id||!inProduction.has(confirmed.status))
        return {state:'needs_review',reason:'supplier_confirmation_not_verified'};
      const saved=await recordFulfillment({orderId:order.id,externalId:ext,supplierOrderId:confirmed.id});
      return saved?{state:'completed'}:{state:'reconcile',reason:'supplier_confirmed_ledger_pending'};
    }catch(error){
      if(hardHolds.has(error?.code)) return {state:'needs_review',reason:error.code};
      // Do not report an ambiguous supplier or DB write as a clean failure. The same
      // external ID and claims must be reconciled before further mutation by the caller.
      return {state:'reconcile',reason:'supplier_or_ledger_unverified'};
    }
  };
}
