# HUGSLinks Master Card Category & Design System v2 — release candidate

Status: **release candidate, deploy preview only.** Nothing here is published to production. Prices, giveaway and subscription policy, payment, webhooks, delivery and membership logic are unchanged. This document builds on the finished taxonomy (`app/card-taxonomy.mjs`, audit in `docs/card-taxonomy-v2-audit.md`). It does not replace it.

## 1. Inventory of record (reconciled)

| Figure | Count | Notes |
|---|---|---|
| Catalog records (`ready-made-card-catalog.mjs`) | 149 | 11 source collections, including the Create Your Own Christmas template `christmas:17` |
| Plus the original motion story | +1 | `motion-story:heres-a-hug-original` (hugscard assets) |
| **Taxonomy records** | **150** | One record per card, IDs `<source>:<index>` unchanged |
| **Ready to send** | **149** | 150 − the Create Your Own template |
| Animated | 6 | `winter-hug:0`, `birthday:18`, `christmas:0`, `motion:0` (Anniversary), `motion:1` (NYC Ride), Here's a Hug |
| Classic three-page | 144 | Includes `christmas:0` |

**Why the earlier animated totals disagreed.** `christmas:0` ("Deck the Halls. Not Your Relatives.", penguins) is a $2.22 classic three-page card with an inside video. It carries both the classic and the animated format, so "144 classic + 6 animated" adds up to 150, not 149. The 149 ready-to-send cards break down by price as 143 × $2.22, 1 × $3.33 (Signature Birthday & Christmas HUG, $4.44 from 2026-12-26), 2 free (Winter HUG, 9/11 memorial), 1 × $3.99 (Anniversary Motion) and 2 × $6.99 (NYC Ride, Here's a Hug). The /app/ "Exclusive Animated HUGs" showcase lists five of the six; the Signature Birthday & Christmas HUG has its own featured slot. Both are unchanged.

**Taxonomy.** 30 collections in 6 navigation groups and 293 subcategories. 29 collections are live and Invitations & Announcements is "coming soon". 153 subcategories have cards. The other 140 are listed to customers as "coming soon" text, with no link and nothing to buy.

## 2. Card production specs (approved design, do not alter)

Every ready-to-send card is a three-page HUG: **cover → inside message → universal final page**. All three pages sit inside the approved navy-and-gold presentation (`app/approved-card-layout.css/.js`).

### 2.1 Cover
- Portrait **3:4**. Current masters are 600×800 (Anytime Hugs) and 540×720 (Lies Cut. Truth Heals.). Some older collections use 512×512 squares, which show letterboxed. New work: **1200×1600 minimum, WebP**, under 400 KB for delivery, with a lossless master kept offline.
- The title is part of the artwork (`titleOnCover`). Keep it in the top third, with at least 6% clear margin from every edge, so it stays readable at the smallest catalog size (about 160 px wide on phones).
- Catalog tiles show the cover inside the **approved HUG frame**: a 3 px navy (#0b2f59) border, light-blue (#e5f3fc) mat with the repeating HUGS house-logo border, sitting in a **uniform navy (#0b1c42) preview window**. The frame is added by CSS (`.catalog-hug-frame`). Never bake it into the artwork.
- The closed-envelope cover (`/assets/hugs-card-closed-cover.webp`) is shared and must not change.

### 2.2 Inside message
- Ivory letter panel (#f9efdc, 1 px #d9c59e border, 8 px radius). The optional inside art shows behind it at 32% opacity under a cream radial wash.
- Wish text in Georgia bold, navy (#0b2444), 24–38 px responsive, centered. **About 220 characters at most** keeps it to six lines on a phone.
- Personal note below it: recipient line, buyer's message (600 characters at most) and a signature. Sender-entered text is always escaped.
- Optional inside media is 3:2 (an image, or a video for animated cards).

### 2.3 Universal final page (card back)
- Approved artwork `/assets/hugs-card-back-navy-watermark.png` (1086×1448): the HUGSCARDS gold house-and-heart emblem on navy, with the decorative house border. The build verifies it by checksum.
- Five floating light-blue hearts. These are disabled under reduced motion.
- Actions: **Send This Card** (gold #efca7e button that deep-links to `?card=N`) and **Back to Collection**.
- The final page is the same for every card. Do not make per-card variants.

### 2.4 Animated cards
- These are a separate product line from classic cards. They are labeled "HUGSLinks Animated" with the ▶ marker and keep their own pages, prices and players.
- The poster frame follows the cover rules. Video must have a poster image and must never autoplay with sound.

## 3. Approved original characters

| Character | Use | Notes |
|---|---|---|
| **Moma & Poppa Bear** | Love, anniversary, family, birthday | Anniversary Motion Card; the "HUGS Bears" character filter |
| **HUGS Bear** | Brand ambassador, NYC, everyday, give-a-hug | NYC Ride |
| **Turkey / Jive Turkey** | Thanksgiving, comedy and real talk | Thanksgiving 2026 collection and the All Infinity card "Jive Turkey. What Changed?"; tagged "Animal Friends" |
| **Penguins** | Winter, holiday, comedy | `christmas:0` and the Christmas collection; the "Penguins" filter |
| **Meditating Sunshine** (optional) | Wellness, calm, self-care | Optional. No existing card uses it yet, so it isn't a customer filter until one does |

Rules:
- Characters are **never mandatory** for **HUGS Impact, Faith & Spiritual, Ancestral & Cultural or Art, Music & Collector**. Those collections may use illustrated people, scenery, symbolic or artist-led work with no bear.
- Don't introduce characters that resemble third-party IP. Don't add new recurring characters without owner approval.
- Faith and cultural work (including Kemetic-inspired affirmations) is reviewed by the owner for respectful, accurate representation before production.

## 4. Metadata required for every new card

One record in `CARD_TAGS` (`app/card-taxonomy.mjs`) keyed by the permanent ID:

| Field | Rule |
|---|---|
| `id` | `<source collection>:<index>`, assigned once and never reused or re-ordered |
| `primary` | Exactly one collection slug |
| `secondary` | 0–3 other collection slugs |
| `subcategories` | Each must belong to the primary or a secondary collection |
| `emotions`, `recipients` | Slugs from `FACETS` only |
| `characters` | Slugs from `FACETS.character`. May be empty only for no-character collections; the owner report lists untagged cards |
| `formats` | Only `FORMATS` marked `offered: true` are shown. Never claim talking, voice, spoken word, meditation, memory, group, invitation, gift, collector or accessible until they're built |
| Copy | Title (60 characters at most, also on the cover), wish (about 220 characters), short description (90 characters at most), alt text |
| Price | Existing tier only: classic $2.22, featured holiday $3.33 → $4.44, animated as priced on its page, or free. Changes need owner approval |

## 5. Card stack upload acceptance checklist

A card or stack is accepted only when every box is checked:

- [ ] Cover is 3:4 WebP, 1200×1600 or larger, under 400 KB, with the title readable at 160 px wide and no baked-in frame.
- [ ] Inside art (if any) is 3:2. The wish is 220 characters or fewer and proofread.
- [ ] It uses the shared universal final page with no per-card back.
- [ ] Characters are only approved originals, or none where allowed. Faith and cultural work has been reviewed by the owner.
- [ ] A `CARD_TAGS` record has primary, subcategories, emotions, recipients, characters and only offered formats.
- [ ] The permanent ID was appended and existing indexes were not re-ordered. The card app's `*-live` function lists the same cards in the same order (a cross-repo change in hugslinks-card-app).
- [ ] The price matches an approved tier and the page shows the same price (the parity test passes).
- [ ] The direct preview link `?card=N` opens the card. It appears on /app/ Ready to Send and /app/shop.html in the navy frame.
- [ ] `node --test test/*.test.mjs tests/*.test.mjs` passes, with 0 unmapped records in the Owner Workspace → Card Taxonomy report.
- [ ] The Owner Workspace → Test Card Delivery (no charge) succeeds on production after merge.
- [ ] A test purchase and delivery is verified by the owner before announcing.

## 6. Draft production backlog — 70 cards (planning only)

These are **slots, not cards**. Nothing below has artwork, copy, a price or a listing. None of it is shown to customers or counted as inventory. Slots go to the subcategories with the fewest existing cards first. The Owner Workspace → Card Taxonomy tab shows the same list live (`draftBacklog`).

| Target | Qualifying now | Target | Draft slots |
|---|---|---|---|
| Everyday | 11 | 18 | 7 |
| HUGS Impact | 10 | 18 | 8 |
| Caregiver | 4 | 18 | 14 |
| Words I Never Said | 12 | 18 | 6 |
| Faith & Spiritual / Ancestral & Cultural | 7 | 18 | 11 |
| Resilience & New Beginnings | 8 | 18 | 10 |
| Sympathy, Grief & Remembrance | 4 | 18 | 14 |
| **Total** | | | **70** |

Birthday (19), Truth Heals (21) and Mental & Emotional Wellness (25) already meet the target. Character guidance per slot: HUGS Impact, Faith and Ancestral slots are "characters optional, no bear required". All others may use the approved characters.

| Slot | Collection | Subcategory focus | Cards there now |
|---|---|---|---|
| draft:everyday:01 | Everyday | Miss You | 0 |
| draft:everyday:02 | Everyday | Quiet Time | 0 |
| draft:everyday:03 | Everyday | Just Because | 1 |
| draft:everyday:04 | Everyday | Checking In | 1 |
| draft:everyday:05 | Everyday | New York Love | 1 |
| draft:everyday:06 | Everyday | Good Vibes | 2 |
| draft:everyday:07 | Everyday | Let’s Make Plans | 2 |
| draft:words-i-never-said:01 | Words I Never Said | The Love I Never Said | 0 |
| draft:words-i-never-said:02 | Words I Never Said | Words for Someone Gone | 0 |
| draft:words-i-never-said:03 | Words I Never Said | The Thank You I Never Said | 1 |
| draft:words-i-never-said:04 | Words I Never Said | I’m Glad You Exist | 1 |
| draft:words-i-never-said:05 | Words I Never Said | Regret & Repair | 2 |
| draft:words-i-never-said:06 | Words I Never Said | I Should Have Spoken Up | 3 |
| draft:caregiver:01 | Caregiver | Sandwich Generation | 0 |
| draft:caregiver:02 | Caregiver | Dementia & Memory Care | 0 |
| draft:caregiver:03 | Caregiver | Special Needs Parenting | 0 |
| draft:caregiver:04 | Caregiver | Nurses & Home Health Aides | 0 |
| draft:caregiver:05 | Caregiver | Hospice Care | 0 |
| draft:caregiver:06 | Caregiver | Family Caregiver | 1 |
| draft:caregiver:07 | Caregiver | Caregiver Appreciation | 2 |
| draft:caregiver:08 | Caregiver | Caregiver Burnout | 2 |
| draft:caregiver:09 | Caregiver | Practical Help Offers | 3 |
| draft:caregiver:10 | Caregiver | Sandwich Generation | 0 |
| draft:caregiver:11 | Caregiver | Dementia & Memory Care | 0 |
| draft:caregiver:12 | Caregiver | Special Needs Parenting | 0 |
| draft:caregiver:13 | Caregiver | Nurses & Home Health Aides | 0 |
| draft:caregiver:14 | Caregiver | Hospice Care | 0 |
| draft:sympathy-grief-remembrance:01 | Sympathy, Grief & Remembrance | Sympathy | 0 |
| draft:sympathy-grief-remembrance:02 | Sympathy, Grief & Remembrance | Loss of a Parent | 0 |
| draft:sympathy-grief-remembrance:03 | Sympathy, Grief & Remembrance | Loss of a Child | 0 |
| draft:sympathy-grief-remembrance:04 | Sympathy, Grief & Remembrance | Pregnancy & Infant Loss | 0 |
| draft:sympathy-grief-remembrance:05 | Sympathy, Grief & Remembrance | Sudden Loss | 0 |
| draft:sympathy-grief-remembrance:06 | Sympathy, Grief & Remembrance | Anniversary of a Loss | 0 |
| draft:sympathy-grief-remembrance:07 | Sympathy, Grief & Remembrance | Pet Loss | 0 |
| draft:sympathy-grief-remembrance:08 | Sympathy, Grief & Remembrance | Loss of a Grandparent | 1 |
| draft:sympathy-grief-remembrance:09 | Sympathy, Grief & Remembrance | 9/11 Remembrance | 1 |
| draft:sympathy-grief-remembrance:10 | Sympathy, Grief & Remembrance | Grief at the Holidays | 2 |
| draft:sympathy-grief-remembrance:11 | Sympathy, Grief & Remembrance | Memorial & Remembrance | 2 |
| draft:sympathy-grief-remembrance:12 | Sympathy, Grief & Remembrance | Missing You | 3 |
| draft:sympathy-grief-remembrance:13 | Sympathy, Grief & Remembrance | Sympathy | 0 |
| draft:sympathy-grief-remembrance:14 | Sympathy, Grief & Remembrance | Loss of a Parent | 0 |
| draft:resilience-new-beginnings:01 | Resilience & New Beginnings | Job Loss | 0 |
| draft:resilience-new-beginnings:02 | Resilience & New Beginnings | Divorce & Breakup | 0 |
| draft:resilience-new-beginnings:03 | Resilience & New Beginnings | Reentry & Second Chances | 0 |
| draft:resilience-new-beginnings:04 | Resilience & New Beginnings | Growth | 1 |
| draft:resilience-new-beginnings:05 | Resilience & New Beginnings | Look How Far You’ve Come | 1 |
| draft:resilience-new-beginnings:06 | Resilience & New Beginnings | New Chapter | 1 |
| draft:resilience-new-beginnings:07 | Resilience & New Beginnings | Fresh Start | 2 |
| draft:resilience-new-beginnings:08 | Resilience & New Beginnings | Surviving a Hard Year | 2 |
| draft:resilience-new-beginnings:09 | Resilience & New Beginnings | Housing Loss & Moving | 2 |
| draft:resilience-new-beginnings:10 | Resilience & New Beginnings | Job Loss | 0 |
| draft:faith-ancestral:01 | Faith & Spiritual | Interfaith | 0 |
| draft:faith-ancestral:02 | Faith & Spiritual | Muslim Greetings | 0 |
| draft:faith-ancestral:03 | Faith & Spiritual | Jewish Greetings | 0 |
| draft:faith-ancestral:04 | Faith & Spiritual | Spiritual, Not Religious | 0 |
| draft:faith-ancestral:05 | Faith & Spiritual | Kemetic-Inspired Spirituality | 0 |
| draft:faith-ancestral:06 | Ancestral & Cultural | Latino & Hispanic Heritage | 0 |
| draft:faith-ancestral:07 | Ancestral & Cultural | Asian & Pacific Islander Heritage | 0 |
| draft:faith-ancestral:08 | Ancestral & Cultural | Kemetic Heritage | 0 |
| draft:faith-ancestral:09 | Ancestral & Cultural | Juneteenth & Freedom | 0 |
| draft:faith-ancestral:10 | Ancestral & Cultural | Diaspora & Immigration | 0 |
| draft:faith-ancestral:11 | Faith & Spiritual | Prayers & Blessings | 1 |
| draft:hugs-impact:01 | HUGS Impact | Hunger & Food Security | 1 |
| draft:hugs-impact:02 | HUGS Impact | Working Families | 1 |
| draft:hugs-impact:03 | HUGS Impact | Children’s Wellbeing | 1 |
| draft:hugs-impact:04 | HUGS Impact | Planet & Environment | 1 |
| draft:hugs-impact:05 | HUGS Impact | Give a HUG. Get a HUG. | 1 |
| draft:hugs-impact:06 | HUGS Impact | Housing & Homelessness | 2 |
| draft:hugs-impact:07 | HUGS Impact | Dignity | 3 |
| draft:hugs-impact:08 | HUGS Impact | Kindness | 4 |

## 7. Price exceptions for owner decision (not changed)

| Card | Live price | v2 guide | Status |
|---|---|---|---|
| Anniversary Motion Card (`motion:0`) | $3.99 | Animated $4.44 | Kept at $3.99, owner to decide |
| NYC Ride (`motion:1`) | $6.99 | Animated $4.44 | Kept at $6.99, owner to decide |
| Here's a Hug (motion story) | $6.99 | Animated $4.44 | Kept at $6.99, owner to decide |

Giveaway, subscription and Founding 3,333 membership policy are untouched.

## 8. Launch checklist

- [x] 149 ready-to-send cards reconciled, with one taxonomy record each and permanent IDs preserved
- [x] /app/ Ready to Send offers the full master catalog (24 per page, "Show more cards"), with loading and error states and retry
- [x] /app/shop.html shows the full expandable 30-collection / 293-subcategory hierarchy with deep links, search and filters
- [x] Classic, animated and free separation, approved frame, navy preview windows and readable titles kept on mobile and desktop
- [x] No empty purchase listings. Empty collections and subcategories are "coming soon" text only
- [x] Owner gap report includes the 70-slot draft backlog
- [ ] Owner approves this preview and the price exceptions decision
- [ ] Merge to production (the card app only accepts checkout from `https://hugslinks.com`, see §9)
- [ ] After merge: Owner Workspace → Test Card Delivery (no charge) for one card per collection
- [ ] After merge: one owner-verified real purchase and delivery (email and phone) on a $2.22 classic card
- [ ] After merge: confirm `/api/card-catalog` returns 149 cards on hugslinks.com and /app/shop.html loads

## 9. Outstanding blockers for true end-to-end owner verification

1. **The card app refuses deploy-preview origins.** A read-only CORS preflight (OPTIONS) to hugslinks-card-app `birthday-hugs-live`, `christmas-live`, `thanksgiving-live` and `anniversary-live` returns **204 for `https://hugslinks.com`** and **403 for `https://deploy-preview-*--hugslinks-web-build.netlify.app`**. The card pages also only wire checkout when `location.origin === "https://hugslinks.com"`. Real checkout, Stripe verified fulfillment and email/phone delivery therefore can't run from any preview. Fixing this needs either a merge to production, or a reviewed change to the card app's allowlist (hugslinks-card-app, not modified here).
2. **Owner no-charge test posts to production.** `owner-card-test.js` sends to `https://hugslinks.com/.netlify/functions/admin-send-birthday-hug` and only trusts the production origin. The real owner path can only be verified on production, by the owner, with a fresh Owner Workspace grant.
3. **Real charge and delivery** were deliberately not exercised. They need the owner's own card and inboxes, on production.
4. **Card-app inventory order is a cross-repo contract.** Adding cards needs matching changes in hugslinks-card-app `*-live` functions (§5). That repo wasn't changed.
5. Read-only asset checks passed (HTTP 200): card-app Christmas/Anniversary artwork, `hug-finale.css`, `how-your-card-helps.html`, and hugscard `front.png`, `scene-01..05.png`, `preview-music.mp3`.
6. Character tags are still missing for `winter-hug:0`, `birthday:18` and Here's a Hug. The owner should confirm which characters appear.
7. /app/shop.html is English-only. Master catalog cards on /app/ show English titles in Spanish mode, because ready cards are English.

## Current-main integration notes

- The current Gold/Silver membership artwork and buyer opt-in are kept intact. This release does not verify or change paid membership.
- The existing Owner Workspace no-payment sender and recipient email button remains unchanged. The Card Taxonomy report shows whether each record is registered with it. The supplemental **Here’s a Hug** motion story is not registered for the direct no-payment email test. Keep that as a delivery verification gap rather than silently substituting another card.
- This release candidate changes the storefront and read-only taxonomy reporting only. It sends no messages, performs no generation, and does not change payment or fulfillment handlers. The 70 planning slots remain outside the storefront.

### Here’s a Hug: owner-only no-payment motion test

The draft adds a separate **Motion Cards → Here’s a Hug → Send Test Without Payment** form, rather than changing the existing general per-card delivery registry. Only the original motion story may be sent through this path. Both messages are labeled tests. The recipient link enters the existing full motion player with its scenes and music; it lasts 30 minutes and contains no personal information. Partial mail failure can be retried using the same form and deduplication keys. No Stripe, order, or membership storage is used.

Live sending is disabled by default and is never available from a deploy preview. A separate production rollout must explicitly enable it, provision its own signing secret, and allowlist the owner-approved test inboxes. Do not count this as delivered until both emails arrive and the recipient opens and plays the motion card.
