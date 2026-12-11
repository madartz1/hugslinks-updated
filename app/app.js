'use strict';
const winterActive=Date.now()<Date.parse("2027-01-02T05:00:00Z");
if(!winterActive)document.querySelectorAll('[data-winter-promotion]').forEach(el=>el.remove());
const featuredCards = [
  {"id": "birthday-hugs-0", "type": "ready", "title": ["You Make Getting Older Look Suspiciously Good.", "You Make Getting Older Look Suspiciously Good."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["A funny birthday card for a friend.", "Una tarjeta de cumpleaños divertida para una amistad."], "image": "/assets/birthday-hugs/card-01.webp", "url": "/app/birthday-hugs.html?card=0&preview=1", "topics": ["birthday", "funny"]},
  {"id": "birthday-hugs-3", "type": "ready", "title": ["Big Birthday Hugs, Little Legend.", "Big Birthday Hugs, Little Legend."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["A birthday hug for a little legend.", "Un abrazo de cumpleaños para una pequeña leyenda."], "image": "/assets/birthday-hugs/card-04.webp", "url": "/app/birthday-hugs.html?card=3&preview=1", "topics": ["birthday", "love"]},
  {"id": "birthday-hugs-4", "type": "ready", "title": ["Different Zip Codes. Same Birthday Chaos.", "Different Zip Codes. Same Birthday Chaos."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["A birthday laugh for a friend far away.", "Una risa de cumpleaños para alguien que vive lejos."], "image": "/assets/birthday-hugs/card-05.webp", "url": "/app/birthday-hugs.html?card=4&preview=1", "topics": ["birthday", "funny", "thinking-of-you"]},
  {"id": "birthday-hugs-2", "type": "ready", "title": ["Your Birthday Has Main Character Energy.", "Your Birthday Has Main Character Energy."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["A big cheer for their big day.", "Un gran festejo para su gran día."], "image": "/assets/birthday-hugs/card-03.webp", "url": "/app/birthday-hugs.html?card=2&preview=1", "topics": ["birthday", "encouragement"]},
  {"id": "thinking-of-you-11", "type": "ready", "title": ["Your Address Can Change. I’m Still Here.", "Your Address Can Change. I’m Still Here."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Support for someone facing a move.", "Apoyo para alguien que se está mudando."], "image": "/assets/thinking-of-you/card-12.webp", "url": "/app/thinking-of-you.html?card=11&preview=1", "topics": ["thinking-of-you", "encouragement", "family"]},
  {"id": "thinking-of-you-0", "type": "ready", "title": ["I Put the Group Chat in Timeout", "I Put the Group Chat in Timeout"], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Take a breather from the family group chat.", "Un respiro del chat familiar."], "image": "/assets/thinking-of-you/card-01.webp", "url": "/app/thinking-of-you.html?card=0&preview=1", "topics": ["thinking-of-you", "funny", "family"]},
  {"id": "thinking-of-you-5", "type": "ready", "title": ["Take Your Time. The Kettle’s On.", "Take Your Time. The Kettle’s On."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Make space for a friend who needs time.", "Dale tiempo a alguien que lo necesita."], "image": "/assets/thinking-of-you/card-06.webp", "url": "/app/thinking-of-you.html?card=5&preview=1", "topics": ["thinking-of-you", "encouragement"]},
  {"id": "thinking-of-you-8", "type": "ready", "title": ["A Little Love From Over Here", "A Little Love From Over Here"], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Send a little love when someone needs space.", "Envía cariño a alguien que necesita espacio."], "image": "/assets/thinking-of-you/card-09.webp", "url": "/app/thinking-of-you.html?card=8&preview=1", "topics": ["thinking-of-you", "love", "family"]},
  {"id": "thinking-of-you-16", "type": "ready", "title": ["I Cut You Off. I’m Listening Now.", "I Cut You Off. I’m Listening Now."], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Reach out after cutting someone off.", "Retoma una conversación después de interrumpir a alguien."], "image": "/assets/thinking-of-you/card-17.webp", "url": "/app/thinking-of-you.html?card=16&preview=1", "topics": ["thinking-of-you", "apology", "family"]},
  {"id": "thinking-of-you-15", "type": "ready", "title": ["Can I Take One Thing Off Your List?", "Can I Take One Thing Off Your List?"], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Offer to take something off their list.", "Ofrece ayuda a alguien con demasiado que hacer."], "image": "/assets/thinking-of-you/card-16.webp", "url": "/app/thinking-of-you.html?card=15&preview=1", "topics": ["thinking-of-you", "encouragement", "funny"]},
  {"id": "thinking-of-you-1", "type": "ready", "title": ["I’m Glad You Told Me", "I’m Glad You Told Me"], "tag": ["Classic · $2.22", "Clásica · $2.22"], "description": ["Thank someone for trusting you.", "Agradece a alguien por confiar en ti."], "image": "/assets/thinking-of-you/cover.webp", "url": "/app/thinking-of-you.html?card=1&preview=1", "topics": ["thanks", "thinking-of-you", "encouragement"]},
];
const catalog=[
 ...featuredCards,
 ...(winterActive?[{id:'winter-hug',type:'free',topics:['animated','thinking-of-you'],holiday:true,title:['A Winter HUG for You','Un HUG de invierno para ti'],tag:['FREE HOLIDAY CARD · $0.00','TARJETA FESTIVA GRATIS'],description:['60 seconds of winter warmth and natural sounds.','60 segundos de calidez y sonidos de invierno.'],image:'https://cdn.pika.art/v2/creation/uploads/2da8db2d-39d6-4eef-af1b-4c96a7c32d88/716c0a5c00eb4aa2b7760822cc24e04b.png',url:'/app/winter-hug.html'}]:[]),
 {id:'anytime-hugs',type:'ready',occasion:'thinking-of-you',collection:true,title:['Anytime Hugs','HUGs para cualquier día'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['18 illustrated cards inspired by the ’70s, ’80s, and ’90s.','18 tarjetas ilustradas inspiradas en los años 70, 80 y 90.'],image:'/assets/anytime-hugs/card-01.webp',url:'/app/anytime-hugs.html'},
 {id:'all-infinity',type:'ready',holiday:true,occasion:'thinking-of-you',collection:true,title:['All Infinity','All Infinity'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['18 illustrated cards for honest conversations, family boundaries, and showing up for each other.','18 tarjetas ilustradas para conversar con honestidad, respetar los límites y apoyarse en familia.'],image:'/assets/all-infinity/card-01.webp',url:'/app/all-infinity.html'},
 {id:'thanksgiving-truth',type:'ready',holiday:true,occasion:'thinking-of-you',collection:true,title:['Thanksgiving Truth & Healing','Verdad y sanación en Acción de Gracias'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['18 Thanksgiving cards for honest conversations and making things right.','18 tarjetas de Acción de Gracias para conversar con honestidad y reparar el daño.'],image:'/assets/thanksgiving-truth/card-01.webp',url:'/app/thanksgiving-truth.html'},
 {id:'birthday-hugs',type:'ready',birthday:true,collection:true,title:['Birthday Hugs','HUGs de cumpleaños'],tag:['CLASSIC $2.22 · ANIMATED AVAILABLE','CLÁSICAS $2.22 · ANIMADAS DISPONIBLES'],description:['Browse classic birthday cards and the signature animated Birthday & Christmas HUG.','Explora tarjetas clásicas y el HUG animado de cumpleaños y Navidad.'],image:'/assets/birthday-hugs/card-01.webp',url:'/app/birthday-hugs.html'},
 {id:'thinking-of-you',type:'ready',collection:true,occasion:'thinking-of-you',title:['Lies Cut. Truth Heals.','Las mentiras duelen. La verdad sana.'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['Browse 18 three-page cards with humor and support for hard family moments.','Explora 18 tarjetas de tres páginas con humor y apoyo para momentos familiares difíciles.'],image:'/assets/thinking-of-you/cover.webp',url:'/app/thinking-of-you.html'},
 {id:'anniversary-motion',type:'ready',topics:['anniversary','love','animated'],title:['Anniversary Motion Card','Tarjeta animada de aniversario'],tag:['READY TO SEND · $3.99','LISTA PARA ENVIAR · $3.99'],description:['Send the Moma and Poppa Bear anniversary video with your own message.','Envía el video de aniversario de Moma y Poppa Bear con tu propio mensaje.'],image:'https://hugslinks-card-app.netlify.app/assets/anniversary/motion-poster.webp',url:'/anniversary-motion.html',sendUrl:'https://hugslinks-card-app.netlify.app/'},
 {id:'gen-z-holiday-hugs',type:'ready',collection:true,holiday:true,title:['Gen Z Holiday Hugs','HUGs festivos Gen Z'],tag:['CARD PREVIEW','VISTA PREVIA'],description:['Choose from 18 illustrated cards for holiday cheer, encouragement, and care.','Elige entre 18 tarjetas ilustradas para celebrar, animar y demostrar cariño.'],image:'/assets/gen-z-holiday-hugs/card-01.webp',url:'/app/gen-z-holiday-hugs.html'},
 {id:'christmas-2026',type:'ready',collection:true,holiday:true,title:['Christmas HUGs','HUGs de Navidad'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['Choose a Christmas cover, personalize your message, and send your three-page HUG by email.','Elige una portada navideña, personaliza tu mensaje y envía tu HUG de tres páginas por correo.'],image:'https://hugslinks-card-app.netlify.app/assets/christmas-2026/card-16.webp',url:'/app/christmas-2026.html#filters'},
 {id:'thanksgiving-2026',type:'ready',collection:true,holiday:true,title:['Thanksgiving HUG','HUG de Acción de Gracias'],tag:['READY TO SEND · $2.22','LISTA PARA ENVIAR · $2.22'],description:['Choose a Thanksgiving design, add your message, and send a HUG by email.','Elige un diseño de Acción de Gracias, agrega tu mensaje y envía un HUG por correo.'],image:'https://hugslinks-card-app.netlify.app/assets/thanksgiving-2026/card-01.webp',url:'/app/thanksgiving-2026.html#filters'},
 {id:'nyc',type:'ready',topics:['animated','thinking-of-you'],title:['NYC Ride','NYC Ride'],tag:['READY TO SEND · $6.99','LISTA PARA ENVIAR · $6.99'],description:['A cinematic New York moment with HUGS Bear.','Un momento cinematográfico de Nueva York con HUGS Bear.'],image:'/assets/nyc-ride-hugs-card-cover.jpg',url:'/nyc-ride-hugs-card.html'},
 {id:'personal',type:'personal',title:['Make it personal','Hazla personal'],tag:['PERSONALIZED · $16.99','PERSONALIZADA · $16.99'],description:['Names, a message, and a HUG made for someone special.','Nombres, un mensaje y un HUG para alguien especial.'],image:'/assets/hugs-open-envelope.png',url:'/personalized-hugs-card.html'},
 {id:'memorial',type:'free',topics:['thinking-of-you'],title:['Always remembered','Siempre en la memoria'],tag:['FREE MEMORIAL GIFT','REGALO CONMEMORATIVO GRATIS'],description:['A tribute to lives, courage, and the communities that carry us.','Un homenaje a la vida, el valor y las comunidades que nos sostienen.'],image:'/assets/memorial-hugs-card-cover.PNG',url:'/free-911-hugs-card.html'},
 {id:'custom',type:'personal',title:['Your idea, a HUG','Tu idea, un HUG'],tag:['CUSTOM DESIGN · FROM $39','DISEÑO A MEDIDA · DESDE $39'],description:['Bring your story to life with a custom card request.','Da vida a tu historia con una tarjeta a medida.'],image:'/assets/custom-hugs-card-cover.PNG',url:'/contact.html?type=custom-hug#request'}
];
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
let lang=read('hugs-cards-language','en');if(!['en','es'].includes(lang))lang='en';
let favorites=read('hugs-cards-favorites',[]);if(!Array.isArray(favorites))favorites=[];favorites=favorites.filter(id=>catalog.some(c=>c.id===id));
let filter='all',installPrompt=null,toastTimer;
const animatedPrice=document.getElementById('featured-animation-price');if(animatedPrice && Date.now()>=Date.parse('2026-12-26T05:00:00Z'))animatedPrice.textContent='SIGNATURE ANIMATED · $4.44';
const tr=(en,es)=>lang==='es'?es:en;
function toast(en,es){const el=document.getElementById('toast');el.textContent=tr(en,es);el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3500)}
function cardNode(card){const n=lang==='es'?1:0;const article=document.createElement('article');article.className='card';const isAnimated=!card.collection&&['anniversary-motion','nyc','winter-hug'].includes(card.id);if(isAnimated)article.classList.add('animated-hug-identified');
 const cover=document.createElement('div');cover.className='card-cover';const img=document.createElement('img');img.src=card.image;img.alt=card.title[n];img.loading='lazy';const frame=document.createElement('span');frame.className='catalog-hug-frame';frame.append(img);
 {
   const collection=document.createElement('a');
   collection.href=card.url;
   collection.setAttribute('aria-label',tr('Browse '+card.title[n],'Ver '+card.title[n]));
   collection.append(frame);
   cover.append(collection);
 }
 const save=document.createElement('button');save.type='button';save.className='save';const active=favorites.includes(card.id);save.textContent=active?'♥':'♡';save.setAttribute('aria-pressed',String(active));save.setAttribute('aria-label',tr((active?'Remove ':'Save ')+card.title[n],(active?'Quitar ':'Guardar ')+card.title[n]));save.addEventListener('click',()=>{const container=article.closest('.card-grid').id;favorites=active?favorites.filter(id=>id!==card.id):[...favorites,card.id];const persisted=write('hugs-cards-favorites',favorites);renderCards();toast(persisted?(active?'Removed from favorites.':'Saved on this device.'):'Saved for this visit. Browser storage is unavailable.',persisted?(active?'Eliminada de favoritas.':'Guardada en este dispositivo.'):'Guardada durante esta visita. El almacenamiento no está disponible.');const next=document.querySelector(`#${container} [data-card="${card.id}"] .save`)||document.querySelector(`#${container} .save`)||document.querySelector('a[href="#cards"]');next?.focus()});article.dataset.card=card.id;cover.append(save);article.append(cover);
 const body=document.createElement('div');body.className='card-body';const tag=document.createElement('span');tag.className='pill';tag.textContent=card.tag[n];const h=document.createElement('h3');h.textContent=card.title[n];const desc=document.createElement('p');desc.textContent=card.description[n];desc.hidden=!desc.textContent;const actions=document.createElement('div');actions.className='card-actions';const link=document.createElement('a');link.className='button navy';link.href=card.url;link.textContent=tr(card.type==='free'?'Open free card →':card.id==='custom'?'Request design →':'Preview →',card.type==='free'?'Abrir tarjeta gratis →':card.id==='custom'?'Solicitar diseño →':'Vista previa →');const share=document.createElement('button');share.type='button';share.textContent=tr('Share link','Compartir enlace');share.addEventListener('click',()=>shareCard(card));if(card.collection){link.textContent=card.url.endsWith('#occasion-anniversary')?tr('Browse anniversary cards →','Ver tarjetas de aniversario →'):tr('Choose a card →','Elige una tarjeta →');actions.append(link,share)}else if(card.type==='ready'&&card.sendUrl){link.textContent=tr('Preview Card','Vista previa');const send=document.createElement('a');send.className='button navy';send.href=card.sendUrl;send.textContent=tr('Personalize & Send →','Personalizar y enviar →');actions.append(link,send,share)}else{actions.append(link,share)}if(isAnimated){const label=document.createElement('div');label.className='animated-hug-label';label.textContent='▶ HUGSLinks Animated';const meta=document.createElement('p');meta.className='animated-hug-meta';meta.textContent=card.id==='winter-hug'?tr('60 sec · Natural winter sounds','60 s · Sonidos de invierno'):'Video';body.append(label,meta);link.textContent=card.id==='winter-hug'?tr('Send Free HUG →','Enviar HUG gratis →'):tr('Preview Animated HUG →','Ver HUG animado →');link.classList.add('animated-hug-preview');}body.append(tag,h,desc,actions);article.append(body);return article}
const search = document.getElementById('catalog-search');
const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
function matchesCategory(card) {
  if (filter === 'all') return card.type !== 'personal';
  if (filter === 'occasions') return card.collection || card.id === 'anniversary-motion';
  if (filter === 'holidays') return card.holiday;
  if (filter === 'birthday') return card.birthday || card.topics?.includes('birthday');
  if (filter === 'thinking-of-you') return card.occasion === filter || card.topics?.includes(filter);
  return card.type === filter || card.topics?.includes(filter);
}
function renderCards() {
  const grid = document.getElementById('card-grid');
  const collectionGrid = document.getElementById('collection-grid');
  const saved = document.getElementById('saved-grid');
  const words = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const includesSearch = value => words.every(word => normalize(value).includes(word));
  const matches = catalog.filter(card => matchesCategory(card) && includesSearch([
    ...card.title, ...card.description, ...card.tag, ...(card.topics || []), card.occasion || ''
  ].join(' ')));
  grid.replaceChildren(...matches.filter(card => !card.collection && filter !== 'animated').map(cardNode));
  collectionGrid.replaceChildren(...matches.filter(card => card.collection).map(cardNode));
  if (filter === 'animated') {
    for (const source of document.querySelectorAll('#animated-hugs .card-grid > article')) {
      if (!includesSearch(source.textContent)) continue;
      const clone = source.cloneNode(true);
      clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
      grid.append(clone);
    }
  }
  const count = grid.childElementCount + collectionGrid.childElementCount;
  document.getElementById('individual-cards').hidden = !grid.childElementCount;
  document.getElementById('catalog-collections').hidden = !collectionGrid.childElementCount;
  document.getElementById('category-empty').hidden = count > 0;
  document.getElementById('catalog-count').textContent = tr(
    count === 1 ? '1 result' : count + ' results',
    count === 1 ? '1 resultado' : count + ' resultados'
  );
  saved.replaceChildren(...catalog.filter(card => favorites.includes(card.id)).map(cardNode));
  document.getElementById('saved-empty').hidden = favorites.length > 0;
  document.querySelectorAll('[data-filter]').forEach(button => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}
async function shareCard(card){const url=new URL(card.url,location.origin).href;const payload={title:card.title[lang==='es'?1:0],text:tr('A HUG for someone who matters.','Un HUG para alguien especial.'),url};try{if(navigator.share){await navigator.share(payload);return}await navigator.clipboard.writeText(url);toast('Card link copied.','Enlace de la tarjeta copiado.')}catch(e){if(e.name==='AbortError')return;window.prompt(tr('Copy this card link:','Copia este enlace:'),url)}}
function translate(){search.placeholder=search.dataset[lang==='es'?'placeholderEs':'placeholderEn'];document.documentElement.lang=lang;document.querySelectorAll('[data-en]').forEach(el=>el.textContent=el.dataset[lang]);document.querySelectorAll('[data-alt-en]').forEach(el=>el.alt=el.dataset[lang==='es'?'altEs':'altEn']);const b=document.getElementById('language');b.textContent=lang==='en'?'Español':'English';b.setAttribute('aria-label',tr('Cambiar a español','Switch to English'));renderCards()}
const collectionRoutes = {
  collection: 'all', birthdays: 'birthday', holidays: 'holidays', occasions: 'occasions',
  'occasion-anniversary': 'anniversary', 'occasion-thinking-of-you': 'thinking-of-you'
};
function route() {
  const id = location.hash.slice(1);
  const current = ['saved', 'giveaway', 'account', 'membership'].includes(id) ? id : 'cards';
  document.querySelectorAll('.view').forEach(view => view.hidden = view.id !== current);
  document.querySelectorAll('.bottom-nav a').forEach(link => {
    if (link.hash === (current === 'cards' ? '#collection' : '#' + current)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.title = tr(
    {cards:'Cards',saved:'My Cards',giveaway:'Free Giveaway',account:'Account',membership:'Membership'}[current],
    {cards:'Tarjetas',saved:'Mis tarjetas',giveaway:'Sorteo gratis',account:'Cuenta',membership:'Membresía'}[current]
  ) + ' · HUGSLinks';
  if (Object.hasOwn(collectionRoutes, id)) {
    filter = collectionRoutes[id];
    renderCards();
    document.getElementById('collection').scrollIntoView();
  } else if (id === 'animated-hugs' || id === 'catalog-collections') {
    document.getElementById(id).scrollIntoView();
  } else {
    window.scrollTo(0,0);
  }
  document.dispatchEvent(new Event('cards:route'));
}
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  filter = button.dataset.filter;
  history.replaceState(null, '', '#collection');
  renderCards();
}));
search.addEventListener('input', renderCards);
document.getElementById('clear-card-search').addEventListener('click', () => {
  filter = 'all';
  search.value = '';
  renderCards();
  search.focus();
});
document.getElementById('language').addEventListener('click',()=>{lang=lang==='en'?'es':'en';write('hugs-cards-language',lang);translate();route()});
document.getElementById('clear-saved').addEventListener('click',()=>{if(!confirm(tr('Clear all favorites saved on this device?','¿Borrar todas las favoritas de este dispositivo?')))return;favorites=[];write('hugs-cards-favorites',favorites);renderCards();toast('Saved favorites cleared.','Favoritas borradas.')});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});const dialog=document.getElementById('install-dialog');document.querySelectorAll('.install-trigger').forEach(b=>b.addEventListener('click',async()=>{if(installPrompt){await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null}else dialog.showModal()}));dialog.querySelector('.close-dialog').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});window.addEventListener('appinstalled',()=>document.querySelectorAll('.install-trigger').forEach(b=>b.hidden=true));
function connection(){document.getElementById('offline').hidden=navigator.onLine}window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
window.addEventListener('hashchange',route);translate();route();if(matchMedia('(display-mode: standalone)').matches)document.querySelectorAll('.install-trigger').forEach(b=>b.hidden=true);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/app/sw.js',{scope:'/app/'}).catch(()=>{});
