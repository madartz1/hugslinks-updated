import { cards } from './pass-the-mic-cards.mjs?v=5';

import { request, signIn, uuid, token, availability } from './music-card-access.js';
import { RECORD_ID, recordCover, mountRecord } from './music-vinyl.js?v=music-system-1';

const get = id => document.getElementById(id);
const dialog = get('card-preview');
const stage = get('preview-pages');
const paper = window.createHugsPaperTurn(stage);
const previous = get('previous-page');
const next = get('next-page');
const note = get('message');
const mediaControls = get('renewal-motion-controls');
const motion = get('music-motion');
const soundButton = get('music-sound');
const trackControls = get('music-track-controls');
const trackButton = get('music-track-play');
const trackStatus = get('music-track-status');
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const openArtwork = new Image(); openArtwork.src = 'https://hugslinks-card-app.netlify.app/assets/anniversary/envelope-open.webp';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mediaRoot = '/assets/music/pass-the-mic/';
const drafts = new Map();
const pageNames = ['Sealed envelope', 'Cover · 1 of 3', 'Inside · 2 of 3', 'Back cover · 3 of 3'];
const nextLabels = ['Open Your HUG', 'Read inside', 'Back cover', 'Read again'];
const backLabels = ['Back', 'Envelope', 'Cover', 'Inside'];
let card;
let current = 0;
let sound = false;
let typeTimer;
let touch;
let purchasedCard;
let checkoutAttempt;
let audioFetch;
let audioUrl;
let recordCleanup;
const recordMode = () => Boolean(card?.fullTrack&&!card.retired);
// A record starts with a personal purchase; gift features can be offered later.
function setRecordPurpose(){
  const isRecord=recordMode();
  get('music-recipient').hidden=isRecord;
  get('music-recipient').required=!isRecord;
  get('music-recipient-label').hidden=isRecord;
  get('record-self-info').hidden=!isRecord;
  if(isRecord)get('personalization').hidden=true;
}
function startRecordPurchase(button){
  if(!service.live||ownerMode){
    orderStatus.textContent='Preview only. Checkout is not enabled.';
    orderStatus.scrollIntoView({block:'nearest'});
    return;
  }
  if(button.disabled)return;
  checkoutForm.requestSubmit();
}
const orderStatus = get('music-order-status');
const checkoutForm = get('music-checkout');
const service = location.origin==='https://hugslinks.com' ? await availability() : {};
const ownerMode=Boolean(window.HugsCardOwnerTest);
if(!service.live) get('music-access-status').textContent='Preview only — checkout is not yet enabled.';

function stopSong() {
  recordCleanup?.(); recordCleanup=undefined;
  audioFetch?.abort();
  audioFetch = undefined;
  stage.querySelector('audio')?.pause();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = undefined;
}


function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function image(src, alt, width = 800, height = 1000) {
  const img = element('img');
  img.src = src;
  img.alt = alt;
  img.width = width;
  img.height = height;
  return img;
}

function turnable(img, label) {
  const area = element('div', 'music-open-area');
  const button = element('button');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', advance);
  area.append(img, button);
  return area;
}

function typeVerse(visible) {
  clearTimeout(typeTimer);
  if (reduced.matches) {
    visible.textContent = card.verse;
    return;
  }
  const chars = Array.from(card.verse);
  let index = 0;
  function tick() {
    const char = chars[index++];
    visible.textContent += char;
    if (index < chars.length) typeTimer = setTimeout(tick, char === '\n' ? 190 : 52);
  }
  typeTimer = setTimeout(tick, 120);
}

function prepareSong(sheet) {
  if (!purchasedCard && !card.previewSeconds) return;
  const audio = element('audio');
  audio.preload = 'auto';
  if (!purchasedCard) audio.src = mediaRoot + card.id + '.preview.mp3';
  trackButton.hidden = true;
  trackButton.disabled = false;
  trackStatus.textContent = purchasedCard ? '' : '30-second preview · Full track unlocks after purchase ($4.44).';
  audio.addEventListener('playing', () => {
    if (!audio.isConnected || current !== 2) return;
    trackButton.hidden = false;
    trackButton.textContent = 'Pause sound';
  });
  audio.addEventListener('pause', () => {
    if (audio.isConnected && current === 2 && !audio.ended) {
      trackButton.textContent = 'Resume sound';
    }
  });
  audio.addEventListener('ended', () => { if (audio.isConnected) trackButton.hidden = true; });
  audio.addEventListener('error', () => {
    if (audio.isConnected) trackStatus.textContent = 'The song couldn’t load. Reopen the card to try again.';
  });
  sheet.append(audio);
  trackControls.hidden = false;
  void playSong(audio);
}

