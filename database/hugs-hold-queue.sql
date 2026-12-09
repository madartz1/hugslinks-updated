-- Apply after hugs-hold-orders.sql and hugs-hold-payment-handoff.sql on an isolated test DB first.
BEGIN;
ALTER TABLE hugs_hold.outbox ADD COLUMN IF NOT EXISTS lease_token uuid;
ALTER TABLE hugs_hold.outbox ADD COLUMN IF NOT EXISTS last_reason text CHECK (length(last_reason) <= 96);
ALTER TABLE hugs_hold.shipments ADD COLUMN IF NOT EXISTS tracking_url text CHECK (length(tracking_url) <= 1000);
CREATE INDEX IF NOT EXISTS hold_outbox_running_idx ON hugs_hold.outbox(locked_until) WHERE state = 'running';
COMMIT;
