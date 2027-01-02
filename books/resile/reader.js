'use strict';
const api='/.netlify/functions/resile-library', $=id=>document.getElementById(id);
let chapters=[],index=0,pageNo=0,pageCount=1,stride=0,unlocked=false,checkout=null,loading=false,swipeAt=0,arrivalOpening=false;
const prefs=()=>{try{return JSON.parse(localStorage.getItem('resile-reading-v2')||'{}')}catch{return {}}};
function save(extra={}){try{localStorage.setItem('resile-reading-v2',JSON.stringify({...prefs(),...extra}))}catch{}}
const scrollMode=()=>$('reader').classList.contains('scroll-mode');
const defaultSize=20;
const clampSize=value=>Math.min(30,Math.max(15,Number(value)||defaultSize));
function themeUI(night){
 document.body.classList.toggle('night',night);
 $('theme').textContent=night?'☀ Light':'☾ Night';$('theme').setAttribute('aria-pressed',String(night));$('theme').setAttribute('aria-label',night?'Switch to light mode':'Switch to night mode');
}
function layoutUI(active){
 $('reader').classList.toggle('scroll-mode',active);$('mode').textContent=active?'Continuous scroll':'Page turns';$('mode').setAttribute('aria-pressed',String(active));$('mode').setAttribute('aria-label',active?'Switch to page turns':'Switch to continuous scrolling');
}
function typographyUI(p){
 const size=clampSize(p.size),typeface=p.typeface==='sans'?'sans':'serif',spacing=p.spacing==='relaxed'?'relaxed':'standard';
 document.documentElement.style.setProperty('--size',size+'px');$('reader').dataset.typeface=typeface;$('reader').dataset.spacing=spacing;
 $('typeface').value=typeface;$('spacing').value=spacing;$('text-size-value').textContent=size+' px';
 $('smaller').disabled=size<=15;$('larger').disabled=size>=30;
}
function settingsUI(open,focus=false){
 $('reading-settings').hidden=!open;$('settings-toggle').setAttribute('aria-expanded',String(open));
 if(focus){if(open)$('settings-close').focus();else $('settings-toggle').focus();}
}
function preservePlace(update){
 const w=$('page-window'),ratio=scrollMode()?w.scrollTop/Math.max(1,w.scrollHeight-w.clientHeight):pageNo/Math.max(1,pageCount-1);
 update();
 if($('reader').hidden||loading)return;
 if(scrollMode())measure({offset:ratio*Math.max(0,w.scrollHeight-w.clientHeight)});
 else{measure({page:0});setPage(Math.round(ratio*Math.max(0,pageCount-1)));}
}

