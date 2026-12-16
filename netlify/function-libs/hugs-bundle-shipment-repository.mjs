const positive = n => Number.isSafeInteger(n) && n > 0;
const token = (x, max) => typeof x === 'string' && x.length >= 1 &&
  x.length <= max && /^[A-Za-z0-9 #._-]+$/.test(x);
const externalRef = /^hgb-[a-f0-9]{28}$/;

// This is a private reconciliation worker, not a webhook or buyer-facing API.
// The callback must authenticate to the configured Printful store; the event is
// never the source for an order's package IDs, tracking number or carrier.
export async function reconcileBundleShipments({sql, externalId, lookup} = {}) {
  if (typeof sql !== 'function' || typeof lookup !== 'function' || !externalRef.test(externalId ?? ''))
    throw new Error('Invalid shipment reconciliation');
  const [draft] = await sql`SELECT supplier_draft_id FROM hugs_bundle.drafts
    WHERE external_id=${externalId} AND recorded_at IS NOT NULL`;
  if (!draft) return {status:'not_recorded', inserted:0};
  const expectedId = Number(draft.supplier_draft_id);
  const order = await lookup(externalId);
  if (!positive(expectedId) || order?.id !== expectedId || order.external_id !== externalId)
    throw new Error('Supplier order mismatch');
  if (!['partial','fulfilled'].includes(order.status)) return {status:'awaiting_shipment',inserted:0};
  if (!Array.isArray(order.shipments) || order.shipments.length > 100)
    throw new Error('Missing supplier shipment records');
  const seen = new Set();
  const rows = order.shipments.map(shipment => {
    if (!positive(shipment?.id) || seen.has(shipment.id) || !token(shipment.carrier,80) ||
        !token(shipment.tracking_number,100))
      throw new Error('Invalid supplier shipment');
    seen.add(shipment.id);
    // URL and contact details are intentionally not copied from provider data.
    return {id:shipment.id,carrier:shipment.carrier,number:shipment.tracking_number};
  });
  if (!rows.length) return {status:'awaiting_shipment',inserted:0};
  const inserted = await sql`INSERT INTO hugs_bundle.shipments
    (external_id, shipment_id, carrier, tracking_number)
    SELECT d.external_id, ship.id, ship.carrier, ship.number
    FROM hugs_bundle.drafts AS d
    CROSS JOIN jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS ship(id bigint,carrier text,number text)
    WHERE d.external_id=${externalId} AND d.supplier_draft_id=${expectedId}
    ON CONFLICT (external_id, shipment_id) DO NOTHING RETURNING shipment_id`;
  return {status:'observed',inserted:inserted.length};
}
