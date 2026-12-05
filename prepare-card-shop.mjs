import { writeFileSync } from "node:fs";
import { collections } from "./netlify/function-libs/ready-made-card-catalog.mjs";

const titles = {birthday:"Birthdays", christmas:"Christmas",thanksgiving:"Thanksgiving","thanksgiving-truth":"Family & healing","gen-z-holiday-hugs":"Holiday love","all-infinity":"Reconnecting","anytime-hugs":"Just because","thinking-of-you":"Thinking of you","winter-hug":"Winter",motion:"Special occasions",memorial:"Remembrance"};
const holidayHost = process.env.CONTEXT === "deploy-preview" ? "https://deploy-preview-26--hugslinks-card-app.netlify.app" : "https://hugslinks-card-app.netlify.app";
const bearPair = new Set(["birthday","thanksgiving-truth","gen-z-holiday-hugs"]);
function characters(id,i) {
  if (id==="christmas" && i===0) return ["HUGSLinks Penguins"];
  if (id==="all-infinity" && i===0) return ["HUGSLinks Turkey"];
  if (id==="winter-hug" || id==="motion" && i===1 || id==="thinking-of-you") return ["HUGS Bear"];
  if (id==="motion" && i===0 || bearPair.has(id) && i===0) return ["Moma & Poppa Bear"];
  return [];
}
function emotion(card) {
  const copy=[card.title,card.categories,card.group,card.wish].join(" ").toLowerCase();
  if (/sorry|apolog|trust|forgiv|boundar|healing|accountab/.test(copy)) return "Healing";
  if (/remember|grie[fv]|miss |peace|rest|comfort|gentle/.test(copy)) return "Comfort";
  if (/grateful|gratitude|thankful|thank you|appreciat/.test(copy)) return "Gratitude";
  if (/love|sweetheart|anniversary|favorite/.test(copy)) return "Love";
  if (/laugh|funny|humor|joy|birthday|drama|cake/.test(copy)) return "Joy";
  return "Connection";
}
const catalog=collections.flatMap(({id,cards})=>cards.map((card,i)=>{
  let href="/app/"+(id==="birthday"?"birthday-hugs":id)+".html?card="+i;
  if (["christmas","thanksgiving"].includes(id)) href=holidayHost+"/"+id+".html?card="+i;
  if (id==="winter-hug") href="/app/winter-hug.html";
  if (id==="motion") href=["/anniversary-motion.html","/nyc-ride-hugs-card.html"][i];
  if (id==="memorial") href="/free-911-hugs-card.html";
  const price=id==="winter-hug"?"winter":id==="birthday" && i===18?"signature":id==="motion"?["$3.99","$6.99"][i]:id==="memorial"?"Free":"$2.22";
  return {key:id+"-"+i,title:card.title,cover:card.cover,occasion:titles[id],emotion:emotion(card),characters:characters(id,i),animated:Boolean(card.video)||id==="christmas"&&i===0,price,href};
}));
catalog.push({key:"heres-a-hug",title:"Here’s a Hug",cover:"https://hugscard.netlify.app/assets/front.png",occasion:"Just because",emotion:"Connection",characters:[],animated:true,price:"See preview",href:"/motion-hug.html?card=heres-a-hug-original"});
writeFileSync("app/shop-catalog.json",JSON.stringify(catalog));
