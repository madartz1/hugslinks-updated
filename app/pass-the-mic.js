import { cards } from './pass-the-mic-cards.mjs?v=knowledge-hieroglyphs-1';

import { request, signIn, uuid, token, availability } from './music-card-access.js';
import { RECORD_ID, recordCover, mountRecord } from './music-vinyl.js?v=knowledge-hieroglyphs-1';

const get = id => document.getElementById(id);
const dialog = get('card-preview');
const stage = get('preview-pages');
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
let card;
let purchasedCard;
let checkoutAttempt;
let recordCleanup;
const recordMode = () => Boolean(card?.fullTrack);
function startRecordPurchase(button){
  if(!service.live||ownerMode){
    // Show the intended order review on deploy previews without calling Stripe
    // or accepting payment. Production remains off until explicitly relaunched.
    if(!ownerMode&&location.hostname.startsWith('deploy-preview-')){
      checkoutForm.hidden=false;
      orderStatus.textContent='Checkout rehearsal only. No payment will be taken. In production, Buy opens secure checkout for this exact record.';
      checkoutForm.scrollIntoView({block:'center'});
    }else{
      orderStatus.textContent='Checkout is not enabled.';
      orderStatus.scrollIntoView({block:'nearest'});
    }
    return;
  }
  if(button.disabled)return;
  // Buy opens order review. Pricing and optional membership appear only here.
  checkoutForm.hidden=false;
  get('buy-music-card').hidden=false;
  checkoutForm.scrollIntoView({block:'center'});
}
const orderStatus = get('music-order-status');
const checkoutForm = get('music-checkout');
const service = location.origin==='https://hugslinks.com' ? await availability() : {};
const ownerMode=Boolean(window.HugsCardOwnerTest);
if(!service.live) get('music-access-status').textContent='Preview only — checkout is not yet enabled.';

function stopSong() {
  recordCleanup?.(); recordCleanup=undefined;
}


function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function openCard(design, purchase = null, giftPreview = false) {
  stopSong();
  stage.replaceChildren();
  card = design;
  purchasedCard = purchase;
  checkoutAttempt = undefined;
  orderStatus.textContent = '';
  if(!recordMode())throw Error('This recording is unavailable.');
  dialog.classList.add('record-mode');
  checkoutForm.hidden = true;
  get('buy-music-card').hidden=true;
  if(!purchase && service.live&&!ownerMode) window.HugsVipCheckout?.mount(checkoutForm, get('buy-music-card'));
  checkoutForm.reset();
  get('music-send-controls').hidden = !purchase;
  get('record-recipient-form').hidden = !(recordMode()&&purchase?.canAddRecipient);
  get('record-recipient-form').reset();
  get('record-recipient-result').hidden = !(recordMode()&&purchase?.recipientAssigned);
  renderRecipientNotice(purchase);
  get('copy-music-card').hidden = !purchase?.canShare;
  get('preview-title').textContent = card.title;
  if (!dialog.open) dialog.showModal();
  const summary=get('record-order-summary');summary.querySelector('strong').textContent=design.title+' · '+price.format(design.priceCents/100)+' USD';
  recordCleanup=mountRecord(stage,{design,purchase,giftPreview,request,onUnauthorized:()=>signIn(location.pathname+location.hash),onBuy:startRecordPurchase});
  const ownerHost=get('music-owner-test'); ownerHost.replaceChildren();
  if(ownerMode && !purchase && service.admin){
    window.HugsCardOwnerTest.mount({collection:'pass-the-mic',selected:()=>['knowledge-of-self','jedi-bearz-first-story-rap','they-cant-break-us-up'].indexOf(card.id),host:'music-owner-test',standalone:true});
  }
}

