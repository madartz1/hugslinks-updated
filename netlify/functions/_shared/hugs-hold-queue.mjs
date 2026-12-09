import {randomUUID} from 'node:crypto';
import {normalizeHoldShipments} from './hugs-hold-printful.mjs';

const modes=new Set(['test','live']);
const kinds=new Set(['fulfill','deliver_card','payment_confirmation','shipping_confirmation']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const reasonText=x=>typeof x==='string'&&/^[A-Za-z_]{1,96}$/.test(x)?x:'manual_reconciliation_required';

export function comfortQueue(sql,{mode='test',pilotKey=null}={}){
 if(!modes.has(mode)||pilotKey!==null&&(!/^[a-f0-9]{64}$/.test(pilotKey)||mode!=='live')) throw TypeError('Invalid queue mode');
 return {
  mode,
  async claim(){
   const lease=randomUUID();
   const [job]=await sql`
    WITH next_job AS (
     SELECT q.id FROM hugs_hold.outbox q JOIN hugs_hold.orders o ON o.id = q.order_id
     WHERE o.mode = ${mode} AND o.sku = 'comfort' AND q.state = 'pending'
       AND (${pilotKey}::text IS NULL OR o.pilot_key=${pilotKey})
       AND q.run_after <= now() AND o.state IN ('paid','in_fulfillment','shipped','delivered')
       AND (q.kind <> 'fulfill' OR o.state = 'paid')
     ORDER BY q.run_after, q.id LIMIT 1 FOR UPDATE OF q SKIP LOCKED
    )
    UPDATE hugs_hold.outbox q SET state = 'running', attempts = q.attempts + 1,
      lease_token = ${lease}::uuid, locked_until = now() + interval '3 minutes'
    FROM next_job WHERE q.id = next_job.id
    RETURNING q.id::text,q.order_id::text AS "orderId",q.kind,q.state,q.lease_token::text AS lease,
      q.dedupe_key AS "dedupeKey",q.attempts
   `;
   return job??null;
  },
  async close(job,outcome){
   const done=outcome?.state==='completed' || (mode==='test'&&outcome?.state==='dry_run');
   const [closed]=await sql`
    UPDATE hugs_hold.outbox SET state = ${done?'done':'needs_review'}, lease_token = NULL,
      locked_until = NULL, last_reason = ${done?null:reasonText(outcome?.reason)}
    WHERE id = ${job.id}::bigint AND state = 'running' AND lease_token = ${job.lease}::uuid
      AND locked_until > now()
    RETURNING id
   `;
   return Boolean(closed);
  },
  async flagExpired(){
   const [row]=await sql`
    WITH changed AS (
      UPDATE hugs_hold.outbox q SET state = 'needs_review',lease_token = NULL,locked_until = NULL,
        last_reason = 'expired_lease_review_before_retry'
      FROM hugs_hold.orders o WHERE o.id = q.order_id AND o.mode = ${mode} AND o.sku = 'comfort'
        AND (${pilotKey}::text IS NULL OR o.pilot_key=${pilotKey})
        AND q.state = 'running' AND (q.locked_until IS NULL OR q.locked_until <= now())
      RETURNING q.id
    )
    SELECT count(*)::int AS count FROM changed
   `;
   return row?.count??0;
  },
  async recordTracking(orderId,providerOrderId,shipments){
   if(!UUID.test(orderId??'')||mode!=='live'||!/^HH[a-f0-9]{30}$/.test(providerOrderId??'')) return 0;
   let count=0;
   for(const sh of normalizeHoldShipments(shipments)){
    if(!sh.trackingNumber||!sh.trackingUrl||!sh.shipDate||sh.reshipment)continue;
    const date=new Date(sh.shipDate+'T00:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==sh.shipDate)continue;
    const [row]=await sql`
      WITH verified AS (
       SELECT id FROM hugs_hold.orders WHERE id = ${orderId}::uuid AND mode = 'live'
         AND sku = 'comfort' AND (${pilotKey}::text IS NULL OR pilot_key=${pilotKey}) AND supplier_external_id = ${providerOrderId}
         AND state IN ('in_fulfillment','shipped','delivered') FOR UPDATE
      ), new_ship AS (
       INSERT INTO hugs_hold.shipments (order_id,provider_shipment_id,carrier,tracking_number,tracking_url,shipped_at)
       SELECT id,${String(sh.id)},${sh.carrier},${sh.trackingNumber},${sh.trackingUrl},${date.toISOString()}::timestamptz FROM verified
       ON CONFLICT (order_id,provider_shipment_id) DO NOTHING RETURNING order_id,provider_shipment_id
      ), change_order AS (
       UPDATE hugs_hold.orders o SET state = 'shipped' FROM new_ship n
       WHERE o.id = n.order_id AND o.state = 'in_fulfillment' RETURNING o.id
      ), pending AS (
       INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key)
       SELECT order_id,'shipping_confirmation','carrier-'||provider_shipment_id FROM new_ship
       ON CONFLICT (order_id,kind,dedupe_key) DO NOTHING RETURNING id
      )
      SELECT count(*)::int AS count FROM pending
    `;
    count+=row?.count??0;
   }
   return count;
  }
 };
}

// Instance must be given server-owned handlers. Only an explicitly armed runner can act on live data.
// No scheduler or public endpoint calls this function in Preview #91.
export function makeComfortQueueRunner({queue,handlers,liveEnabled=false}){
 return async ()=>{
  if(queue.mode!=='test'&&!(queue.mode==='live'&&liveEnabled===true))return {state:'disabled'};
  await queue.flagExpired();
  const job=await queue.claim();
  if(!job)return {state:'empty'};
  let result;
  try{
   result=kinds.has(job.kind)&&typeof handlers?.[job.kind]==='function'
      ? await handlers[job.kind](job)
      : {state:'needs_review',reason:'handler_not_configured'};
  }catch{
   result={state:'needs_review',reason:'handler_outcome_unverified'};
  }
  const closed=await queue.close(job,result);
  return {state:closed?(result?.state??'needs_review'):'lease_not_verified',kind:job.kind};
 };
}
