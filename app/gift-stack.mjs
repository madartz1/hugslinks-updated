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
const sampleTracking = get("sample-tracking");
const sampleTrackingSteps = get("sample-tracking-steps");
let selectionRevision = 0;
const status = get("test-status");
const requested = new URLSearchParams(location.search);
const stripeReceiptStorage = "hugslinks-gift-sandbox-receipt-v1";
const stripeSelectionStorage = "hugslinks-gift-sandbox-selection-v1";
const officialMockups = new Set(["mug","tee"]);
const selectedPackage = () => packages.find(p => p.id === packageSelect.value);
const shippingButton = get("shipping-quote");
const shippingResult = get("shipping-result");
const shippingAvailability = get("shipping-availability");
const shippingCurrency = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
let shippingRequest;
const warmShippingOrigin = "https://deploy-preview-80--hugslinks-web-build.netlify.app";
const warmShippingState = get("warm-shipping-state");
const warmShippingCity = get("warm-shipping-city");
const warmShippingZip = get("warm-shipping-zip");
const warmShippingButton = get("warm-shipping-quote");
const warmShippingResult = get("warm-shipping-result");
const warmShippingStates = new Map("AL:Alabama|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming".split("|").map(state => state.split(":")));
let warmShippingRequest;
const taxButton = get("tax-sample");
const taxResult = get("tax-result");
const taxAvailability = get("tax-availability");
const sampleTaxPackages = new Set(["little-hug","wear-a-hug"]);
const sampleTaxLocation = "New York, NY 10018";
let taxRequest;
const hasSampleTax = () => sampleTaxPackages.has(packageSelect.value) && hasSupplierMatch();

