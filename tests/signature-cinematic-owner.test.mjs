import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {collections,getDesign} from '../netlify/function-libs/ready-made-card-catalog.mjs';
import {catalogPayload} from '../netlify/function-libs/master-card-catalog.mjs';
import {makeBirthdayAdminHandler} from '../netlify/functions/admin-send-birthday-hug.mjs';
import {sessionFor} from '../netlify/functions/_shared/hugs-card-links.mjs';
import {recipientToken,matchingCard,openSignatureRecipient} from '../app/im-right-here-recipient.mjs';

const collection='signature-cinematic', card=0, secret='test-only-signature-auth', recipient='recipient@example.test', sender='sender@example.test';
const design=getDesign(collection,card);
const requestUrl='https://hugslinks.com/.netlify/functions/admin-send-birthday-hug';
const token=randomUUID();
test('permanent owner-only registry entry is absent from every public catalog card',()=>{
  assert.equal(collections.filter(c=>c.id===collection).length,1);
  assert.equal(collections.find(c=>c.id===collection).cards.length,1);
  assert.equal(design.ownerTestOnly,true);
  assert.equal(design.title,'I’m Right Here.');
  assert.equal(design.video,'/assets/preview/im-right-here/inside-story.mp4');
  assert.ok(!catalogPayload().cards.some(c=>c.id.startsWith(collection+':')));
  assert.ok(!('price' in design)); assert.ok(!('stripePriceId' in design));
});
test('owner-approved grant can send only the named inboxes; sender and recipient get the dedicated card and can claim it',async()=>{
 const previous=process.env.HUGS_CARDS_AUTH_SECRET;process.env.HUGS_CARDS_AUTH_SECRET=secret;
 try {
 const data=new Map(),messages=[];
 const store={get:k=>structuredClone(data.get(k)),setJSON(k,v,o){if(!o?.onlyIfNew||!data.has(k))data.set(k,structuredClone(v))},list:({prefix})=>({blobs:[...data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})};
 const handler=makeBirthdayAdminHandler({getStore:()=>store,authorize:r=>r.headers.get('Authorization')==='Bearer test-admin',secret:()=>secret,mail:(to,content,key)=>{messages.push({to,content,key});return 'fixture-'+messages.length}});
 const post=(query,auth,body)=>handler(new Request(requestUrl+query,{method:'POST',headers:{Origin:'https://hugslinks.com',Authorization:'Bearer '+auth},body:JSON.stringify(body)}));
 const claim=(hug,email)=>handler(new Request(requestUrl+'?hug='+encodeURIComponent(hug),{headers:email?{Authorization:'Bearer '+sessionFor(email,secret)}:{}}));
 assert.equal((await post('?catalog=1','invalid',{})).status,401);
 const catalog=await(await post('?catalog=1','test-admin',{})).json();
 assert.ok(catalog.collections.some(c=>c.id===collection&&c.cards.some(c=>c.index===card&&c.animated)));
 const grant=(await(await post('?grant=1','test-admin',{email:recipient,senderEmail:sender})).json()).token;
 const payload={collection,card,id:randomUUID(),email:recipient,color:'navy',recipient:'Moma',sender:'Poppa',message:'You are not alone.'};
 assert.equal((await post('',grant,{...payload,email:'wrong@example.test'})).status,403);
 const first=await post('',grant,payload);assert.equal(first.status,200);
 const res=await first.json();assert.match(res.link,/^https:\/\/hugslinks\.com\/app\/im-right-here\.html#complimentary=[a-f0-9-]+$/);
 const hug=recipientToken(new URL(res.link).hash);assert.ok(hug);
 assert.deepEqual(messages.map(m=>m.to),[recipient,sender]);
 assert.ok(messages.every(m=>m.content.html.includes(res.link)));
 assert.ok(messages[0].content.html.includes(design.cover));
 assert.deepEqual(res.delivery,{recipient:'accepted',sender:'accepted'});
 assert.equal((await post('',grant,payload)).status,200);assert.equal(messages.length,2);
 assert.equal((await claim(hug)).status,401);
 assert.equal((await claim(hug,'wrong@example.test')).status,404);
 for(const addr of [recipient,sender]){
  const got=await claim(hug,addr);assert.equal(got.status,200);
  const opened=await got.json();assert.ok(matchingCard(opened)); assert.equal(opened.card.message,payload.message);assert.equal(opened.design.video,design.video);
  const lib=await handler(new Request(requestUrl+'?library=1',{headers:{Authorization:'Bearer '+sessionFor(addr,secret)}}));const list=await lib.json();assert.ok(list.cards.some(c=>c.collection===collection&&c.token===hug&&c.direction===(addr===recipient?'received':'sent')));
 }
 assert.ok(![...data.keys()].some(k=>/payment|stripe|member|revenue|order/i.test(k)));
 } finally {if(previous===undefined)delete process.env.HUGS_CARDS_AUTH_SECRET;else process.env.HUGS_CARDS_AUTH_SECRET=previous}
});
function pageFixture({session=true,hash='#complimentary='+token}={}){
 const elements={recipientReader:{hidden:true},recipientGate:{hidden:false,textContent:''},personalNote:{hidden:true,textContent:'',style:{}}};
 const data=new Map(session?[['hugs-card-sender',JSON.stringify({session:'signed-test'})]]:[]);
 const navigations=[];
 return {elements,data,navigations,doc:{getElementById:id=>elements[id]},loc:{hash,replace:url=>navigations.push(url)},storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
}
test('missing token cannot fetch or display a recipient card',async()=>{
 const f=pageFixture({hash:'#complimentary=bad'});
 assert.equal(await openSignatureRecipient({...f,fetcher:()=>{throw Error('must not fetch')}}),false);
 assert.equal(f.elements.recipientReader.hidden,true);
});
test('signed-out recipient returns to My Cards sign-in with the exact pending invitation',async()=>{
 const f=pageFixture({session:false});assert.equal(await openSignatureRecipient({...f,fetcher:()=>{throw Error('must not fetch')}}),false);
 assert.deepEqual(f.navigations,['/app/#account']);
 assert.deepEqual(JSON.parse(f.data.get('hugs-pending-complimentary')),{token});
 assert.equal(f.elements.recipientReader.hidden,true);
});
test('authenticated response must match this specific owner-test card; notes rendered as text',async()=>{
 const f=pageFixture();
 let requested;
 const ok=await openSignatureRecipient({...f,fetcher:async (url,options)=>{requested={url,options};return Response.json({card:{collection,card,recipient:'Moma',sender:'Poppa',message:'<b>Be kind</b>'},design})}});
 assert.equal(ok,true);assert.equal(f.elements.recipientReader.hidden,false);
 assert.equal(f.elements.personalNote.textContent,'For Moma\n<b>Be kind</b>\nWith care, Poppa');
 assert.match(requested.url,/^\/\.netlify\/functions\/admin-send-birthday-hug\?hug=/);
 assert.equal(requested.options.cache,'no-store');
 const wrong=pageFixture();assert.equal(await openSignatureRecipient({...wrong,fetcher:async()=>Response.json({card:{collection:'birthday',card},design})}),false);
 assert.equal(wrong.elements.recipientReader.hidden,true);
 const denied=pageFixture();assert.equal(await openSignatureRecipient({...denied,fetcher:async()=>Response.json({error:'denied'},{status:404})}),false);assert.equal(denied.elements.recipientReader.hidden,true);
});
test('expired authentication restarts sign-in, never opens a card',async()=>{
 const f=pageFixture();assert.equal(await openSignatureRecipient({...f,fetcher:async()=>Response.json({}, {status:401})}),false);
 assert.equal(f.data.has('hugs-card-sender'),false);assert.deepEqual(f.navigations,['/app/#account']);assert.equal(f.elements.recipientReader.hidden,true);
});
