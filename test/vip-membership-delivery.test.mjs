import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionFor,makeHandler} from '../netlify/functions/_shared/hugs-card-links.mjs';
import {makeMemberCardHandler} from '../netlify/functions/member-card.mjs';
import {drainVipMail,membershipMail,vipMailEnabled} from '../netlify/functions/_shared/vip-membership-mail.mjs';
const secret='test-only-auth-secret-is-never-a-real-key';
const origin='https://deploy-preview-82--hugslinks-web-build.netlify.app';
const owner='founding-preview@example.invalid',other='not-a-founder@example.invalid';
const since='2026-01-01T12:00:00.000Z';
const auth=email=>({authorization:'Bearer '+sessionFor(email,secret)});
const member={number:7,createdAt:since};
test('reads permanently from verified My Cards account, ignores query identity, and omits secrets',async()=>{
 const observed=[];
 const handler=makeHandler({configured:true,secret,store:{init:async()=>{},list:async()=>[]},vipByEmail:async(address)=>{observed.push(address);return address===owner?member:null;}});
 const endpoint=origin+'/.netlify/functions/hugs-card-links?action=list&email='+owner;
 assert.equal((await handler(new Request(endpoint))).status,401);
 const found=await handler(new Request(endpoint,{headers:auth(owner)}));
 assert.equal(found.headers.get('cache-control'),'no-store');
 const result=await found.json();
 assert.deepEqual(result.vipMembership,{memberNumber:7,issuedAt:since,cardUrl:'/member-card.html#account'});
 const otherResponse=await handler(new Request(endpoint,{headers:auth(other)}));
 assert.equal((await otherResponse.json()).vipMembership,null);
 assert.deepEqual(observed,[owner,other]);
});
test('membership outage never prevents customer from opening ordinary cards',async()=>{
 const handler=makeHandler({configured:true,secret,store:{init:async()=>{},list:async()=>[]},vipByEmail:async()=>{throw Error('Database offline')}});
 const response=await handler(new Request(origin+'/.netlify/functions/hugs-card-links?action=list',{headers:auth(owner)}));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.deepEqual(data.cards,[]);assert.equal(data.vipMembershipUnavailable,true);
});
test('preserves original bearer vault links but gives new cards only to their verified account',async()=>{
 const legacyToken='a'.repeat(48);
 const handler=makeMemberCardHandler({secret,findByEmail:async email=>email===owner?member:null,legacyToken:async token=>token===legacyToken?{...member,number:3,name:'Original member'}:null});
 const path=origin+'/.netlify/functions/member-card';
 assert.equal((await handler(new Request(path+'?account=1'))).status,401);
 assert.equal((await handler(new Request(path+'?account=1',{headers:auth(other)}))).status,404);
 const authenticated=await handler(new Request(path+'?account=1',{headers:auth(owner)}));
 assert.equal((await authenticated.json()).member.displayNumber,'0007/3333');
 const legacy=await handler(new Request(path+'?token='+legacyToken));
 assert.equal(legacy.headers.get('referrer-policy'),'no-referrer');
 assert.equal((await legacy.json()).member.displayNumber,'0003/3333');
 assert.equal((await handler(new Request(path+'?token='+('b'.repeat(48))))).status,404);
});
test('confirmation includes private My Cards entry but no access token and retries rejected delivery',async()=>{
 const claimed=[{member_number:1,email:owner,attempts:1},{member_number:2,email:other,attempts:1}];
 const accepted=[],retried=[],keys=[];
 const result=await drainVipMail({claim:async()=>claimed,accept:async(r,id)=>accepted.push([r.member_number,id]),retry:async r=>retried.push(r.member_number)}, async(to,content,key)=>{
  keys.push(key);assert.match(content.text,/https:\/\/hugslinks\.com\/app\/#account/);
  assert.doesNotMatch(content.html,/token=/);
  if(to===other)throw Error('provider failure');
  return 'test-mail-accepted';
 });
 assert.deepEqual(result,{attempted:2,accepted:1});
 assert.deepEqual(accepted,[[1,'test-mail-accepted']]);assert.deepEqual(retried,[2]);
 assert.deepEqual(keys,['hugs-vip-founder-1-v1','hugs-vip-founder-2-v1']);
 assert.throws(()=>membershipMail(3334));
});
test('after canonical cutover a stale legacy blob cannot revive an inactive credential',async()=>{
 const token='b'.repeat(48),handler=makeMemberCardHandler({secret,cutoverOpen:async()=>true,findByToken:async()=>null,legacyToken:async()=>{throw Error('should not be consulted');}});
 assert.equal((await handler(new Request(origin+'/.netlify/functions/member-card?token='+token))).status,404);
});

test('mail opt-in works without build-only CONTEXT, rejecting preview and wrong site',()=>{
 const production={SITE_ID:'87e6d732-ba69-413e-a912-35550c6e5106',HUGS_VIP_EMAIL_ENABLED:'1'};
 assert.equal(vipMailEnabled(production),true);
 assert.equal(vipMailEnabled({...production,HUGS_VIP_EMAIL_ENABLED:undefined}),false);
 assert.equal(vipMailEnabled({...production,HUGS_VIP_PR82_DATABASE_URL:'fixture'}),false);
 assert.equal(vipMailEnabled({...production,CONTEXT:'deploy-preview'}),false);
 assert.equal(vipMailEnabled({...production,SITE_ID:'other-site'}),false);
});
