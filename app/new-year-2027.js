'use strict';

import { cards } from './new-year-2027-cards.mjs?v=stack18';

const get = id => document.getElementById(id);
const cardList = get('renewal-cards');
const preview = get('card-preview');
const title = get('preview-title');
const pages = get('preview-pages');
const count = get('page-count');
const previous = get('previous-page');
const next = get('next-page');
const note = get('message');
const checkout = get('renewal-checkout');
const delivery = get('delivery');
const checkoutStatus = get('checkout-status');
const envelope = get('open-renewal-envelope');
const notes = new Map();
const pageNames = ['Cover', 'Inside', 'Back cover'];
let selected;
let page = -1;
let recipientView = false;
let recipientToken = '';
let senderToken = '';
let recordOpen = false;
let checkoutReady = false;
let finishMessage = () => {};
let turning = false, transitionTimer = 0, storyVersion = 0;
let recipientNames = '';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motionControls = get('renewal-motion-controls');
const motionToggle = get('renewal-motion-toggle');
const motionReplay = get('renewal-motion-replay');


function imageFor(card, lazy = false) {
  const image = document.createElement('img');
  image.src = '/assets/seasonal/new-year-2027/' + card.id + '.webp?v=portrait';
  image.alt = card.art;
  if (lazy) image.loading = 'lazy';
  image.width = 800;
  image.height = 1000;
  return image;
}

const insideDescriptions = {
  "midnight-in-the-city": "HUGS Bear in matching black streetwear joggers reaching out for a hug beneath a heart-shaped blue firework on a snowy New York rooftop.",
  "more-life-more-love": "Two penguins cuddle beneath rooftop lanterns and fireworks, with two feet each and two mugs of cocoa.",
  "same-group-chat": "The streetwear turkey and two friends laughing together in a colorful city diner.",
  "a-fresh-start": "A person walking toward a golden sunrise through a mural-painted city street.",
  "good-on-your-block": "Two neighbors share a hot drink across a warmly lit bodega counter.",
  "across-the-miles": "A smiling woman talking on the phone beside a snowy apartment window.",
  "small-steps-count": "Footprints and fresh green shoots on a snowy sidewalk at sunrise.",
  "if-midnight-feels-quiet": "A person relaxing with a warm mug and blanket in a cozy armchair beside a city window.",
  "save-me-a-cup": "Two penguins cuddle beside their cocoa on a snowy city park bench.",
  "new-year-same-me": "A stylish turkey enjoys pancakes and coffee in a warmly lit city diner.",
  "another-year-with-you": "A couple lean into one another on a park bench overlooking the city at sunrise.",
  "make-room-for-peace": "A sunlit rooftop garden bench overlooking the city with a peaceful perched pigeon.",
  "for-the-ones-up-late": "An overnight worker rests with a thermos beside a sunrise-lit window.",
  "a-seat-at-the-table": "A joyful multigenerational family passes a dish toward a welcoming place setting.",
  "healing-takes-time": "A cozy armchair, red blanket and cup of tea beside a peaceful city window.",
  "protect-your-peace": "A quiet garden bench beside a brick wall with a glowing heart mural.",
  "here-is-to-the-good": "Friends toast with colorful citrus drinks at a rooftop celebration under fireworks.",
  "keep-taking-your-shot": "A basketball player preparing to shoot on a city court at sunrise."
};
function insideImageFor(card) {
  const image = document.createElement('img');
  image.src = '/assets/seasonal/new-year-2027/' + card.id + '-inside.webp' + (card.id === 'midnight-in-the-city' ? '?v=pants-2' : card.id === 'more-life-more-love' ? '?v=penguin-2' : '');
  image.alt = insideDescriptions[card.id];
  image.width = 800;
  image.height = 1000;
  return image;
}

function coverFor(card, lazy = false) {
  const cover = document.createElement('div');
  cover.className = 'cover';
  const words = document.createElement('strong');
  words.textContent = card.title;
  cover.append(imageFor(card, lazy), words);
  return cover;
}

function typeGreeting(element, text) {
  if (reducedMotion.matches) { element.textContent = text; return () => {}; }
  const graphemes = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(x=>x.segment)
    : Array.from(text);
  let i = 0, timer;
  element.textContent = '';
  function tick() {
    if (!element.isConnected) return;
    const char = graphemes[i++];
    element.textContent += char;
    if (i < graphemes.length) timer = setTimeout(tick, /[.!?…]/.test(char) ? 200 : /[,;]/.test(char) ? 130 : 56);
  }
  timer = setTimeout(tick, 100);
  return () => { clearTimeout(timer); element.textContent = text; };
}

