-- INACTIVE DRAFT. Not an application migration. Do not apply to production.
BEGIN;
CREATE SCHEMA IF NOT EXISTS hugs_first_purchase;
REVOKE ALL ON SCHEMA hugs_first_purchase FROM PUBLIC;

CREATE TABLE IF NOT EXISTS hugs_first_purchase.sequence_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  reconciled_at timestamptz,
  last_number integer CHECK (last_number IN (3333, 3666)),
  next_number integer NOT NULL DEFAULT 1 CHECK (next_number BETWEEN 1 AND 3667),
  latest_paid_at timestamptz,
  latest_order_key text
);
INSERT INTO hugs_first_purchase.sequence_control(singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS hugs_first_purchase.cards (
  number integer PRIMARY KEY CHECK (number BETWEEN 1 AND 3666),
  buyer_key text NOT NULL UNIQUE CHECK (buyer_key ~ '^[0-9a-f]{64}$'),
  tier text GENERATED ALWAYS AS
    (CASE WHEN number <= 333 THEN 'founding-member' ELSE 'club-member' END) STORED,
  issued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hugs_first_purchase.processed_orders (
  order_key text PRIMARY KEY CHECK (order_key ~ '^[0-9a-f]{64}$'),
  buyer_key text NOT NULL CHECK (buyer_key ~ '^[0-9a-f]{64}$'),
  paid_at timestamptz NOT NULL,
  number integer REFERENCES hugs_first_purchase.cards(number)
);

-- Only a trusted checkout reconciler may call this. Its inputs are hashed
-- canonical verified identifiers, not values accepted from the frontend.
-- Submit in authoritative paid order (timestamp then stable key) only after
-- the feed watermark confirms earlier records are complete. Late earlier
-- evidence is flagged rather than overwriting a number already awarded.
CREATE OR REPLACE FUNCTION hugs_first_purchase.allocate(
  p_buyer_key text, p_order_key text, p_paid_at timestamptz
) RETURNS TABLE(outcome text, member_number integer)
LANGUAGE plpgsql SET search_path=pg_catalog, hugs_first_purchase AS $$
DECLARE
  gate hugs_first_purchase.sequence_control%ROWTYPE;
  prior hugs_first_purchase.processed_orders%ROWTYPE;
  assigned integer;
BEGIN
  IF p_buyer_key IS NULL OR p_buyer_key !~ '^[0-9a-f]{64}$'
     OR p_order_key IS NULL OR p_order_key !~ '^[0-9a-f]{64}$'
     OR p_paid_at IS NULL OR NOT isfinite(p_paid_at) THEN
    RAISE EXCEPTION 'Invalid verified purchase';
  END IF;
  SELECT * INTO gate FROM hugs_first_purchase.sequence_control WHERE singleton FOR UPDATE;
  IF gate.reconciled_at IS NULL OR gate.last_number IS NULL THEN
    RETURN QUERY SELECT 'closed_pending_reconciliation'::text, NULL::integer;
    RETURN;
  END IF;
  SELECT * INTO prior FROM hugs_first_purchase.processed_orders WHERE order_key=p_order_key;
  IF FOUND THEN
    IF prior.buyer_key<>p_buyer_key OR prior.paid_at<>p_paid_at THEN
      RAISE EXCEPTION 'Verified order conflicts with a previous record';
    END IF;
    RETURN QUERY SELECT 'already_recorded'::text, prior.number;
    RETURN;
  END IF;
  IF gate.latest_paid_at IS NOT NULL AND
     (p_paid_at,p_order_key) <= (gate.latest_paid_at,gate.latest_order_key) THEN
    RETURN QUERY SELECT 'late_order_requires_review'::text, NULL::integer;
    RETURN;
  END IF;
  SELECT c.number INTO assigned FROM hugs_first_purchase.cards c WHERE c.buyer_key=p_buyer_key;
  IF NOT FOUND AND gate.next_number<=gate.last_number THEN
    assigned:=gate.next_number;
    INSERT INTO hugs_first_purchase.cards(number,buyer_key) VALUES (assigned,p_buyer_key);
    UPDATE hugs_first_purchase.sequence_control SET next_number=next_number+1 WHERE singleton;
    outcome:='issued';
  ELSIF assigned IS NULL THEN
    outcome:='sold_out';
  ELSE
    outcome:='existing_member';
  END IF;
  INSERT INTO hugs_first_purchase.processed_orders(order_key,buyer_key,paid_at,number)
  VALUES(p_order_key,p_buyer_key,p_paid_at,assigned);
  UPDATE hugs_first_purchase.sequence_control
    SET latest_paid_at=p_paid_at,latest_order_key=p_order_key WHERE singleton;
  member_number:=assigned;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION hugs_first_purchase.allocate(text,text,timestamptz) FROM PUBLIC;
COMMIT;
