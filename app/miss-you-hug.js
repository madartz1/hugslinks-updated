'use strict';

const pages = [...document.querySelectorAll('[data-page]')];
const get = id => document.getElementById(id);
const labels = ['Cover', 'Inside', 'Back'];
const actions = ['Open card', 'Turn to back', 'Replay card'];
let page = 0;

function showPage(index) {
  page = index;
  pages.forEach((section, position) => { section.hidden = position !== page; });
  get('previous-page').disabled = page === 0;
  get('next-page').textContent = actions[page];
  get('page-status').textContent = labels[page] + ' · ' + (page + 1) + ' of ' + pages.length;
}

function showNote(value) {
  get('personal-note').textContent = value;
  get('personal-note').hidden = !value;
}

get('previous-page').onclick = () => showPage(Math.max(0, page - 1));
get('next-page').onclick = () => showPage((page + 1) % pages.length);

function syncSharedNote() {
  const incoming = new URLSearchParams(location.hash.slice(1));
  const isSharedCard = incoming.get('open') === '1';
  get('send').hidden = isSharedCard;
  showNote(isSharedCard ? (incoming.get('note') || '').slice(0, 350) : get('note').value.trim());
}
syncSharedNote();
window.addEventListener('hashchange', syncSharedNote);

get('note').oninput = event => showNote(event.target.value.trim());
get('share-card').onclick = async () => {
  const url = new URL('/app/miss-you-hug.html', location.origin);
  const hash = new URLSearchParams({ open: '1' });
  const note = get('note').value.trim();
  if (note) hash.set('note', note);
  url.hash = hash.toString();
  const share = { title: 'I Miss You · HUGSLinks', url: url.href };
  const status = get('share-status');
  try {
    if (navigator.share) {
      await navigator.share(share);
      status.textContent = 'Share options opened.';
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url.href);
    status.textContent = 'Card link copied. Paste it into an email or text.';
  } catch {
    const field = get('share-link');
    field.value = url.href;
    field.hidden = false;
    get('share-label').hidden = false;
    field.select();
  }
};
