import { cards } from './pass-the-mic-cards.mjs?v=1';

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

function startInside(sheet) {
  typeVerse(sheet.querySelector('.music-verse [aria-hidden]'));
  const video = element('video');
  video.poster = mediaRoot + card.id + '.inside.webp';
  video.muted = video.defaultMuted = !sound;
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
  mediaControls.hidden = false;
  if (!reduced.matches) video.play().catch(() => {});
}

function makeSheet(page) {
  const sheet = element('div', ['sheet sealed-sheet', 'sheet monogram', 'sheet monogram inside', 'sheet card-back'][page]);
  sheet.classList.add('music-turn-sheet');
  if (page === 0) {
    sheet.append(turnable(image('/assets/envelope-fully-sealed.webp', 'Closed HUGSLinks envelope', 960, 960), 'Open your sealed HUG'));
  } else if (page === 1) {
    sheet.append(turnable(image(mediaRoot + card.id + '.webp', card.title + ' · Moma and Poppa Bear'), 'Open the ' + card.title + ' card'));
  } else if (page === 2) {
    const artwork = element('div', 'inside-artwork');
    artwork.append(image(mediaRoot + card.id + '.inside.webp', 'Moma and Poppa Bear'));
    const verse = element('div', 'music-verse');
    const visible = element('span');
    visible.setAttribute('aria-hidden', 'true');
    verse.append(element('span', 'music-sr', card.verse), visible);
    const personal = element('p', '', note.value);
    personal.id = 'preview-personal';
    sheet.append(artwork, verse, element('p', 'inside-greeting', card.message), personal);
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
  mediaControls.hidden = true;
  const reveal = () => {
    oldSheet?.remove();
    stage.append(sheet);
    current = page;
    previous.disabled = page === 0;
    previous.textContent = backLabels[page];
    next.textContent = nextLabels[page];
    get('page-count').textContent = pageNames[page];
    if (restoreFocus) next.focus({ preventScroll: true });
  };
  const after = () => { if (page === 2 && dialog.open && sheet.isConnected) startInside(sheet); };
  if (initial) reveal();
  else paper.turn(oldSheet, page < current, reveal, after);
}

function advance() { go((current + 1) % pageNames.length); }

function openCard(design) {
  card = design;
  get('preview-title').textContent = card.title;
  note.value = drafts.get(card.id) || '';
  get('personalization').open = false;
  if (!dialog.open) dialog.showModal();
  go(0, true);
}

for (const [index, design] of cards.entries()) {
  const button = element('button', 'monogram card-choice');
  button.type = 'button';
  button.setAttribute('aria-label', 'Preview ' + design.title);
  const cover = element('div', 'cover');
  const art = image(mediaRoot + design.id + '.webp', '');
  if (index >= 4) art.loading = 'lazy';
  cover.append(art, element('strong', '', design.title));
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
  if (!touch) return;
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
  if (!reduced.matches || current !== 2) return;
  stage.querySelector('video')?.pause();
  clearTimeout(typeTimer);
  const verse = stage.querySelector('.music-verse [aria-hidden]');
  if (verse) verse.textContent = card.verse;
});

const selected = cards.find(design => design.id === new URLSearchParams(location.search).get('card'));
if (selected) openCard(selected);
