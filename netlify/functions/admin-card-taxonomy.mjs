// Owner-only taxonomy and inventory gap report. Read-only: never writes catalog, blobs or orders.
import { getStore } from "@netlify/blobs";
import { collections } from "../function-libs/ready-made-card-catalog.mjs";
import { adminAuthorized, CARD_STORE, CATALOG_KEY } from "../function-libs/_motion-hugs.mjs";
import { buildRecords, gapReport, MOTION_STORY_ALIASES } from "../../app/card-taxonomy.mjs";

const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" };

async function readMotionStories() {
  // Direct read (not readCards) so the report never seeds or rewrites the motion catalog.
  const saved = await getStore({ name: CARD_STORE, consistency: "strong" }).get(CATALOG_KEY, { type: "json", consistency: "strong" });
  return Array.isArray(saved?.cards) ? saved.cards : [];
}

export function makeTaxonomyReportHandler({ authorize = adminAuthorized, motionStories = readMotionStories, now = () => Date.now() } = {}) {
  return async request => {
    if (request.method !== "GET") return Response.json({ ok: false, error: "Method not allowed." }, { status: 405, headers });
    if (!authorize(request)) return Response.json({ ok: false, error: "Unauthorized." }, { status: 401, headers });
    const { records, unmapped } = buildRecords(collections, now());
    let motionWarning = "";
    try {
      for (const card of await motionStories()) {
        if (!card?.slug || MOTION_STORY_ALIASES[card.slug]) continue;
        unmapped.push({ id: "motion-story:" + card.slug, title: card.title || card.slug,
          note: card.published === true && card.archived !== true ? "Published motion story with no taxonomy record" : "Unpublished motion story" });
      }
    } catch (error) {
      console.error("Taxonomy report could not read motion stories", error);
      motionWarning = "Motion story builder records could not be read; unmapped motion stories may be missing from this report.";
    }
    return Response.json({ ok: true, report: gapReport(records, unmapped), motionWarning,
      records: records.map(({ id, title, kind, primary, secondary, subcategories, emotions, recipients, characters, formats, price, priceTier, previewUrl, available }) =>
        ({ id, title, kind, primary, secondary, subcategories, emotions, recipients, characters, formats, price, priceTier, previewUrl, available })) }, { headers });
  };
}

export default makeTaxonomyReportHandler();
