import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";
import { collections } from "../netlify/function-libs/ready-made-card-catalog.mjs";
import { seedCard } from "../netlify/function-libs/_motion-hugs.mjs";
import * as T from "../app/card-taxonomy.mjs";
import { storefront } from "../netlify/functions/card-catalog.mjs";
import { makeTaxonomyReportHandler } from "../netlify/functions/admin-card-taxonomy.mjs";

const NOW = Date.parse("2026-12-11T18:00:00Z");
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const REQUIRED = ["Birthday", "Holiday", "Celebration", "Everyday", "Gratitude & Appreciation", "Love & Romance", "Friendship", "Family Connection",
  "Truth Heals", "Words I Never Said", "Relationship Healing", "Loneliness & Connection", "Get Well & Recovery", "Mental & Emotional Wellness",
  "Caregiver", "Sympathy, Grief & Remembrance", "Resilience & New Beginnings", "Self-Love & Empowerment", "Faith & Spiritual", "Ancestral & Cultural",
  "HUGS Impact", "Humanitarian & Global Peace", "Community Heroes", "Inclusion & Belonging", "Comedy & Real Talk", "Gen Z & Modern Life",
  "Work & Professional", "Invitations & Announcements", "Art, Music & Collector", "Pet & Animal"];

test("every existing card has exactly one taxonomy record and permanent IDs are preserved", () => {
  const catalogIds = collections.flatMap(c => c.cards.map((_, i) => c.id + ":" + i));
  assert.equal(catalogIds.length, 149);
  const { records, unmapped } = T.buildRecords(collections, NOW);
  assert.deepEqual(unmapped, []);
  assert.equal(records.length, 150);
  assert.equal(new Set(records.map(r => r.id)).size, records.length, "one record per card");
  assert.deepEqual(Object.keys(T.CARD_TAGS).sort(), [...catalogIds, ...T.SUPPLEMENTAL_CARDS.map(c => c.id)].sort(), "no orphaned tag records");
  const historical = ["birthday", "anytime-hugs", "thanksgiving-truth", "all-infinity", "gen-z-holiday-hugs", "christmas", "thanksgiving", "thinking-of-you"];
  for (const id of historical) for (let i = 0; i < 18; i++) assert.ok(T.CARD_TAGS[id + ":" + i], "historical card " + id + ":" + i);
  for (const record of records.filter(r => !r.id.startsWith("motion-story:"))) {
    const [source, index] = record.id.split(":");
    const design = collections.find(c => c.id === source).cards[Number(index)];
    assert.equal(record.title, design.title);
    assert.equal(record.cover, design.cover, "artwork unchanged for " + record.id);
  }
});

test("thirty collections with stable unique slugs, valid subcategories and facets", () => {
  assert.deepEqual(T.COLLECTIONS.map(c => c.title), REQUIRED);
  const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  assert.equal(new Set(T.COLLECTIONS.map(c => c.slug)).size, 30);
  for (const c of T.COLLECTIONS) {
    assert.match(c.slug, slug);
    assert.ok(c.subcategories.length >= 6, c.slug + " has subcategories");
    assert.equal(new Set(c.subcategories.map(s => s.slug)).size, c.subcategories.length);
    c.subcategories.forEach(s => assert.match(s.slug, slug));
  }
  const { records } = T.buildRecords(collections, NOW);
  for (const r of records) {
    assert.ok(T.collectionBySlug(r.primary), r.id);
    assert.ok(!r.secondary.includes(r.primary), r.id + " primary not repeated");
    const allowed = new Set(r.collections.flatMap(c => T.collectionBySlug(c).subcategories.map(s => s.slug)));
    r.subcategories.forEach(s => assert.ok(allowed.has(s), r.id + " sub " + s));
    r.emotions.forEach(v => assert.ok(T.FACETS.emotion.some(f => f.slug === v), r.id + " emotion " + v));
    r.recipients.forEach(v => assert.ok(T.FACETS.recipient.some(f => f.slug === v), r.id + " recipient " + v));
    r.characters.forEach(v => assert.ok(T.FACETS.character.some(f => f.slug === v), r.id + " character " + v));
    r.formats.forEach(v => assert.ok(T.FORMATS.find(f => f.slug === v)?.offered, r.id + " advertises unoffered format " + v));
  }
  const subs = ["apologies", "boundaries", "accountability", "family-dysfunction", "reconciliation", "caregiver-appreciation", "chronic-illness",
    "pregnancy-loss", "burnout", "isolation", "housing-loss", "job-loss", "sobriety", "self-worth", "ancestral-wisdom", "kemetic-affirmations",
    "nyc-subway-etiquette", "social-discord", "kindness", "dignity", "hunger", "community-workers", "pet-loss"];
  const all = new Set(T.COLLECTIONS.flatMap(c => c.subcategories.map(s => s.slug)));
  subs.forEach(s => assert.ok(all.has(s), "subcategory " + s));
});

