import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeSend,makeAccess,origin,slug} from '../netlify/function-libs/motion-owner-test.mjs';
const timestamp=1797036000, id='865f0fb2-04e8-496f-abdf-bb6282efb1e7';
const env={HUGS_MOTION_TEST_ENABLED:'1',HUGS_MOTION_TEST_SECRET:'fixture-only-signing-material-32-chars-long',HUGS_ADMIN_TOKEN:'fixture-admin',HUGS_MOTION_TEST_INBOXES:'owner@example.invalid, recipient@example.invalid'};
const payload={id,issued:timestamp,confirmed:true,recipient:'recipient@example.invalid',sender:'owner@example.invalid'};
const card={slug,published:true,archived:false,scenes:Array.from({length:6},(_,i)=>({caption:'Scene '+(i+1)})),audio_url:'https://example.invalid/song'};
const req=(body,opts={})=>new Request((opts.url||origin)+'/api',{method:opts.method||'POST',headers:{'content-type':'application/json',origin:opts.origin||origin,authorization:opts.auth===undefined?'Bearer fixture-admin':opts.auth},...(opts.method==='GET'?{}:{body:JSON.stringify(body)})});
const choices=()=>{const calls=[];return {calls,send:async(to,message,key)=>{calls.push({to,message,key});return 'accepted'}}};

test('authorization and production gates run before sale, catalog, or email work',async()=>{
 let n=0;const funcs=(e=env)=>makeSend({env:e,now:()=>timestamp,readCard:()=>{n++;return card},send:()=>{n++}});
 assert.equal((await funcs()(req(payload,{auth:''}))).status,401);
 assert.equal((await funcs()(req(payload,{auth:'Bearer wrong'}))).status,401);
 assert.equal((await funcs()(req(payload,{origin:'https://elsewhere.invalid'}))).status,401);
 assert.equal((await funcs()(req(payload,{url:'https://deploy-preview-111--hugslinks-web-build.netlify.app'}))).status,404);
 assert.equal((await funcs()(req(payload),{deploy:{context:'deploy-preview'}})).status,404);
 assert.equal((await funcs({...env,HUGS_MOTION_TEST_ENABLED:'0'})(req(payload))).status,404);
 assert.equal((await funcs()(req(payload,{method:'GET'}))).status,405);
 assert.equal(n,0);
});
test('only fresh, explicitly confirmed, controlled inboxes can be used',async()=>{
 const q=choices(),h=makeSend({env,now:()=>timestamp,readCard:()=>card,send:q.send});
 for(const v of [{...payload,sender:'any@example.invalid'},{...payload,recipient:'any@example.invalid'}])assert.equal((await h(req(v))).status,403);
 for(const v of [{...payload,confirmed:false},{...payload,issued:timestamp-601},{...payload,id:'wrong'},{...payload,issued:timestamp+20}])assert.equal((await h(req(v))).status,400);
 assert.equal(q.calls.length,0);
});
test('two distinct test emails, same idempotency keys on retry, and no purchase claims',async()=>{
 const q=choices(),h=makeSend({env,now:()=>timestamp,readCard:()=>card,send:q.send});const result=await h(req(payload));assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{ok:true,recipientAccepted:true,senderAccepted:true});
 assert.deepEqual(q.calls.map(r=>r.to),[payload.recipient,payload.sender]);
 assert.match(q.calls[0].message.text,/no-payment/);
 assert.match(q.calls[0].message.text,/motion-hug\.html#motion-test=/);
 assert.match(q.calls[1].message.text,/No payment or membership number/);
 await h(req(payload));
 assert.deepEqual(q.calls.slice(0,2),q.calls.slice(2));
 assert.notEqual(q.calls[0].key,q.calls[1].key);
});
test('only a signed, unexpired test link unlocks the original scenes and music',async()=>{
 const q=choices(),h=makeSend({env,now:()=>timestamp,readCard:()=>card,send:q.send});await h(req(payload));
 const token=q.calls[0].message.text.split('motion-test=')[1];
 assert(!token.includes('@')&&!token.includes('checkout'));
 const access=(time=timestamp,source=card)=>makeAccess({env,now:()=>time,readCard:()=>source,project:(value,previewOnly)=>{assert.equal(previewOnly,false);return value}});
 const r=await access()(req({token},{auth:''}));assert.equal(r.status,200);
 const body=await r.json();assert.equal(body.card.scenes.length,6);assert.equal(body.card.audio_url,card.audio_url);assert.equal(body.test,true);
 const fake=token.slice(0,-1)+(token.endsWith('0')?'1':'0');
 assert.equal((await access()(req({token:fake}))).status,403);
 assert.equal((await access()(req({token:token+'.'}))).status,403);
 assert.equal((await access(timestamp+1800)(req({token}))).status,403);
 assert.equal((await access(timestamp,{...card,archived:true})(req({token}))).status,404);
 assert.equal((await access(timestamp,{...card,slug:'another'})(req({token}))).status,404);
});
test('a partial provider failure keeps the same two sender and recipient retry keys',async()=>{
 const q=choices();let fail=true;
 const h=makeSend({env,now:()=>timestamp,readCard:()=>card,send:async(...args)=>{await q.send(...args);if(fail&&args[0]===payload.sender)throw Error();return 'accepted'}});
 assert.equal((await h(req(payload))).status,502);
 fail=false;assert.equal((await h(req(payload))).status,200);
 assert.deepEqual(q.calls.slice(0,2),q.calls.slice(2));
});
test('player test access uses the same animation player and never the paid access branch',()=>{
 const s=readFileSync(new URL('../motion-hug.html',import.meta.url),'utf8');
 assert.match(s,/if\(motionTest\)\{\s*const data=await api\("\/\.netlify\/functions\/motion-hug-test-access"/);
 assert.match(s,/\}else if\(order&&access\)/);
 assert.match(s,/Play every scene and check the music\. This is not a purchase/);
 assert.match(s,/motionTest\?"No payment was taken\."/);
});
