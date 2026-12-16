const orderIdPattern = /^[A-Za-z0-9_-]{10,80}$/;
const liveSessionPattern = /^cs_live_[A-Za-z0-9]{6,150}$/;

export function bundleOrderRepository(sql) {
  return {
    // Called with a server-generated quote only, before returning a Checkout secret.
    // Exact retry is safe, but a conflicting retry must never replace an order.
    async saveQuotedOrder({ id, sessionId, ...quote }) {
      if (!orderIdPattern.test(id ?? '') || !liveSessionPattern.test(sessionId ?? '') ||
          !Array.isArray(quote.lines) || quote.lines.length === 0 || !quote.destination ||
          !quote.card || !Number.isSafeInteger(quote.shippingCents) || quote.shippingCents <= 0 ||
          !Number.isSafeInteger(quote.maxSupplierCents) || quote.maxSupplierCents <= 0) {
        throw new Error('INVALID_LIVE_ORDER');
      }
      const json = JSON.stringify(quote);
      const inserted = await sql`
        INSERT INTO hugs_bundle.orders (id, stripe_session_id, quoted_order)
        VALUES (${id}, ${sessionId}, ${json}::jsonb) ON CONFLICT DO NOTHING RETURNING id
      `;
      if (inserted.length === 1) return;
      const matching = await sql`
        SELECT id FROM hugs_bundle.orders WHERE id = ${id} AND stripe_session_id = ${sessionId}
          AND quoted_order = ${json}::jsonb
      `;
      if (matching.length !== 1) throw new Error('CHECKOUT_ORDER_CONFLICT');
    },
    async getOrder(orderId, sessionId) {
      const rows = await sql`
        SELECT id, stripe_session_id, quoted_order
        FROM hugs_bundle.orders WHERE id = ${orderId} AND stripe_session_id = ${sessionId}
      `;
      const row = rows[0];
      return row ? { ...row.quoted_order, id: row.id, sessionId: row.stripe_session_id } : null;
    },
    forOrder(orderId) {
      return {
        async claim(externalId) {
          const rows = await sql`
            INSERT INTO hugs_bundle.drafts (external_id, order_id) VALUES (${externalId}, ${orderId})
            ON CONFLICT DO NOTHING RETURNING external_id
          `;
          return rows.length === 1;
        },
        async record(externalId, { supplierDraftId, supplierTotalCents }) {
          const rows = await sql`
            UPDATE hugs_bundle.drafts SET supplier_draft_id = ${supplierDraftId},
              supplier_total_cents = ${supplierTotalCents}, recorded_at = COALESCE(recorded_at, now())
            WHERE external_id = ${externalId} AND order_id = ${orderId}
              AND (supplier_draft_id IS NULL OR
                (supplier_draft_id = ${supplierDraftId} AND supplier_total_cents = ${supplierTotalCents}))
            RETURNING external_id
          `;
          if (rows.length !== 1) throw new Error('DRAFT_LEDGER_MISMATCH');
        }
      };
    }
  };
}
