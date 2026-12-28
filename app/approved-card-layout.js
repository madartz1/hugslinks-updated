(()=>{const get=id=>document.getElementById(id);const story=get('story');if(!story)return;const inside=story.querySelector('.story-wish'),closing=story.querySelector('.story-message'),wish=get('wish'),art=get('wish-art');if(!inside||!closing||!wish)return;
const letter=document.createElement('div');letter.className='approved-letter';inside.insertBefore(letter,art||wish);letter.append(wish);
const personal=document.createElement('div');personal.className='approved-personal';for(const id of ['message-recipient','inside','signature']){const node=get(id);if(node)personal.append(node);}inside.append(personal);const complimentary=get("birthday-complimentary-closing");if(complimentary){complimentary.querySelector("img")?.remove();personal.append(complimentary);}
const heading=get('message-heading');closing.replaceChildren();closing.classList.add('approved-closing','hugs-signature-back');if(heading){heading.textContent='Card back';heading.className='hugs-signature-heading';heading.hidden=false;closing.append(heading);}
const approvedBack=document.createElement('img');approvedBack.className='approved-back-artwork hugs-signature-art';approvedBack.src='/assets/hugs-signature-back.webp';approvedBack.alt='HUGSCARDS. Give a Hug. Get a Hug. HUGSLinks.com.';approvedBack.width=900;approvedBack.height=1200;closing.append(approvedBack);
closing.insertAdjacentHTML('beforeend',"<div class=\"hugs-farewell\" aria-hidden=\"true\"><span>♥</span><span>♡</span><span>♥</span><span>♡</span><span>♡</span><span>♥</span></div>");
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
  if (story.dataset.classicStory === 'true') return;
  if (!text || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const chars = Array.from(text);
  const start = performance.now();
  const duration = Math.min(2600, chars.length * 45);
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