function selectedOptions() {
  const pkg = selectedPackage();
  return { ...(pkg.size ? {size:get("size").value} : {}), ...(pkg.phone ? {phoneModel:get("phoneModel").value} : {}) };
}
function hasSupplierMatch() {
  const options=selectedOptions();
  return Boolean(printfulItems(packageSelect.value,options.size,options.phoneModel));
}
if (requested.get("stripe_preview") === "completed") status.textContent = "Returned from Stripe sandbox. Checking the signed payment result. No order will ship.";
if (requested.get("stripe_preview") === "canceled") status.textContent = "Stripe sandbox checkout canceled.";
const headings = {mug:"Coffee mug",tee:"T-shirt",case:"Phone case",hoodie:"Hoodie",pillow:"Pillow",tumbler:"Tumbler"};
function make(tag, text, attrs = {}) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
  return el;
}
function updateOptions() {
  selectionRevision += 1;
  hideRehearsalResults();
  const pkg = packages.find(p => p.id === packageSelect.value);
  get("apparel-size").hidden = !pkg.size;
  get("size").disabled = !pkg.size;
  get("size-label").textContent = `${pkg.size || "Apparel"} size`;
  get("phone-model").hidden = !pkg.phone;
  get("phoneModel").disabled = !pkg.phone;
  for (const option of card.options) option.disabled = Boolean(pkg.animated && option.value !== "winter-hug");
  if (pkg.animated) card.value = "winter-hug";
  const options=selectedOptions();
  const map = printfulItems(pkg.id,options.size,options.phoneModel);
  get("stripe-preview").disabled = !map;
  get("stripe-preview").title = map ? "" : "This bundle does not have verified supplier variants yet.";
  shippingRequest?.abort();
  shippingRequest = undefined;
  shippingButton.disabled = !map;
  shippingAvailability.hidden = Boolean(map);
  shippingAvailability.textContent = map ? "" : "Estimates are available for A Little HUG, Wear a HUG, and Warm HUG.";
  shippingResult.textContent = "";
  resetWarmShippingQuote();
  taxRequest?.abort();
  taxRequest = undefined;
  const taxSupported = hasSampleTax();
  taxButton.disabled = !taxSupported;
  taxAvailability.hidden = taxSupported;
  taxAvailability.textContent = taxSupported ? "" : "This tax sample is available for A Little HUG and Wear a HUG.";
  taxResult.textContent = "";

  const supplier = get("supplier-match");
  supplier.replaceChildren();
  if (map) {
    supplier.append(make("strong","Printful catalog match: "));
    for (const [index,item] of map.entries()) {
      if(index) supplier.append(document.createTextNode(" + "));
      const spec=printfulCatalog[item.key];
      supplier.append(make("a",spec.name+(item.key==="tee" ? " · White / "+get("size").value : ""),{href:spec.catalogUrl}));
    }
    supplier.append(document.createTextNode(". Catalog links show the blank products. The mug and white tee images are Printful mockups, not photos of printed samples. No listing is live."));
  } else {
    supplier.textContent="This package is a concept preview. Its supplier variants are not mapped yet.";
  }
  const direct = cardLinks[card.value];
  const link = get("chosen-card-link");
  link.href = direct;
  link.textContent = card.value === "winter-hug" ? "Preview the selected digital card" : "Browse the matching card collection";
}
for (const pkg of packages) packageSelect.append(make("option",pkg.title,{value:pkg.id}));
for (const [code,name] of warmShippingStates) warmShippingState.append(make("option",name,{value:code}));
warmShippingState.value = "NY";
const packageGroups = {
  "warm-hug":{list:"featured-gift-list",badge:"MOST COMPLETE TEST",action:"Try Warm HUG in preview"},
  "little-hug":{list:"supplier-gift-list",badge:"VERIFIED PRINTFUL MOCKUP",action:"Choose package"},
  "wear-a-hug":{list:"supplier-gift-list",badge:"VERIFIED PRINTFUL MOCKUP",action:"Choose package"},
};
for (const pkg of packages) {
  const tier = packageGroups[pkg.id] ?? {list:"concept-gift-list",badge:"CONCEPT ONLY",action:"Simulate package"};
  const art = make("div","",{class:"product-art"});
  for (const image of pkg.images) {
    const official=officialMockups.has(image);
    art.append(make("img","",{src:`/assets/gift-stack/${image}${official?"-printful":""}.webp`,alt:`${headings[image]} ${official?"Printful":"concept"} mockup`,loading:"lazy",decoding:"async"}));
  }
  const button = make("button",tier.action,{type:"button",class:"choose",
    "aria-label":tier.action==="Choose package" ? `Choose ${pkg.title}` :
      tier.list==="concept-gift-list" ? `Simulate package: ${pkg.title}` : tier.action});
  button.addEventListener("click",() => {
    packageSelect.value = pkg.id;
    updateOptions();
    result.hidden = true;
    status.textContent = "";
    get("test-order").scrollIntoView({block:"start"});
    get("builder-heading").focus({preventScroll:true});
  });
  const featured = tier.list==="featured-gift-list";
  const tile = make("article","",{class:featured ? "package package-featured" : "package"});
  const description = make("div","",{class:"package-description"});
  description.append(make("span",tier.badge,{class:"label package-badge"}),make("h4",pkg.title),make("p",pkg.desc));
  if (featured) {
    const proof = make("ul","",{class:"gift-proof"});
    proof.append(
      make("li","Stripe sandbox payment verified; the private Winter HUG card opened without sign-in."),
      make("li","Sender and recipient emails arrived in a separate, deliberately sent preview test."),
      make("li","Printful accepted the approved mug and tee in a separate unpaid draft, which was then archived."),
    );
    description.append(proof,make("p","Checkout did not send the test emails, create the Printful draft, or trigger printing or shipping.",{class:"hint"}));
  }
  description.append(button);
  tile.append(art,description);
  get(tier.list).append(tile);
}
if (packages.some(p => p.id === requested.get("package"))) packageSelect.value = requested.get("package");
if (Object.hasOwn(cardLinks,requested.get("card"))) card.value = requested.get("card");
if (["completed","canceled"].includes(requested.get("stripe_preview"))) {
  try {
    const saved=JSON.parse(sessionStorage.getItem(stripeSelectionStorage));
    if (saved && Object.hasOwn(cardLinks,saved.cardId) && printfulItems(saved.sku,saved.size,saved.phoneModel)) {
      packageSelect.value=saved.sku;
      card.value=saved.cardId;
      if (saved.size) get("size").value=saved.size;
    }
  } catch { /* Keep default selections if storage is unavailable. */ }
}
updateOptions();
for (const id of ["packageId","cardId","size","phoneModel","scenario"]) {
  get(id).addEventListener("change",() => {
    updateOptions();
    result.hidden = true;
    status.textContent = "";
  });
}
shippingButton.addEventListener("click",async () => {
  if (shippingRequest || !hasSupplierMatch()) return;
  const request = new AbortController();
  shippingRequest = request;
  shippingButton.disabled = true;
  shippingResult.textContent = "Checking Printful shipping to the sample ZIP code…";
  const query = new URLSearchParams({package:packageSelect.value});
  const {size} = selectedOptions();
  if (size) query.set("size",size);
  const timeout = setTimeout(() => request.abort(),12000);
  try {
    const response = await fetch(`/.netlify/functions/gift-stack-printful?${query}`,{signal:request.signal,cache:"no-store"});
    const {quote} = await response.json();
    if (shippingRequest !== request) return;
    if (!response.ok || quote?.status !== "estimated" || quote.currency !== "USD" ||
        !Number.isSafeInteger(quote.shippingCents) || quote.shippingCents < 0) {
      throw new Error("No valid quote");
    }
    const minimum = quote.minDeliveryDays;
    const maximum = quote.maxDeliveryDays;
    const days = Number.isInteger(minimum) && Number.isInteger(maximum) && minimum >= 0 && maximum >= minimum
      ? ` Printful estimates ${minimum === maximum ? minimum : minimum + "–" + maximum} days for delivery.`
      : "";
    shippingResult.textContent = `Estimated shipping to ${quote.destination === "New York, NY 10001" ? quote.destination : "the sample ZIP code"}: ${shippingCurrency.format(quote.shippingCents / 100)}.${days} Not a checkout total.`;
  } catch {
    if (shippingRequest === request) {
      shippingResult.textContent = "Printful couldn’t return an estimate right now. Try again in a moment.";
    }
  } finally {
    clearTimeout(timeout);
    if (shippingRequest === request) {
      shippingRequest = undefined;
      shippingButton.disabled = !hasSupplierMatch();
    }
  }
});

