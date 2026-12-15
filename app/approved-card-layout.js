(()=>{const get=id=>document.getElementById(id);const story=get('story');if(!story)return;const inside=story.querySelector('.story-wish'),closing=story.querySelector('.story-message'),wish=get('wish'),art=get('wish-art');if(!inside||!closing||!wish)return;
const letter=document.createElement('div');letter.className='approved-letter';inside.insertBefore(letter,art||wish);letter.append(wish);
const personal=document.createElement('div');personal.className='approved-personal';for(const id of ['message-recipient','inside','signature']){const node=get(id);if(node)personal.append(node);}inside.append(personal);
const heading=get('message-heading');closing.replaceChildren();closing.classList.add('approved-closing');if(heading){heading.textContent='Card back';heading.hidden=true;closing.append(heading);}
const approvedBack=document.createElement('img');approvedBack.className='approved-back-artwork';approvedBack.src='/assets/hugs-card-back-navy-watermark.png';approvedBack.alt='HUGSCARDS — gold house and heart emblem on navy, with decorative house border';approvedBack.width=1086;approvedBack.height=1448;closing.append(approvedBack);
const hearts=document.createElement('div');hearts.className='approved-hearts';hearts.setAttribute('aria-hidden','true');[-50,-24,8,35,56].forEach((drift,i)=>{const h=document.createElement('span');h.textContent='♥';h.style.setProperty('--drift',drift+'px');h.style.setProperty('--delay',i*.25+'s');hearts.append(h);});closing.append(hearts);
const mission=get('final-mission');if(mission){const send=document.createElement('a');send.className='approved-send';send.textContent='Send This Card';send.href=location.pathname;send.addEventListener('click',()=>{try{const cover=get('selected-cover');const selected=(cover?.matches('img')?cover:cover?.querySelector('img'))?.getAttribute('src');const button=[...document.querySelectorAll('#cards [data-card]')].find(b=>b.querySelector('img')?.getAttribute('src')===selected);if(button)send.href=location.pathname+'?card='+encodeURIComponent(button.dataset.card);}catch{}});mission.prepend(send);
const back=document.createElement('a');back.textContent='Back to Collection';back.href=location.pathname;mission.append(back);}
const params=new URLSearchParams(location.search);if(params.has('card')&&!location.hash){const index=params.get('card');if(/^\d+$/.test(index)){const b=[...document.querySelectorAll('#cards [data-card]')].find(b=>b.dataset.card===index);b?.click();}}

// Customer-generated animation purchases paused for holiday launch. Existing card playback remains available.

// Animate a decorative copy so closing a preview cannot overwrite the next card's greeting.
const reveal = document.createElement('p');
reveal.className = 'approved-wish-reveal';
reveal.setAttribute('aria-hidden', 'true');
reveal.hidden = true;
letter.append(reveal);

let animation = 0;
function background() {
  if (art?.src) letter.style.setProperty('--inside-art', 'url(' + JSON.stringify(art.src) + ')');
}
function stopReveal() {
  cancelAnimationFrame(animation);
  reveal.hidden = true;
  wish.classList.remove('approved-wish-typing');
}
function render() {
  stopReveal();
  if (inside.hidden || story.hidden) return;
  const text = wish.textContent;
  const note = get('inside');
  if (note) {
    const personalText = note.textContent.trim();
    note.hidden = !personalText || personalText === text.trim();
  }
  if (!text || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const chars = Array.from(text);
  const start = performance.now();
  // Keep the greeting readable without making long cards wait indefinitely.
  const duration = Math.min(4800, chars.length * 80);
  reveal.textContent = '';
  reveal.hidden = false;
  wish.classList.add('approved-wish-typing');
  function tick(now) {
    if (now - start >= duration) {
      stopReveal();
      return;
    }
    const count = Math.max(0, Math.floor((now - start) * chars.length / duration));
    reveal.textContent = chars.slice(0, count).join('');
    animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}

const observer = new MutationObserver(render);
const visibility = { attributes: true, attributeFilter: ['hidden'] };
observer.observe(inside, visibility);
observer.observe(story, visibility);
observer.observe(wish, { childList: true, characterData: true, subtree: true });
if (art) new MutationObserver(background).observe(art, { attributes: true, attributeFilter: ['src'] });
background();
render();
})();
