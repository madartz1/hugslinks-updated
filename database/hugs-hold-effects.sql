-- Apply after hugs-hold-queue.sql. Do not install in production before rollout review.
BEGIN;
ALTER TABLE hugs_hold.orders ADD COLUMN IF NOT EXISTS supplier_order_id bigint
 CHECK (supplier_order_id BETWEEN 1 AND 9007199254740991);
CREATE UNIQUE INDEX IF NOT EXISTS hold_supplier_order_id_unique
 ON hugs_hold.orders(supplier_order_id) WHERE supplier_order_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS hugs_hold.effects (
 order_id uuid NOT NULL REFERENCES hugs_hold.orders(id),
 action text NOT NULL CHECK (action IN ('supplier_draft','supplier_confirm','payment_confirmation','deliver_card','shipping_confirmation')),
 effect_key text NOT NULL CHECK (length(effect_key) BETWEEN 1 AND 96),
 created_at timestamptz NOT NULL DEFAULT now(),
 accepted_at timestamptz,
 provider_ref text CHECK (length(provider_ref) BETWEEN 1 AND 128),
 CHECK ((accepted_at IS NULL) = (provider_ref IS NULL)),
 PRIMARY KEY(order_id,action,effect_key)
);
REVOKE ALL ON hugs_hold.effects FROM PUBLIC;
COMMIT;