taxButton.addEventListener("click",async () => {
  if (taxRequest || !hasSampleTax()) return;
  const request = new AbortController();
  taxRequest = request;
  taxButton.disabled = true;
  taxResult.textContent = "Checking Stripe Tax sandbox…";
  const timeout = setTimeout(() => request.abort(),12000);
  try {
    const response = await fetch("/.netlify/functions/gift-stack-tax-sandbox",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({sku:packageSelect.value,region:"ny"}),
      signal:request.signal,cache:"no-store",
    });
    const sample = await response.json();
    if (taxRequest !== request) return;
    if (["tax_settings_pending","sandbox_registration_missing","tax_scope_unavailable"].includes(sample?.status)) {
      taxResult.textContent = "The Stripe Tax sandbox setup is pending. No sample tax amount is available yet.";
      return;
    }
    if (!response.ok || sample?.status !== "sandbox_calculated" || sample.mode !== "stripe_tax_sandbox" ||
        sample.sampleOnly !== true || sample.checkoutChanged !== false || sample.location !== sampleTaxLocation ||
        sample.currency !== "usd" || ![sample.merchandiseCents,sample.shippingCents,sample.taxCents,sample.totalCents]
          .every(amount => Number.isSafeInteger(amount) && amount >= 0) ||
        sample.totalCents !== sample.merchandiseCents + sample.shippingCents + sample.taxCents) {
      throw new Error("No verified sample tax result");
    }
    const money = cents => shippingCurrency.format(cents / 100);
    taxResult.textContent = `Sample sales tax in ${sampleTaxLocation}: ${money(sample.taxCents)}. Test merchandise ${money(sample.merchandiseCents)} + test shipping ${money(sample.shippingCents)} + tax = ${money(sample.totalCents)}. Not a checkout total.`;
  } catch {
    if (taxRequest === request) taxResult.textContent = "Stripe Tax couldn’t return a verified sample. No tax amount is shown. Try again in a moment.";
  } finally {
    clearTimeout(timeout);
    if (taxRequest === request) {
      taxRequest = undefined;
      taxButton.disabled = !hasSampleTax();
    }
  }
});

