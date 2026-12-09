# Comfort HUG: protected paid pilot

Only the $39.99 Comfort bundle is in scope. Keep all production switches off until a single
test purchase is approved at its actual total, including shipping and tax. No public purchase UI is enabled.

1. Reconcile this draft with the current storefront branch. Apply the five additive
   HUGS Hold migrations, in order, on an isolated branch first: orders, payment-handoff,
   queue, effects, owner-checkout. Check backups and privileges before production.
2. Configure a separately scoped restricted live Stripe credential and verify the
   intended Stripe account, the active $39.99 exclusive-tax USD price, and that the
   signed webhook receives paid Checkout events. The dispatcher needs read access
   to Checkout Sessions, PaymentIntents, Charges and Refunds. Never reuse a test key
   or copy a key into a PR. Keep HUGS Cards sign-in, private-card database and verified
   sender on their existing connection.
3. Verify the exact Printful store and approved two sync variants/print files; verify the
   order estimate and margin for the approved destination. Provide a unique pilot approval
   fingerprint, the single verified owner, the approved recipient address and private
   animated card record. Use short-lived scoped production secrets; leave the shared
   preview sandbox unchanged. A matching ready, unsent card is required before checkout.
4. Set up and verify the payment webhook before allowing the owner checkout.
   Ship-to name/address, buyer email, approved Price, shipping, and Stripe tax must
   match the secured order record. The owner pays in Stripe only after checking the
   actual displayed total. No card payment should be made on the owner's behalf.
5. Arm only the approved pilot dispatcher. The scheduled worker is limited to that
   single pilot and rechecks the captured Stripe payment before each irreversible step.
   Record the Printful order and each carrier shipment, confirm the buyer receipt and
   recipient private card actually arrive, then retire the pilot. An uncertain or rejected
   vendor response goes to reconciliation, never an automatic repeat order or email.
6. Public sales require separate review (more than the owner-only route), including
   destination coverage, product margin, recurring shipment operations and customer UX.

Production flags default to off. This PR does not apply a live migration, provision
a live key, configure production recipients, or run any payment, order or email.