function startInside(sheet) {
  typeVerse(sheet.querySelector('.music-verse [aria-hidden]'));
  if (card.stillOnly) { mediaControls.hidden = true; return; }
  const video = element('video');
  video.poster = mediaRoot + card.id + '.inside.webp';
  video.muted = video.defaultMuted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.disableRemotePlayback = true;
  video.setAttribute('aria-hidden', 'true');
  video.addEventListener('playing', () => {
    video.classList.add('playing');
    motion.textContent = 'Pause animation';
  });
  video.addEventListener('pause', () => { motion.textContent = 'Play animation'; });
  video.addEventListener('ended', () => { motion.textContent = 'Replay animation'; });
  video.addEventListener('error', () => {
    video.remove();
    if (sheet.isConnected) mediaControls.hidden = true;
  });
  video.src = mediaRoot + card.id + '.mp4';
  sheet.querySelector('.inside-artwork').append(video);
  motion.textContent = 'Play animation';
  mediaControls.hidden = true;
  if (!reduced.matches) video.play().catch(() => {});
}

function makeSheet(page) {
  const sheet = element('div', ['sheet sealed-sheet', 'sheet monogram', 'sheet monogram inside', 'sheet card-back'][page]);
  sheet.classList.add('music-turn-sheet');
  if (page === 0) {
    sheet.append(turnable(image('/assets/envelope-fully-sealed.webp', 'Closed HUGSLinks envelope', 960, 960), 'Open your sealed HUG'));
  } else if (page === 1) {
    const cover = turnable(image(mediaRoot + card.id + '.webp', card.title + ' · Moma and Poppa Bear'), 'Open the ' + card.title + ' card');
    if (card.coverCaption) cover.insertBefore(element('div','music-cover-caption',card.title),cover.querySelector('button'));
    sheet.append(cover);
  } else if (page === 2) {
    const artwork = element('div', 'inside-artwork');
    artwork.append(image(mediaRoot + card.id + '.inside.webp', 'Moma and Poppa Bear'));
    const verse = element('div', 'music-verse');
    const visible = element('span');
    visible.setAttribute('aria-hidden', 'true');
    verse.append(element('span', 'music-sr', card.verse), visible);
    const personal = element('p', '', note.value);
    personal.id = 'preview-personal';
    sheet.append(artwork);
    if (card.fullTrack) sheet.append(element('h3', 'music-song-title', card.title));
    sheet.append(verse, element('p', 'inside-greeting', card.message), personal);
  } else {
    sheet.append(image('/assets/hugs-signature-back.webp', 'HUGSCARDS signature back: Give a Hug. Get a Hug.', 900, 1200));
  }
  return sheet;
}

function go(page, initial = false) {
  if (paper.busy || page < 0 || page > 3 || (!initial && page === current)) return;
  const oldSheet = stage.querySelector('.sheet');
  const sheet = makeSheet(page);
  const restoreFocus = oldSheet?.contains(document.activeElement);
  clearTimeout(typeTimer);
  oldSheet?.querySelector('video')?.pause();
  stopSong();
  mediaControls.hidden = true;
  trackControls.hidden = true;
  const reveal = () => {
    oldSheet?.remove();
    stage.append(sheet);
    current = page;
    // The reveal runs synchronously during the tap/swipe, preserving mobile audio activation.
    if (page === 2 && dialog.open) prepareSong(sheet);
    previous.disabled = page === 0;
    previous.textContent = backLabels[page];
    next.textContent = nextLabels[page];
    get('page-count').textContent = pageNames[page];
    if (restoreFocus) next.focus({ preventScroll: true });
  };
  const after = () => { if (page === 2 && dialog.open && sheet.isConnected) startInside(sheet); };
  if (initial) reveal();
  else if(current===0 && page===1 && oldSheet){
    paper.openEnvelope(oldSheet.querySelector('.music-open-area'),{coverSrc:sheet.querySelector('img')?.src,openImage:openArtwork},reveal,after);
  } else paper.turn(oldSheet, page < current, reveal, after);
}

function advance() { go((current + 1) % pageNames.length); }

