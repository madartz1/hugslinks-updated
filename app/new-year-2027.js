'use strict';

const cards = [
  {
    id: 'room-for-good',
    title: 'May This Year Make Room for Good',
    wish: 'I hope you find one small thing to look forward to this week, and another after that. There’s room for good things to find you again.',
    art: 'A golden window in the New York skyline just before sunrise'
  },
  {
    id: 'gentle-year',
    title: 'May This Year Be Gentle With You',
    wish: 'I hope your body gets the rest it asks for, your heart gets time to heal, and someone brings you dinner on a day when even deciding what to eat feels like too much.',
    art: 'Two bears leaning against each other on a snowy park bench'
  },
  {
    id: 'keep-the-light',
    title: 'Keep a Little Light for Yourself',
    wish: 'You’ve spent so much time showing up for others. I hope this is the year you save a little time, a little quiet, and a little kindness for yourself. Say it with me: I can begin again at my own pace.',
    art: 'A candle burning beside a snow-covered evergreen sprig'
  },
  {
    id: 'here-is-to-us',
    title: 'Here’s to Who We’re Becoming',
    wish: 'I’m glad we’re still figuring things out together. This year, let’s make more time for long talks, small wins, and a cup of something warm.',
    art: 'Two bears raising mugs beside a warm café window'
  }
];

const get = id => document.getElementById(id);
const cardList = get('renewal-cards');
const preview = get('card-preview');
const title = get('preview-title');
const pages = get('preview-pages');
const count = get('page-count');
const previous = get('previous-page');
const next = get('next-page');
const note = get('personal-note');
const notes = new Map();
const pageNames = ['Cover', 'Inside', 'Back cover'];
let selected;
let page = 0;

function imageFor(card) {
  const image = document.createElement('img');
  image.src = '/assets/seasonal/new-year-2027/' + card.id + '.webp';
  image.alt = card.art;
  image.width = 627;
  image.height = 627;
  return image;
}

function coverFor(card) {
  const cover = document.createElement('div');
  cover.className = 'cover';
  const words = document.createElement('strong');
  words.textContent = card.title;
  cover.append(imageFor(card), words);
  return cover;
}

function showPage(index) {
  page = index;
  const sheet = document.createElement('div');
  sheet.className = page === 2 ? 'sheet card-back' : 'sheet monogram';
  if (page === 0) {
    sheet.append(coverFor(selected));
  } else if (page === 1) {
    sheet.classList.add('inside');
    const greeting = document.createElement('p');
    greeting.className = 'inside-greeting';
    greeting.textContent = selected.wish;
    const personal = document.createElement('p');
    personal.id = 'preview-personal';
    personal.textContent = note.value;
    sheet.append(imageFor(selected), greeting, personal);
  } else {
    const back = document.createElement('img');
    back.src = '/assets/hugs-card-back.webp';
    back.alt = 'HUGSCARDS house and heart on a navy back cover';
    sheet.append(back);
  }
  pages.replaceChildren(sheet);
  count.textContent = pageNames[page] + ' · ' + (page + 1) + ' of 3';
  previous.disabled = page === 0;
  next.textContent = ['Read inside', 'See back cover', 'Read again'][page];
}

function previewCard(card) {
  selected = card;
  title.textContent = card.title;
  note.value = notes.get(card.id) || '';
  showPage(0);
  preview.showModal();
}

for (const card of cards) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'monogram card-choice';
  button.setAttribute('aria-label', 'Preview ' + card.title);
  button.append(coverFor(card));
  button.addEventListener('click', () => previewCard(card));
  item.append(button);
  cardList.append(item);
}

get('close-preview').addEventListener('click', () => preview.close());
previous.addEventListener('click', () => showPage(page - 1));
next.addEventListener('click', () => showPage((page + 1) % pageNames.length));
note.addEventListener('input', () => {
  notes.set(selected.id, note.value);
  const personal = get('preview-personal');
  if (personal) personal.textContent = note.value;
});

const direct = cards.find(card => card.id === new URLSearchParams(location.search).get('card'));
if (direct) previewCard(direct);