function makeSheet(index) {
  const sheet = document.createElement('div');
  sheet.className = index === 2 ? 'sheet card-back' : index === -1 ? 'sheet sealed-sheet' : 'sheet monogram';
  if (index === -1) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'envelope-button';
    button.setAttribute('aria-label', 'Open your sealed HUG');
    const img = document.createElement('img');
    img.src = '/assets/envelope-fully-sealed.webp'; img.alt = 'Closed HUGSLinks navy and gold envelope';
    img.width = img.height = 960;
    button.append(img); button.addEventListener('click', advance); sheet.append(button);
  } else if (index === 0) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'cover-turn';
    button.setAttribute('aria-label', 'Open the ' + selected.title + ' card');
    button.append(imageFor(selected)); button.addEventListener('click', advance); sheet.append(button);
  } else if (index === 1) {
    sheet.classList.add('inside');
    const greeting = document.createElement('p'); greeting.className = 'inside-greeting';
    greeting.textContent = selected.wish;
    const personal = document.createElement('p'); personal.id = 'preview-personal';
    personal.textContent = note.value;
    const names = document.createElement('p'); names.className='recipient-names'; names.textContent=recipientNames; names.hidden=!recipientNames;
    const artwork = document.createElement('div'); artwork.className = 'inside-artwork';
    artwork.append(insideImageFor(selected)); sheet.append(artwork, greeting, names, personal);
  } else {
    const back = document.createElement('img');
    back.src = '/assets/hugs-signature-back.webp';
    back.width=900;back.height=1200;
    back.alt = 'HUGSCARDS signature navy and gold back: Give a Hug. Get a Hug.';
    sheet.append(back);
  }
  return sheet;
}
const renewalOpenArt=new Image();renewalOpenArt.src='https://hugslinks-card-app.netlify.app/assets/anniversary/envelope-open.webp';
function clearMotion() {
  clearTimeout(transitionTimer);
  pages.querySelectorAll('.renewal-turn-ghost,.hugs-connection-fx').forEach(node=>node.remove());
  pages.querySelector('video')?.pause();
  finishMessage(); finishMessage = () => {};
  turning=false; motionControls.hidden=true;
}
function farewell(sheet) {
  if (reducedMotion.matches) return;
  for(let i=0;i<6;i++){
    const heart=document.createElement('span');heart.className='renewal-farewell-heart';
    heart.setAttribute('aria-hidden','true');heart.textContent='♥';
    heart.style.left=(13+i*15)+'%';heart.style.animationDelay=(i*.13)+'s';
    sheet.append(heart);
  }
}
function updateNav() {
  count.textContent = page === -1 ? 'Sealed envelope' : pageNames[page] + ' · ' + (page + 1) + ' of 3';
  previous.disabled = page < 0;
  previous.textContent = ['Back','Envelope','Cover','Inside'][page+1];
  next.textContent = ['Open Your HUG','Read inside','Back cover','Read again'][page+1];
}
function showPage(index, initial=false) {
  if(!selected||turning||index< -1||index>2) return;
  const oldPage=page, old=pages.querySelector('.sheet');
  if(!initial&&oldPage===-1&&index===0&&old&&!reducedMotion.matches){
    const cover=imageFor(selected);const fx=hugsSignatureMotion(old,{coverSrc:cover.src,openImage:renewalOpenArt});
    if(fx){turning=true;transitionTimer=setTimeout(()=>{if(!preview.open)return;turning=false;showPage(index,true);hugsSignatureMotion(pages,{hearts:false});},1400);return;}
  }
  finishMessage(); finishMessage=()=>{};
  pages.querySelector('video')?.pause();motionControls.hidden=true;
  page=index;
  const sheet=makeSheet(index);
  const animate=!initial&&!reducedMotion.matches&&!!old;
  let ghost=null;
  if(animate){
    ghost=old.cloneNode(true);
    ghost.querySelectorAll('video').forEach(v=>v.remove());
    ghost.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
    ghost.querySelectorAll('button').forEach(e=>{e.disabled=true;e.tabIndex=-1});
    ghost.setAttribute('aria-hidden','true');ghost.inert=true;
    ghost.classList.add('renewal-turn-ghost');
    if(index===0&&oldPage===-1){ghost.classList.add('envelope-out');sheet.classList.add('envelope-in');}
    else ghost.classList.add(index<oldPage?'turn-back':'turn-forward');
    turning=true;
  }
  pages.replaceChildren(sheet);
  if(ghost)pages.append(ghost);
  updateNav();
  const version=++storyVersion;
  const reveal=()=>{
    if(version!==storyVersion||!preview.open)return;
    ghost?.remove();sheet.classList.remove('envelope-in');turning=false;
    if(page===1){playInsideArtwork(sheet.querySelector('.inside-artwork'),selected.id);finishMessage=typeGreeting(sheet.querySelector('.inside-greeting'),selected.wish);}
    if(page===2)farewell(sheet);
    if(!initial&&index!==-1)hugsSignatureMotion(sheet,{hearts:false});
  };
  if(animate)transitionTimer=setTimeout(reveal,700);
  else queueMicrotask(reveal);
}

