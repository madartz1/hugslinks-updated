import Stripe from 'stripe';
import {getStore} from '@netlify/blobs';
import {createHmac,timingSafeEqual,createHash} from 'node:crypto';
import {readSession} from './_shared/hugs-card-links.mjs';

const PRICE='price_1UtK9fAgUYqcdQzusZx444Qs', LINK='plink_1UtK9oAgUYqcdQzuxKdYrmm4';
const CHECKOUT='https://buy.stripe.com/7sY5kC0uw5Mk8KzcQU8ww0a', SITE='https://hugslinks.com';
const COOKIE='resile_access_v1', VERSION='2027-01-01-v1', EDITIONS={v1:VERSION,v2:'2027-01-02-v2'};
// Netlify runtime does not expose the build-time CONTEXT consistently. Use only the dedicated production-scoped credential to identify production.
const production=()=>Boolean(process.env.RESILE_BOOK_PRODUCTION_KEY_V1);
const KEY=(production()?process.env.RESILE_BOOK_PRODUCTION_KEY_V1:process.env.RESILE_BOOK_ACCESS_KEY_V1)||'';
// Keep receipts, webhook secret and the active-edition pointer in the original store.
const store=()=>getStore({name:production()?'resile-library-v1':'resile-library-preview-v1',consistency:'strong'});
const editionStore=edition=>edition==='v2'?getStore({name:production()?'resile-library-v2':'resile-library-preview-v2',consistency:'strong'}):store();
async function activeEdition(){const v=await store().get('active-edition');return v==='v2'?'v2':'v1'}

