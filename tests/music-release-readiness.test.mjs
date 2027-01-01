import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cards} from '../app/pass-the-mic-cards.mjs';
import {applyMusicHold} from '../prepare-music-visibility.mjs';
const active=cards.filter(c=>!c.retired && c.fullTrack);
assert.deepEqual(active.map(c=>c.id).sort(),['knowledge-of-self','they-cant-break-us-up']);
assert.equal(cards.find(c=>c.id==='jedi-bearz-first-story-rap').retired,true);
for(const c of active){assert.equal(c.priceCents,444);assert.ok(c.recordFront&&c.recordBack&&c.listeningArt)}
for(const [ctx,flag,hold] of [['production',undefined,true],['production','false',true],['production','true',false],['deploy-preview',undefined,false]]){
 const root=mkdtempSync(join(tmpdir(),'hugs-release-'));mkdirSync(join(root,'app'));
 for(const f of ['index.html','pass-the-mic.html','pass-the-mic.js'])writeFileSync(join(root,'app',f),readFileSync(new URL('../app/'+f,import.meta.url)));
 assert.equal(applyMusicHold(root,ctx,flag),hold);
 const page=readFileSync(join(root,'app/index.html'),'utf8');
 assert.equal(page.includes('id="hugs-music-feature"'),!hold);
 const reader=readFileSync(join(root,'app/pass-the-mic.html'),'utf8');
 assert.equal(reader.includes('data-music-hold'),hold);
}
console.log('PASS: active records, archived BJed, pricing, and fail-closed production visibility.');
