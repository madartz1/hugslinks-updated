# HUGSLinks Master Card Category & Design System v2 — catalog audit

Audit date: 2026-12-11. Scope: this repository (hugslinks.com storefront, `/app/` card app shell, Owner Workspace). Deploy preview only; nothing was published to production.

## 1. Actual inventory (reconciled against the "144 cards" figure)

The canonical card list in this repo is `netlify/function-libs/ready-made-card-catalog.mjs`. It holds **149 records in 11 source collections**. The historical 144 is the eight 18-card collections (8 × 18). The other five are the Signature Animated Birthday & Christmas HUG (`birthday:18`), the Winter HUG, the Anniversary Motion Card, NYC Ride and the 9/11 memorial card. Add the original motion story "Here’s a Hug", which lives in the motion-story builder rather than the catalog, and the total is **150 card records**:

- **149 ready to send** (6 of them animated). The six are `winter-hug:0`, `birthday:18`, `christmas:0`, `motion:0`, `motion:1` and Here's a Hug. `christmas:0` is also a $2.22 classic three-page card with an inside video, so it counts in both the 144 classic and the 6 animated totals. See `docs/master-design-system-v2.md` §1.
- **1 Create Your Own template** (`christmas:17`, "Create Your Own Christmas HUG"). It is listed under Create Your Own and isn't counted as ready inventory.

| Source collection | Records | Page | Direct preview URL |
|---|---|---|---|
| winter-hug | 1 | /app/winter-hug.html | page (free until 2027-01-02) |
| birthday | 19 | /app/birthday-hugs.html | `?card=N&preview=1` (existing) |
| anytime-hugs | 18 | /app/anytime-hugs.html | `?card=N` (existing, approved layout script) |
| thanksgiving-truth | 18 | /app/thanksgiving-truth.html | `?card=N` (existing) |
| all-infinity | 18 | /app/all-infinity.html | `?card=N` (existing) |
| gen-z-holiday-hugs | 18 | /app/gen-z-holiday-hugs.html | `?card=N` (existing) |
| christmas | 18 | /app/christmas-2026.html | `?card=N` (existing) |
| thanksgiving | 18 | /app/thanksgiving-2026.html | `?card=N` (**added**, the only page without one) |
| thinking-of-you ("Lies Cut. Truth Heals.") | 18 | /app/thinking-of-you.html | `?card=N&preview=1` (existing) |
| motion | 2 | /anniversary-motion.html, /nyc-ride-hugs-card.html | page |
| memorial | 1 | /free-911-hugs-card.html | page |
| motion-story (builder) | 1 | /motion-hug.html?card=heres-a-hug-original | page |

Permanent IDs are `<source collection>:<index>`, the format the Owner Workspace test-delivery picker already uses. No card, artwork file, frame, three-page layout, index or URL was renamed, moved or re-ordered.

Related product pages that are personalization services, not separate cards: Personalized HUG ($16.99), custom design (from $39), Love/Memorial Ride personalizations of NYC Ride. Black Gold Series and Luxe Collection are fine-art collections, not cards.

## 2. Canonical integration and cross-repo dependencies

This repo is the **storefront and catalog of record** for card metadata. The new taxonomy only references cards by their existing IDs and adds no competing inventory. Checkout, Stripe verified fulfillment, email/phone delivery, saved contacts and My Cards run on the separate **hugslinks-card-app** project. The original motion-story assets live on **hugscard**. Neither external project was changed.

| Dependency | Used for | Owner |
|---|---|---|
| hugslinks-card-app `/.netlify/functions/*-live` (birthday-hugs, anytime-hugs, thanksgiving-truth, all-infinity, gen-z-holiday-hugs, christmas, thanksgiving, thinking-of-you, anniversary) | Stripe checkout session, verified fulfillment, email/phone delivery | hugslinks-card-app |
| hugslinks-card-app `card-motion-live-library`, `card-motion-live-view` | My Cards library, animated card playback | hugslinks-card-app |
| hugslinks-card-app `/assets/christmas-2026/*`, `/assets/thanksgiving-2026/*`, `/assets/anniversary/*` | Christmas, Thanksgiving and Anniversary artwork (108 references) | hugslinks-card-app |
| hugslinks-card-app `how-your-card-helps.html`, `hug-finale.css` | Shared card pages and styles | hugslinks-card-app |
| hugscard `/assets/front.png`, `scene-*.png`, `preview-music.mp3` | "Here’s a Hug" motion story | hugscard |
| cdn.pika.art | Signature animated Birthday & Christmas and Winter HUG media; approved card back (verified by checksum at build) | external CDN |

