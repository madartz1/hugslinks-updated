export function bundleOrderRepository(sql) {
  return {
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
