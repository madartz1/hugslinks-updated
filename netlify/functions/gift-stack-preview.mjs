import {randomUUID} from "node:crypto";
import {shipmentFixture} from "./_gift-stack/tracking.mjs";
const packages=new Set(["little-hug","wear-a-hug","carry-a-hug","warm-hug","comfort-hug","ultimate-hug","tumbler-hug"]);
const cards=new Set(["winter-hug","thinking-of-you","encouragement"]);
const sizes=new Set(["S","M","L","XL","2XL"]);
const phones=new Set(["iphone-15","iphone-16","iphone-16-pro"]);
const animated=new Set(["warm-hug","comfort-hug","ultimate-hug"]);
const apparel=new Set(["wear-a-hug","warm-hug","ultimate-hug"]);
const cases=new Set(["carry-a-hug","ultimate-hug"]);
const fields=new Set(["packageId","cardId","size","phoneModel","scenario"]);
const maxBytes=512;
const steps=[
  ["card_selection","Card and gift selected"],
  ["payment","Test payment approved"],
  ["card_delivery","Digital card delivery simulated"],
  ["fulfillment","Supplier handoff simulated"],
  ["tracking","Tracking update simulated"]
];
function json(data,status=200,headers={}) {
  return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});
}
const error=(message,status,headers)=>json({ok:false,error:message},status,headers);
async function smallJson(req) {
  if (!req.body) return null;
  const reader=req.body.getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let length=0,text="";
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      length+=value.byteLength;
      if (length>maxBytes) throw new Error("Body too large");
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
export default async (req,context) => {
  if (context?.deploy?.context!=="deploy-preview") return error("Gift order simulation is only available on a deploy preview.",404);
  if (req.method!=="POST") return error("Use POST.",405,{Allow:"POST"});
  if ((req.headers.get("content-type")??"").split(";")[0].trim().toLowerCase()!=="application/json") return error("Send a JSON preview selection.",415);
  let input;
  try { input=await smallJson(req); } catch { return error("Invalid preview selection.",400); }
  if (!input || Object.getPrototypeOf(input)!==Object.prototype || Object.keys(input).some(k=>!fields.has(k))) return error("Only built-in demo selections are accepted.",400);
  const {packageId,cardId,size,phoneModel,scenario="success"}=input;
  if (!packages.has(packageId) || !cards.has(cardId) || !["success","payment-declined","supplier-unavailable"].includes(scenario)) return error("Choose a listed demo gift and card.",400);
  if (animated.has(packageId) && cardId!=="winter-hug") return error("Choose a listed animated card for this package.",400);
  if (apparel.has(packageId) ? !sizes.has(size) : size!==undefined) return error("Choose a listed apparel size for this package.",400);
  if (cases.has(packageId) ? !phones.has(phoneModel) : phoneModel!==undefined) return error("Choose a listed phone model for this package.",400);
  const failed=scenario==="payment-declined" ? 1 : scenario==="supplier-unavailable" ? 3 : -1;
  const id="DEMO-"+randomUUID();
  let trackingRehearsal;
  if (failed<0 && context?.site?.id==="87e6d732-ba69-413e-a912-35550c6e5106" &&
      new URL(req.url).origin==="https://deploy-preview-80--hugslinks-web-build.netlify.app") {
    const sample=shipmentFixture("normal");
    trackingRehearsal={sampleOnly:true,status:sample.status,
      events:sample.events.filter(event=>event.outcome==="applied").map(event=>event.type)};
  }
  const order={
    id,packageId,cardId,status:failed===1?"payment_declined":failed===3?"fulfillment_exception":"simulated_shipped",
    ...(size?{size}:{}),...(phoneModel?{phoneModel}:{}),
    stages:steps.map(([key,label],i)=>({key,label:failed===i?(i===1?"Test payment declined":"Test supplier unavailable"):label,
      status:failed===i?"failed":failed>=0&&i>failed?"skipped":"simulated"})),
    tracking:{status:failed>=0?"not_started":"simulated",reference:failed>=0?null:id.replace("DEMO-","TRACK-DEMO-"),
      ...(trackingRehearsal?{rehearsal:trackingRehearsal}:{})}
  };
  return json({ok:true,mode:"simulation",testOnly:true,order,
    confirmations:{sender:failed===1?"not_sent":"simulated",recipient:failed===1?"not_sent":"simulated"}});
};
