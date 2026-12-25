import { matchesQuery } from "/app/card-taxonomy.mjs";

const $ = id => document.getElementById(id);
const FILTER_KEYS = ["collection", "sub", "emotion", "recipient", "character", "format"];
const TAB_KEYS = ["occasion", "emotion", "recipient", "character", "animated", "create"];
const state = { tab: "occasion", q: "", collection: "", sub: "", emotion: "", recipient: "", character: "", format: "" };
let data = null;

function readUrl() {
  const params = new URLSearchParams(location.search);
  for (const key of FILTER_KEYS) state[key] = (params.get(key) || "").slice(0, 60);
  state.q = (params.get("q") || "").slice(0, 100);
  const shop = params.get("shop");
  state.tab = TAB_KEYS.includes(shop) ? shop : state.format === "animated" ? "animated" : "occasion";
}
function writeUrl() {
  const params = new URLSearchParams();
  if (state.tab !== "occasion") params.set("shop", state.tab);
  for (const key of FILTER_KEYS) if (state[key]) params.set(key, state[key]);
  if (state.q) params.set("q", state.q);
  const query = params.toString();
  history.replaceState(null, "", location.pathname + (query ? "?" + query : ""));
}
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(Boolean));
  return node;
};
const collectionTitle = slug => data.collections.find(c => c.slug === slug)?.title || slug;
const facetTitle = (facet, slug) => data.facets[facet].find(f => f.slug === slug)?.title || slug;

function matches(card, ignore) {
  if (ignore !== "collection" && state.collection && !(card.primary === state.collection || card.secondary.includes(state.collection))) return false;
  if (ignore !== "sub" && state.sub && !card.subcategories.includes(state.sub)) return false;
  if (ignore !== "emotion" && state.emotion && !card.emotions.includes(state.emotion)) return false;
  if (ignore !== "recipient" && state.recipient && !card.recipients.includes(state.recipient)) return false;
  if (ignore !== "character" && state.character && !card.characters.includes(state.character)) return false;
  if (ignore !== "format" && state.format && !card.formats.includes(state.format)) return false;
  return matchesQuery(card, state.q);
}
function countCollection(slug) { return data.cards.filter(card => matches(card, "collection") && (card.primary === slug || card.secondary.includes(slug))).length; }
function count(key, field, slug) { return data.cards.filter(card => matches(card, key) && card[field].includes(slug)).length; }

function chip(label, pressed, onClick, number) {
  return el("button", { type: "button", class: "chip", "aria-pressed": String(pressed), onclick: onClick },
    label, number === undefined ? null : el("span", { class: "count", text: "(" + number + ")", "aria-label": number + " cards" }));
}
function toggle(key, slug) {
  state[key] = state[key] === slug ? "" : slug;
  if (key === "collection") state.sub = "";
  update();
}

function renderTabs() {
  const tabs = $("shop-tabs");
  tabs.replaceChildren(...data.shopBy.map(item => el("button", {
    type: "button", role: "tab", id: "tab-" + item.slug, "aria-selected": String(state.tab === item.slug),
    "aria-controls": "shop-panel", tabindex: state.tab === item.slug ? "0" : "-1", text: item.title,
    onclick: () => selectTab(item.slug)
  })));
  $("shop-panel").setAttribute("aria-labelledby", "tab-" + state.tab);
}
function selectTab(slug, focus) {
  state.tab = slug;
  if (slug === "animated" && !state.format) state.format = "animated";
  update();
  if (focus) $("tab-" + slug).focus();
}
$("shop-tabs").addEventListener("keydown", event => {
  const index = TAB_KEYS.indexOf(state.tab);
  const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TAB_KEYS.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selectTab(TAB_KEYS[(next + TAB_KEYS.length) % TAB_KEYS.length], true);
});