function playInsideArtwork(artwork, id) {
  const video = document.createElement('video');
  video.defaultMuted = video.muted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.disableRemotePlayback = true;
  video.setAttribute('aria-hidden', 'true');
  video.addEventListener('playing', () => { video.classList.add('playing');motionToggle.textContent='Pause animation'; });
  video.addEventListener('pause', () => { motionToggle.textContent=video.ended?'Play animation':'Resume animation'; });
  video.addEventListener('ended', () => { motionToggle.textContent='Play animation'; });
  video.addEventListener('error', () => { video.remove();motionControls.hidden=true; });
  video.src = '/assets/seasonal/new-year-2027/' + id + '-inside.mp4' + (id === 'midnight-in-the-city' ? '?v=pants-2' : id === 'more-life-more-love' ? '?v=penguin-2' : '');
  artwork.append(video);motionControls.hidden=false;
  motionToggle.textContent='Play animation';
  if(!reducedMotion.matches)video.play().catch(()=>{motionToggle.textContent='Play animation';});
}
motionToggle.addEventListener('click',()=>{const v=pages.querySelector('video');if(!v)return;if(v.paused){if(v.ended)v.currentTime=0;v.play().catch(()=>{});}else v.pause();});
motionReplay.addEventListener('click',()=>{const v=pages.querySelector('video');if(v){v.currentTime=0;v.play().catch(()=>{});}});
function advance() {
  if(turning)return;
  if(page===-1&&recordOpen){
    recordOpen=false;
    request({body:{action:'record-open',token:recipientToken}}).catch(()=>{recordOpen=true;});
  }
  showPage(page===2?-1:page+1);
}

function previewCard(card) {
  clearMotion();
  selected = card;
  title.textContent = card.title;
  note.value = notes.get(card.id) || '';
  get('personalization').open = false;
  checkout.hidden = recipientView || !checkoutReady;
  if (!preview.open) preview.showModal();
  showPage(-1,true);
}

for (const [index, card] of cards.entries()) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'monogram card-choice';
  button.setAttribute('aria-label', 'Preview ' + card.title);
  button.append(coverFor(card, index >= 4));
  button.addEventListener('click', () => previewCard(card));
  item.append(button);
  cardList.append(item);
}

get('close-preview').addEventListener('click', () => preview.close());
preview.addEventListener('close', () => {
  if (preview.open) return;
  storyVersion++; clearMotion();
});
previous.addEventListener('click', () => showPage(page - 1));
next.addEventListener('click', advance);
let touchStart=null;
pages.addEventListener('touchstart',e=>{const t=e.changedTouches[0];touchStart={x:t.clientX,y:t.clientY};},{passive:true});
pages.addEventListener('touchend',e=>{if(!touchStart)return;const t=e.changedTouches[0],dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y;touchStart=null;if(page===-1&&dy< -55)advance();else if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)){if(dx<0)advance();else showPage(page-1);}},{passive:true});
note.addEventListener('input', () => {
  notes.set(selected.id, note.value);
  const personal = get('preview-personal');
  if (personal) {
    personal.textContent = note.value;
  }
});