test("displayed prices match what each existing card page shows today", () => {
  const expect = { "/app/birthday-hugs.html": ["$2.22", "$3.33", "$4.44"], "/app/anytime-hugs.html": ["$2.22"], "/app/thanksgiving-truth.html": ["$2.22"],
    "/app/all-infinity.html": ["$2.22"], "/app/gen-z-holiday-hugs.html": ["$2.22"], "/app/christmas-2026.html": ["$2.22"],
    "/app/thanksgiving-2026.html": ["$2.22"], "/app/thinking-of-you.html": ["$2.22"], "/anniversary-motion.html": ["$3.99"], "/nyc-ride-hugs-card.html": ["$6.99"] };
  for (const [page, prices] of Object.entries(expect)) for (const price of prices) assert.ok(read(page.slice(1)).includes(price), page + " shows " + price);
  assert.equal(T.priceFor("motion-story:heres-a-hug-original").label, "$" + (seedCard.price_cents / 100).toFixed(2));
  assert.equal(T.priceFor("birthday:18", NOW).label, "$3.33");
  assert.equal(T.priceFor("birthday:18", Date.parse("2026-12-26T05:00:00Z")).label, "$4.44");
  assert.equal(T.priceFor("birthday:0").label, "$2.22");
  assert.equal(T.priceFor("memorial:0").label, "Free");
  assert.equal(T.priceFor("winter-hug:0").label, "Free");
});

test("every card has a working direct preview URL on an existing page", () => {
  const { records } = T.buildRecords(collections, NOW);
  for (const r of records) {
    assert.ok(r.previewUrl, r.id);
    const url = new URL(r.previewUrl, "https://hugslinks.com");
    const file = url.pathname.slice(1);
    assert.ok(existsSync(new URL("../" + file, import.meta.url)), r.id + " page " + file);
    if (url.searchParams.has("card")) {
      assert.equal(url.searchParams.get("card"), r.id.split(":")[1]);
      const html = read(file);
      assert.ok(/get\("card"\)/.test(html) || html.includes("/app/card-deep-link.js") || html.includes("/app/approved-card-layout.js"), file + " supports ?card=");
    }
  }
  assert.equal(T.previewUrlFor("birthday:3"), "/app/birthday-hugs.html?card=3&preview=1", "existing direct preview URL preserved");
  assert.equal(T.previewUrlFor("thinking-of-you:11"), "/app/thinking-of-you.html?card=11&preview=1");
});

test("deep-link helper never runs on checkout returns or delivered-card links", () => {
  const source = read("app/card-deep-link.js");
  const run = (search, hash) => {
    let clicked = 0;
    const button = { closest: () => null, click: () => clicked++ };
    vm.runInNewContext(source, { URLSearchParams, location: { search, hash }, document: { readyState: "complete", querySelector: () => button }, window: { addEventListener() {} } });
    return clicked;
  };
  assert.equal(run("?card=4", ""), 1);
  assert.equal(run("?card=4&session_id=cs_test", ""), 0);
  assert.equal(run("?card=4", "#hug=abc"), 0);
  assert.equal(run("?card=../x", ""), 0);
  assert.equal(run("", ""), 0);
});

