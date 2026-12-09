-- Isolated migration. Do not enable owner checkout until the pilot is approved.
BEGIN;
ALTER TABLE hugs_hold.orders
 ADD COLUMN IF NOT EXISTS checkout_binding jsonb,
 ADD COLUMN IF NOT EXISTS private_checkout text,
 ADD COLUMN IF NOT EXISTS pilot_key text,
 ADD COLUMN IF NOT EXISTS max_supplier_cost_cents integer;
CREATE UNIQUE INDEX IF NOT EXISTS hold_single_order_per_approved_pilot
 ON hugs_hold.orders(pilot_key) WHERE pilot_key IS NOT NULL;
COMMIT;
