import {winterDesign} from "./winter-hug-design.mjs";

const get = id => document.getElementById("recipient-" + id);
const status = get("status");
const open = get("open");
const card = get("card");
const video = get("video");
let page = 0;
const unavailable = "This private test link is unavailable or has expired. Reopen the original link from the Gift Stack test checkout.";
const params = new URLSearchParams(location.hash.slice(1));
const capability = params.size === 1 ? params.get("gift") : null;

function show(index) {
  page = Math.min(2,Math.max(0,index));
  get("cover").hidden = page !== 0;
  get("inside").hidden = page !== 1;
  get("back").hidden = page !== 2;
  get("prev").disabled = page === 0;
  get("next").textContent = page === 2 ? "Replay sample HUG" : "Turn the page";
  get("page-count").textContent = (page+1) + " / 3";
  if (page === 1) {
    video.currentTime = 0;
    void video.play().catch(() => {});
  } else video.pause();
}

async function init() {
  try {
    // Remove the bearer capability before loading any card assets. Never persist it.
    if (location.hash) history.replaceState(null,"",location.pathname);
    if (!/^[A-Za-z0-9_-]{80,300}$/.test(capability ?? "")) throw new Error("Invalid link");
    const response = await fetch("/.netlify/functions/gift-stack-recipient-preview",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({capability}),
      credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",
      signal:AbortSignal.timeout(12000),
    });
    const sample = await response.json();
    if (!response.ok || sample.mode !== "sandbox-recipient-preview" || sample.cardId !== "winter-hug" ||
        sample.title !== winterDesign.title || sample.privatePreview !== true || sample.deliverySent !== false ||
        typeof sample.expiresAt !== "string" || !(Date.parse(sample.expiresAt) > Date.now())) throw new Error("Invalid preview");
    status.textContent = "Verified sandbox card. Open it to view the existing Winter HUG greeting.";
    open.hidden = false;
    open.addEventListener("click",() => {
      get("cover").src = winterDesign.cover;
      video.src = winterDesign.video;
      video.poster = winterDesign.inside;
      get("back").src = "/assets/hugs-card-back-navy-watermark.png";
      get("wish").textContent = winterDesign.wish;
      open.hidden = true;
      card.hidden = false;
      show(0);
      get("next").focus();
    },{once:true});
    get("prev").addEventListener("click",() => show(page-1));
    get("next").addEventListener("click",() => show(page === 2 ? 0 : page+1));
  } catch {
    status.textContent = unavailable;
  }
}

void init();