If the card app ever adds, removes or re-orders cards, the matching `CARD_TAGS` entry in `app/card-taxonomy.mjs` must change with it. The new tests fail on any orphaned or missing record.

## 3. What was built

- `app/card-taxonomy.mjs`: the single source of truth. It holds the 30 collections with stable slugs and 6 navigation groups, 293 subcategories, the emotion, recipient, character and format facets, search synonyms, Shop-by entries and one tag record per card (primary, secondary, subcategories, emotions, recipients, characters, formats).
- `/api/card-catalog`: a public, read-only merge of the existing catalog with the taxonomy. Empty collections come back only as "coming soon" labels. Formats appear only when they are offered and carried by a live card.
- `/app/shop.html`: the storefront. It has Shop by Occasion, Emotion, Recipient, Character, Exclusive Animated and Create Your Own; featured Truth Heals, HUGS Impact, Words I Never Said, Caregiver and Wellness (shown only while they have inventory); synonym search; subcategory chips; shareable filter URLs; keyboard-operable tabs; and a mobile layout. The existing `/app/` page keeps Ready to Send, Create Your Own and My Cards, and gains a "Shop by" strip.
- Owner Workspace → **Card Taxonomy** tab, backed by `admin-card-taxonomy`. It is owner-token only and read-only, and shows totals, unmapped records (including any motion stories created in the builder), collection and subcategory counts, the 18-card targets, formats, price tiers and cards missing a character tag.

## 4. Collection counts

Counts are ready-to-send cards. "Total" includes cards whose secondary collection is this one.

| Collection | Primary | Total (primary + secondary) | Subcategories with cards | Customer status |
|---|---|---|---|---|
| Birthday | 19 | 19 | 9 of 15 | Live |
| Holiday | 10 | 51 | 7 of 29 | Live |
| Celebration | 1 | 1 | 1 of 17 | Live |
| Everyday | 6 | 11 | 7 of 9 | Live |
| Gratitude & Appreciation | 7 | 13 | 7 of 9 | Live |
| Love & Romance | 2 | 5 | 3 of 7 | Live |
| Friendship | 6 | 18 | 5 of 7 | Live |
| Family Connection | 10 | 34 | 14 of 15 | Live |
| Truth Heals | 14 | 21 | 8 of 8 | Live · featured |
| Words I Never Said | 10 | 12 | 5 of 7 | Live · featured |
| Relationship Healing | 15 | 30 | 9 of 9 | Live |
| Loneliness & Connection | 5 | 14 | 6 of 8 | Live |
| Get Well & Recovery | 0 | 3 | 1 of 8 | Live |
| Mental & Emotional Wellness | 9 | 25 | 7 of 9 | Live · featured |
| Caregiver | 3 | 4 | 4 of 9 | Live · featured |
| Sympathy, Grief & Remembrance | 4 | 4 | 5 of 12 | Live |
| Resilience & New Beginnings | 5 | 8 | 6 of 9 | Live |
| Self-Love & Empowerment | 3 | 8 | 5 of 7 | Live |
| Faith & Spiritual | 2 | 2 | 3 of 8 | Live |
| Ancestral & Cultural | 1 | 5 | 5 of 10 | Live |
| HUGS Impact | 4 | 10 | 8 of 8 | Live · featured |
| Humanitarian & Global Peace | 3 | 3 | 3 of 8 | Live |
| Community Heroes | 0 | 1 | 1 of 10 | Live |
| Inclusion & Belonging | 1 | 10 | 6 of 9 | Live |
| Comedy & Real Talk | 6 | 22 | 8 of 8 | Live |
| Gen Z & Modern Life | 3 | 13 | 5 of 7 | Live |
| Work & Professional | 0 | 3 | 2 of 9 | Live |
| Invitations & Announcements | 0 | 0 | 0 of 8 | Coming soon (no purchasable cards) |
| Art, Music & Collector | 0 | 4 | 2 of 7 | Live |
| Pet & Animal | 0 | 23 | 1 of 7 | Live |


## 5. Proposed 18-card targets (existing qualifying cards counted first)

A card qualifies if the collection is its primary or secondary collection. Faith & Spiritual and Ancestral & Cultural share one target.