test("public storefront hides empty collections, unoffered formats and non-public fields", () => {
  const body = storefront(NOW);
  assert.equal(body.ok, true);
  assert.equal(body.collections.length, 30);
  for (const c of body.collections) {
    const cards = body.cards.filter(card => card.primary === c.slug || card.secondary.includes(c.slug));
    assert.equal(c.count, cards.length, c.slug);
    assert.equal(c.comingSoon, cards.length === 0);
    if (c.featured) assert.ok(c.count > 0);
    c.subcategories.forEach(s => assert.ok(s.count > 0));
  }
  for (const slug of ["truth-heals", "hugs-impact", "words-i-never-said", "caregiver", "mental-emotional-wellness"])
    assert.ok(body.collections.find(c => c.slug === slug).featured, slug + " featured");
  const offered = new Set(T.FORMATS.filter(f => f.offered).map(f => f.slug));
  body.facets.format.forEach(f => assert.ok(offered.has(f.slug)));
  assert.ok(!body.facets.format.some(f => ["talking", "voice", "spoken-word", "meditation", "accessible", "collector"].includes(f.slug)));
  assert.ok(!body.cards.some(card => card.id === "christmas:17"), "create-your-own template is not ready-to-send inventory");
  assert.ok(body.createYourOwn.some(item => item.id === "christmas:17"));
  for (const card of body.cards) assert.deepEqual(Object.keys(card).sort(), ["animated", "characters", "cover", "description", "emotions", "formats", "id", "previewUrl", "price", "primary", "recipients", "secondary", "subcategories", "title"]);
  assert.ok(body.cards.some(card => card.id === "winter-hug:0"));
  assert.ok(!storefront(Date.parse("2027-01-03T00:00:00Z")).cards.some(card => card.id === "winter-hug:0"), "expired free winter card hidden");
  assert.deepEqual(body.shopBy.map(s => s.slug), ["occasion", "emotion", "recipient", "character", "animated", "create"]);
});

test("search understands synonyms", () => {
  const { records } = T.buildRecords(collections, NOW);
  const find = q => records.filter(r => T.matchesQuery(r, q)).map(r => r.id);
  assert.ok(find("subway").includes("birthday:12"));
  assert.ok(find("sorry").includes("thinking-of-you:6"));
  assert.ok(find("bday").includes("birthday:0"));
  assert.ok(find("evicted").includes("thinking-of-you:11"));
  assert.ok(find("mom").includes("birthday:6"));
  assert.ok(find("xmas").includes("christmas:16"));
  assert.equal(find("").length, records.length);
  const publicCards = storefront(NOW).cards;
  assert.deepEqual(publicCards.filter(card => T.matchesQuery(card, "subway")).map(card => card.id), ["birthday:12", "motion:1"], "search works on public card shape");
});

test("owner taxonomy report requires auth, is read-only and lists unmapped motion stories", async () => {
  let reads = 0;
  const handler = makeTaxonomyReportHandler({
    authorize: request => request.headers.get("Authorization") === "Bearer owner-test", now: () => NOW,
    motionStories: async () => { reads++; return [{ slug: "heres-a-hug-original" }, { slug: "anniversary-motion" }, { slug: "new-owner-story", title: "New Story", published: true }]; }
  });
  const call = (token, method = "GET") => handler(new Request("https://hugslinks.com/.netlify/functions/admin-card-taxonomy", { method, headers: token ? { Authorization: "Bearer " + token } : {} }));
  assert.equal((await call()).status, 401);
  assert.equal((await call("wrong")).status, 401);
  assert.equal((await call("owner-test", "POST")).status, 405);
  assert.equal(reads, 0, "no store access before auth");
  const response = await call("owner-test");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const { ok, report, records } = await response.json();
  assert.equal(ok, true);
  assert.equal(records.length, 150);
  assert.deepEqual(report.unmapped.map(u => u.id), ["motion-story:new-owner-story"]);
  assert.deepEqual(report.targets.map(t => t.key), ["birthday", "everyday", "truth-heals", "words-i-never-said", "mental-emotional-wellness", "caregiver", "sympathy-grief-remembrance", "resilience-new-beginnings", "faith-ancestral", "hugs-impact"]);
  for (const t of report.targets) assert.equal(t.gap, Math.max(0, 18 - t.qualifying));
  const failing = makeTaxonomyReportHandler({ authorize: () => true, now: () => NOW, motionStories: async () => { throw Error("blob outage"); } });
  const degraded = await (await failing(new Request("https://hugslinks.com/x"))).json();
  assert.equal(degraded.ok, true);
  assert.match(degraded.motionWarning, /could not be read/);
});

