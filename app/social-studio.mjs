const studio=document.getElementById("social-studio");
const form=studio.querySelector("form");
const {card,caption,day,time,carousel}=form.elements;
const status=studio.querySelector("[role=status]");
const cover=studio.querySelector("img");
const draftKey="hugs-social-draft-v1";
let cards;
function media(entry){
 if(entry.key==="birthday-0" && carousel.checked) return [1,2,3].map(n=>new URL("/app/social/birthday-"+n+".jpg",location.origin).href);
 return [new URL(entry.cover,location.origin).href];
}
function entry(){return cards.find(c=>c.key===card.value)}
function preview(){
 const c=entry();
 carousel.disabled=c.key!=="birthday-0";
 cover.src=media(c)[0];cover.alt=c.title;
 const link=studio.querySelector(".card-link");link.href=c.href;link.textContent="Preview "+c.title;
}
studio.addEventListener("toggle",async()=>{
 if(!studio.open||cards)return;
 try{
 const response=await fetch("/app/shop-catalog.json");if(!response.ok)throw Error();
 cards=await response.json();
 for(const c of cards)card.add(new Option(c.title,c.key));
 let draft;try{draft=JSON.parse(localStorage.getItem(draftKey))}catch{}
 card.value=cards.some(c=>c.key===draft?.card)?draft.card:"birthday-0";
 caption.value=draft?.caption??"Give a HUG. Get a HUG. Celebrate someone who makes getting older look suspiciously good.\n\nHUGSLinks — A Little Moment of Connection";
 carousel.checked=draft?.carousel??true;day.value=draft?.day||"";time.value=draft?.time||"";
 preview();
 }catch{cards=null;status.textContent="Could not load the catalog. Close and reopen to retry."}
});
card.onchange=()=>{caption.value=entry().title+"\n\nGive a HUG. Get a HUG.\nHUGSLinks — A Little Moment of Connection";preview()};
carousel.onchange=preview;
studio.querySelector(".save").onclick=()=>{
 if(!cards)return;
 try{localStorage.setItem(draftKey,JSON.stringify({card:card.value,caption:caption.value,day:day.value,time:time.value,carousel:carousel.checked}));status.textContent="Draft saved in this browser."}catch{status.textContent="Browser storage is unavailable."}
};
form.onsubmit=e=>{
 e.preventDefault();if(!cards)return;
 const c=entry(),images=media(c),previewUrl=new URL(c.href,location.origin);
 const columns=["Text","Date","Time","Draft","Instagram","Instagram Post Type"];
 const row=[caption.value.trim()+"\n\n"+previewUrl.href,day.value,time.value+":00","TRUE","TRUE","POST"];
 images.forEach((url,i)=>{columns.push("Picture Url "+(i+1),"Alt text picture "+(i+1));row.push(url,images.length===1?c.title:[c.title+" — front cover","Inside the birthday HUG","HUGSLinks house and heart emblem"][i])});
 const csv=[columns,row].map(values=>values.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
 const link=document.createElement("a");link.href=url;link.download="hugs-"+c.key+"-metricool-draft.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 status.textContent="Draft CSV downloaded. Import it in the HUGSLinks brand’s Metricool calendar and review before scheduling.";
};
