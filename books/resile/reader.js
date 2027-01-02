'use strict';
const api='/.netlify/functions/resile-library', $=id=>document.getElementById(id);
let chapters=[],index=0,unlocked=false,checkout=null,loading=false;
const prefs=()=>{try{return JSON.parse(localStorage.getItem('resile-reading-v1')||'{}')}catch{return {}}};
function save(extra={}){try{localStorage.setItem('resile-reading-v1',JSON.stringify({...prefs(),...extra}))}catch{}}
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
  if(unlocked&&Object.keys(body).length)await openBook();
 }catch(e){say(e.message)}
}
async function openBook(){
 if(!unlocked||loading)return;
 try{
  chapters=(await(await request('manifest')).json()).chapters;
  if(!chapters.length)throw Error('Book content is not ready.');
  $('toc').replaceChildren(...chapters.map((c,i)=>{const b=document.createElement('button');b.textContent=c.label;b.onclick=()=>show(i);return b}));
  let p=prefs();index=Math.min(Math.max(0,Number(p.index)||0),chapters.length-1);
  $('landing').hidden=true;$('reader').hidden=false;document.body.classList.toggle('night',!!p.night);document.documentElement.style.setProperty('--size',Math.min(28,Math.max(15,Number(p.size)||19))+'px');
  await show(index,{offset:Number(p.offset)||0});
 }catch(e){say(e.message);$('landing').hidden=false;$('reader').hidden=true}
}
function navigateByLink(e){const a=e.target.closest('a');if(!a)return;const raw=a.getAttribute('href')||'';if(!raw||raw.startsWith('http'))return;if(raw.startsWith('#')){e.preventDefault();try{document.getElementById(decodeURIComponent(raw.slice(1)))?.scrollIntoView({block:'center'})}catch{}return}const [name,fragment]=raw.split('#');const c=chapters.findIndex(v=>v.name===name.replace('.xhtml','.html'));if(c>=0){e.preventDefault();show(c,{anchor:fragment})}}
async function show(i,{offset=0,anchor}={}){
 if(loading||i<0||i>=chapters.length)return;
 loading=true;$('paper').classList.add('turn');
 try{
  const res=await request('asset',{name:chapters[i].name});const text=await res.text();
  // The server stores only sanitized, owner-uploaded EPUB markup, not arbitrary HTML.
  const doc=new DOMParser().parseFromString(text,'text/html');for(const node of doc.querySelectorAll('script,iframe,object,embed,form,link,style'))node.remove();
  for(const el of doc.querySelectorAll('*'))for(const a of [...el.attributes])if(a.name.startsWith('on')||['srcdoc','style'].includes(a.name))el.removeAttribute(a.name);
  $('chapter').replaceChildren(...Array.from(doc.body.childNodes).map(n=>document.importNode(n,true)));
  index=i;save({index,offset});$('chapter-label').textContent=chapters[i].label;
  const max=chapters.length,percent=Math.round((i+1)/max*100);$('progress').value=percent;$('position').textContent=percent+'%';$('progress-text').textContent='Section '+(i+1)+' of '+max;
  $('prev').disabled=$('prev-top').disabled=i===0;$('next').disabled=$('next-top').disabled=i===max-1;[...$('toc').children].forEach((el,n)=>{el.classList.toggle('active',n===i);if(n===i)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current')});
  $('contents').classList.remove('open');$('toc-toggle').setAttribute('aria-expanded','false');
  const go=()=>{if(anchor){try{document.getElementById(decodeURIComponent(anchor))?.scrollIntoView({block:'center'})}catch{}}else if(offset>0)window.scrollTo({top:offset,behavior:'instant'});else $('paper').scrollIntoView({block:'start',behavior:'instant'})};requestAnimationFrame(go);
 }catch(e){$('chapter').textContent=e.message}finally{loading=false;$('paper').classList.remove('turn')}
}
$('buy').onclick=()=>{if(checkout)location.assign(checkout)};
$('open-book').onclick=openBook;$('close-book').onclick=()=>{$('reader').hidden=true;$('landing').hidden=false;window.scrollTo(0,0)};
$('prev').onclick=$('prev-top').onclick=()=>show(index-1);$('next').onclick=$('next-top').onclick=()=>show(index+1);
$('chapter').addEventListener('click',navigateByLink);
$('toc-toggle').onclick=()=>{let open=$('contents').classList.toggle('open');$('toc-toggle').setAttribute('aria-expanded',String(open))};
$('theme').onclick=()=>save({night:document.body.classList.toggle('night')});
function changeSize(by){const size=Math.min(28,Math.max(15,(Number(prefs().size)||19)+by));document.documentElement.style.setProperty('--size',size+'px');save({size})}
$('smaller').onclick=()=>changeSize(-1);$('larger').onclick=()=>changeSize(1);
let scrollTimer;addEventListener('scroll',()=>{if($('reader').hidden||loading)return;clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>save({offset:window.scrollY}),200)},{passive:true});
addEventListener('keydown',e=>{if($('reader').hidden||/INPUT|TEXTAREA|BUTTON|A/.test(document.activeElement?.tagName||''))return;if(e.key==='ArrowRight')show(index+1);if(e.key==='ArrowLeft')show(index-1)});
start();
