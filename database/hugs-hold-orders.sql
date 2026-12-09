-- Install on an isolated Neon preview branch first. Nothing here enables checkout or calls a supplier.
BEGIN;
CREATE SCHEMA IF NOT EXISTS hugs_hold;
REVOKE ALL ON SCHEMA hugs_hold FROM PUBLIC;
CREATE TABLE IF NOT EXISTS hugs_hold.orders (
 id uuid PRIMARY KEY,
 account_digest text NOT NULL CHECK (account_digest ~ '^[0-9a-f]{64}$'),
 mode text NOT NULL CHECK (mode IN ('test','live')),
 sku text NOT NULL CHECK (sku IN ('signature','personalized','comfort','love','ultimate')),
 state text NOT NULL DEFAULT 'awaiting_payment'
   CHECK (state IN ('awaiting_payment','paid','in_fulfillment','shipped','delivered','on_hold','cancelled')),
 currency text NOT NULL DEFAULT 'usd' CHECK (currency = 'usd'),
 merchandise_cents integer NOT NULL CHECK (merchandise_cents BETWEEN 1 AND 2000000),
 card_flow text CHECK (card_flow IS NULL OR card_flow ~ '^[a-z0-9_-]{1,60}$'),
 card_amount_cents integer NOT NULL DEFAULT 0 CHECK (card_amount_cents BETWEEN 0 AND 200000),
 CHECK (card_amount_cents = 0 OR card_flow IS NOT NULL),
 quote_reference text NOT NULL CHECK (length(quote_reference) BETWEEN 8 AND 200),
 quote_expires_at timestamptz NOT NULL,
 shipping_cents integer NOT NULL CHECK (shipping_cents BETWEEN 0 AND 100000),
 supplier_cost_cents integer NOT NULL CHECK (supplier_cost_cents BETWEEN 1 AND 2000000),
 supplier_shipping_cents integer NOT NULL CHECK (supplier_shipping_cents BETWEEN 0 AND 100000),
 CHECK (mode = 'test' OR merchandise_cents + shipping_cents > supplier_cost_cents + supplier_shipping_cents),
 subtotal_cents integer GENERATED ALWAYS AS (merchandise_cents + card_amount_cents + shipping_cents) STORED,
 tax_cents integer CHECK (tax_cents BETWEEN 0 AND 2000000),
 stripe_session_id text UNIQUE
   CHECK (stripe_session_id IS NULL OR (mode = 'test' AND stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$') OR (mode = 'live' AND stripe_session_id ~ '^cs_live_[A-Za-z0-9]+$')),
 pilot_key text,
 supplier_external_id text UNIQUE CHECK (supplier_external_id IS NULL OR supplier_external_id ~ '^[A-Za-z0-9_-]{1,32}$'),
 CHECK (mode <> 'test' OR supplier_external_id IS NULL),
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz,
 CHECK (state NOT IN ('paid','in_fulfillment','shipped','delivered') OR (paid_at IS NOT NULL AND stripe_session_id IS NOT NULL AND tax_cents IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS hold_orders_account_idx ON hugs_hold.orders(account_digest, created_at DESC);
CREATE TABLE IF NOT EXISTS hugs_hold.payment_events (
 stripe_event_id text PRIMARY KEY CHECK (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
 order_id uuid NOT NULL REFERENCES hugs_hold.orders(id),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hugs_hold.outbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES hugs_hold.orders(id),
 kind text NOT NULL CHECK (kind IN ('fulfill','deliver_card','payment_confirmation','shipping_confirmation')),
 dedupe_key text NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 180),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','done','needs_review')),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 run_after timestamptz NOT NULL DEFAULT now(),
 locked_until timestamptz,
 UNIQUE(order_id, kind, dedupe_key)
);
CREATE INDEX IF NOT EXISTS hold_outbox_pending_idx ON hugs_hold.outbox(run_after) WHERE state = 'pending';
CREATE TABLE IF NOT EXISTS hugs_hold.shipments (
 order_id uuid NOT NULL REFERENCES hugs_hold.orders(id),
 provider_shipment_id text NOT NULL CHECK (length(provider_shipment_id) BETWEEN 1 AND 128),
 carrier text CHECK (length(carrier) <= 100),
 tracking_number text CHECK (length(tracking_number) <= 100),
 shipped_at timestamptz NOT NULL,
 delivered_at timestamptz CHECK (delivered_at >= shipped_at),
 PRIMARY KEY (order_id, provider_shipment_id)
);
REVOKE ALL ON ALL TABLES IN SCHEMA hugs_hold FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA hugs_hold FROM PUBLIC;
COMMIT;