function renderPanel() {
  const panel = $("shop-panel");
  const live = data.collections.filter(c => !c.comingSoon);
  if (state.tab === "occasion") {
    panel.replaceChildren(el("h3", { text: "Occasions" }),
      el("div", { class: "chip-row" }, ...live.filter(c => c.occasion).map(c => chip(c.title, state.collection === c.slug, () => toggle("collection", c.slug), countCollection(c.slug)))),
      el("h3", { text: "Feelings & situations" }),
      el("div", { class: "chip-row" }, ...live.filter(c => !c.occasion).map(c => chip(c.title, state.collection === c.slug, () => toggle("collection", c.slug), countCollection(c.slug)))));
  } else if (["emotion", "recipient", "character"].includes(state.tab)) {
    const field = { emotion: "emotions", recipient: "recipients", character: "characters" }[state.tab];
    const heading = { emotion: "How do you want them to feel?", recipient: "Who is it for?", character: "Pick the characters" }[state.tab];
    panel.replaceChildren(el("h3", { text: heading }), el("div", { class: "chip-row" },
      ...data.facets[state.tab].map(f => chip(f.title, state[state.tab] === f.slug, () => toggle(state.tab, f.slug), count(state.tab, field, f.slug)))));
  } else if (state.tab === "animated") {
    panel.replaceChildren(el("h3", { text: "Exclusive animated HUGs and card formats" }), el("div", { class: "chip-row" },
      ...data.facets.format.map(f => chip(f.title, state.format === f.slug, () => toggle("format", f.slug), count("format", "formats", f.slug)))));
  } else {
    panel.replaceChildren(el("h3", { text: "Create Your Own" }), el("div", { class: "create-grid" }, ...data.createYourOwn.map(item =>
      el("a", { class: "create-tile", href: item.url }, el("strong", { text: item.title }), el("span", { text: item.description }),
        el("em", { text: (item.price ? item.price + " · " : "") + "Start →" })))));
  }
}

function renderFeatured() {
  const featured = data.collections.filter(c => c.featured);
  $("featured-wrap").hidden = !featured.length;
  $("featured-grid").replaceChildren(...featured.map(c => el("button", { type: "button", class: "featured-tile", "aria-pressed": String(state.collection === c.slug),
    onclick: () => { state.tab = "occasion"; toggle("collection", c.slug); $("results-title").scrollIntoView({ block: "start" }); } },
    el("strong", { text: c.title }), el("span", { text: c.count + (c.count === 1 ? " card" : " cards") }))));
}

function renderFilters() {
  const active = [];
  const label = { collection: k => collectionTitle(k), sub: k => data.collections.flatMap(c => c.subcategories).find(s => s.slug === k)?.title || k,
    emotion: k => facetTitle("emotion", k), recipient: k => "For " + facetTitle("recipient", k), character: k => facetTitle("character", k), format: k => facetTitle("format", k) };
  for (const key of FILTER_KEYS) if (state[key]) active.push(el("button", { type: "button", "aria-label": "Remove filter " + label[key](state[key]),
    onclick: () => { state[key] = ""; if (key === "collection") state.sub = ""; update(); } }, label[key](state[key]) + " ×"));
  if (state.q) active.push(el("button", { type: "button", "aria-label": "Clear search " + state.q, onclick: () => { state.q = ""; $("shop-search").value = ""; update(); } }, "“" + state.q + "” ×"));
  if (active.length) active.push(el("button", { type: "button", class: "clear-all", onclick: clearAll }, "Clear all"));
  $("active-filters").replaceChildren(...active);
  const collection = data.collections.find(c => c.slug === state.collection);
  const subs = collection ? collection.subcategories.filter(s => count("sub", "subcategories", s.slug) > 0) : [];
  $("subcategory-wrap").hidden = subs.length < 2;
  $("subcategory-chips").replaceChildren(...subs.map(s => chip(s.title, state.sub === s.slug, () => toggle("sub", s.slug), count("sub", "subcategories", s.slug))));
}

function clearAll() { for (const key of FILTER_KEYS) state[key] = ""; state.q = ""; $("shop-search").value = ""; update(); }

function cardNode(card) {
  const featured = data.categoryAnimations?.some(item => item.featuredCardId === card.id && (!state.collection || item.category === state.collection));
  const cover = el("img", { src: card.cover, alt: card.title + " card cover", loading: "lazy", decoding: "async" });
  const meta = el("div", { class: "card-meta" }, el("span", { class: "pill", text: card.price === "Free" ? "FREE" : card.price }),
    card.animated ? el("span", { class: "pill animated", text: featured ? "▶ FEATURED ANIMATED HUG" : "▶ ANIMATED" }) : null);
  return el("article", { class: "card" },
    el("div", { class: "card-cover" }, el("a", { href: card.previewUrl, tabindex: "-1", "aria-hidden": "true" }, el("span", { class: "catalog-hug-frame" }, cover))),
    el("div", { class: "card-body" }, meta, el("h3", { text: card.title }), el("p", { text: collectionTitle(card.primary) }),
      el("a", { class: "button navy", href: card.previewUrl, "aria-label": "Preview and send " + card.title }, card.price === "Free" ? "Open free card →" : "Preview & send →"),
      card.animationUpgrade ? el("div", { class: "animation-upgrade" },
        el("a", { href: card.animationUpgrade.requestUrl, "aria-label": "Request a paid animation upgrade for " + card.title }, "Request animation →"),
        el("small", { text: card.animationUpgrade.disclosure })) : null));
}