function say(message){$('status').textContent=message}
async function request(op,{method='GET',body,name}={}){const p=new URLSearchParams({op});if(name)p.set('name',name);const res=await fetch(api+'?'+p,{method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});if(!res.ok){let error='Unable to open the book right now.';try{error=(await res.json()).error||error}catch{}throw Error(error)}return res}
async function start(){
 try{
  const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search),body={};
  if(hash.has('preview'))body.preview=hash.get('preview');
  if(hash.has('receipt'))body.receipt=hash.get('receipt');
  if(query.has('session_id'))body.session_id=query.get('session_id');
  if(Object.keys(body).length){history.replaceState(null,'',location.pathname);await request('claim',{method:'POST',body});}
  const s=await(await request('status')).json();unlocked=s.unlocked;checkout=s.checkout;
  $('buy').disabled=!checkout;$('buy').hidden=unlocked;$('open-book').hidden=!unlocked;
  say(unlocked?'Your book is unlocked.':checkout?'Secure checkout · $9.99 USD':'Digital edition is being prepared. Purchases are not open yet.');
  if(unlocked&&hash.has('library'))await openBook();
  else if(unlocked&&Object.keys(body).length){
   if(body.preview||!prefs().arrivalSeen)showArrival(!!body.preview);
   else await openBook();
  }
 }catch(e){say(e.message)}
}
function showArrival(ownerPreview=false){
 $('landing').hidden=true;$('reader').hidden=true;$('arrival').hidden=false;
 $('arrival').classList.remove('is-opening');$('arrival-open').disabled=false;
 $('arrival-note').textContent=ownerPreview?'Private owner preview. No payment was taken.':'Take a moment for yourself. A new chapter is waiting.';
 $('arrival-status').textContent='';window.scrollTo(0,0);$('arrival-title').focus({preventScroll:true});
}
async function revealBook(){
 if(!unlocked||arrivalOpening)return;
 arrivalOpening=true;$('arrival-open').disabled=true;$('arrival-status').textContent='Opening your book…';
 $('arrival').classList.add('is-opening');
 if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,680));
 $('arrival').hidden=true;$('arrival').classList.remove('is-opening');
 save({arrivalSeen:true});arrivalOpening=false;$('arrival-open').disabled=false;await openBook();
}
$('arrival-open').onclick=revealBook;
function updateProgress(){
 const scroll=$('page-window');const within=scrollMode()?scroll.scrollTop/Math.max(1,scroll.scrollHeight-scroll.clientHeight):(pageNo+1)/Math.max(1,pageCount);
 const pct=Math.min(100,Math.round((index+Math.max(0,Math.min(1,within)))/chapters.length*100));
 $('progress').value=pct;$('position').textContent=pct+'%';$('reading-unit').textContent=scrollMode()?'Section '+(index+1)+' of '+chapters.length:'Page '+(pageNo+1)+' of '+pageCount+' · Section '+(index+1);
 $('progress-text').textContent='Section '+(index+1)+' of '+chapters.length;
 const first=index===0&&(scrollMode()?scroll.scrollTop<=1:pageNo===0),last=index===chapters.length-1&&(scrollMode()?scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-1:pageNo===pageCount-1);
 $('prev').disabled=$('prev-top').disabled=first;$('next').disabled=$('next-top').disabled=last;
 save({index,pageNo,offset:scroll.scrollTop});
}
function setPage(n){
 pageNo=Math.max(0,Math.min(pageCount-1,n));
 const w=$('page-window');w.scrollLeft=Math.min(Math.max(0,w.scrollWidth-w.clientWidth),Math.round(pageNo*stride));updateProgress()
}
function measure({page=pageNo,anchor,offset=0}={}){
 const w=$('page-window'),a=$('chapter');if($('reader').hidden||w.clientWidth<5)return;
 if(scrollMode()){
  w.scrollLeft=0;w.scrollTop=Math.max(0,offset);if(anchor){const el=document.getElementById(anchor);if(el)w.scrollTop+=el.getBoundingClientRect().top-w.getBoundingClientRect().top}
  updateProgress();return
 }
 const gap=36,width=w.clientWidth;a.style.setProperty('--page-width',width+'px');a.style.setProperty('--page-gap',gap+'px');stride=width+gap;
 pageCount=Math.max(1,Math.round((w.scrollWidth+gap)/stride));
 // Horizontal overflow can extend a few pixels for long URLs, which should not add an empty page.
 if(anchor){const el=document.getElementById(anchor);if(el){const x=el.getBoundingClientRect().left-w.getBoundingClientRect().left+w.scrollLeft;page=Math.floor((x+gap/2)/stride)}}
 setPage(page===Infinity?pageCount-1:page)
}
async function openBook(){
 if(!unlocked||loading)return;
 try{
  chapters=(await(await request('manifest')).json()).chapters;
  if(!chapters.length)throw Error('Book content is not ready.');
  $('toc').replaceChildren(...chapters.map((c,i)=>{const b=document.createElement('button');b.textContent=c.label;b.onclick=()=>show(i);return b}));
  let p=prefs();index=Math.min(Math.max(0,Number(p.index)||0),chapters.length-1);
  $('landing').hidden=true;$('arrival').hidden=true;$('reader').hidden=false;document.body.classList.add('reading');themeUI(!!p.night);layoutUI(!!p.scroll);typographyUI(p);settingsUI(false);
  await show(index,{page:Number(p.pageNo)||0,offset:Number(p.offset)||0});
 }catch(e){say(e.message);$('landing').hidden=false;$('reader').hidden=true;document.body.classList.remove('reading')}
}
function jumpAnchor(anchor){measure({anchor,offset:$('page-window').scrollTop})}
function navigateByLink(e){const a=e.target.closest('a');if(!a)return;const raw=a.getAttribute('href')||'';if(!raw||raw.startsWith('http'))return;if(raw.startsWith('#')){e.preventDefault();try{jumpAnchor(decodeURIComponent(raw.slice(1)))}catch{}return}const [name,fragment]=raw.split('#');const c=chapters.findIndex(v=>v.name===name.replace('.xhtml','.html'));if(c>=0){e.preventDefault();show(c,{anchor:fragment?decodeURIComponent(fragment):undefined})}}
async function show(i,{page=0,offset=0,anchor}={}){
 if(loading||i<0||i>=chapters.length)return;
 loading=true;$('paper').classList.add('turn');
 try{
  const res=await request('asset',{name:chapters[i].name});const text=await res.text();
  const doc=new DOMParser().parseFromString(text,'text/html');for(const node of doc.querySelectorAll('script,iframe,object,embed,form,link,style'))node.remove();
  for(const el of doc.querySelectorAll('*'))for(const a of [...el.attributes])if(a.name.startsWith('on')||['srcdoc','style'].includes(a.name))el.removeAttribute(a.name);
  $('chapter').replaceChildren(...Array.from(doc.body.childNodes).map(n=>document.importNode(n,true)));
  for(const img of $('chapter').querySelectorAll('figure img')){
   img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Enlarge illustration: '+(img.alt||'Book figure'));
  }

  index=i;pageNo=0;$('page-window').scrollLeft=0;$('page-window').scrollTop=0;$('chapter-label').textContent=chapters[i].label;
  [...$('toc').children].forEach((el,n)=>{el.classList.toggle('active',n===i);if(n===i)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current')});
  $('contents').classList.remove('open');$('toc-toggle').setAttribute('aria-expanded','false');
  // Wait for image dimensions so restored pagination and illustration placement are exact.
  await Promise.allSettled(Array.from($('chapter').querySelectorAll('img')).map(img=>img.decode()));
  measure({page,anchor,offset});
 }catch(e){$('chapter').textContent=e.message}finally{loading=false;$('paper').classList.remove('turn')}
}
function turn(delta){
 if(loading)return;
 if(scrollMode()){
  const w=$('page-window');const atEnd=w.scrollTop+w.clientHeight>=w.scrollHeight-2,atStart=w.scrollTop<=1;if(delta>0&&atEnd){if(index<chapters.length-1)show(index+1)}else if(delta<0&&atStart&&index>0)show(index-1,{offset:1e9});else w.scrollTop+=delta*w.clientHeight*.9;
 }else if(pageNo+delta>=0&&pageNo+delta<pageCount){
  setPage(pageNo+delta);
 }else if(delta>0&&index<chapters.length-1)show(index+1);
 else if(delta<0&&index>0)show(index-1,{page:Infinity})
}
$('buy').onclick=()=>{if(checkout)location.assign(checkout)};
$('open-book').onclick=openBook;$('close-book').onclick=()=>{settingsUI(false);$('reader').hidden=true;$('landing').hidden=false;document.body.classList.remove('reading');window.scrollTo(0,0)};
$('prev').onclick=$('prev-top').onclick=()=>turn(-1);$('next').onclick=$('next-top').onclick=()=>turn(1);
$('chapter').addEventListener('click',navigateByLink);
const illustrationDialog=$('illustration-viewer');
function openIllustration(img){
 if(!img||!unlocked||loading||Date.now()-swipeAt<400)return;
 const out=$('illustration-image');out.src=img.currentSrc||img.src;out.alt=img.alt||'Book illustration';
 $('illustration-title').textContent=img.alt||'Book illustration';
 $('illustration-caption').textContent=img.closest('figure')?.querySelector('figcaption')?.textContent||'';
 illustrationDialog.showModal();$('illustration-close').focus();
}
$('chapter').addEventListener('click',e=>{const img=e.target.closest('figure img');if(img){e.preventDefault();openIllustration(img);}});
$('chapter').addEventListener('keydown',e=>{if(e.target.matches('figure img')&&['Enter',' '].includes(e.key)){e.preventDefault();openIllustration(e.target);}});
$('illustration-close').onclick=()=>illustrationDialog.close();
illustrationDialog.addEventListener('close',()=>{$('illustration-image').removeAttribute('src');});

$('toc-toggle').onclick=()=>{settingsUI(false);let open=$('contents').classList.toggle('open');$('toc-toggle').setAttribute('aria-expanded',String(open))};
$('theme').onclick=()=>{const night=!document.body.classList.contains('night');themeUI(night);save({night});};
$('settings-toggle').onclick=()=>{const open=$('reading-settings').hidden;$('contents').classList.remove('open');$('toc-toggle').setAttribute('aria-expanded','false');settingsUI(open,true);};
$('settings-close').onclick=()=>settingsUI(false,true);
document.addEventListener('pointerdown',e=>{if(!$('reading-settings').hidden&&!e.target.closest('#reading-settings,#settings-toggle'))settingsUI(false);});
$('mode').onclick=()=>preservePlace(()=>{const active=!scrollMode();layoutUI(active);save({scroll:active});});
function changeTypography(values){preservePlace(()=>{const next={...prefs(),...values};save(values);typographyUI(next);});}
function changeSize(by){changeTypography({size:clampSize(clampSize(prefs().size)+by)});}
$('smaller').onclick=()=>changeSize(-1);$('larger').onclick=()=>changeSize(1);
$('typeface').onchange=()=>changeTypography({typeface:$('typeface').value==='sans'?'sans':'serif'});
$('spacing').onchange=()=>changeTypography({spacing:$('spacing').value==='relaxed'?'relaxed':'standard'});
let scrollTimer;$('page-window').addEventListener('scroll',()=>{if($('reader').hidden||loading||!scrollMode())return;clearTimeout(scrollTimer);scrollTimer=setTimeout(updateProgress,100)},{passive:true});
let resizeTimer;addEventListener('resize',()=>{if($('reader').hidden||loading)return;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>measure({offset:$('page-window').scrollTop}),120)});
let touchStart=null;const pw=$('page-window');
pw.addEventListener('touchstart',e=>{if(scrollMode()||e.touches.length!==1||e.target.closest('a'))return;touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY}},{passive:true});
pw.addEventListener('touchend',e=>{if(!touchStart||scrollMode())return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;touchStart=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.3){swipeAt=Date.now();turn(dx<0?1:-1)}},{passive:true});
pw.addEventListener('click',e=>{if(scrollMode()||Date.now()-swipeAt<400||e.target.closest('a,figure img')||String(getSelection()).length)return;const r=pw.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;if(x<.18)turn(-1);else if(x>.82)turn(1)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('reading-settings').hidden){settingsUI(false,true);return;}if($('reader').hidden||!$('reading-settings').hidden||/INPUT|TEXTAREA|BUTTON|A|SELECT/.test(document.activeElement?.tagName||''))return;if(['ArrowRight','PageDown'].includes(e.key)){e.preventDefault();turn(1)}if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();turn(-1)}});
start();