test("new catalog code never touches checkout, Stripe, delivery or AI generation", () => {
  for (const file of ["app/card-taxonomy.mjs", "app/shop.js", "app/card-deep-link.js", "netlify/functions/card-catalog.mjs", "netlify/functions/admin-card-taxonomy.mjs"]) {
    const source = read(file);
    assert.ok(!/stripe|checkout\.sessions|resend|sendEmail|ai-gateway|openai|anthropic|process\.env\.(?!HUGS_ADMIN)/i.test(source.replace(/secure checkout|checkout returns|Checkout amounts|checkout, Stripe|pricing, checkout|checkout and delivery|checkout, delivery|cards, prices, checkout/gi, "")), file);
  }
});

test("full taxonomy is discoverable and inventory/animated totals reconcile", () => {
  const body = storefront(NOW);
  const subs = body.collections.reduce((n, c) => n + c.subcategories.length + c.plannedSubcategories.length, 0);
  assert.equal(subs, 293, "every subcategory is listed (live or planned)");
  for (const c of body.collections) {
    const all = T.collectionBySlug(c.slug).subcategories.map(s => s.slug).sort();
    assert.deepEqual([...c.subcategories, ...c.plannedSubcategories].map(s => s.slug).sort(), all, c.slug);
    c.plannedSubcategories.forEach(s => assert.deepEqual(Object.keys(s).sort(), ["slug", "title"], "planned subcategories carry no cards"));
  }
  assert.equal(body.cards.length, 149);
  assert.equal(new Set(body.cards.map(c => c.id)).size, 149);
  for (const card of body.cards) { assert.ok(card.title && card.cover && card.previewUrl && card.price, "complete listing " + card.id); }
  const animated = body.cards.filter(c => c.animated).map(c => c.id).sort();
  assert.deepEqual(animated, ["birthday:18", "christmas:0", "motion-story:heres-a-hug-original", "motion:0", "motion:1", "winter-hug:0"]);
  assert.ok(body.cards.find(c => c.id === "christmas:0").formats.includes("classic"), "christmas:0 is a classic card with an inside video (counted in both)");
});

test("draft backlog fills exactly the 70-card gap and is never public inventory", () => {
  const { records } = T.buildRecords(collections, NOW);
  const report = T.gapReport(records);
  assert.equal(report.draftBacklog.length, 70);
  const by = {};
  for (const slot of report.draftBacklog) {
    by[slot.target] = (by[slot.target] || 0) + 1;
    assert.equal(slot.purchasable, false); assert.equal(slot.artwork, null); assert.equal(slot.status, "draft-backlog");
  }
  assert.deepEqual(by, { everyday: 7, "hugs-impact": 8, caregiver: 14, "words-i-never-said": 6, "faith-ancestral": 11, "resilience-new-beginnings": 10, "sympathy-grief-remembrance": 14 });
  for (const slot of report.draftBacklog.filter(s => ["hugs-impact", "faith-spiritual", "ancestral-cultural"].includes(s.collection))) assert.match(slot.characters, /No bear required/);
  const body = JSON.stringify(storefront(NOW));
  assert.ok(!body.includes("draft:"), "backlog never reaches the storefront");
});

test("/app/ Ready to Send loads the full catalog with loading and error states, without premature failure text", () => {
  const html = read("app/index.html"), js = read("app/app.js");
  assert.match(js, /fetch\('\/api\/card-catalog'/);
  assert.match(js, /count > 0 \|\| masterState === 'loading'/, "no 'no matches' while loading");
  assert.match(html, /id="catalog-status"/);
  assert.match(html, /id="catalog-retry"/);
  assert.match(html, /<p id="vipMembershipNotice"[^>]* hidden><\/p>/, "membership notice has no static failure text and starts hidden");
  assert.match(html, /<div id="category-empty"[^>]* hidden>/);
  assert.match(read("app/card-account.js"), /vipMembershipNotice'\)\.hidden=!session\?\.session\|\|!vipMembershipUnavailable/, "notice only after a signed-in check reports unavailable");
  assert.match(read("app/shop.js"), /catalog-hug-frame/, "shop uses the approved navy preview frame");
});
