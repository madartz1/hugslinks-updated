import {matchesComfortPaymentDestination} from './hugs-hold-owner-checkout.mjs';
import {verifyHoldPayment} from './hugs-hold-launch-policy.mjs';

const tag = 'hugs-hold-comfort-live-v1';
const sessionId = /^cs_live_[A-Za-z0-9]+$/;
const eventId = /^evt_[A-Za-z0-9]+$/;
const orderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const paidEvents = new Set(['checkout.session.completed','checkout.session.async_payment_succeeded']);

export function makeComfortPaymentHandoff({loadOrder, commitPayment, bindingKey=null, requireBinding=false}) {
  return async (event, stripe) => {
    const object = event?.data?.object;
    if(event?.livemode !== true || !paidEvents.has(event.type) || object?.metadata?.integration !== tag)
      return 'ignored';
    if(!eventId.test(event.id ?? '') || !sessionId.test(object.id ?? '')) return 'review';
    const session = await stripe.checkout.sessions.retrieve(object.id);
    if(session?.metadata?.integration !== tag || session.id !== object.id || session.livemode !== true
      || typeof session.client_reference_id !== 'string' || !orderId.test(session.client_reference_id)) return 'review';
    if(session.payment_status === 'unpaid') return 'awaiting_payment';
    if(session.automatic_tax?.enabled !== true || session.automatic_tax?.status !== 'complete') return 'review';
    const order = await loadOrder(session.client_reference_id);
    if(!order || order.sku !== 'comfort' || order.mode !== 'live' || order.merchandiseCents !== 3999)
      return 'review';
    if(order.stripeSessionId !== object.id) return 'review';
    if((requireBinding||order.binding)&&!matchesComfortPaymentDestination({session,binding:order.binding,key:bindingKey})) return 'review';
    const lines = await stripe.checkout.sessions.listLineItems(object.id,{limit:10});
    if(lines?.has_more !== false || !verifyHoldPayment(event,session,lines.data,order)) return 'review';
    if(['paid','in_fulfillment','shipped','delivered'].includes(order.state)) return 'already_recorded';
    if(order.state !== 'awaiting_payment') return 'review';
    const saved = await commitPayment({
      id:order.id, sessionId:object.id, eventId:event.id, tax:session.total_details.amount_tax,
      subtotal:order.subtotal, lines:order.lines, ...(order.binding?{binding:order.binding}:{}),
    });
    return saved ? 'recorded' : 'retry';
  };
}

// Constructing this repository does not connect to a database or create any orders.
export function comfortPaymentRepository(sql,{pilotKey=null}={}) {
  if(pilotKey!==null&&!/^[0-9a-f]{64}$/.test(pilotKey))throw TypeError('invalid_pilot_key');
  return {
    async loadOrder(id) {
      const [row] = await sql`
        SELECT id::text, mode, sku, state, merchandise_cents AS "merchandiseCents",
          stripe_session_id AS "stripeSessionId", subtotal_cents AS subtotal, stripe_expected_lines AS lines, shipping_cents AS "shippingCents", checkout_binding AS binding
        FROM hugs_hold.orders WHERE id = ${id}::uuid AND (${pilotKey}::text IS NULL OR pilot_key=${pilotKey})
      `;
      return row ?? null;
    },
    async commitPayment(p) {
      // One transaction. The guarded UPDATE is the concurrency lock: a replay cannot queue extra work.
      // No vendor API, card mail, or tracking mail is called from this handler.
      const [row] = await sql`
        WITH won AS (
          UPDATE hugs_hold.orders SET state = 'paid', paid_at = now(), tax_cents = ${p.tax}
          WHERE id = ${p.id}::uuid AND stripe_session_id = ${p.sessionId} AND subtotal_cents = ${p.subtotal}
            AND stripe_expected_lines = ${JSON.stringify(p.lines)}::jsonb
            AND checkout_binding IS NOT DISTINCT FROM ${p.binding?JSON.stringify(p.binding):null}::jsonb
            AND (${pilotKey}::text IS NULL OR pilot_key=${pilotKey})
            AND state = 'awaiting_payment' AND mode = 'live' AND sku = 'comfort' AND merchandise_cents = 3999
          RETURNING id
        ), logged AS (
          INSERT INTO hugs_hold.payment_events (stripe_event_id, order_id)
          SELECT ${p.eventId}, id FROM won RETURNING order_id
        ), queued AS (
          INSERT INTO hugs_hold.outbox (order_id, kind, dedupe_key)
          SELECT order_id, kinds.kind, 'paid-v1' FROM logged
          CROSS JOIN (VALUES ('fulfill'),('deliver_card'),('payment_confirmation')) AS kinds(kind)
          RETURNING id
        )
        SELECT count(*)::int AS count FROM queued
      `;
      return row?.count === 3;
    }
  };
}
