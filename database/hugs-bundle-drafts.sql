CREATE SCHEMA IF NOT EXISTS hugs_bundle;

CREATE TABLE IF NOT EXISTS hugs_bundle.orders (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{10,80}$'),
  stripe_session_id text NOT NULL UNIQUE CHECK (stripe_session_id ~ '^cs_live_[A-Za-z0-9]+$'),
  quoted_order jsonb NOT NULL CHECK (jsonb_typeof(quoted_order) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hugs_bundle.drafts (
  external_id text PRIMARY KEY CHECK (external_id ~ '^hgb-[0-9a-f]{28}$'),
  order_id text NOT NULL UNIQUE REFERENCES hugs_bundle.orders(id),
  supplier_draft_id bigint UNIQUE CHECK (supplier_draft_id > 0),
  supplier_total_cents integer CHECK (supplier_total_cents > 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  recorded_at timestamptz,
  CHECK ((supplier_draft_id IS NULL AND supplier_total_cents IS NULL AND recorded_at IS NULL)
      OR (supplier_draft_id IS NOT NULL AND supplier_total_cents IS NOT NULL AND recorded_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS hugs_bundle.shipments (
  external_id text NOT NULL REFERENCES hugs_bundle.drafts(external_id),
  shipment_id bigint NOT NULL CHECK (shipment_id > 0),
  carrier text NOT NULL,
  tracking_number text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (external_id, shipment_id)
);

CREATE TABLE IF NOT EXISTS hugs_bundle.confirmations (
  order_id text PRIMARY KEY REFERENCES hugs_bundle.orders(id),
  supplier_id bigint NOT NULL UNIQUE CHECK (supplier_id>0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  supplier_status text CHECK (supplier_status IN ('pending','inprocess','partial','fulfilled')),
  CHECK ((accepted_at IS NULL)=(supplier_status IS NULL))
);

CREATE TABLE IF NOT EXISTS hugs_bundle.checkout_limits (
  bucket bigint NOT NULL,
  key text NOT NULL,
  n integer NOT NULL CHECK (n>0),
  PRIMARY KEY (bucket,key)
);
