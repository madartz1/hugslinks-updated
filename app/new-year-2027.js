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
let page = 0;
let recipientView = false;
let recipientToken = '';
let senderToken = '';
let recordOpen = false;
let checkoutReady = false;
let finishMessage = () => {};

function imageFor(card, lazy = false) {
  const image = document.createElement('img');
  image.src = '/assets/seasonal/new-year-2027/' + card.id + '.webp?v=portrait';
  image.alt = card.art;
  if (lazy) image.loading = 'lazy';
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

function showPage(index) {
  finishMessage();
  pages.querySelector('video')?.pause();
  page = index;
  const sheet = document.createElement('div');
  sheet.className = page === 2 ? 'sheet card-back' : 'sheet monogram';
  if (page === 0) {
    sheet.append(imageFor(selected));
  } else if (page === 1) {
    sheet.classList.add('inside');
    const greeting = document.createElement('p');
    greeting.className = 'inside-greeting';
    greeting.textContent = selected.wish;
    const personal = document.createElement('p');
    personal.id = 'preview-personal';
    personal.textContent = note.value;
    const artwork = document.createElement('div');
    artwork.className = 'inside-artwork';
    artwork.append(imageFor(selected));
    sheet.append(artwork, greeting, personal);
  } else {
    const back = document.createElement('img');
    back.src = '/assets/hugs-card-back.webp';
    back.alt = 'HUGSCARDS house and heart on a navy back cover';
    sheet.append(back);
  }
  pages.replaceChildren(sheet);
  if (page === 1) {
    playInsideArtwork(sheet.querySelector('.inside-artwork'), selected.id);
    finishMessage = typeCardMessage(sheet.querySelector('.inside-greeting'), get('preview-personal'));
  }
  count.textContent = pageNames[page] + ' · ' + (page + 1) + ' of 3';
  previous.disabled = page === 0;
  previous.textContent = ['Back', 'Cover', 'Inside'][page];
  next.textContent = ['Read inside', 'Back cover', 'Read again'][page];
}

function playInsideArtwork(artwork, id) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const video = document.createElement('video');
  video.defaultMuted = video.muted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.disableRemotePlayback = true;
  video.setAttribute('aria-hidden', 'true');
  video.addEventListener('playing', () => video.classList.add('playing'), { once: true });
  video.addEventListener('error', () => video.remove());
  video.src = '/assets/seasonal/new-year-2027/' + id + '.mp4';
  artwork.append(video);
  video.play().catch(() => video.remove());
}

function previewCard(card) {
  selected = card;
  title.textContent = card.title;
  note.value = notes.get(card.id) || '';
  get('personalization').open = false;
  checkout.hidden = recipientView || !checkoutReady;
  showPage(0);
  if (!preview.open) preview.showModal();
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
  finishMessage();
  pages.querySelector('video')?.pause();
});
previous.addEventListener('click', () => showPage(page - 1));
next.addEventListener('click', () => showPage((page + 1) % pageNames.length));
note.addEventListener('input', () => {
  notes.set(selected.id, note.value);
  const personal = get('preview-personal');
  if (personal) {
    finishMessage();
    personal.textContent = note.value;
  }
});

const direct = cards.find(card => card.id === new URLSearchParams(location.search).get('card'));
if (direct) previewCard(direct);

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
    get('delivery-greeting').textContent = greeting;
    get('received-envelope').hidden=false;
    get('personalization').hidden=true;
    recordOpen = result.tracksOpens;
    if (senderToken) showSenderStatus(result);
    if (recipientToken) {
      get('save-received').hidden=false;
      get('save-received').addEventListener('click', () => {
        sessionStorage.setItem('hugs-pending-traditional',JSON.stringify({collection:'new-year-2027',token:recipientToken}));
      });
    }
  } catch (error) {
    showDelivery(error.message);
  }
}
envelope.addEventListener('click', () => {
  previewCard(selected);
  if (recordOpen) {
    recordOpen=false;
    request({body:{action:'record-open',token:recipientToken}}).catch(()=>{recordOpen=true;});
  }
});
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
