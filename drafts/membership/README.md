# HUGSLinks: separate Original 333 and 3,333 Club Card eligibility

This is an inactive implementation draft. No checkout, database, mail, existing account, or live entitlement is modified. The user requested no testing.

| | Original 333 Founders | 3,333 Club Card |
| --- | --- | --- |
| Who qualifies | Only the verified original roster. No new purchase grants Founder status. | The first 3,333 unique verified My Cards accounts with a qualifying live paid digital HUGS Card and affirmative acceptance of the separate Club terms. |
| Numbering | Preserve each original number and private card credential. | Independent 0001–3333 series; do not count the Founder roster against the Club cap. |
| Rights | Retain existing Founder agreements and recognition. Additional Founder rights are reserved for this tier; do not promise specifics without approval. | Numbered Club Card and any separately published Club benefits; no Founder-only rights. |
| Can a Founder join? | Founder status remains intact. | Yes, via the same qualifying purchase and opt-in as anyone else. Founder status alone does not get a Club slot. |

**Exclusions:** free or fully discounted cards, merchandise-only orders, unallocated bundle value, gift-recipient emails as proof of buyer identity, test payments and no-payment admin sends, refunded or fraud-reversed payments, and repeat enrollments. A complimentary digital card bundled with merchandise is not a separately paid card.

## Wiring and migration guardrails

- Reuse the existing verified My Cards sign-in and server-verified Stripe checkout; bind new Club consent to the authenticated buyer, exact session, and Club terms version. An old VIP opt-in is not interchangeable. Confirm eligible card line and retained payment on trusted server records, never a browser request or generic checkout total.
- Connect eligible results only to an atomic, Club-scoped allocator. Enforce one number per verified account, one issuance per payment session, and the 3,333 cap in the database, not the browser. Keep refund or fraud handling scoped to the Club purchase; a qualifying alternative can restore the same Club credential without touching Founder rights.
- Map Founder status from the original source records, not from a number of 333 or lower, and do not infer it from the combined ledger's generic legacy marker. Keep token-only Founder credentials valid. Preserve post-cutover paid member records and numbers; review their transition and notice before changing visible entitlements or issuing any new Club credentials. Never silently relabel existing members or use the rollout to send duplicate emails.
- Before activation, align the member hub, vault, My Cards badge and artwork, checkout terms, and confirmation email with the separate program identifiers. Keep inherited previews off production until reconciled. Founder-only benefits beyond existing agreements still need owner definition.

## Preserve existing customer access at cutover

- Keep the permanent My HUG keychain destination (`/my-hug` and its existing `/my-hug.html` link) and its purchase-email/order-number verification and download intact. Its paid-campaign lookup is not original Founder evidence. If displaying membership there, label each verified program separately; never infer Founder rights from the old badge or a low number.
- Keep the previously approved 18+ eligibility rule in the new Club consent flow. Capture affirmative age eligibility with the separate Club opt-in and enforce it server-side before activating the draft. Do not reuse a legacy opt-in or ask for a birthdate just to display a credential.
- Coordinate Club checkout consent in both the website and the Card App checkout repository (the existing companion changes are in madartz1/hugs-cards-app#28). Keep the old checkout proof valid for already-started checkouts under the old program; never silently convert it to Club consent.
- Before proposing any cutover, read the aggregate current membership/paid-receipt counts, in-flight opted-in checkout count, and email backlog, without exposing customer records. Dec 8's zero reading is historical only. Separate verified Original Founders, existing combined-program holders and in-flight buyers, and brand-new Club applicants. Preserve the prior terms and credentials for the first two groups; any transition offer requires a separate decision. Review published promotional promises as part of rollout copy.

## Exclude test orders from member records

- Use the server-side order visibility rule before returning membership-related purchase records to My Cards, My HUG, or the member portal. Hide Stripe sandbox sessions, admin/no-payment sends, simulations, and rows without verified non-test provenance from paid member order history. Preserve real order access, including legitimate refunded receipts, and handle older paid records through verified provenance, not a UI label.
- Never create a member receipt, eligibility credit, Club slot, or membership email from a test. Keep any required test history in the owner-only audit area. Do not delete legacy records based on a label alone; preserve the records and separate verified test data at the read boundary.