for (const design of cards.filter(item => !item.retired).filter(item=>item.fullTrack).sort((a,b)=>Number(b.id===RECORD_ID)-Number(a.id===RECORD_ID))) {
  const button = element('button','music-record-choice');button.type='button';
  button.setAttribute('aria-label','Preview '+design.title);
  const cover=element('div','record-catalog-cover');cover.append(recordCover(design));
  button.append(cover);
  button.addEventListener('click',()=>openCard(design));
  const tile=element('li');tile.append(button);get('music-cards').append(tile);
}
get('close-preview').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{if(dialog.open)return;stopSong();stage.replaceChildren();});
checkoutForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (card.retired || purchasedCard || !service.live || ownerMode) return;
  const returnTo = '/app/pass-the-mic.html?card=' + encodeURIComponent(card.id);
  if (!token()) { signIn(returnTo); return; }
  const button = stage.querySelector('.record-buy');
  if(!button||button.disabled)return;
  const draft = { trackId: card.id, recipient:'', note:'', purpose:'self' };
  Object.assign(draft,window.HugsVipCheckout?.optIn(checkoutForm,draft)?.fields);
  const fingerprint = JSON.stringify(draft);
  if (checkoutAttempt?.fingerprint !== fingerprint) checkoutAttempt = { fingerprint, id: crypto.randomUUID() };
  button.disabled = true;
  get('buy-music-card').disabled=true;
  orderStatus.textContent = 'Opening checkout…';
  try {
    const { url } = await request('checkout', { method: 'POST', payload: { ...draft, requestId: checkoutAttempt.id } });
    const checkoutUrl = new URL(url);
    if (checkoutUrl.origin === location.origin || checkoutUrl.origin === 'https://checkout.stripe.com') location.assign(url);
  } catch (error) {
    if (error.status === 401) { signIn(returnTo); }
    else orderStatus.textContent = error.message;
    if (error.status === 409) checkoutAttempt = undefined;
  } finally { button.disabled = false;get('buy-music-card').disabled=false; }
});

function renderRecipientNotice(owned){
  const result=get('record-recipient-result'), retry=get('record-retry-notice');
  const assigned=recordMode()&&owned?.recipientAssigned;
  result.hidden=!assigned;
  retry.hidden=!(assigned&&owned.canRetryRecipientNotice&&service.live);
  if(!assigned)return;
  result.textContent=owned.recipientNotice==='accepted'
    ? 'Your recipient has secure access. Their album invitation was accepted for email delivery. You both keep the record in My Cards → Music.'
    : owned.recipientNotice==='pending'
      ? 'Your recipient has secure access. Email delivery has not been confirmed. You can still copy the private link below.'
      : 'This album is available to both the sender and recipient in My Cards → Music.';
}
get('record-retry-notice').addEventListener('click',async()=>{
  const owned=purchasedCard, button=get('record-retry-notice');
  if(!recordMode()||!owned?.canRetryRecipientNotice||!service.live||button.disabled)return;
  button.disabled=true;orderStatus.textContent='Sending album invitation…';
  try{
    const response=await request('notify-recipient',{id:owned.id,method:'POST'});
    if(purchasedCard!==owned||!dialog.open)return;
    owned.recipientNotice=response.recipientNotice;owned.canRetryRecipientNotice=response.canRetryRecipientNotice;
    renderRecipientNotice(owned);
    orderStatus.textContent=response.recipientNotice==='accepted'?'Invitation accepted for email delivery.':'Email not confirmed. You can copy the secure link.';
  }catch(error){if(purchasedCard===owned&&dialog.open){if(error.status===401)signIn(location.pathname+location.hash);else orderStatus.textContent=error.message}}
  finally{button.disabled=false}
});

