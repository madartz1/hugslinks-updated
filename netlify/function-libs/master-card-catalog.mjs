import { collections, getDesign } from './ready-made-card-catalog.mjs';
import { ANIMATION_POLICY, animationUpgradeFor, categoryAnimationPlan } from '../../app/card-animation-policy.mjs';
import { TAXONOMY_VERSION,SHOP_BY,COLLECTION_GROUPS,COLLECTIONS,FACETS,FORMATS,CREATE_YOUR_OWN,buildRecords,collectionCounts,gapReport } from '../../app/card-taxonomy.mjs';

const publicCard = ({id,title,cover,description,previewUrl,price,primary,secondary,subcategories,emotions,recipients,characters,formats,animated}) =>
 ({id,title,cover,description,previewUrl,price,primary,secondary,subcategories,emotions,recipients,characters,formats,animated});
const sameSite = path => typeof path==='string' && /^\/(?![\/\\])/.test(path);
const knownCovers = new Set(['hugslinks-card-app.netlify.app','hugscard.netlify.app','cdn.pika.art','hugslinks.com']);
function safeCover(path){
 if(sameSite(path))return true;
 try{const u=new URL(path);return u.protocol==='https:'&&knownCovers.has(u.hostname)&&!u.username&&!u.password}catch{return false}
}
export function catalogPayload(now=Date.now()) {
 const {records}=buildRecords(collections,now);
 const ready=records.filter(r=>r.kind==='ready'&&r.available&&sameSite(r.previewUrl)&&safeCover(r.cover));
 const counts=new Map(collectionCounts(ready).map(c=>[c.slug,c]));
 const facet=(items,field)=>items.filter(x=>ready.some(card=>card[field].includes(x.slug))).map(({slug,title})=>({slug,title}));
 return {ok:true,version:TAXONOMY_VERSION,shopBy:SHOP_BY,groups:COLLECTION_GROUPS,
  collections:COLLECTIONS.map(c=>{
   const n=counts.get(c.slug);return {slug:c.slug,title:c.title,group:c.group,occasion:!!c.occasion,featured:!!c.featured&&n.total>0,count:n.total,comingSoon:n.total===0,subcategories:n.subcategories.filter(s=>s.count>0),plannedSubcategories:n.subcategories.filter(s=>!s.count)};
  }),
  facets:{emotion:facet(FACETS.emotion,'emotions'),recipient:facet(FACETS.recipient,'recipients'),character:facet(FACETS.character,'characters'),format:facet(FORMATS.filter(f=>f.offered),'formats')},
  animationPolicy:ANIMATION_POLICY,
  categoryAnimations:categoryAnimationPlan(COLLECTIONS,ready),
  cards:ready.map(card=>({...publicCard(card),animationUpgrade:animationUpgradeFor(card)})),createYourOwn:CREATE_YOUR_OWN
 };
}
export function ownerCatalogReport(now=Date.now()){
 const {records,unmapped}=buildRecords(collections,now);
 return {report:gapReport(records,unmapped),records:records.map(r=>{
   const [collection,index]=r.id.split(':');
   return {...publicCard(r),kind:r.kind,noPaymentEmail:/^\d+$/.test(index)&&!!getDesign(collection,Number(index))};
  })};
}
