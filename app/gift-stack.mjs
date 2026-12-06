import {printfulCatalog,printfulItems} from "./gift-printful-catalog.mjs";
const packages = [
  {id:"little-hug", title:"A Little HUG", desc:"Coffee mug + digital card", images:["mug"]},
  {id:"wear-a-hug", title:"Wear a HUG", desc:"T-shirt + digital card", images:["tee"], size:"T-shirt"},
  {id:"carry-a-hug", title:"Carry a HUG", desc:"Phone case + digital card", images:["case"], phone:true},
  {id:"warm-hug", title:"Warm HUG", desc:"T-shirt + coffee mug + animated card", images:["tee","mug"], size:"T-shirt", animated:true},
  {id:"comfort-hug", title:"Comfort HUG", desc:"Pillow + coffee mug + animated card", images:["pillow","mug"], animated:true},
  {id:"ultimate-hug", title:"Ultimate HUG", desc:"Hoodie + coffee mug + phone case + animated card", images:["hoodie","mug","case"], size:"Hoodie", phone:true, animated:true},
  {id:"tumbler-hug", title:"Sip a HUG", desc:"Tumbler + digital card", images:["tumbler"]},
];
const cardLinks = {
  "winter-hug":"/app/winter-hug.html",
  "thinking-of-you":"/app/thinking-of-you.html",
  encouragement:"/app/anytime-hugs.html",
};
const get = id => document.getElementById(id);
const form = get("gift-form");
const packageSelect = get("packageId");
const card = get("cardId");
const result = get("test-result");
const status = get("test-status");
const requested = new URLSearchParams(location.search);
if (requested.get("stripe_preview") === "completed") status.textContent = "Returned from Stripe sandbox. A return here does not confirm a payment or place an order.";
if (requested.get("stripe_preview") === "canceled") status.textContent = "Stripe sandbox checkout canceled.";
const headings = {mug:"Coffee mug",tee:"T-shirt",case:"Phone case",hoodie:"Hoodie",pillow:"Pillow",tumbler:"Tumbler"};
function make(tag, text, attrs = {}) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
  return el;
}
function updateOptions() {
  const pkg = packages.find(p => p.id === packageSelect.value);
  get("apparel-size").hidden = !pkg.size;
  get("size").disabled = !pkg.size;
  get("size-label").textContent = `${pkg.size || "Apparel"} size`;
  get("phone-model").hidden = !pkg.phone;
  get("phoneModel").disabled = !pkg.phone;
  for (const option of card.options) option.disabled = Boolean(pkg.animated && option.value !== "winter-hug");
  if (pkg.animated) card.value = "winter-hug";
  const map = printfulItems(pkg.id,pkg.size ? get("size").value : undefined);
  const supplier = get("supplier-match");
  supplier.replaceChildren();
  if (map) {
    supplier.append(make("strong","Printful catalog match: "));
    for (const [index,item] of map.entries()) {
      if(index) supplier.append(document.createTextNode(" + "));
      const spec=printfulCatalog[item.key];
      supplier.append(make("a",spec.name+(item.key==="tee" ? " · White / "+get("size").value : ""),{href:spec.catalogUrl}));
    }
    supplier.append(document.createTextNode(". Catalog links show the blank products. Gift images are HUGSLinks mockups, not production proofs. No Printful store item is synced yet."));
  } else {
    supplier.textContent="This package is a concept preview. Its supplier variants are not mapped yet.";
  }
  const direct = cardLinks[card.value];
  const link = get("chosen-card-link");
  link.href = direct;
  link.textContent = card.value === "winter-hug" ? "Preview the selected digital card" : "Browse the matching card collection";
}
for (const pkg of packages) {
  packageSelect.append(make("option",pkg.title,{value:pkg.id}));
  const art = make("div","",{class:"product-art"});
  for (const image of pkg.images) art.append(make("img","",{src:`/assets/gift-stack/${image}.webp`,alt:`${headings[image]} digital mockup`,loading:"lazy",decoding:"async"}));
  const button = make("button","Choose package",{type:"button",class:"choose","aria-label":`Choose ${pkg.title}`});
  button.addEventListener("click",() => {
    packageSelect.value = pkg.id;
    updateOptions();
    result.hidden = true;
    status.textContent = "";
    get("test-order").scrollIntoView({block:"start"});
    get("builder-heading").focus({preventScroll:true});
  });
  const tile = make("article","",{class:"package"});
  tile.append(art,make("h3",pkg.title),make("p",pkg.desc),button);
  get("package-list").append(tile);
}
if (packages.some(p => p.id === requested.get("package"))) packageSelect.value = requested.get("package");
if (Object.hasOwn(cardLinks,requested.get("card"))) card.value = requested.get("card");
updateOptions();
for (const id of ["packageId","cardId","size","phoneModel","scenario"]) {
  get(id).addEventListener("change",() => {
    updateOptions();
    result.hidden = true;
    status.textContent = "";
  });
}
async function requestPreview(path, payload) {
  const response = await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(12_000)});
  let data;
  try { data = await response.json(); } catch { throw new Error("The test service did not respond. Try again in a moment."); }
  if (!response.ok || data.ok === false) throw new Error(typeof data.error === "string" ? data.error : "This test is temporarily unavailable.");
  return data;
}
function busy(active) {
  get("run-preview").disabled = active;
  get("stripe-preview").disabled = active;
}
form.addEventListener("submit",async event => {
  event.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  result.hidden = true;
  status.textContent = "Running a simulation. No payment or order will be placed.";
  busy(true);
  try {
    const data = await requestPreview("/.netlify/functions/gift-stack-preview",input);
    if (data.mode !== "simulation" || data.testOnly !== true || !Array.isArray(data.order?.stages)) throw new Error("The service did not return a verified simulation result.");
    const order = data.order;
    get("test-summary").textContent = `Demo order ${order.id} · ${String(order.status).replaceAll("-"," ").replaceAll("_"," ")}`;
    const steps = order.stages.map(step => make("li",`${step.label}: ${String(step.status).replaceAll("-"," ").replaceAll("_"," ")}`));
    if (order.tracking?.reference) steps.push(make("li",`Demo tracking reference: ${order.tracking.reference}`));
    get("test-steps").replaceChildren(...steps);
    status.textContent = "Simulation finished. No real charge or shipment.";
    result.hidden = false;
    get("result-heading").focus();
  } catch (error) {
    status.textContent = error.message;
  } finally { busy(false); }
});
get("stripe-preview").addEventListener("click",async () => {
  result.hidden = true;
  status.textContent = "Checking for Stripe sandbox checkout. Use test details only.";
  busy(true);
  try {
    const data = await requestPreview("/.netlify/functions/gift-stack-stripe-checkout",{sku:packageSelect.value,attemptId:crypto.randomUUID()});
    const url = new URL(data.url);
    if(data.mode !== "sandbox" || url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("A verified Stripe sandbox checkout is not available.");
    location.assign(url.href);
  } catch (error) {
    status.textContent = "Stripe sandbox checkout is unavailable right now. You can still run the no-charge simulation.";
  } finally { busy(false); }
});