function shopLink(params) {
  const query = new URLSearchParams(params).toString();
  return location.pathname + (query ? "?" + query : "");
}
function pick(collection, sub, event) {
  if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey || event?.button > 0) return;
  event?.preventDefault();
  for (const key of FILTER_KEYS) state[key] = "";
  state.q = ""; $("shop-search").value = "";
  state.tab = "occasion"; state.collection = collection; state.sub = sub || "";
  update();
  $("results-title").scrollIntoView({ block: "start" });
  $("results-title").focus({ preventScroll: true });
}
// Full taxonomy tree: every collection and subcategory is listed. Only those with cards link to results;
// planned ones are plain "coming soon" text, so nothing empty is ever offered for purchase.
function renderCollections() {
  const subTotal = data.collections.reduce((n, c) => n + c.subcategories.length + (c.plannedSubcategories || []).length, 0);
  $("taxonomy-summary").textContent = data.collections.length + " collections · " + subTotal + " subcategories · " + data.cards.length + " ready-to-send cards";
  $("collection-groups").replaceChildren(...data.groups.map(group => {
    const items = data.collections.filter(c => c.group === group.slug);
    if (!items.length) return null;
    return el("div", { class: "collection-group" }, el("h3", { text: group.title }), el("ul", { class: "tree" }, ...items.map(c => {
      const details = el("details", { class: "tree-collection" + (c.comingSoon ? " soon" : "") },
        el("summary", {}, el("span", { class: "tree-title", text: c.title }),
          el("span", { class: "count", text: c.comingSoon ? "coming soon" : c.count + (c.count === 1 ? " card" : " cards") })));
      if (state.collection === c.slug) details.open = true;
      const list = el("ul", { class: "tree-subs" });
      if (!c.comingSoon) list.append(el("li", { class: "tree-all" }, el("a", { href: shopLink({ collection: c.slug }), onclick: event => pick(c.slug, "", event) }, "All " + c.title + " cards (" + c.count + ")")));
      for (const s of c.subcategories) list.append(el("li", {}, el("a", { href: shopLink({ collection: c.slug, sub: s.slug }),
        "aria-current": state.sub === s.slug ? "true" : null, onclick: event => pick(c.slug, s.slug, event) }, s.title + " (" + s.count + ")")));
      for (const s of c.plannedSubcategories || []) list.append(el("li", { class: "planned" }, s.title, el("span", { class: "visually-hidden", text: " (" }), el("small", { text: "coming soon" }), el("span", { class: "visually-hidden", text: ")" })));
      details.append(list);
      return el("li", {}, details);
    })));
  }).filter(Boolean));
  const soon = data.collections.filter(c => c.comingSoon);
  $("coming-soon").hidden = !soon.length;
  $("coming-soon-list").replaceChildren(...soon.map(c => el("li", { text: c.title + " — coming soon" })));
}

function update() {
  writeUrl();
  renderTabs();
  renderPanel();
  renderFeatured();
  renderFilters();
  renderCollections();
  const results = data.cards.filter(card => matches(card));
  const featuredId = data.categoryAnimations?.find(c => c.category === state.collection)?.featuredCardId;
  if (featuredId) results.sort((a,b) => Number(b.id === featuredId) - Number(a.id === featuredId));
  $("results-title").textContent = state.collection ? collectionTitle(state.collection) : state.format === "animated" ? "Exclusive animated HUGs" : "Ready to send";
  $("shop-grid").replaceChildren(...results.map(cardNode));
  $("results-count").textContent = results.length === 1 ? "1 card" : results.length + " cards";
  $("shop-empty").hidden = results.length > 0;
}

$("shop-search-form").addEventListener("submit", event => { event.preventDefault(); state.q = $("shop-search").value.trim().slice(0, 100); update(); });
let searchTimer;
$("shop-search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.q = $("shop-search").value.trim().slice(0, 100); update(); }, 180); });
$("shop-clear").addEventListener("click", clearAll);

readUrl();
$("shop-search").value = state.q;
try {
  const response = await fetch("/api/card-catalog", { headers: { Accept: "application/json" } });
  const body = await response.json();
  if (!response.ok || body.ok !== true || !Array.isArray(body.cards)) throw new Error("catalog");
  data = body;
  if (state.collection && !data.collections.some(c => c.slug === state.collection && !c.comingSoon)) state.collection = "";
  const liveSubs = new Set(data.collections.filter(c => !state.collection || c.slug === state.collection).flatMap(c => c.subcategories.map(sub => sub.slug)));
  if (state.sub && !liveSubs.has(state.sub)) state.sub = "";
  update();
} catch {
  $("results-count").textContent = "";
  $("shop-error").hidden = false;
  $("taxonomy-summary").textContent = "";
}
