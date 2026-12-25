import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogPayload} from '../netlify/function-libs/master-card-catalog.mjs';
import {FEATURED_ANIMATION_CANDIDATES,categoryAnimationPlan,animationUpgradeFor} from '../app/card-animation-policy.mjs';

test('one slot per category; every selected design belongs to its category',()=>{
  const p=catalogPayload();
  assert.deepEqual(Object.keys(FEATURED_ANIMATION_CANDIDATES).sort(),p.collections.map(x=>x.slug).sort());
  assert.equal(p.categoryAnimations.length,p.collections.length);
  for(const row of p.categoryAnimations){
    if(row.status==='design-needed'){assert.equal(row.featuredCardId,null);continue;}
    const card=p.cards.find(x=>x.id===row.candidateId);
    assert.ok(card);
    assert.ok(card.primary===row.category||card.secondary.includes(row.category));
    assert.equal(row.featuredCardId,card.animated?card.id:null);
  }
});
test('selection never turns a still into an advertised ready animation',()=>{
  const p=catalogPayload();
  assert.equal(p.categoryAnimations.filter(x=>x.status==='ready').length,4);
  assert.equal(p.categoryAnimations.filter(x=>x.status==='animation-needed').length,25);
  assert.equal(p.categoryAnimations.filter(x=>x.status==='design-needed').length,1);
  for(const row of p.categoryAnimations.filter(x=>x.featuredCardId))assert.ok(p.cards.find(x=>x.id===row.featuredCardId).animated);
  const synthetic=categoryAnimationPlan([{slug:'birthday',title:'Birthday'}],[]);
  assert.equal(synthetic[0].status,'design-needed');assert.equal(synthetic[0].featuredCardId,null);
});
test('static cards carry a paid quote request bound to their permanent ID, without changing checkout prices',()=>{
  const p=catalogPayload();
  for(const card of p.cards){
    if(card.animated){assert.equal(card.animationUpgrade,null);continue;}
    const option=card.animationUpgrade;
    assert.equal(option.mode,'request-quote');assert.equal(option.paid,true);assert.equal(option.priceCents,null);
    const u=new URL(option.requestUrl,'https://hugslinks.com');
    assert.equal(u.origin,'https://hugslinks.com');assert.equal(u.pathname,'/contact.html');
    assert.equal(u.searchParams.get('card'),card.id);assert.equal(u.searchParams.get('type'),'animate-ready-card');
  }
  assert.equal(p.cards.find(x=>x.id==='thinking-of-you:0').price,'$2.22');
  assert.equal(animationUpgradeFor({id:'x',available:false}),null);
  assert.equal(animationUpgradeFor({id:'x',kind:'create'}),null);
  assert.equal(p.animationPolicy.automaticGenerationEnabled,false);
});