get('record-recipient-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const owned=purchasedCard;
  if(!recordMode()||!owned?.canAddRecipient||owned.complimentary||!service.live)return;
  const button=get('record-add-recipient');
  if(button.disabled)return;
  const recipient=get('record-recipient-email').value.trim();
  const dedication=get('record-recipient-note').value.trim();
  button.disabled=true;
  orderStatus.textContent='Granting secure access and preparing your album invitation…';
  try{
    const result=await request('add-recipient',{id:owned.id,method:'POST',payload:{recipient,note:dedication}});
    if(!result.recipientAssigned)throw Error('Recipient access was not confirmed.');
    if(purchasedCard!==owned||!dialog.open)return;
    owned.canAddRecipient=false;
    owned.recipientAssigned=true;
    owned.recipientNotice=result.recipientNotice;
    owned.canRetryRecipientNotice=result.canRetryRecipientNotice;
    get('record-recipient-form').reset();
    get('record-recipient-form').hidden=true;
    renderRecipientNotice(owned);
    orderStatus.textContent=result.recipientNotice==='accepted'?'Recipient added. Invitation accepted for email delivery. No additional charge.':'Recipient added. Email not confirmed; copy the private link or retry. No additional charge.';
  }catch(error){
    if(purchasedCard!==owned||!dialog.open)return;
    if(error.status===401)signIn(location.pathname+location.hash);
    else orderStatus.textContent=error.message;
  }finally{button.disabled=false;}
});

get('copy-music-card').addEventListener('click', async () => {
  if (!purchasedCard?.canShare) return;
  try {
    const { url } = await request('share', { id: purchasedCard.id, method: 'POST' });
    await navigator.clipboard.writeText(url);
    orderStatus.textContent = 'Private record link copied. Only authorized accounts can open it.';
  } catch (error) {
    if (error.status === 401) signIn(location.pathname + location.hash);
    else orderStatus.textContent = error.message;
  }
});

async function openPurchasedCard(id, complimentary=false) {
  const privateHash=(complimentary?'#complimentary=':'#music=')+id;
  if (!token()) { signIn(location.pathname + privateHash); return; }
  const status = get('music-access-status');
  status.textContent = 'Opening your music…';
  try {
    const purchase = await request('card', { id, complimentary });
    const design = cards.find(item => item.id === purchase.trackId);
    if (!design) throw Error('This recording is unavailable.');
    status.textContent = '';
    openCard(design, purchase);
  } catch (error) {
    if (error.status === 401) signIn(location.pathname + privateHash);
    else {
      // A complimentary invitation never requires a payment. A denied link
      // does not reveal whether the token exists or who owns it.
      status.textContent = complimentary
        ? 'This private invitation is not available with the current sign-in. Sign in with the email address that received your invitation. No payment is required.'
        : 'This record is not available with the current sign-in, or payment is still being confirmed. Use the email address that received the record or check My Cards.';
      const panel = document.createElement('span');
      panel.style.cssText='display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:1rem 0';
      const change=document.createElement('button');
      change.type='button';change.textContent='Sign in with another email';
      change.style.cssText='background:#9be3fc;color:#08192e;border:1px solid #d3f6ff;border-radius:10px;font-weight:700;padding:.85rem 1rem;min-height:44px;cursor:pointer';
      change.addEventListener('click',()=>signIn(location.pathname+privateHash));
      const library=document.createElement('a');
      library.href='/app/?music=1#saved';library.textContent='My Cards · Music';library.style.cssText='color:#9be3fc;padding:.7rem 0';
      const retry=document.createElement('button');
      retry.type='button';retry.textContent='Try again';retry.style.cssText='background:transparent;color:#b9e7ff;border:1px solid #729bb9;border-radius:10px;padding:.75rem;min-height:44px;cursor:pointer';
      retry.addEventListener('click',()=>location.reload());
      panel.append(change,library,retry);
      status.append(panel);
    }
  }
}

const privateId = new URLSearchParams(location.hash.slice(1)).get('music');
const selected = cards.find(design => !design.retired && design.fullTrack && design.id === new URLSearchParams(location.search).get('card'));
const complimentaryId=new URLSearchParams(location.hash.slice(1)).get('complimentary');
if (uuid.test(complimentaryId || '')) await openPurchasedCard(complimentaryId,true);
else if (uuid.test(privateId || '')) await openPurchasedCard(privateId);
else if (selected) openCard(selected,null,selected.fullTrack && location.hostname.startsWith('deploy-preview-') && new URLSearchParams(location.search).get('package')==='recipient-rehearsal');
