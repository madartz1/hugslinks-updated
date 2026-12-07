# VIP Founding 3,333: reconciliation and cutover

This is an additive plan. Neither the runtime helper nor the inventory script runs a production migration or sends email. The schema alone leaves allocation closed; do not point a deploy preview at a production database to test.

## The two legacy allocations

- Original credentials: site-wide Netlify Blob store `hugs-original-333`: `member:NNN`, `token:<legacy token>`, and `stripe-session:<session>`; original card tokens remain the same.
- Paid campaign: `hugs-333-members`: `member-NNN`; related site-wide stores `hugs-333-member-emails` and `hugs-333-payments` provide email and checkout index evidence.

A number granted to different identities, one identity granted different active numbers, an orphaned duplicate reservation, conflicting payment ownership, or a token whose owner no longer matches the original row is a blocker. Old duplicate-email reservations that explicitly and consistently point to their already-issued canonical number stay reserved, but never award another membership. A previously issued token without a mailbox remains usable as a legacy credential and is not attached to an unverified account.

## Safe order of work

1. On an isolated PostgreSQL/Neon branch, apply `database/hugs-vip-3333.sql` and run the fixture tests. Do not turn on real issuance or delivery. The production loader must connect to the intended HUGS Cards database, not the voting or gift database.
2. Obtain authorization for a read-only inventory in the **production site's context**. Using a scoped, authenticated Netlify Blobs client, pass `name => getStore({name,consistency:"strong"})` to `readVipLegacySources` in `scripts/vip-legacy-reconciliation.mjs`, then pass its result to `planVipReconciliation`. Report only its counts, issue codes, and fingerprint; never export raw rows, email or bearer tokens, or print the private hashed import plan. Keep both legacy readers and all payment fulfillment untouched during the inventory.
3. Resolve any blockers explicitly with the owner. No automatic renumbering, replacing, or guessing owners. Verify existing private links and confirm test/sandbox records have not been mixed into production.
4. For an approved cutover, stop only **legacy allocation** in both Stripe handlers; keep existing delivery and legacy lookup available. Repeat two strong inventories after they have stopped, verify both fingerprints match the reconciled plan, then supply the private plan and fingerprint to `hugs_vip_install_legacy(plan::jsonb, snapshot_sha256::text)` as a database operator. The transaction rejects conflicts and cannot partially open issuance. Before opening, make sure the approved eligibility rollout and qualifying routes are live-ready. Coordinate webhook replay for qualifying events received during the pause.
5. New paid allocation and the one verified-account email outbox row are atomic. Email work must recheck active membership via `hugs_vip_active_accounts` and respect the outbox idempotency window. After cutover, no fallback to the legacy token store if the canonical token result is inactive or absent. The legacy stores are not deleted.
6. Verify authorization, paid positive checkout, retry, same-customer repeat, closure at number 3,333, token/account isolation, reversal, and sender delivery on a test deployment with synthetic identifiers. Only separately approve live activation after verifying the actual legacy inventory and migration.

New slots follow the order in which eligible verified payments are committed by the allocator; async Stripe delivery/retry can arrive out of real-world timestamp order. Number claims are permanent and are not recycled after a full refund or confirmed fraud. A valid alternative qualifying payment can restore the same account and number. Keep hash-based proofs and the outbox private; an email hash is not anonymous.
