import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { collections, getDesign } from "../function-libs/ready-made-card-catalog.mjs";
import { adminAuthorized } from "../function-libs/_motion-hugs.mjs";
import { dependencies, readSession } from "./_shared/hugs-card-links.mjs";
import recordMail from "../function-libs/music-record-invitation.cjs";

const origin = "https://hugslinks.com";
const cardAppOrigin = "https://hugslinks-card-app.netlify.app";
const grantTime = 30 * 60 * 1000;
function allowedOrigin(value) {
  return value === origin || value === cardAppOrigin;
}
function testGrant(email, senderEmail, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ email, senderEmail, exp: now + grantTime })).toString("base64url");
  const signature = createHmac("sha256", secret).update("owner-card-test:" + payload).digest("base64url");
  return payload + "." + signature;
}
function readTestGrant(token, secret, now = Date.now()) {
  if (!secret || token.length > 1024 || !/^[\w-]+\.[\w-]+$/.test(token)) return null;
  const [body, signature] = token.split(".");
  const proof = createHmac("sha256", secret).update("owner-card-test:" + body).digest();
  const supplied = Buffer.from(signature, "base64url");
  if (supplied.length !== proof.length || !timingSafeEqual(supplied, proof)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return typeof data.email === "string" && emailPattern.test(data.email) &&
      Number.isFinite(data.exp) && data.exp > now && data.exp <= now + grantTime ? data : null;
  } catch {
    return null;
  }
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const colors = ["navy", "mist", "electric"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const reply = (status, body) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }
});
const clean = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const escape = value => value.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

function messageFor(card, link) {
  if(card.collection==="pass-the-mic") return recordMail.recordInvitation({link,title:getDesign(card.collection,card.card).title,note:card.message.slice(0,240),test:true});
  const design = getDesign(card.collection || "birthday", card.card);
  const title = escape(design.title);
  const artwork = escape(new URL(design.cover, origin).href);
  const sender = escape(card.sender.trim());
  const introduction = sender && !/^hugslinks(?: cards)?$/i.test(sender) ? "<p>From " + sender + "</p>" : "";
  return {
    subject: "HUGSLinks card delivery test · " + design.title,
    html: '<div style="max-width:520px;margin:auto;background:#0b1c42;color:#eff8ff;text-align:center;padding:24px;font-family:Arial,sans-serif">' +
      '<p>HUGSLinks Cards</p><h1>You received a HUG</h1>' + introduction +
      '<a href="' + link + '"><img alt="' + title + '" src="' + artwork + '" width="320" style="width:100%;max-width:320px;height:auto"></a>' +
      '<p><a href="' + link + '" style="display:inline-block;background:#8cd9ff;color:#102347;padding:14px 24px;border-radius:22px;text-decoration:none">Open Your HUG</a></p></div>'
  };
}