const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
const err=(status,message)=>json({error:message},status);
const equal=(a,b)=>{const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&timingSafeEqual(x,y)};
const configured=()=>KEY.length>=32;
const hmac=s=>createHmac('sha256',KEY).update('resile-v1:'+s).digest('base64url');
const token=(kind,id,ttl)=>{const payload=Buffer.from(JSON.stringify({kind,id,exp:Math.floor(Date.now()/1000)+ttl})).toString('base64url');return payload+'.'+hmac(payload)};
function verify(value,allowed){
 if(!configured()||typeof value!=='string'||value.length>1800)return null;
 const parts=value.split('.');if(parts.length!==2||!equal(parts[1],hmac(parts[0])))return null;
 try{const p=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));return allowed.includes(p.kind)&&p.exp>Math.floor(Date.now()/1000)&&typeof p.id==='string'?p:null}catch{return null}
}
const cookie=(v,max=60*60*24*30)=>COOKIE+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+max;
const access=req=>verify((req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1),production()?['paid','owner-prod']:['owner']);
const admin=req=>configured()&&equal(req.headers.get('authorization'),'Bearer '+KEY);
const validName=name=>/^(?:manifest\.json|(?:ch\d{3}|title_page|reading-guide)\.html|(?:figure-\d{1,2}|cover)\.jpg|(?:pdf|epub)-\d{2}\.part)$/.test(name);
const sha256=b=>createHash('sha256').update(b).digest('hex');
const manifest=async edition=>editionStore(edition||await activeEdition()).get('manifest.json',{type:'json'});
const stripeClient=()=>new Stripe(process.env.HUGS_VIP_LIVE_STRIPE_KEY||process.env.STRIPE_SECRET_KEY||'');
const webhookSecret=()=>store().get('stripe-webhook-secret');
function sameOrigin(req){const origin=req.headers.get('origin');return !origin||origin===new URL(req.url).origin}
async function paidSession(id,stripe=stripeClient()){
 if(!/^cs_live_[a-zA-Z0-9]+$/.test(id||'')) return null;
 let s;
 try{s=await stripe.checkout.sessions.retrieve(id,{expand:['payment_intent.latest_charge']})}catch(e){if(e?.statusCode===404)return null;throw e}
 const charge=s.payment_intent?.latest_charge;
 if(s.livemode!==true||s.mode!=='payment'||s.status!=='complete'||s.payment_status!=='paid'||s.currency!=='usd'||s.amount_total!==999||s.payment_link!==LINK||s.metadata?.project!=='RESILE'||s.payment_intent?.status!=='succeeded'||!charge||charge.refunded||charge.disputed||charge.amount_refunded>0)return null;
 const items=await stripe.checkout.sessions.listLineItems(id,{limit:3});
 if(items.has_more||items.data.length!==1||items.data[0].price?.id!==PRICE||items.data[0].quantity!==1)return null;
 return s;
}
// The existing verified HUGS account is the identity; Stripe is the source of truth for paid book ownership.
function verifiedAccount(req){
 const secret=process.env.HUGS_CARDS_AUTH_SECRET||process.env.HL_STUDIO_AUTH_SECRET;
 const raw=req.headers.get('authorization')||'';
 if(!secret||raw.length>2048||!raw.startsWith('Bearer '))return null;
 return readSession(raw.slice(7),secret);
}
const purchaserEmail=s=>String(s?.customer_details?.email||s?.customer_email||'').trim().toLowerCase();
async function ownedBook(email){
 const stripe=stripeClient();let after;
 // Stripe allows filtering by customer email OR payment link, not both.
 // Fetch only the verified account's completed sessions, then validate this exact product.
 for(let page=0;page<20;page++){
  const rows=await stripe.checkout.sessions.list({customer_details:{email},status:'complete',limit:100,...(after?{starting_after:after}:{})});
  for(const candidate of rows.data||[]){
   if(candidate.payment_link!==LINK||candidate.payment_status!=='paid'||purchaserEmail(candidate)!==email)continue;
   const sale=await paidSession(candidate.id,stripe);
   if(sale&&purchaserEmail(sale)===email)return sale;
  }
  if(!rows.has_more)return null;
  after=rows.data?.at(-1)?.id;if(!after)throw Error('Incomplete checkout results');
 }
 throw Error('Purchase lookup has more pages');
}
async function readiness(full=false,edition){
 const e=edition||await activeEdition(),target=editionStore(e),m=await manifest(e);
 if(!m||m.version!==EDITIONS[e]||!m.files||!m.chapters?.length||!m.downloads?.pdf||!m.downloads?.epub)return false;
 if(!full)return true; // Manifest is committed only after immutable asset checks pass.
 return (await Promise.all(Object.entries(m.files).map(async([name,entry])=>{const meta=await target.getMetadata(name);return meta?.metadata?.sha256===entry.sha256&&Number(meta?.metadata?.size)===entry.size}))).every(Boolean)
}
async function saleReady(){
 if(!production()||!configured()||!await store().getMetadata('stripe-webhook-secret')||!(process.env.HUGS_VIP_LIVE_STRIPE_KEY||process.env.STRIPE_SECRET_KEY)||!mailConfig())return false;
 if(!await readiness())return false;
 const link=await stripeClient().paymentLinks.retrieve(LINK);return link.livemode===true&&link.active===true&&link.after_completion?.type==='redirect'&&link.after_completion?.redirect?.url===SITE+'/books/resile/?session_id={CHECKOUT_SESSION_ID}';
}
function mailConfig(){const e=process.env;const key=e.HUGS_CARDS_RESEND_API_KEY||e.HL_STUDIO_RESEND_API_KEY||e.RESEND_API_KEY;const from=e.HUGS_MEMBER_FROM_EMAIL||e.HUGS_CARDS_EMAIL_FROM||e.HL_STUDIO_EMAIL_FROM;return key&&from?{key,from}:null}
const escapeMail=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The approved artwork is public; the complete book stays behind the signed private access link.
function bookDeliveryEmail(url,ownerTest=false,artOrigin=SITE){
 const subject=ownerTest?'RESILE private no-payment reading test':'Your RESILE book has arrived | HUGSLinks Books';
 const lead=ownerTest?'Your private reading test is ready. No payment was taken.':'Thank you for purchasing RESILE. Your illustrated digital edition is ready to open.';
 const library=SITE+'/app/?books=1#saved';
 const cover=artOrigin+'/books/resile/email-cover.jpg';
 const safeUrl=escapeMail(url),safeCover=escapeMail(cover),safeLibrary=escapeMail(library);
 const testNote=ownerTest?'<p style="margin:0 0 18px;color:#f0d39b;font-size:12px;letter-spacing:1px">PRIVATE OWNER TEST · NO PAYMENT</p>':'';
 const libraryText=ownerTest?'After a real purchase, the book will also be available in My Books.':'Your book is also available in My Books. Sign in with the email used at checkout.';
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeMail(subject)}</title></head><body style="margin:0;padding:0;background:#eee9df;color:#f7f0df;font-family:Arial,Helvetica,sans-serif"><div style="display:none;font-size:1px;color:#eee9df;max-height:0;max-width:0;opacity:0;overflow:hidden">Your private access to RESILE by John Rivera, ready to read.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eee9df"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;border:1px solid #bb9857;border-radius:16px;background:#091b30;color:#f7f0df;overflow:hidden"><tr><td align="center" bgcolor="#091b30" style="padding:30px 24px 24px;border-bottom:1px solid #6b583a"><img src="${escapeMail(artOrigin)}/assets/HUGS_Header_Logo_Transparent.png" width="42" height="42" alt="HUGSLinks" style="display:block;margin:0 auto 12px;object-fit:contain"><p style="margin:0;color:#dfbd7c;font-size:12px;letter-spacing:3px;font-weight:bold">HUGSLINKS · BOOKS</p></td></tr><tr><td align="center" bgcolor="#10263d" style="padding:30px 22px 10px"><p style="margin:0 0 12px;color:#e6c88e;font-size:11px;letter-spacing:2.4px;font-weight:bold">YOUR DIGITAL EDITION</p>${testNote}<a href="${safeUrl}" style="display:inline-block;text-decoration:none"><img src="${safeCover}" width="202" alt="RESILE: Human Origins, Ancient Writings, and the Power to Begin Again by John Rivera" style="display:block;width:202px;max-width:100%;height:auto;border:1px solid #bb9857;border-radius:3px 7px 7px 3px"></a></td></tr><tr><td align="center" bgcolor="#10263d" style="padding:18px 26px 32px"><h1 style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:29px;line-height:1.18;color:#f6e8c8;font-weight:normal">Your book has arrived.</h1><p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#e4e7e9">${escapeMail(lead)}</p><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#e2c58d" style="border-radius:8px"><a href="${safeUrl}" style="display:inline-block;padding:15px 32px;min-width:156px;color:#0a1b2e;font-size:16px;font-weight:bold;text-decoration:none;text-align:center">Open your book &nbsp;→</a></td></tr></table><p style="margin:16px 0 0;font-size:12px;color:#c7d7e4">Read online · PDF · EPUB</p></td></tr><tr><td align="center" bgcolor="#091b30" style="padding:20px 24px;border-top:1px solid #6b583a"><h2 style="margin:0 0 8px;color:#e2c58d;font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:normal">Your next chapter is waiting.</h2><p style="margin:0 0 12px;color:#c7d7e4;font-size:13px;line-height:1.55">${escapeMail(libraryText)}</p><a href="${safeLibrary}" style="color:#e2c58d;font-size:14px;font-weight:bold;text-decoration:underline">My Books in HUGS</a><p style="margin:19px 0 0;color:#aebdcc;font-size:11px;line-height:1.5">Keep this email. Your access link is private.<br>HUGSLinks · Every feeling deserves a HUG.</p></td></tr></table></td></tr></table></body></html>`;
 const text=`HUGSLINKS · BOOKS
Your book has arrived.
RESILE by John Rivera
${lead}

Open your book: ${url}

Read online, save your reading position, or download PDF and EPUB.
${libraryText}
My Books: ${library}
Keep this email and your access link private.`;
 return {subject,html,text};
}
async function sendAccessEmail(email,url,config,idempotencyKey,ownerTest=false){
 const content=bookDeliveryEmail(url,ownerTest);
 return fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(9000),headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({from:config.from,to:[email],...content})});
}
async function webhook(req){
 if(!production()||!configured())return err(503,'Not accepting payment events');
 const secret=await webhookSecret();if(!secret)return err(503,'Not accepting payment events');
 const stripe=stripeClient();let event;
 try{event=stripe.webhooks.constructEvent(await req.text(),req.headers.get('stripe-signature')||'',secret)}catch{return err(400,'Invalid signature')}
 if(!event.livemode||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return json({received:true});
 const s0=event.data.object;if(s0.payment_link!==LINK||s0.metadata?.project!=='RESILE')return json({received:true});
 if(s0.payment_status!=='paid')return json({received:true,pending:true});
 const s=await paidSession(s0.id,stripe);
 if(!s)return err(400,'Payment verification failed');
 const email=s.customer_details?.email||s.customer_email,config=mailConfig();
 if(!email||!config||!await readiness())return err(503,'Delivery not ready');
 const receipt='sent-'+sha256(s.id);
 if(await store().get(receipt))return json({received:true,duplicate:true});
 const accessToken=token('receipt',s.id,60*60*24*3650);
 const url=SITE+'/books/resile/#receipt='+encodeURIComponent(accessToken);
 const response=await sendAccessEmail(email,url,config,'resile-'+sha256(s.id));
 if(!response.ok)return err(503,'Delivery provider did not accept email');
 await store().set(receipt,'sent',{onlyIfNew:true});
 return json({received:true,delivered:true})
}
export default async function handler(req){
 const u=new URL(req.url),op=u.searchParams.get('op')||'status',name=u.searchParams.get('name')||'';
 try{
  if(production()&&!['hugslinks.com','www.hugslinks.com'].includes(u.hostname))return err(404,'Open the book on HUGSLinks.com');
  if(op==='webhook'&&req.method==='POST')return await webhook(req);
  // Public preview contains only the approved cover and demo copy, never a real receipt token.
  if(op==='email-preview'&&req.method==='GET'&&!production()){
   const demo=bookDeliveryEmail(u.origin+'/books/resile/',false,u.origin);
   return new Response(demo.html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self' https://hugslinks.com; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
  }
  if(op==='status'&&req.method==='GET')return json({unlocked:!!access(req),checkout:await saleReady()?CHECKOUT:null,preview:!production()});
  if(op==='library'&&req.method==='GET'||op==='library-open'&&req.method==='POST'){
   if(!production()||!configured())return err(503,'Book library unavailable');
   if(!sameOrigin(req))return err(403,'Open your book from HUGSLinks');
   const account=verifiedAccount(req);if(!account)return err(401,'Verify your email to open My Books');
   const sale=await ownedBook(account);
   if(op==='library')return json({owned:!!sale});
   if(!sale)return err(403,'No completed RESILE purchase was found for this email');
   if(!await readiness())return err(503,'Book not ready');
   return json({ok:true},200,{'Set-Cookie':cookie(token('paid',sale.id,60*60*24*30))});
  }
  if(op==='upload'&&req.method==='POST'){
   if(!admin(req))return err(401,'Unauthorized');
   if(!validName(name))return err(400,'Invalid asset');
   const edition=u.searchParams.get('edition')||'v1';if(!Object.hasOwn(EDITIONS,edition))return err(400,'Unknown edition');const target=editionStore(edition);
   const bytes=Buffer.from(await req.arrayBuffer());
   if(!bytes.length||bytes.length>1150000)return err(413,'Asset too large');
   const digest=sha256(bytes);
   if(!equal(req.headers.get('x-content-sha256'),digest))return err(400,'Checksum mismatch');
   if(name==='manifest.json'){
    const m=JSON.parse(bytes.toString('utf8'));
    if(m.version!==EDITIONS[edition]||!m.files||!Array.isArray(m.chapters)||Object.keys(m.files).some(k=>!validName(k)||k==='manifest.json'))return err(400,'Invalid manifest');
    for(const [n,entry] of Object.entries(m.files)){
     const meta=await target.getMetadata(n);
     if(meta?.metadata?.sha256!==entry.sha256||Number(meta?.metadata?.size)!==entry.size)return err(409,'Missing or invalid asset: '+n);
    }
   }
   const result=await target.set(name,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{metadata:{sha256:digest,size:bytes.length},onlyIfNew:true});
   if(!result.modified){
    const meta=await target.getMetadata(name);
    if(meta?.metadata?.sha256!==digest)return err(409,'Asset already exists with different checksum');
   }
   return json({ok:true,sha256:digest});
  }
  if(op==='activate-edition'&&req.method==='POST'){
   if(!admin(req))return err(403,'Unauthorized');
   const body=await req.json(),edition=body.edition;
   if(!Object.hasOwn(EDITIONS,edition)||!await readiness(true,edition))return err(409,'Edition assets not verified');
   await store().set('active-edition',edition);
   return json({ok:true,edition,version:EDITIONS[edition]});
  }
  if(op==='configure-webhook'&&req.method==='POST'){
   if(!production()||!admin(req))return err(403,'Unauthorized');
   const body=await req.json();if(!/^whsec_[A-Za-z0-9]+$/.test(body.secret||'')||body.secret.length>250)return err(400,'Invalid signing secret');
   const existing=await webhookSecret();if(existing&&!equal(existing,body.secret))return err(409,'Webhook already configured');
   if(!existing)await store().set('stripe-webhook-secret',body.secret,{onlyIfNew:true});
   return json({ok:true})
  }
  if(op==='health'&&req.method==='POST'){
   if(!admin(req))return err(403,'Unauthorized');
   const response={production:production(),edition:await activeEdition(),assets:await readiness(true),webhook:!!await store().getMetadata('stripe-webhook-secret'),email:!!mailConfig(),stripe:false};
   if(production()){
     try{const stripe=stripeClient();const link=await stripe.paymentLinks.retrieve(LINK),items=await stripe.paymentLinks.listLineItems(LINK,{limit:3});
      response.stripe=link.livemode===true&&link.metadata?.project==='RESILE'&&items.data.length===1&&items.data[0].price?.id===PRICE&&items.data[0].price.unit_amount===999&&items.data[0].quantity===1;
      response.linkActive=link.active;response.automaticTax=link.automatic_tax?.enabled===true;
     }catch(e){response.stripeError=e?.code||e?.type||'Stripe request failed'}
   }
   return json(response)
  }
  if(op==='owner-test-email'&&req.method==='POST'){
   if(!production()||!admin(req)||!await readiness())return err(403,'Unauthorized');
   const config=mailConfig();if(!config)return err(503,'Email not configured');
   const body=await req.json(),email=String(body.email||'').toLowerCase();
   if(!['hugslinkscards@gmail.com','hugslinks@gmail.com'].includes(email))return err(403,'Only verified owner inboxes are permitted');
   const t=token('preview-prod','owner',60*60*2),url=SITE+'/books/resile/#preview='+encodeURIComponent(t);
   const response=await sendAccessEmail(email,url,config,'resile-owner-test-'+String(body.test_id||'').slice(0,80),true);
   if(!response.ok)return err(503,'Email provider did not accept the test');
   return json({ok:true,providerId:(await response.json()).id});
  }
  if(op==='owner-pass'&&req.method==='POST'){
   if(!admin(req)||!await readiness())return err(403,'Private preview unavailable');
   return json({token:token(production()?'preview-prod':'preview','owner',production()?60*60*2:60*60*48)});
  }
  if(op==='claim'&&req.method==='POST'){
   if(!sameOrigin(req)||!configured())return err(403,'Access unavailable');
   const body=await req.json();let grant;
   if(!production()){
    if(!verify(body.preview,['preview']))return err(403,'Preview access is not valid');
    grant=token('owner','preview',60*60*48);
   }else if(verify(body.preview,['preview-prod'])){
    grant=token('owner-prod','owner',60*60*2);
   }else{
    const rec=verify(body.receipt,['receipt']);
    const s=await paidSession(rec?.id||body.session_id);
    if(!s)return err(403,'A completed RESILE purchase is required');
    grant=token('paid',s.id,60*60*24*30);
   }
   return json({ok:true},200,{'Set-Cookie':cookie(grant,!production()?60*60*48:verify(body.preview,['preview-prod'])?60*60*2:60*60*24*30)});
  }
  if(op==='logout'&&req.method==='POST'&&sameOrigin(req))return json({ok:true},200,{'Set-Cookie':cookie('',0)});
  if(req.method!=='GET')return err(405,'Method not allowed');
  if(!access(req))return err(401,'Open your purchased book first');
  const edition=await activeEdition(),target=editionStore(edition),m=await manifest(edition);if(!m)return err(503,'Book not ready');
  if(op==='manifest')return json({chapters:m.chapters,version:m.version});
  if(op==='asset'){
   if(!validName(name)||!m.files[name]||!name.endsWith('.html')&&!name.endsWith('.jpg'))return err(404,'Not found');
   const data=await target.get(name,{type:'blob'});if(!data)return err(404,'Not found');
   return new Response(data,{headers:{...headers,'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'image/jpeg','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
  }
  if(op==='download'){
   const format=u.searchParams.get('format'),d=m.downloads[format];
   if(!['pdf','epub'].includes(format)||!d)return err(404,'Not found');
   let i=0;const s=target;
   const stream=new ReadableStream({async pull(controller){try{if(i===d.chunks.length){controller.close();return}const c=d.chunks[i++],b=await s.get(c.name,{type:'arrayBuffer'});if(!b||b.byteLength!==c.size||sha256(Buffer.from(b))!==c.sha256)throw Error('Invalid download chunk');controller.enqueue(new Uint8Array(b))}catch(e){controller.error(e)}}});
   return new Response(stream,{headers:{...headers,'Content-Type':format==='pdf'?'application/pdf':'application/epub+zip','Content-Disposition':'attachment; filename="RESILE-John-Rivera.'+format+'"','Content-Length':String(d.size)}})
  }
  return err(404,'Not found');
 }catch(e){console.error('RESILE request failed',op,e?.name||'Error');return err(503,'Book service temporarily unavailable')}
}


