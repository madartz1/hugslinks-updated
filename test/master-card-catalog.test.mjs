import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogPayload,ownerCatalogReport} from '../netlify/function-libs/master-card-catalog.mjs';
import publicCatalog from '../netlify/functions/card-catalog.mjs';
import {createOwnerTaxonomyHandler} from '../netlify/functions/admin-card-taxonomy.mjs';
import {getDesign} from '../netlify/function-libs/ready-made-card-catalog.mjs';
import {matchesQuery} from '../app/card-taxonomy.mjs';

const when=Date.parse('2026-12-12T00:16:00Z');
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('146 public ready cards have unique permanent IDs and a classified route; future plans cannot be purchased',()=>{
 const p=catalogPayload(when);
 assert.equal(p.cards.length,146);
 assert.equal(new Set(p.cards.map(c=>c.id)).size,146);
 assert.equal(p.collections.length,30);
 assert.equal(p.collections.flatMap(c=>[...c.subcategories,...c.plannedSubcategories]).length,293);
 for(const c of p.cards){
  assert.match(c.previewUrl,/^\/(?![\/\\])/);
  assert(!c.id.startsWith('draft:'));
  assert(c.cover&&c.title);
  assert(p.collections.some(x=>x.slug===c.primary));
 }
 assert(!p.cards.some(x=>x.id==='christmas:17'));
 assert(p.createYourOwn.some(x=>x.id==='christmas:17'));
 const planned=p.collections.filter(c=>c.comingSoon);assert(planned.length>0);
 assert(planned.every(c=>c.count===0&&!c.subcategories.length));
 assert(p.collections.some(c=>c.plannedSubcategories.length>0));
});
test('inventory comes from the existing delivery registry; the report excludes the paused motion story from its ready inventory',()=>{
 const q=ownerCatalogReport(when), ready=q.records.filter(c=>c.kind==='ready');
 assert.deepEqual(q.report.totals,{records:147,ready:146,create:1,animated:5,unmapped:0});
 assert.equal(q.report.draftBacklog.length,73);
 assert(q.report.draftBacklog.every(s=>s.purchasable===false&&s.artwork===null));
 assert(ready.every(c=>c.noPaymentEmail));
 assert(!catalogPayload(when).cards.some(c=>c.id==='motion-story:heres-a-hug-original'));
});
test('animated formats, holiday cutoff, and existing price exceptions stay unchanged',()=>{
 const p=catalogPayload(when), find=(id,q=p)=>q.cards.find(c=>c.id===id);
 for(const [id,label] of [['winter-hug:0','Free'],['birthday:18','$3.33'],['motion:0','$3.99'],['motion:1','$6.99'],['thinking-of-you:0','$2.22']])assert.equal(find(id)?.price,label);
 assert(find('christmas:0').animated);
 assert.equal(p.cards.filter(c=>c.animated).length,5);
 assert.equal(find('birthday:18',catalogPayload(Date.parse('2026-12-26T05:00:00Z'))).price,'$4.44');
 assert(!find('winter-hug:0',catalogPayload(Date.parse('2027-01-02T05:00:00Z'))));
});
test('search synonyms and shareable caregiver subcategory link match existing cards',()=>{
 const p=catalogPayload(when);
 const searchable=p.cards.filter(r=>matchesQuery(r,'caregiving'));
 assert(searchable.length>0);
 const caregiver=p.collections.find(c=>c.slug==='caregiver');
 assert(caregiver.subcategories.some(s=>s.slug==='caregiver-burnout'&&s.count>0));
 assert(p.cards.some(c=>[c.primary,...c.secondary].includes('caregiver')&&c.subcategories.includes('caregiver-burnout')));
});
test('public catalog is read-only, with no owner fields',async()=>{
 assert.equal((publicCatalog(new Request('https://example.test/api/card-catalog',{method:'POST'}))).status,405);
 const r=publicCatalog(new Request('https://example.test/api/card-catalog')),p=await r.json();
 assert.equal(r.status,200);
 for(const key of ['draftBacklog','report','unmapped','noPaymentEmail'])assert(!JSON.stringify(p).includes('"'+key+'"'));
});
test('owner report denies unverified or disabled access and never reads the report before auth',async()=>{
 let reads=0;const fn=createOwnerTaxonomyHandler({token:()=> 'owner-test-only',report:()=>{reads++;return {report:{ok:true}}}});
 const req=(token,method='GET')=>new Request('https://example.test/admin',{method,headers:token?{'Authorization':token}:{}});
 for(const token of [null,'Bearer bad','Basic owner-test-only','Bearer owner-test-onlx'])assert.equal(fn(req(token)).status,401);
 assert.equal(fn(req('Bearer owner-test-only','POST')).status,405);
 assert.equal(createOwnerTaxonomyHandler({token:()=>''})(req('Bearer owner-test-only')).status,401);
 assert.equal(reads,0);
 const result=fn(req('Bearer owner-test-only'));assert.equal(result.status,200);assert.equal(reads,1);assert.match(result.headers.get('Cache-Control'),/private, no-store/);
});
test('the app keeps existing membership and no-payment entry points while adding catalog navigation',()=>{
 const home=read('app/index.html'),js=read('app/app.js'),owner=read('hugs-admin.html');
 assert.match(home,/id="founding-3333"/);
 assert.match(home,/membership-tier.js/);
 assert.match(home,/\/app\/owner-card-test\.js/);
 assert.match(home,/id="catalog-retry"/);
 assert.match(home,/\/app\/shop(?:\.html)?[?'"]/);
 assert.match(js,/id === 'animated-hugs' \|\| id === 'catalog-collections'/);
 assert.match(owner,/id="signatureTestSend"/);
 assert.match(owner,/data-open-tab="birthdaySend">Open no-payment delivery tests/);
});

test('retired moving-boxes card is unlisted without changing existing card identities',()=>{
 const cards=catalogPayload(when).cards;
 assert(!cards.some(c=>c.id==='thinking-of-you:11'));
 assert.equal(cards.filter(c=>c.id.startsWith('thinking-of-you:')).length,17);
 assert.equal(getDesign('thinking-of-you',11).retired,true);
 assert.equal(getDesign('thinking-of-you',11).cover,'/assets/thinking-of-you/card-12.webp');
 assert.equal(cards.find(c=>c.id==='thinking-of-you:12').title,'Our Calendars Should Pay Rent');
 assert(!read('app/app.js').includes('"id": "thinking-of-you-11"'));
 assert(!read('app/index.html').includes('Your Address Can Change'));
 assert(!read('app/index.html').includes('/assets/thinking-of-you/card-12.webp'));
 const page=read('app/thinking-of-you.html');
 assert.match(page,/"retired": true, "categories": "support family"/);
 assert.match(page,/if \(card\.retired \|\|/);
 assert.match(page,/!cards\[Number\(previewCard\)\]\.retired/);
 assert.match(page,/showSelectedCard\(card\.card\)/); // prior purchases still open by token
});


test('retired Your News card is unlisted with permanent recipient identity preserved',()=>{
 const {cards}=catalogPayload(when);
 assert(!cards.some(c=>c.id==='all-infinity:12'));
 const card=getDesign('all-infinity',12);
 assert.equal(card.title,'Your News. Your Call.');
 assert.equal(card.retired,true);
 assert.equal(getDesign('all-infinity',13).title,'I’ll Earn Back Your Trust.');
 const page=read('app/all-infinity.html');
 assert.match(page,/if \(card\.retired \|\|/);
 assert.match(page,/!cards\[Number\(index\)\]\.retired/);
});