const direct = cards.find(card => card.id === new URLSearchParams(location.search).get('card'));
if (direct && !/[#&](?:open|sent|hug|complimentary|buyer)=/.test(location.hash) && !new URLSearchParams(location.search).has('session_id')) previewCard(direct);

const live = location.origin === 'https://hugslinks.com';
const params = new URLSearchParams(location.search);
const hash = new URLSearchParams(location.hash.slice(1));
function accountSession() {
  try { return JSON.parse(sessionStorage.getItem('hugs-card-sender') || 'null')?.session || ''; }
  catch { return ''; }
}
async function request({body, query = '', complimentary = false} = {}) {
  const endpoint = complimentary
    ? '/.netlify/functions/admin-send-birthday-hug'
    : 'https://hugslinks-card-app.netlify.app/.netlify/functions/new-year-2027-live';
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  if (accountSession()) headers.Authorization = 'Bearer ' + accountSession();
  if (body?.card !== undefined) {
    const vip = window.HugsVipCheckout?.optIn(checkout, body);
    Object.assign(headers, vip?.headers);
    Object.assign(body, vip?.fields);
  }
  const response = await fetch(endpoint + query, {
    method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', referrerPolicy: 'no-referrer'
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The card service is unavailable.');
  return result;
}
function setLink(id, href) {
  const link = get(id);
  link.href = href;
  link.hidden = false;
}
function showDelivery(text) {
  delivery.hidden = false;
  get('delivery-status').textContent = text;
}
async function finishPayment() {
  showDelivery('Confirming your order…');
  get('retry-delivery').hidden = true;
  try {
    const result = await request({body:{action:'finish', session:params.get('session_id'), buyer:hash.get('buyer')}});
    setLink('view-delivery', result.senderLink || result.link);
    if (result.recipientPhone) setLink('text-delivery', window.hugsCardTextUrl(result.recipientPhone, result.link));
    showDelivery(result.recipientEmailed ? 'Your HUG and receipt were accepted for email delivery.' : 'Your receipt was accepted for email delivery. Share by text to send your HUG.');
    history.replaceState(null, '', location.pathname);
  } catch (error) {
    showDelivery(error.message);
    get('retry-delivery').hidden = false;
  }
}
function showSenderStatus(result) {
  const opening = result.openedAt ? 'Card link opened on ' + new Date(result.openedAt).toLocaleString() + '.' : 'No card opens recorded yet.';
  showDelivery((result.emailAccepted ? 'Email accepted for delivery. ' : '') + opening);
  setLink('view-delivery', result.shareLink);
  get('view-delivery').textContent = 'Open the recipient link to share';
}
async function loadDelivery() {
  const complimentary = hash.has('complimentary');
  recipientToken = hash.get('open') || '';
  senderToken = hash.get('sent') || '';
  const traditional = hash.get('hug');
  const token = hash.get('complimentary') || traditional || recipientToken || senderToken;
  if (!/^[a-f0-9-]{36}$/i.test(token || '')) {
    showDelivery('This HUG link is unavailable.');
    return;
  }
  if ((complimentary || traditional) && !accountSession()) {
    sessionStorage.setItem(complimentary ? 'hugs-pending-complimentary' : 'hugs-pending-traditional', JSON.stringify({collection:'new-year-2027',token}));
    location.replace('/app/#account');
    return;
  }
  recipientView = true;
  cardList.hidden = true;
  try {
    const result = recipientToken || senderToken
      ? await request({body:{action:senderToken?'open-sent':'open-guest',token}})
      : await request({query:'?hug='+encodeURIComponent(token),complimentary});
    const {card} = result;
    if (!Number.isInteger(card?.card) || !cards[card.card] || (complimentary && card.collection !== 'new-year-2027')) throw new Error('This HUG could not be found.');
    selected = cards[card.card];
    notes.set(selected.id, card.message);
    const greeting = [card.recipient ? 'For '+card.recipient : '', card.sender ? 'From '+card.sender : ''].filter(Boolean).join(' · ');
    recipientNames=greeting;
    get('delivery-greeting').textContent = greeting;
    get('received-envelope').hidden=false;
    get('personalization').hidden=true;
    recordOpen = !!(recipientToken && result.tracksOpens);
    if (senderToken) showSenderStatus(result);
    if (recipientToken) {
      get('save-received').hidden=false;
      get('save-received').addEventListener('click', () => {
        sessionStorage.setItem('hugs-pending-traditional',JSON.stringify({collection:'new-year-2027',token:recipientToken}));
      });
    }
    previewCard(selected);
  } catch (error) {
    showDelivery(error.message);
  }
}
envelope.addEventListener('click', () => { if(selected) previewCard(selected); });
checkout.addEventListener('submit', async event => {
  event.preventDefault();
  if (!checkoutReady || !selected || recipientView) return;
  const button = get('buy-renewal');
  button.disabled = true;
  checkoutStatus.textContent = 'Opening secure checkout…';
  try {
    const data = Object.fromEntries(new FormData(checkout));
    const result = await request({body:{...data,card:cards.indexOf(selected),color:'navy',message:note.value,guestPreview:true,trackOpens:true}});
    const url = new URL(result.url);
    if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Checkout link is unavailable.');
    location.assign(url.href);
  } catch (error) {
    checkoutStatus.textContent = error.message;
    button.disabled = false;
  }
});
get('retry-delivery').addEventListener('click',finishPayment);
if (live) {
  window.addEventListener('hashchange', () => {
    const route = new URLSearchParams(location.hash.slice(1));
    if (['open','sent','hug','complimentary'].some(key=>route.has(key))) location.reload();
  });
  if (['open','sent','hug','complimentary'].some(key=>hash.has(key))) loadDelivery();
  else if (params.has('session_id') && hash.has('buyer')) finishPayment();
  else request({query:'?availability=1'}).then(({enabled})=>{
    checkoutReady = enabled === true;
    if (selected) checkout.hidden = !checkoutReady;
  }).catch(()=>{});
  window.HugsVipCheckout?.mount(checkout,get('buy-renewal'));
}