function openCard(design, purchase = null, giftPreview = false) {
  paper.cancel();
  clearTimeout(typeTimer);
  stopSong();
  stage.replaceChildren();
  card = design;
  purchasedCard = purchase;
  checkoutAttempt = undefined;
  orderStatus.textContent = '';
  dialog.classList.toggle('record-mode',recordMode());
  dialog.querySelector('.preview-nav').hidden=recordMode();
  trackControls.hidden=true;mediaControls.hidden=true;
  checkoutForm.hidden = Boolean(purchase) || !service.live || ownerMode;
  get('buy-music-card').disabled=false;
  get('buy-music-card').textContent=recordMode()?'Continue to checkout · $4.44':'Buy card · $4.44';
  get('buy-music-card').hidden=recordMode();
  get('record-order-summary').hidden=!recordMode();
  setRecordPurpose();
  if(!purchase && (recordMode()?service.live&&!ownerMode:!checkoutForm.hidden)) window.HugsVipCheckout?.mount(checkoutForm, get('buy-music-card'));
  checkoutForm.reset();
  get('personalization').hidden = Boolean(purchase)||recordMode();
  get('copy-music-card').textContent=recordMode()?'Copy private record link':'Copy private card link';
  get('open-my-music-cards').textContent=recordMode()?'My Cards · Music':'My Cards';
  get('open-my-music-cards').href=recordMode()?'/app/?music=1#saved':'/app/#saved';
  get('music-send-controls').hidden = !purchase;
  get('record-recipient-form').hidden = !(recordMode()&&purchase?.canAddRecipient);
  get('record-recipient-form').reset();
  get('record-recipient-result').hidden = !(recordMode()&&purchase?.recipientAssigned);
  renderRecipientNotice(purchase);
  get('copy-music-card').hidden = !purchase?.canShare;
  get('preview-title').textContent = card.title;
  note.value = purchase?.note ?? (drafts.get(card.id) || '');
  get('personalization').open = false;
  if (!dialog.open) dialog.showModal();
  if(recordMode()){
    setRecordPurpose();
    const summary=get('record-order-summary');summary.querySelector('strong').textContent=design.title+' · '+price.format(design.priceCents/100)+' USD';
    recordCleanup=mountRecord(stage,{design,purchase,giftPreview,request,onUnauthorized:()=>signIn(location.pathname+location.hash),onBuy:startRecordPurchase});
  }else go(0, true);
  const ownerHost=get('music-owner-test'); ownerHost.replaceChildren();
  if(ownerMode && !purchase && service.admin){
    window.HugsCardOwnerTest.mount({collection:'pass-the-mic',selected:()=>['knowledge-of-self','jedi-bearz-first-story-rap','they-cant-break-us-up'].indexOf(card.id),host:'music-owner-test',standalone:true});
  }
}

for (const [index, design] of cards.filter(item => !item.retired).sort((a,b)=>Number(b.id===RECORD_ID)-Number(a.id===RECORD_ID)).entries()) {
  const button = element('button', 'monogram card-choice');
  button.type = 'button';
  button.setAttribute('aria-label', 'Preview ' + design.title);
  const cover = element('div', 'cover');
  const art = image(mediaRoot + design.id + '.webp', '');
  if (index >= 4) art.loading = 'lazy';
  if(design.fullTrack&&!design.retired){const recordArt=element('div','record-catalog-cover');recordArt.append(recordCover(design));cover.append(recordArt);}else cover.append(art);
  cover.append(element('strong', '', design.title));
  if (design.fullTrack) {
    cover.append(element('span', 'music-price', price.format(design.priceCents / 100)));
    button.setAttribute('aria-label', 'Preview ' + design.title + ', ' + price.format(design.priceCents / 100));
  }
  button.append(cover);
  button.addEventListener('click', () => openCard(design));
  const tile = element('li');
  tile.append(button);
  get('music-cards').append(tile);
}

