-- Additive migration only. Applying it never opens allocation.
BEGIN;
CREATE TABLE IF NOT EXISTS hugs_vip_control (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  reconciled_at TIMESTAMPTZ,
  snapshot_sha256 TEXT CHECK (snapshot_sha256 ~ '^[a-f0-9]{64}$'),
  CHECK ((reconciled_at IS NULL) = (snapshot_sha256 IS NULL))
);
INSERT INTO hugs_vip_control (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS hugs_vip_number_claims (
  number INTEGER PRIMARY KEY CHECK (number BETWEEN 1 AND 3333),
  identity_sha256 TEXT NOT NULL CHECK (identity_sha256 ~ '^[a-f0-9]{64}$'),
  origin TEXT NOT NULL CHECK (origin IN ('legacy','paid')),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (number,identity_sha256)
);
CREATE TABLE IF NOT EXISTS hugs_vip_accounts (
  identity_sha256 TEXT PRIMARY KEY CHECK (identity_sha256 ~ '^[a-f0-9]{64}$'),
  number INTEGER UNIQUE NOT NULL,
  FOREIGN KEY (number,identity_sha256) REFERENCES hugs_vip_number_claims(number,identity_sha256)
);
CREATE TABLE IF NOT EXISTS hugs_vip_legacy_credentials (
  token_sha256 TEXT PRIMARY KEY CHECK (token_sha256 ~ '^[a-f0-9]{64}$'),
  number INTEGER NOT NULL REFERENCES hugs_vip_number_claims(number)
);
CREATE TABLE IF NOT EXISTS hugs_vip_paid_receipts (
  session_sha256 TEXT PRIMARY KEY CHECK (session_sha256 ~ '^[a-f0-9]{64}$'),
  identity_sha256 TEXT NOT NULL CHECK (identity_sha256 ~ '^[a-f0-9]{64}$'),
  number INTEGER,
  outcome TEXT NOT NULL CHECK (outcome IN ('issued','existing','sold_out')),
  paid_at TIMESTAMPTZ NOT NULL,
  source TEXT NOT NULL DEFAULT 'stripe' CHECK (source IN ('stripe','legacy')),
  paid_amount_cents INTEGER CHECK (paid_amount_cents > 0),
  FOREIGN KEY (number,identity_sha256) REFERENCES hugs_vip_number_claims(number,identity_sha256),
  CHECK ((outcome = 'sold_out') = (number IS NULL))
);

CREATE TABLE IF NOT EXISTS hugs_vip_payment_reversals (
  event_sha256 TEXT PRIMARY KEY CHECK (event_sha256 ~ '^[a-f0-9]{64}$'),
  session_sha256 TEXT NOT NULL CHECK (session_sha256 ~ '^[a-f0-9]{64}$'),
  kind TEXT NOT NULL CHECK (kind IN ('full_refund','fraud')),
  occurred_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS hugs_vip_payment_reversals_session_idx ON hugs_vip_payment_reversals(session_sha256);
CREATE INDEX IF NOT EXISTS hugs_vip_paid_receipts_identity_idx ON hugs_vip_paid_receipts(identity_sha256);

CREATE OR REPLACE VIEW hugs_vip_active_claims AS
SELECT c.number,c.identity_sha256,c.created_at FROM hugs_vip_number_claims c
WHERE EXISTS (
  SELECT 1 FROM hugs_vip_paid_receipts r WHERE r.identity_sha256=c.identity_sha256 AND r.number IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM hugs_vip_payment_reversals v WHERE v.session_sha256=r.session_sha256)
) OR (
  c.origin='legacy' AND NOT EXISTS (
    SELECT 1 FROM hugs_vip_paid_receipts r WHERE r.identity_sha256=c.identity_sha256 AND r.source='legacy'
  )
);
CREATE OR REPLACE VIEW hugs_vip_active_accounts AS
SELECT a.identity_sha256,a.number,c.created_at FROM hugs_vip_accounts a
JOIN hugs_vip_active_claims c USING(number,identity_sha256);

CREATE TABLE IF NOT EXISTS hugs_vip_membership_email_outbox (
  member_number INTEGER PRIMARY KEY REFERENCES hugs_vip_number_claims(number),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  first_attempt_at TIMESTAMPTZ,
  lease_until TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  provider_id TEXT,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION hugs_vip_allocate(
  p_identity TEXT, p_session TEXT, p_amount INTEGER, p_paid_at TIMESTAMPTZ, p_verified_email TEXT
) RETURNS TABLE (status TEXT, number INTEGER)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE
  opened TIMESTAMPTZ;
  old hugs_vip_paid_receipts%ROWTYPE;
  selected_number INTEGER;
  selected_outcome TEXT;
BEGIN
  IF p_identity IS NULL OR p_identity !~ '^[a-f0-9]{64}$' OR p_session IS NULL
    OR p_session !~ '^[a-f0-9]{64}$' OR p_amount IS NULL OR p_amount <= 0 OR p_verified_email IS NULL
    OR length(p_verified_email) NOT BETWEEN 3 AND 254 OR p_verified_email <> lower(trim(p_verified_email))
    OR position('@' IN p_verified_email) < 2 THEN
    RAISE EXCEPTION 'invalid VIP payment proof';
  END IF;
  SELECT c.reconciled_at INTO opened FROM hugs_vip_control c WHERE c.singleton FOR UPDATE;
  IF opened IS NULL THEN
    RETURN QUERY SELECT 'reconciliation_required'::TEXT,NULL::INTEGER; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM hugs_vip_payment_reversals v WHERE v.session_sha256=p_session) THEN
    RETURN QUERY SELECT 'ineligible'::TEXT,NULL::INTEGER; RETURN;
  END IF;
  SELECT * INTO old FROM hugs_vip_paid_receipts r WHERE r.session_sha256=p_session;
  IF FOUND THEN
    IF old.identity_sha256<>p_identity OR old.paid_amount_cents IS NOT NULL AND old.paid_amount_cents<>p_amount THEN
      RAISE EXCEPTION 'VIP payment proof conflicts with an existing receipt';
    END IF;
    RETURN QUERY SELECT CASE WHEN old.number IS NULL THEN 'sold_out' ELSE 'existing' END,old.number;
    RETURN;
  END IF;
  SELECT a.number INTO selected_number FROM hugs_vip_accounts a WHERE a.identity_sha256=p_identity;
  IF FOUND THEN
    selected_outcome:='existing';
  ELSE
    SELECT g.n INTO selected_number FROM generate_series(1,3333) g(n)
      WHERE NOT EXISTS (SELECT 1 FROM hugs_vip_number_claims c WHERE c.number=g.n)
      ORDER BY g.n LIMIT 1;
    IF selected_number IS NULL THEN
      selected_outcome:='sold_out';
    ELSE
      selected_outcome:='issued';
      INSERT INTO hugs_vip_number_claims (number,identity_sha256,origin,created_at)
        VALUES (selected_number,p_identity,'paid',COALESCE(p_paid_at,now()));
      INSERT INTO hugs_vip_accounts (identity_sha256,number) VALUES (p_identity,selected_number);
      INSERT INTO hugs_vip_membership_email_outbox (member_number,email) VALUES (selected_number,p_verified_email);
    END IF;
  END IF;
  INSERT INTO hugs_vip_paid_receipts (session_sha256,identity_sha256,number,outcome,paid_at,paid_amount_cents)
    VALUES (p_session,p_identity,selected_number,selected_outcome,COALESCE(p_paid_at,now()),p_amount);
  RETURN QUERY SELECT selected_outcome,selected_number;
END;
$$;

CREATE OR REPLACE FUNCTION hugs_vip_reverse_payment(
  p_session TEXT,p_event TEXT,p_kind TEXT,p_at TIMESTAMPTZ
) RETURNS TEXT LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE previous hugs_vip_payment_reversals%ROWTYPE;
DECLARE opened TIMESTAMPTZ;
BEGIN
  IF p_session IS NULL OR p_session !~ '^[a-f0-9]{64}$' OR p_event IS NULL OR p_event !~ '^[a-f0-9]{64}$'
    OR p_kind IS NULL OR p_kind NOT IN ('full_refund','fraud') THEN RAISE EXCEPTION 'invalid VIP reversal proof'; END IF;
  SELECT c.reconciled_at INTO opened FROM hugs_vip_control c WHERE c.singleton FOR UPDATE;
  IF opened IS NULL THEN RETURN 'reconciliation_required'; END IF;
  SELECT * INTO previous FROM hugs_vip_payment_reversals WHERE event_sha256=p_event;
  IF FOUND THEN
    IF previous.session_sha256<>p_session OR previous.kind<>p_kind THEN RAISE EXCEPTION 'VIP reversal event conflict'; END IF;
    RETURN 'already_recorded';
  END IF;
  INSERT INTO hugs_vip_payment_reversals(event_sha256,session_sha256,kind,occurred_at)
    VALUES (p_event,p_session,p_kind,COALESCE(p_at,now()));
  RETURN 'recorded';
END;
$$;

-- Operator-only cutover: after both Blob allocators are disabled and two strong
-- inventories match, stage this plan in one transaction. The runtime never calls it.
CREATE OR REPLACE FUNCTION hugs_vip_install_legacy(p_plan JSONB,p_snapshot TEXT)
RETURNS VOID LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE old_snapshot TEXT;
BEGIN
  IF p_snapshot IS NULL OR p_snapshot !~ '^[a-f0-9]{64}$' OR p_plan IS NULL OR jsonb_typeof(p_plan)<>'object'
    OR NOT (p_plan ?& ARRAY['claims','accounts','credentials','receipts'])
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_plan) x(k) WHERE x.k NOT IN ('claims','accounts','credentials','receipts')) THEN
    RAISE EXCEPTION 'VIP legacy snapshot is not valid';
  END IF;
  SELECT c.snapshot_sha256 INTO old_snapshot FROM hugs_vip_control c WHERE c.singleton FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VIP control row not present'; END IF;
  IF old_snapshot IS NOT NULL THEN
    IF old_snapshot<>p_snapshot THEN RAISE EXCEPTION 'VIP legacy snapshot already installed'; END IF;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM hugs_vip_number_claims) OR EXISTS (SELECT 1 FROM hugs_vip_accounts)
    OR EXISTS (SELECT 1 FROM hugs_vip_legacy_credentials) OR EXISTS (SELECT 1 FROM hugs_vip_paid_receipts) THEN
    RAISE EXCEPTION 'VIP legacy target is not empty';
  END IF;
  INSERT INTO hugs_vip_number_claims(number,identity_sha256,origin,created_at)
    SELECT r.number,r.identity_sha256,'legacy',r.created_at
    FROM jsonb_to_recordset(p_plan->'claims') r(number INTEGER,identity_sha256 TEXT,created_at TIMESTAMPTZ)
    WHERE r.number BETWEEN 1 AND 333;
  IF (SELECT count(*) FROM hugs_vip_number_claims)<>jsonb_array_length(p_plan->'claims') THEN
    RAISE EXCEPTION 'VIP legacy number outside original range';
  END IF;
  INSERT INTO hugs_vip_accounts(identity_sha256,number)
    SELECT r.identity_sha256,r.number FROM jsonb_to_recordset(p_plan->'accounts') r(identity_sha256 TEXT,number INTEGER);
  INSERT INTO hugs_vip_legacy_credentials(token_sha256,number)
    SELECT r.token_sha256,r.number FROM jsonb_to_recordset(p_plan->'credentials') r(token_sha256 TEXT,number INTEGER);
  INSERT INTO hugs_vip_paid_receipts(session_sha256,identity_sha256,number,outcome,paid_at,paid_amount_cents,source)
    SELECT r.session_sha256,r.identity_sha256,r.number,'existing',r.paid_at,r.paid_amount_cents,'legacy'
    FROM jsonb_to_recordset(p_plan->'receipts') r(session_sha256 TEXT,identity_sha256 TEXT,number INTEGER,paid_at TIMESTAMPTZ,paid_amount_cents INTEGER);
  UPDATE hugs_vip_control SET reconciled_at=now(),snapshot_sha256=p_snapshot WHERE singleton;
END;
$$;
REVOKE EXECUTE ON FUNCTION hugs_vip_install_legacy(JSONB,TEXT) FROM PUBLIC;
COMMIT;