export function makeBirthdayAdminHandler({ getStore, authorize, mail, secret = () => process.env.HUGS_ADMIN_TOKEN, musicReady = async () => {
  const result=await fetch("https://hugslinks-card-app.netlify.app/.netlify/functions/music-cards?action=availability",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
  return result.ok && (await result.json()).admin===true;
} }) {
  return async request => {
    const url = new URL(request.url);
    const token = url.searchParams.get("hug");
    const authSecret=process.env.HUGS_CARDS_AUTH_SECRET||process.env.HL_STUDIO_AUTH_SECRET;
    const identity=authSecret?readSession((request.headers.get("authorization")||"").replace(/^Bearer /,""),authSecret):null;
    if(request.method==="GET" && url.searchParams.has("library")){
      if(!identity)return reply(401,{error:"Sign in to view your HUGs."});
      const store=getStore({name:"birthday-admin-sends",consistency:"strong"});
      const prefix="library/"+createHmac("sha256",authSecret).update(identity).digest("hex")+"/";
      const {blobs}=await store.list({prefix});
      const cards=[];
      for(const item of blobs.slice(0,100)){
        const entry=await store.get(item.key,{type:"json"});
        if(entry?.token)cards.push(entry);
      }
      return reply(200,{cards});
    }
    if (request.method === "GET" && token !== null) {
      if (!uuid.test(token)) return reply(404, { error: "This HUG could not be found." });
      const store = getStore({ name: "birthday-admin-sends", consistency: "strong" });
      const card = await store.get("card/" + token, { type: "json" });

      if(!identity)return reply(401,{error:"Sign in to HUGS Cards to open your invitation."});
      let recipient=await store.get("recipient/"+token,{type:"json"});
      if(!recipient?.email){
        // Recover legacy ownership only from an original send record, never from a claimant's assertion.
        const {blobs}=await store.list({prefix:"send/"});
        for(const item of blobs.slice(0,500)){
          if(item.key.split("/").length!==2)continue;
          const original=await store.get(item.key,{type:"json"});
          if(original?.token===token && original.sent && emailPattern.test(original.email||"")){
            recipient={email:original.email.toLowerCase(),collection:original.payload?.collection||"birthday"};
            await store.setJSON("recipient/"+token,recipient,{onlyIfNew:true});
            break;
          }
        }
      }
      if(!recipient?.email)return reply(409,{error:"This older invitation needs recipient verification. Ask the sender to contact HUGSLinks support."});
      let sender = await store.get("sender/"+token,{type:"json"});
      if(!sender?.email && recipient.email!==identity){
        // Recover only an authenticated original send's recorded sender, never a claimed address.
        const {blobs}=await store.list({prefix:"send/"});
        for(const item of blobs.slice(0,500)){
          if(item.key.split("/").length!==2)continue;
          const original=await store.get(item.key,{type:"json"});
          if(original?.token===token && original.sent && emailPattern.test(original.senderEmail||"")){
            sender={email:original.senderEmail.toLowerCase()};
            await store.setJSON("sender/"+token,sender,{onlyIfNew:true});
            break;
          }
        }
      }
      if(recipient.email!==identity && sender?.email!==identity)return reply(404,{error:"This HUG is unavailable for your account. Sign in with the sender or recipient email used for this card."});
      const design = card && getDesign(card.collection || "birthday", card.card);
      if(!design)return reply(404,{error:"This HUG could not be found."});
      const prefix="library/"+createHmac("sha256",authSecret).update(identity).digest("hex")+"/";
      await store.setJSON(prefix+token,{token,collection:card.collection||"birthday",title:design.title,received:recipient.email===identity,direction:recipient.email===identity?"received":"sent",createdAt:new Date().toISOString()});
      return reply(200,{card,design,received:recipient.email===identity});
    }
    const requestOrigin = request.headers.get("origin");
    const crossOrigin = requestOrigin === cardAppOrigin;
    const respond = (status, body) => {
      const response = reply(status, body);
      if (crossOrigin) {
        response.headers.set("Access-Control-Allow-Origin", cardAppOrigin);
        response.headers.set("Vary", "Origin");
      }
      return response;
    };
    if (request.method === "OPTIONS" && crossOrigin) {
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": cardAppOrigin, "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Content-Type, Authorization", "Vary": "Origin"
      } });
    }
    const requestingGrant = url.searchParams.has("grant");
    const requestingCatalog = url.searchParams.has("catalog");
    const admin = requestOrigin === origin && authorize(request);
    const authorization = request.headers.get("authorization") || "";
    const grant = !requestingGrant && !requestingCatalog && authorization.startsWith("Bearer ") ?
      readTestGrant(authorization.slice(7), secret()) : null;
    if (!admin && !grant) return respond(401, { error: "Start a new delivery test from Owner Workspace." });
    if (request.method !== "POST") return respond(405, { error: "Method not allowed." });
    if (url.origin !== origin || !allowedOrigin(requestOrigin)) {
      return respond(403, { error: "Send from a HUGSLinks card page." });
    }
    if (requestingCatalog) return respond(200, { ok: true, collections: collections.map(({id,title,cards}) => ({
      id, title, cards: cards.flatMap((card,index) => card?.title && card.cover && !(id==='pass-the-mic' && card.retired) ?
        [{ index, title: card.title, animated: Boolean(card.video) }] : [])
    })) });
    try {
      if (Number(request.headers.get("content-length")) > 8000) return respond(413, { error: "Request too large." });
      const raw = await request.text();
      if (raw.length > 8000) return respond(413, { error: "Request too large." });
      let body;
      try { body = JSON.parse(raw); } catch { return respond(400, { error: "Invalid request." }); }
      const email = clean(body?.email, 255).toLowerCase();
      if (email.length > 254 || !emailPattern.test(email) || /[\r\n]/.test(email)) {
        return respond(400, { error: "Enter a valid recipient email." });
      }
      if (requestingGrant) {
        const senderEmail = clean(body.senderEmail, 255).toLowerCase() || email;
        if (senderEmail.length > 254 || !emailPattern.test(senderEmail) || /[\r\n]/.test(senderEmail)) {
          return respond(400, { error: "Enter a valid sender test email." });
        }
        return respond(200, { ok: true, token: testGrant(email, senderEmail, secret()) });
      }
      if (grant && grant.email !== email) return respond(403, { error: "Use the test inbox selected in Owner Workspace." });
      const { id, card, color, collection = "birthday" } = body;
      if (typeof id !== "string" || !uuid.test(id) || !Number.isInteger(card) || !getDesign(collection, card) || !colors.includes(color)) {
        return respond(400, { error: "Select a card and envelope." });
      }
      if(collection==="pass-the-mic" && getDesign(collection,card).retired) return respond(404,{error:"This record is temporarily unavailable for new sends."});
      if(collection==="pass-the-mic" && !(await musicReady())) return respond(503,{error:"Full music-card playback is not ready. No email was sent."});
      const payload = { card, color, collection, recipient: clean(body.recipient, 80), sender: clean(body.sender, 80), message: clean(body.message, 600) };
      const store = getStore({ name: "birthday-admin-sends", consistency: "strong" });
      const key = "send/" + id;
      const senderEmail = grant?.senderEmail || email;
      await store.setJSON(key, { email, payload, token: randomUUID(), senderEmail }, { onlyIfNew: true });
      const saved = await store.get(key, { type: "json" });
      // Older test rows without a separate sender were bound only to their recipient inbox.
      const recordedSender = saved.senderEmail || saved.email;
      if (saved.email !== email || recordedSender !== senderEmail || JSON.stringify({ collection: "birthday", ...saved.payload }) !== JSON.stringify({ collection, ...payload })) {
        return respond(409, { error: "This send has different card details. Edit the form before retrying." });
      }
      const dedicatedViewers = ["anytime-hugs", "all-infinity", "thinking-of-you", "new-year-2027", "pass-the-mic"];
      const page = dedicatedViewers.includes(collection) ? collection : "birthday-hugs";
      const link = origin + "/app/" + page + ".html#complimentary=" + saved.token;
      await store.setJSON("recipient/"+saved.token,{email:saved.email,collection:saved.payload.collection||"birthday"},{onlyIfNew:true});
      if (!saved.sent) {
        await store.setJSON("card/" + saved.token, saved.payload, { onlyIfNew: true });
        const providerId = await mail(email, messageFor(saved.payload, link), "birthday-admin/" + id);
        await store.setJSON(key, { ...saved, sent: true, ...(typeof providerId === "string" && providerId ? {providerId} : {}) });
      }
      {
        await store.setJSON("sender/"+saved.token,{email:recordedSender},{onlyIfNew:true});
        if(authSecret){
          const roles = recordedSender === saved.email ? [[saved.email,"received"]] : [[recordedSender,"sent"],[saved.email,"received"]];
          for(const [address,direction] of roles){
            const prefix="library/"+createHmac("sha256",authSecret).update(address).digest("hex")+"/";
            await store.setJSON(prefix+saved.token,{token:saved.token,collection,title:getDesign(collection,card).title,received:direction==="received",direction,createdAt:new Date().toISOString()},{onlyIfNew:true});
          }
        }
      }
      const confirmationKey = key + "/confirmation";
      if (!(await store.get(confirmationKey, { type: "json" }))) {
        const title = escape(getDesign(collection, card).title);
        try {
          const providerId = await mail(recordedSender, {
            subject: "HUGSLinks sender confirmation · " + getDesign(collection, card).title,
            html: "<p>Your no-payment test for <strong>" + title +
              "</strong> was sent.</p><p>" + (collection==="pass-the-mic"?'The HUGS Music package invitation was accepted for sending. <a href="https://hugslinks.com/app/?music=1#saved">View My Cards · Music</a>':'<a href="'+link+'">Open the delivered HUG</a>') + "</p>"
          }, "birthday-admin/" + id + "/confirmation");
          await store.setJSON(confirmationKey, { sent: true, ...(typeof providerId === "string" && providerId ? {providerId} : {}) }, { onlyIfNew: true });
        } catch {
          return respond(502, { error: "Recipient email was accepted; sender confirmation was not confirmed. Retry this same test without changing the form.", delivery: { recipient: "accepted", sender: "unconfirmed" } });
        }
      }
      return respond(200, { ok: true, link, delivery: { recipient: "accepted", sender: "accepted" } });
    } catch (error) {
      console.error("admin-send-birthday-hug", error.code || error.message);
      return respond(502, { error: "The email service could not confirm the send. Retry from this form." });
    }
  };
}

export default makeBirthdayAdminHandler({
  getStore,
  authorize: adminAuthorized,
  mail: (...args) => {
    const from = (process.env.HUGS_CARDS_EMAIL_FROM || "").trim();
    if (!from) throw new Error("The HUGSLinks Cards sender is not configured.");
    const delivery = dependencies({ ...process.env, HUGS_CARDS_EMAIL_FROM: from });
    if (!delivery.configured) throw new Error("Card delivery is not configured.");
    return delivery.send(...args);
  }
});

