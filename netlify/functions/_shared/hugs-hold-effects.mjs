import {printfulHoldExternalId} from './hugs-hold-printful.mjs';

export const isHoldUuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
export const holdMailKinds=new Set(['payment_confirmation','deliver_card','shipping_confirmation']);
const dbId=x=>typeof x==='string'&&/^[1-9][0-9]{0,17}$/.test(x);
function effectJob(job,action,key) {
 if(!job||!isHoldUuid(job.orderId)||!dbId(job.id)||!isHoldUuid(job.lease)||job.state!=='running')return false;
 if(holdMailKinds.has(action))return job.kind===action&&key===job.dedupeKey&&
  (action==='shipping_confirmation'?/^carrier-[1-9][0-9]{0,15}$/.test(key):key==='paid-v1');
 return job.kind==='fulfill'&&job.dedupeKey==='paid-v1'&&['supplier_draft','supplier_confirm'].includes(action)&&
  key===printfulHoldExternalId(job.orderId);
}

// SQL is only supplied by the server runner. Claims survive restarts and never
// expire automatically, including when a vendor response times out.
export function comfortEffects(sql) {
 return {
  async claim(job,action,key){
   if(!effectJob(job,action,key)) return 'denied';
   const [row]=await sql`
    WITH allowed AS (
      SELECT o.id FROM hugs_hold.orders o JOIN hugs_hold.outbox q ON q.order_id=o.id
      WHERE o.id=${job.orderId}::uuid AND o.mode='live' AND o.sku='comfort'
        AND o.state IN ('paid','in_fulfillment','shipped','delivered')
        AND (q.kind<>'fulfill' OR o.state='paid')
        AND q.id=${job.id}::bigint AND q.kind=${job.kind} AND q.dedupe_key=${job.dedupeKey} AND q.state='running'
        AND q.lease_token=${job.lease}::uuid AND q.locked_until>now()
        AND EXISTS (SELECT 1 FROM hugs_hold.payment_events pe WHERE pe.order_id=o.id)
      FOR UPDATE OF o,q
    ), inserted AS (
      INSERT INTO hugs_hold.effects(order_id,action,effect_key)
      SELECT id,${action},${key} FROM allowed ON CONFLICT DO NOTHING RETURNING order_id
    )
    SELECT CASE WHEN EXISTS(SELECT 1 FROM inserted) THEN 'claimed'
      WHEN EXISTS(SELECT 1 FROM allowed a JOIN hugs_hold.effects e ON a.id=e.order_id
                  WHERE e.action=${action} AND e.effect_key=${key} AND e.accepted_at IS NOT NULL) THEN 'accepted'
      WHEN EXISTS(SELECT 1 FROM allowed) THEN 'reconcile' ELSE 'denied' END AS state
   `;
   return row?.state??'denied';
  },
  async acceptMail(job,provider){
   if(!effectJob(job,job?.kind,job?.dedupeKey)||!isHoldUuid(provider))return false;
   const [row]=await sql`
     UPDATE hugs_hold.effects SET accepted_at=now(),provider_ref=${provider}
     WHERE order_id=${job.orderId}::uuid AND action=${job.kind} AND effect_key=${job.dedupeKey}
       AND accepted_at IS NULL RETURNING order_id
   `;
   return Boolean(row);
  },
  async recordFulfillment(job,result){
   const ext=result?.externalId, provider=result?.supplierOrderId;
   if(!effectJob(job,'supplier_confirm',ext)||job.orderId!==result.orderId||
      !Number.isSafeInteger(provider)||provider<1)return false;
   const [row]=await sql`
    WITH saved AS (
     UPDATE hugs_hold.orders o SET supplier_external_id=${ext},supplier_order_id=${provider}::bigint,state='in_fulfillment'
     WHERE o.id=${job.orderId}::uuid AND o.mode='live' AND o.sku='comfort' AND o.state='paid'
       AND o.supplier_order_id IS NULL AND o.supplier_external_id IS NULL
       AND EXISTS (SELECT 1 FROM hugs_hold.effects e WHERE e.order_id=o.id AND e.action='supplier_confirm' AND e.effect_key=${ext})
       AND EXISTS (SELECT 1 FROM hugs_hold.payment_events pe WHERE pe.order_id=o.id)
     RETURNING id
    ), marked AS (
     UPDATE hugs_hold.effects e SET accepted_at=now(),provider_ref=${String(provider)}
     FROM saved WHERE e.order_id=saved.id AND e.action='supplier_confirm' AND e.effect_key=${ext} AND e.accepted_at IS NULL
     RETURNING e.order_id
    )
    SELECT EXISTS (SELECT 1 FROM marked) OR EXISTS (
      SELECT 1 FROM hugs_hold.orders WHERE id=${job.orderId}::uuid AND mode='live' AND sku='comfort'
      AND supplier_external_id=${ext} AND supplier_order_id=${provider}::bigint
      AND state IN ('in_fulfillment','shipped','delivered')
    ) AS ok
   `;
   return row?.ok===true;
  }
 };
}
