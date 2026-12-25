const grid = document.getElementById('rollout-grid');
const filter = document.getElementById('rollout-filter');
const labels = {ready:'Ready', 'animation-needed':'Animation needed', 'design-needed':'Design needed'};
const node = (tag,text,className) => {const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
try {
  const response = await fetch('/api/card-catalog');
  if (!response.ok) throw Error('catalog');
  const data = await response.json();
  if (!data.ok || !Array.isArray(data.categoryAnimations)) throw Error('catalog');
  const plan=data.categoryAnimations;
  document.getElementById('rollout-summary').textContent = plan.length+' main categories · '+plan.filter(x=>x.status==='ready').length+' ready features · '+plan.filter(x=>x.status==='animation-needed').length+' animations to produce · '+plan.filter(x=>x.status==='design-needed').length+' designs to create.';
  const render=()=>{
    grid.replaceChildren(...plan.filter(item=>filter.value==='all'||item.status===filter.value).map(item=>{
      const article=node('article',null,'proof-card');
      article.append(node('span',labels[item.status],'proof-status '+item.status),node('h3',item.title));
      const card=data.cards.find(card=>card.id===item.candidateId);
      if(card){
        const image=node('img');image.src=card.cover;image.alt=card.title;image.loading='lazy';article.append(image,node('p',card.title));
        const preview=node('a','Preview selected card →');preview.href=card.previewUrl;article.append(preview);
        if(card.animationUpgrade){const request=node('a','Try the animation request →');request.href=card.animationUpgrade.requestUrl;article.append(request);}
      }else article.append(node('p','A new design is needed for this feature slot.'));
      article.append(node('small',item.status==='ready'?'Existing animation. Featured within this category.':'Production candidate. No ready-made animation is claimed.'));
      return article;
    }));
  };
  filter.addEventListener('change',render);render();
} catch { document.getElementById('rollout-summary').textContent='';document.getElementById('rollout-error').hidden=false; }
