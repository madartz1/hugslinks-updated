-- Apply after hugs-hold-orders.sql, initially on an isolated preview database only.
-- The order creator must save the prices/quantities from the Stripe session it
-- created (never from browser input) before exposing that session to the shopper.
BEGIN;
ALTER TABLE hugs_hold.orders ADD COLUMN IF NOT EXISTS stripe_expected_lines jsonb
  CHECK (stripe_expected_lines IS NULL OR
    CASE WHEN jsonb_typeof(stripe_expected_lines) = 'array'
      THEN jsonb_array_length(stripe_expected_lines) BETWEEN 1 AND 10
      ELSE false END);
COMMIT;