function canQuoteWarmShipping() {
  return location.origin === warmShippingOrigin && packageSelect.value === "warm-hug" && hasSupplierMatch();
}
function resetWarmShippingQuote() {
  warmShippingRequest?.abort();
  warmShippingRequest = undefined;
  const available = canQuoteWarmShipping();
  get("warm-shipping-preview").hidden = !available;
  get("warm-shipping-jump").hidden = !available;
  warmShippingButton.disabled = !available;
  warmShippingResult.textContent = "";
}
for (const field of [warmShippingCity,warmShippingState,warmShippingZip]) {
  field.addEventListener("input",resetWarmShippingQuote);
  field.addEventListener("change",resetWarmShippingQuote);
}
get("warm-shipping-form").addEventListener("submit",async event => {
  event.preventDefault();
  if (warmShippingRequest || !canQuoteWarmShipping()) return;
  const city = warmShippingCity.value.trim();
  const stateCode = warmShippingState.value;
  const postalCode = warmShippingZip.value.trim();
  if (!/^[A-Za-z][A-Za-z .'-]{1,63}$/.test(city) || !warmShippingStates.has(stateCode) || !/^\d{5}$/.test(postalCode)) {
    warmShippingResult.textContent = "Enter a sample city, state and five-digit ZIP. Do not use a street address.";
    return;
  }
  const request = new AbortController();
  warmShippingRequest = request;
  warmShippingButton.disabled = true;
  warmShippingResult.textContent = "Checking Printful shipping for Warm HUG…";
  const timeout = setTimeout(() => request.abort(),12000);
  try {
    const response = await fetch("/.netlify/functions/gift-stack-shipping-quote",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({size:selectedOptions().size,destination:{countryCode:"US",stateCode,postalCode,city}}),
      signal:request.signal,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",
    });
    const quote = await response.json();
    if (warmShippingRequest !== request) return;
    if (quote?.ok===false && quote.error==="rate_limited") {
      warmShippingResult.textContent = "Too many requests. Please wait a moment and try again.";
      return;
    }
    if (!response.ok || quote?.ok !== true || quote.mode !== "supplier_shipping_preview" ||
        quote.supplier !== "Printful" || quote.currency !== "USD" ||
        (quote.method !== undefined && quote.method !== "lowest_available") ||
        quote.estimateOnly !== true || quote.finalCheckoutShipping !== false || quote.supplierTaxIncluded !== false ||
        quote.orderCreated !== false || quote.liveCharge !== false ||
        !Number.isSafeInteger(quote.shippingCents) || quote.shippingCents < 0) throw new Error("No verified estimate");
    const min=quote.minDeliveryDays,max=quote.maxDeliveryDays;
    const hasDays=Number.isInteger(min) && Number.isInteger(max) && min>=0 && min<=max && max<=90;
    if (!hasDays && !(min===null && max===null)) throw new Error("Invalid delivery range");
    const days=hasDays ? ` Estimated delivery: ${min===max ? min : min+"–"+max} days.` : "";
    warmShippingResult.textContent = `Printful's lowest available shipping estimate to ${city}, ${stateCode} ${postalCode}: ${shippingCurrency.format(quote.shippingCents/100)}.${days} Supplier tax and retail fees are not included. Not a checkout charge.`;
  } catch {
    if (warmShippingRequest === request) warmShippingResult.textContent = "No Printful estimate was available. Check the sample city, state and ZIP and try again.";
  } finally {
    clearTimeout(timeout);
    if (warmShippingRequest === request) {
      warmShippingRequest = undefined;
      warmShippingButton.disabled = !canQuoteWarmShipping();
    }
  }
});
async function requestPreview(path, payload) {
  const response = await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(12_000)});
  let data;
  try { data = await response.json(); } catch { throw new Error("The test service did not respond. Try again in a moment."); }
  if (!response.ok || data.ok === false) throw new Error(typeof data.error === "string" ? data.error : "This test is temporarily unavailable.");
  return data;
}
function busy(active) {
  get("run-preview").disabled = active;
  get("stripe-preview").disabled = active || !hasSupplierMatch();
}
function renderSampleTracking(order) {
  // Rehearsal milestones, never live carrier data. Only reveal them for a
  // successful fixture response from the no-charge deploy-preview simulation.
  sampleTracking.hidden = true;
  sampleTracking.open = false;
  sampleTrackingSteps.replaceChildren();
  if (order?.status !== "simulated_shipped" || order.tracking?.status !== "simulated" ||
      !/^TRACK-DEMO-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(order.tracking.reference ?? "")) return;
  const rehearsal = order.tracking.rehearsal;
  if (rehearsal?.sampleOnly !== true || rehearsal.status !== "demo_delivered" ||
      !Array.isArray(rehearsal.events) || rehearsal.events.length !== 2 ||
      rehearsal.events[0] !== "shipment_sent" || rehearsal.events[1] !== "shipment_delivered") return;
  const labels = {
    shipment_sent:"Demo shipment sent",
    shipment_delivered:"Demo shipment delivered",
  };
  sampleTrackingSteps.replaceChildren(...rehearsal.events.map(event => make("li",labels[event])));
  sampleTracking.hidden = false;
}
form.addEventListener("submit",async event => {
  event.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  const requestRevision = selectionRevision;
  result.hidden = true;
  hideRehearsalResults();
  renderSampleTracking(null);
  status.textContent = "Running a simulation. No payment or order will be placed.";
  busy(true);
  try {
    const data = await requestPreview("/.netlify/functions/gift-stack-preview",input);
    if (requestRevision !== selectionRevision) return;
    if (data.mode !== "simulation" || data.testOnly !== true || !Array.isArray(data.order?.stages)) throw new Error("The service did not return a verified simulation result.");
    const order = data.order;
    get("test-summary").textContent = `Demo order ${order.id} · ${String(order.status).replaceAll("-"," ").replaceAll("_"," ")}`;
    const steps = order.stages.map(step => make("li",`${step.label}: ${String(step.status).replaceAll("-"," ").replaceAll("_"," ")}`));
    if (order.tracking?.reference) steps.push(make("li",`Demo tracking reference: ${order.tracking.reference}`));
    get("test-steps").replaceChildren(...steps);
    renderSampleTracking(order);
    status.textContent = "Simulation finished. No real charge or shipment.";
    result.hidden = false;
    get("result-heading").focus();
  } catch (error) {
    if (requestRevision === selectionRevision) status.textContent = error.message;
  } finally { busy(false); }
});
get("stripe-preview").addEventListener("click",async () => {
  if (!hasSupplierMatch()) return;
  result.hidden = true;
  hideRehearsalResults();
  status.textContent = "Checking for Stripe sandbox checkout. Use test details only.";
  busy(true);
  try {
    const selection={sku:packageSelect.value,...selectedOptions(),cardId:card.value};
    const data = await requestPreview("/.netlify/functions/gift-stack-stripe-checkout",{...selection,attemptId:crypto.randomUUID()});
    const url = new URL(data.url);
    if(data.mode !== "sandbox" || url.origin !== "https://checkout.stripe.com" || !/^[a-zA-Z0-9_-]{43}$/.test(data.receipt ?? "")) throw new Error("A verified Stripe sandbox checkout is not available.");
    sessionStorage.setItem(stripeReceiptStorage,data.receipt);
    sessionStorage.setItem(stripeSelectionStorage,JSON.stringify(selection));
    location.assign(url.href);
  } catch (error) {
    status.textContent = "Stripe sandbox checkout is unavailable right now. You can still run the no-charge simulation.";
  } finally { busy(false); }
});

