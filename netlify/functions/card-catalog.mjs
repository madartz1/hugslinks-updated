// Public, read-only storefront catalog for HUGS Cards taxonomy v2.
// Merges existing card artwork/copy with the centralized taxonomy. No checkout, pricing
// authority, delivery or customer data lives here; card pages and the card app keep those.
import { collections } from "../function-libs/ready-made-card-catalog.mjs";
import { buildRecords, collectionCounts, COLLECTIONS, COLLECTION_GROUPS, CREATE_YOUR_OWN, FACETS, FORMATS, SHOP_BY, TAXONOMY_VERSION } from "../../app/card-taxonomy.mjs";

const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300, stale-while-revalidate=600" };
const publicFields = ["id", "title", "cover", "description", "previewUrl", "price", "primary", "secondary", "subcategories", "emotions", "recipients", "characters", "formats", "animated"];

export function storefront(now = Date.now()) {
  const { records } = buildRecords(collections, now);
  const ready = records.filter(record => record.kind === "ready" && record.available && record.previewUrl);
  const counts = collectionCounts(records);
  const used = key => new Set(ready.flatMap(record => record[key]));
  const visibleFormats = used("formats");
  return {
    ok: true,
    version: TAXONOMY_VERSION,
    shopBy: SHOP_BY,
    groups: COLLECTION_GROUPS,
    // Empty collections are returned only as "coming soon" labels, never with purchasable cards.
    collections: COLLECTIONS.map(collection => {
      const count = counts.find(item => item.slug === collection.slug);
      return { slug: collection.slug, title: collection.title, group: collection.group, occasion: !!collection.occasion,
        featured: !!collection.featured && count.total > 0, count: count.total, comingSoon: count.total === 0,
        subcategories: count.subcategories.filter(item => item.count > 0),
        // Planned subcategories with no cards yet: labels only, so the full taxonomy is discoverable without fake listings.
        plannedSubcategories: count.subcategories.filter(item => item.count === 0).map(({ slug, title }) => ({ slug, title })) };
    }),
    facets: {
      emotion: FACETS.emotion.filter(item => used("emotions").has(item.slug)),
      recipient: FACETS.recipient.filter(item => used("recipients").has(item.slug)),
      character: FACETS.character.filter(item => used("characters").has(item.slug)),
      format: FORMATS.filter(item => item.offered && visibleFormats.has(item.slug)).map(({ slug, title }) => ({ slug, title }))
    },
    cards: ready.map(record => Object.fromEntries(publicFields.map(key => [key, record[key]]))),
    createYourOwn: CREATE_YOUR_OWN.map(({ id, title, url, price, description }) => ({ id, title, url, price, description }))
  };
}

export default async request => {
  if (request.method !== "GET") return Response.json({ ok: false, error: "Method not allowed." }, { status: 405, headers });
  return Response.json(storefront(), { headers });
};

export const config = { path: "/api/card-catalog" };
