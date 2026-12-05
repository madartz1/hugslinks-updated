import {promotionEnd} from "./winter-hug-design.mjs";
const params=new URLSearchParams(location.search);
const labels={occasion:"Shop by Occasion",emotion:"Shop by Emotion",character:"Shop by Character",animated:"Exclusive Animated HUGs"};
const by=Object.hasOwn(labels,params.get("by"))?params.get("by"):"occasion";
const group=params.get("group")||"";
const get=id=>document.getElementById(id);
function element(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el}
function price(card){if(card.price==="winter")return Date.now()<promotionEnd?"Free":"Promotion ended";if(card.price==="signature")return Date.now()<Date.parse("2026-12-26T05:00:00Z")?"$3.33":"$4.44";return card.price}
function tile(card){
  const item=element("article","","tile"),art=element("a","","art"),img=element("img");
  art.href=card.href;img.src=card.cover;img.loading="lazy";img.alt=card.title;art.append(img);
  const link=element("a","Preview card","preview");link.href=card.href;link.setAttribute("aria-label","Preview "+card.title);
  item.append(art,element("small",card.animated?"Animated HUG":card.occasion),element("h3",card.title),element("p",price(card),"price"),link);return item;
}
try{
 const response=await fetch("./shop-catalog.json");if(!response.ok)throw Error();
 const catalog=await response.json(),field=by==="character"?"characters":by;
 const available=catalog.filter(c=>by==="animated"?c.animated:by==="character"?c.characters.length:true);
 get("browse-title").textContent=labels[by];
 document.querySelector('nav a[href^="?by='+by+'"]').setAttribute("aria-current","page");
 if(by!=="animated"){
   const groups=[...new Set(available.flatMap(c=>c[field]))].sort();
   for(const name of ["",...groups]){
     const link=element("a",name||"All");link.href="?"+new URLSearchParams({by,...(name?{group:name}:{})})+"#browse";
     if(name===group)link.setAttribute("aria-current","true");get("filters").append(link);
   }
 }
 const shown=available.filter(c=>!group||by==="animated"||[c[field]].flat().includes(group));
 get("count").textContent=shown.length+" "+(shown.length===1?"card":"cards");get("cards").append(...shown.map(tile));
}catch{get("count").textContent="The shop could not load. ";const link=element("a","Open the card collection");link.href="/app/#collection";get("count").append(link)}