function showRecipientTest(preview) {
  if (typeof preview?.fragment !== "string" || !/^[A-Za-z0-9_-]{80,300}$/.test(preview.fragment) ||
      typeof preview.expiresAt !== "string" || !(Date.parse(preview.expiresAt) > Date.now())) return;
  // Keep this capability in the fragment, never in a query, purchase reference, or receipt.
  const href = new URL("/app/gift-stack-recipient.html",location.origin);
  href.hash = new URLSearchParams({gift:preview.fragment}).toString();
  get("recipient-test-link").href = href.href;
  get("recipient-test-action").hidden = false;
}
function hideRecipientTest() {
  get("recipient-test-link").removeAttribute("href");
  get("recipient-test-action").hidden = true;
}
function hideRehearsalResults() {
  hideRecipientTest();
  get("automatic-handoff-proof").hidden = true;
  get("automatic-handoff-order").textContent = "";
  get("automatic-handoff-tracking").textContent = "";
}
function showAutomaticHandoff(proof) {
  const order = proof?.simulatedSupplierReference;
  const tracking = proof?.tracking;
  if (proof?.mode !== "sandbox_simulation" || proof.status !== "simulated_delivered" ||
      proof.paidSandboxVerified !== true || proof.supplierOrderCount !== 1 ||
      proof.supplierApiCalled !== false || proof.physicalShipment !== false ||
      proof.realTrackingCreated !== false || proof.emailSent !== false ||
      typeof order !== "string" || !/^SIM-GIFT-[A-F0-9]{16}$/.test(order) ||
      tracking?.status !== "demo_delivered" || tracking.reference !== "TRACK-DEMO-" + order.slice(-16) ||
      !Array.isArray(tracking.eventTypes) || tracking.eventTypes.length !== 2 ||
      tracking.eventTypes[0] !== "shipment_sent" || tracking.eventTypes[1] !== "shipment_delivered") return;
  get("automatic-handoff-order").textContent = order;
  get("automatic-handoff-tracking").textContent = tracking.reference;
  get("automatic-handoff-proof").hidden = false;
}
async function checkSandboxResult() {
  let receipt;
  try { receipt=sessionStorage.getItem(stripeReceiptStorage); } catch { /* no storage */ }
  if (!/^[a-zA-Z0-9_-]{43}$/.test(receipt ?? "")) {
    status.textContent = "The test receipt is not available in this tab. No shipment or card was sent.";
    return;
  }
  let stillChecking=true;
  const requestRevision=selectionRevision;
  for (const id of ["packageId","cardId","size","phoneModel","scenario","run-preview","stripe-preview"])
    get(id).addEventListener("click",()=>{stillChecking=false},{once:true});
  for (let i=0;i<6 && stillChecking;i++) {
    try {
      const data=await requestPreview("/.netlify/functions/gift-stack-stripe-checkout",{receipt});
      if (!stillChecking || requestRevision!==selectionRevision) return;
      if (data.mode==="sandbox" && data.state==="fulfillment_rehearsal_recorded" &&
          data.physicalShipment===false && data.paidSupplierOrder===false && data.emailSent===false &&
          /^DEMO-[A-F0-9]{12}$/.test(data.rehearsalReference ?? "")) {
        const captured = data.sandboxConfirmationCount === 2 && data.messagesSent === false ? " Two test confirmations captured. Neither was sent." : "";
        status.textContent = `Sandbox payment verified. Fulfillment rehearsal ${data.rehearsalReference} recorded. No real supplier order, shipment, or email was sent.${captured}`;
        showAutomaticHandoff(data.automaticHandoff);
        showRecipientTest(data.recipientPreview);
        return;
      }
      if (data.state!=="awaiting_verified_payment") break;
    } catch { if (i===5) break; }
    if (i<5) await new Promise(done=>setTimeout(done,1800));
  }
  if (stillChecking && requestRevision===selectionRevision) status.textContent = "The signed payment result is not verified yet. Reload this page to check again. No order will ship.";
}
if (requested.get("stripe_preview")==="completed") void checkSandboxResult();