| Priority collection | Qualifying now | Primary | Target | Cards to add |
|---|---|---|---|---|
| Birthday | 19 | 19 | 18 | 0 |
| Everyday | 11 | 6 | 18 | 7 |
| Truth Heals | 21 | 14 | 18 | 0 |
| Words I Never Said | 12 | 10 | 18 | 6 |
| Mental & Emotional Wellness | 25 | 9 | 18 | 0 |
| Caregiver | 4 | 3 | 18 | 14 |
| Sympathy, Grief & Remembrance | 4 | 4 | 18 | 14 |
| Resilience & New Beginnings | 8 | 5 | 18 | 10 |
| Faith & Spiritual / Ancestral & Cultural | 7 | 3 | 18 | 11 |
| HUGS Impact | 10 | 4 | 18 | 8 |

Largest gaps: Caregiver (14), Sympathy/Grief (14), Faith/Ancestral (11), Resilience (10), HUGS Impact (8), Everyday (7), Words I Never Said (6). Birthday, Truth Heals and Wellness already meet the target. Get Well, Community Heroes, Work, Art/Music, Pet & Animal, Inclusion and Celebration have no or very few primary cards. Invitations & Announcements has none, so customers see it labeled "coming soon". Pet & Animal counts the woodland-animal and penguin character cards only; there are no pet-specific cards yet (pet birthday, pet loss, adoption).

## 6. Formats

Customers see only formats that exist today: classic, animated, music (Here’s a Hug), cinematic (NYC Ride), comedy, interactive (Here’s a Hug), and Create Your Own uploads (photo, video, GIF images, own music, English/Spanish message). These formats are recorded as **not offered** and never advertised: talking, spoken word, meditation, voice, memory book, group signing, invitation/RSVP, gift add-on, collector edition and accessibility-certified. The Christmas penguin card's inside video is tagged animated only; "talking" was not claimed.

## 7. Pricing (preserved, not changed)

Displayed prices are copied from each existing page, and a test fails if they drift. Checkout amounts remain authoritative in the card app.

- Classic: $2.22 (143 ready-to-send records plus the Create Your Own Christmas template; 144 records carry the classic three-page format).
- Featured holiday: $3.33 for the Signature Animated Birthday & Christmas HUG until 2026-12-26, then $4.44 (the existing schedule).
- Free: Winter HUG (until 2027-01-02) and the 9/11 memorial card. The owner $0.50 test and no-charge admin paths are untouched.
- **For owner decision:** three existing prices differ from the v2 guide. Anniversary Motion is $3.99, and NYC Ride and Here’s a Hug are $6.99. They were kept as they are.

## 8. Verification evidence

- `node --test test/*.test.mjs tests/*.test.mjs`: 39 tests, 34 pass, 0 fail, 5 skipped (the same 5 skipped before this change; baseline was 25 pass). The 9 new tests in `tests/card-taxonomy.test.mjs` cover: one record per card and preserved IDs and artwork; all 30 collections and required subcategories; prices matching the pages; every preview URL resolving to an existing page with deep-link support; the deep-link helper being inert on checkout returns (`session_id`) and delivered links (`#hug`); the public API hiding empty collections, unoffered formats and non-public fields; synonym search; the owner report (401 without the token, no store access before auth, unmapped motion stories listed, outage handled); and no checkout, Stripe, mail or AI code in the new files.
- The existing Owner Workspace no-send delivery test still sends every registered card through mocks without checkout.
- Local `netlify dev` run, with all requests outside the local server blocked so nothing could be charged or sent:
  - `/api/card-catalog` returned 149 cards and 29 live collections.
  - The owner report returned 200 with the owner token, 401 without it, and 0 unmapped records.
  - Headless Chromium at 390×844 and 1280×900 showed no horizontal overflow. All 149 cards rendered, the tabs and arrow keys worked, Apology narrowed the list to 15 and "subway" found 2.
  - Direct `?card=N` links opened the correct card on all eight collection pages.

## 9. Blockers and follow-ups

- Real Stripe payment routing, fulfillment and email/phone delivery could not be exercised end to end. They run on hugslinks-card-app, and this run must not charge cards or send messages. Re-run the Owner Workspace "Test Card Delivery" (no-charge) on the deploy preview.
- Character tags are missing for three cards whose artwork is remote video or unknown: `winter-hug:0`, `birthday:18` and `motion-story:heres-a-hug-original`. Their artwork has not been tagged.
- Spanish storefront copy: `/app/shop.html` is English-only for now, while `/app/` keeps its language toggle.
- A locally missing card-back image (404 under `netlify dev`) is downloaded by the build step and isn't affected by this change.
