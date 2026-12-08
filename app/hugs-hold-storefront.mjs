const catalog = Object.freeze({"signature-bear":{"title":"Signature HUGS Bear","price":2499,"pair":"classic"},"personalized-bear":{"title":"Personalized HUGS Bear","price":2999,"pair":null},"comfort-hug":{"title":"Comfort HUG Package","price":3999,"pair":"animated"},"moma-poppa-love":{"title":"Moma & Poppa Love Package","price":4999,"pair":"romantic animated"},"ultimate-hug":{"title":"Ultimate HUG Package","price":5999,"pair":"animated"}});
const stages = Object.freeze({
  created: ["Test checkout created.", "fixture-payment", "Simulate payment"],
  payment_simulated: ["Test payment recorded. No money was charged.", "fixture-fulfillment", "Simulate fulfillment"],
  fulfillment_simulated: ["Test fulfillment recorded. Nothing was sent to a supplier.", "fixture-shipment", "Simulate shipment"],
  shipment_simulated: ["Test shipment recorded. No parcel was sent.", "fixture-delivery", "Simulate delivery"],
  delivery_simulated: ["Test delivery recorded. This isn't real carrier tracking.", null, null],
});
export function isHoldPreview({hostname,protocol}) {
  return protocol === "https:" && /^deploy-preview-[0-9]+--hugslinks-web-build\.netlify\.app$/i.test(hostname);
}
export function toPreviewSelection(sku,sample,addCard) {
  if (!Object.hasOwn(catalog, sku)) throw new Error("Choose a listed gift.");
  const result = {action:"create",sku};
  if (sku === "personalized-bear") {
    if (!["sample-name","sample-occasion"].includes(sample)) throw new Error("Choose a sample personalization.");
    result.personalization = {sample};
  } else {
    result.addCard = Boolean(addCard);
  }
  return result;
}
const endpoint = "/.netlify/functions/hugs-hold-preview";
function renderMoney(cents) { return new Intl.NumberFormat("en-US",{currency:"USD",style:"currency"}).format(cents/100); }
export function initHoldPreview(doc=globalThis.document,location=globalThis.location,fetchImpl=globalThis.fetch) {
  if (!doc || !location || !isHoldPreview(location)) return false;
  const el = id => doc.getElementById(id);
  const buttons = [...doc.querySelectorAll(".choose[data-sku]")];
  const selectPanel = el("selection"), orderPanel = el("hold-order"), preview = el("hold-preview");
  const create = el("start-preview"), advance = el("hold-advance"), refresh = el("hold-refresh");
  const status = el("hold-message"), sample = el("sample"), addCard = el("add-card");
  if (!selectPanel || !orderPanel || !preview || !create || !advance || !refresh || !status || !sample || !addCard) return false;
  let sku = "", token = "", activeOrder = null, busy = false;
  preview.hidden = false;
  buttons.forEach(button => {
    button.hidden = false;
    button.addEventListener("click",() => {
      if (busy || !Object.hasOwn(catalog,button.dataset.sku)) return;
      sku = button.dataset.sku;
      const p = catalog[sku];
      token = ""; activeOrder = null; orderPanel.hidden = true; status.textContent = "";
      el("selected-name").textContent = p.title;
      el("selected-price").textContent = renderMoney(p.price) + " planned item price";
      el("selected-card").textContent = p.pair ? "Included: " + p.pair + " digital card." : "This gift does not include a digital card.";
      el("sample-wrap").hidden = sku !== "personalized-bear";
      el("add-card-wrap").hidden = !p.pair;
      sample.value = "sample-name"; addCard.checked = Boolean(p.pair);
      selectPanel.hidden = false;
      el("preview-title").focus();
    });
  });
  async function call(payload,bearer="") {
    const headers = {"Accept":"application/json"};
    if (payload) headers["Content-Type"]="application/json";
    if (bearer) headers["Authorization"]="Bearer "+bearer;
    const response = await fetchImpl(endpoint,{
      method: payload ? "POST" : "GET", headers,
      ...(payload ? {body:JSON.stringify(payload)} : {}),
      credentials:"omit", redirect:"error", cache:"no-store",
    });
    if (!response.ok || !(response.headers.get("Content-Type")||"").includes("application/json")) throw new Error("Preview unavailable");
    const result = await response.json();
    if (!result.ok || result.order?.mode !== "fixture" || result.order?.sku !== sku || !Object.hasOwn(stages,result.order.status)) throw new Error("Invalid preview reply");
    return result;
  }
  function show(order,label) {
    activeOrder = order; orderPanel.hidden = false;
    const [summary,event,cta]=stages[order.status];
    const items=Array.isArray(order.items) ? order.items.filter(x=>typeof x.label==="string"&&Number.isSafeInteger(x.quantity)&&x.quantity>0).map(x=>x.quantity+" × "+x.label).join(" · ") : "";
    el("hold-stage").textContent = summary + (Number.isSafeInteger(order.subtotalCents) ? " Item subtotal: "+renderMoney(order.subtotalCents)+". Shipping and tax are not quoted in this preview." : "") + (items ? " Test items: "+items+"." : "");
    advance.hidden = !event; advance.textContent = cta || ""; status.textContent = label;
  }
  async function run(fn,requireToken=false) {
    if (busy || (requireToken&&!token) || !sku) return;
    busy = true; [create,advance,refresh,...buttons].forEach(b=>{b.disabled=true;});
    status.textContent = "Checking the test flow…";
    try { await fn(); }
    catch { status.textContent = "This test step isn’t available right now. No purchase was made. Try again shortly."; }
    finally { busy = false; [create,advance,refresh,...buttons].forEach(b=>{b.disabled=false;}); }
  }
  create.addEventListener("click",()=>run(async()=>{
    const data=await call(toPreviewSelection(sku,sample.value,addCard.checked));
    if (typeof data.trackingToken!=="string" || !data.trackingToken || data.trackingToken.length>2000) throw new Error("No preview tracking");
    token=data.trackingToken; show(data.order,"Test checkout ready.");
  }));
  advance.addEventListener("click",()=>run(async()=>{
    const step=activeOrder && stages[activeOrder.status][1]; if (!step) return;
    const data=await call({action:"advance",event:step},token); show(data.order,"Test stage updated.");
  },true));
  refresh.addEventListener("click",()=>run(async()=>{
    const data=await call(null,token); show(data.order,"Test tracking refreshed.");
  },true));
  return true;
}
if (typeof document !== "undefined") initHoldPreview();