next.addEventListener('click', advance);
previous.addEventListener('click', () => go(current - 1));
get('close-preview').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  paper.cancel();
  clearTimeout(typeTimer);
  stage.querySelector('video')?.pause();
  stopSong();
  trackControls.hidden = true;
  stage.replaceChildren();
});
note.addEventListener('input', () => {
  if (!card) return;
  drafts.set(card.id, note.value);
  const personal = get('preview-personal');
  if (personal) personal.textContent = note.value;
});
motion.addEventListener('click', () => {
  const video = stage.querySelector('video');
  if (!video) return;
  if (!video.paused) {
    video.pause();
    return;
  }
  if (video.ended) video.currentTime = 0;
  video.play().catch(() => {});
});
async function playSong(audio) {
  if (!audio || !audio.isConnected || !dialog.open || current !== 2) return;
  trackStatus.textContent = purchasedCard ? '' : '30-second preview · Full track unlocks after purchase ($4.44).';
  trackButton.disabled = true;
  try {
    if (!audio.src) {
      if (!purchasedCard) throw Error('Preview unavailable.');
      const controller = new AbortController();
      audioFetch = controller;
      const parts = [];
      for (let start = 0; start < purchasedCard.chunks; start += 4) {
        const batch = await Promise.all(Array.from({ length: Math.min(4, purchasedCard.chunks - start) },
          (_, index) => request('audio', { id: purchasedCard.id, chunk: start + index, signal: controller.signal, complimentary:purchasedCard.complimentary })));
        parts.push(...batch);
      }
      if (controller.signal.aborted || !audio.isConnected) return;
      audioUrl = URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }));
      audio.src = audioUrl;
    }
    await audio.play();
  } catch (error) {
    if (error.status === 401) { signIn(location.pathname + location.hash); return; }
    if (error.name === 'AbortError') return;
    if (audio.isConnected && current === 2) { trackButton.hidden = false; trackButton.textContent = 'Enable sound'; trackStatus.textContent = 'Tap Enable sound if your browser blocks automatic playback.'; }
  } finally {
    if (audio.isConnected) trackButton.disabled = false;
  }
}
trackButton.addEventListener('click', () => {
  const audio = stage.querySelector('audio');
  if (!audio) return;
  if (!audio.paused) audio.pause();
  else if (!audio.ended) void playSong(audio);
});
soundButton.addEventListener('click', () => {
  sound = !sound;
  soundButton.setAttribute('aria-pressed', String(sound));
  soundButton.textContent = sound ? 'Sound on' : 'Sound off';
  const video = stage.querySelector('video');
  if (!video) return;
  video.muted = !sound;
  if (sound && video.paused) {
    if (video.ended) video.currentTime = 0;
    video.play().catch(() => {});
  }
});
stage.addEventListener('touchstart', event => {
  const finger = event.changedTouches[0];
  touch = { x: finger.clientX, y: finger.clientY };
}, { passive: true });
stage.addEventListener('touchcancel', () => { touch = null; });
stage.addEventListener('touchend', event => {
  if (recordMode() || !touch) return;
  const finger = event.changedTouches[0];
  const dx = finger.clientX - touch.x;
  const dy = finger.clientY - touch.y;
  touch = null;
  if (current === 0 && dy < -55 && Math.abs(dy) > Math.abs(dx)) advance();
  else if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
    if (dx < 0) advance();
    else go(current - 1);
  }
}, { passive: true });
reduced.addEventListener('change', () => {
  if (recordMode() || !reduced.matches || current !== 2) return;
  stage.querySelector('video')?.pause();
  clearTimeout(typeTimer);
  const verse = stage.querySelector('.music-verse [aria-hidden]');
  if (verse) verse.textContent = card.verse;
});

checkoutForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (card.retired || purchasedCard || !service.live || ownerMode) return;
  const returnTo = '/app/pass-the-mic.html?card=' + encodeURIComponent(card.id);
  if (!token()) { signIn(returnTo); return; }
  const button = recordMode()?stage.querySelector('.record-buy'):get('buy-music-card');
  if(!button||button.disabled)return;
  const self=recordMode();
  const draft = { trackId: card.id, recipient: self?'':get('music-recipient').value.trim(), note: self?'':note.value.trim(), ...(self?{purpose:'self'}:{}) };
  Object.assign(draft,window.HugsVipCheckout?.optIn(checkoutForm,draft)?.fields);
  const fingerprint = JSON.stringify(draft);
  if (checkoutAttempt?.fingerprint !== fingerprint) checkoutAttempt = { fingerprint, id: crypto.randomUUID() };
  button.disabled = true;
  orderStatus.textContent = 'Opening checkout…';
  try {
    const { url } = await request('checkout', { method: 'POST', payload: { ...draft, requestId: checkoutAttempt.id } });
    const checkoutUrl = new URL(url);
    if (checkoutUrl.origin === location.origin || checkoutUrl.origin === 'https://checkout.stripe.com') location.assign(url);
  } catch (error) {
    if (error.status === 401) { signIn(returnTo); }
    else orderStatus.textContent = error.message;
    if (error.status === 409) checkoutAttempt = undefined;
  } finally { button.disabled = false; }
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
    orderStatus.textContent = recordMode()?'Private record link copied. Only authorized accounts can open it.':'Private card link copied. Your recipient opens it with their verified email.';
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
    if (!design) throw Error('This music card is unavailable.');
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
const selected = cards.find(design => !design.retired && design.id === new URLSearchParams(location.search).get('card'));
const complimentaryId=new URLSearchParams(location.hash.slice(1)).get('complimentary');
if (uuid.test(complimentaryId || '')) await openPurchasedCard(complimentaryId,true);
else if (uuid.test(privateId || '')) await openPurchasedCard(privateId);
else if (selected) openCard(selected,null,selected.fullTrack && location.hostname.startsWith('deploy-preview-') && new URLSearchParams(location.search).get('package')==='preview');
