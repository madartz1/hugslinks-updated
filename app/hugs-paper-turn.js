/* HUGSLinks Signature Connection: decorative, finite, no network calls except approved envelope art. */
function hugsSignatureMotion(scene, options={}) {
  const doc=scene.ownerDocument, win=doc.defaultView;
  if(win.matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
  scene.querySelectorAll(':scope > .hugs-connection-fx').forEach(n=>n.remove());
  if(!doc.querySelector('style[data-hugs-connection]')){
    const style=doc.createElement('style');style.dataset.hugsConnection='';
    style.textContent=
      '.hugs-connection-fx{position:absolute!important;inset:0!important;z-index:40;pointer-events:none!important;overflow:hidden;border-radius:inherit;isolation:isolate;contain:layout paint}'+
      '.hugs-connection-fx *{pointer-events:none!important}'+
      '.hugs-connection-outline{position:absolute!important;inset:0;width:100%;height:100%;z-index:5;overflow:visible;filter:drop-shadow(0 0 3px #48caff);animation:hugs-fx-outline 1.35s ease both}'+
      '.hugs-connection-track{fill:none;stroke:#4c9eda;stroke-opacity:.55;stroke-width:1;vector-effect:non-scaling-stroke}'+
      '.hugs-connection-pulse{fill:none;stroke:#a5edff;stroke-width:2.1;stroke-linecap:round;stroke-dasharray:10 90;stroke-dashoffset:100;vector-effect:non-scaling-stroke;animation:hugs-fx-travel 1.25s cubic-bezier(.3,.1,.3,1) both}'+
      '.hugs-connection-node{fill:#a5edff;opacity:0;animation:hugs-fx-node 1.15s ease both}'+
      '.hugs-connection-heart{position:absolute;z-index:6;bottom:12%;color:#a3eaff;font:600 clamp(12px,3vw,24px)/1 Georgia,serif;text-shadow:0 0 9px #42afff;opacity:0;animation:hugs-fx-heart 1.35s ease-out both}'+
      '.hugs-connection-open,.hugs-connection-pocket{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;padding:0!important;margin:0!important;object-fit:cover!important;border:0!important;transform:none!important;animation:hugs-fx-open .54s .12s cubic-bezier(.18,.7,.25,1) both!important}'+
      '.hugs-connection-open{z-index:1}.hugs-connection-pocket{z-index:3;clip-path:polygon(19% 37%,50% 54%,81% 37%,84% 79%,16% 79%)}'+
      '.hugs-connection-letter{position:absolute!important;z-index:2;left:50%!important;top:34%!important;width:38%!important;height:48%!important;max-width:none!important;max-height:none!important;margin:0!important;object-fit:contain!important;background:#081a31;border:1px solid #e6c47e!important;border-radius:4px!important;box-shadow:0 6px 22px #0009;animation:hugs-fx-lift 1.02s .23s cubic-bezier(.18,.74,.22,1) both!important}'+
      '@keyframes hugs-fx-open{0%{opacity:0;transform:scale(.98)}100%{opacity:1;transform:none}}'+
      '@keyframes hugs-fx-lift{0%{opacity:0;transform:translate(-50%,30%) scale(.86)}15%{opacity:1}78%,100%{opacity:1;transform:translate(-50%,-53%) scale(1.05)}}'+
      '@keyframes hugs-fx-travel{0%{stroke-dashoffset:100}100%{stroke-dashoffset:0}}'+
      '@keyframes hugs-fx-outline{0%,100%{opacity:0}17%,82%{opacity:1}}'+
      '@keyframes hugs-fx-node{0%,100%{opacity:0}45%{opacity:.8}}'+
      '@keyframes hugs-fx-heart{0%{opacity:0;transform:translateY(14px) scale(.65)}25%{opacity:.8}100%{opacity:0;transform:translateY(-100px) scale(1.2)}}'+
      '@media(prefers-reduced-motion:reduce){.hugs-connection-fx{display:none!important}}';
    doc.head.append(style);
  }
  if(win.getComputedStyle(scene).position==='static')scene.style.position='relative';
  const fx=doc.createElement('div');fx.className='hugs-connection-fx';fx.setAttribute('aria-hidden','true');fx.inert=true;
  if(options.coverSrc){
    const img=doc.createElement('img');img.className='hugs-connection-letter';img.alt='';img.src=options.coverSrc;fx.append(img);
    if(options.openImage?.complete&&options.openImage.naturalWidth){
      for(const type of ['open','pocket']){
        const art=doc.createElement('img');art.className='hugs-connection-'+type;art.alt='';art.src=options.openImage.currentSrc||options.openImage.src;fx.append(art);
      }
    }
  }
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('class','hugs-connection-outline');
  for(const name of ['track','pulse']){
    const path=doc.createElementNS(svg.namespaceURI,'rect');for(const [key,value] of Object.entries({x:1.8,y:1.8,width:96.4,height:96.4,rx:3.8,pathLength:100,class:'hugs-connection-'+name}))path.setAttribute(key,value);svg.append(path);
  }
  for(const [x,y,delay] of [[1.8,23,.15],[98.2,29,.35],[98.2,76,.65],[1.8,76,.9]]){
    const node=doc.createElementNS(svg.namespaceURI,'circle');node.setAttribute('cx',x);node.setAttribute('cy',y);node.setAttribute('r','.65');node.setAttribute('class','hugs-connection-node');node.style.animationDelay=delay+'s';svg.append(node);
  }
  fx.append(svg);
  if(options.hearts!==false){
    for(const [i,x] of [8,18,81,91,12,87].entries()){
      const heart=doc.createElement('span');heart.className='hugs-connection-heart';heart.textContent=i%2?'♡':'♥';heart.style.left=x+'%';heart.style.bottom=(12+(i%3)*10)+'%';heart.style.animationDelay=(i*.055)+'s';if(i%3===1)heart.style.color='#f1cd84';fx.append(heart);
    }
  }
  scene.append(fx);
  win.setTimeout(()=>fx.remove(),1500);
  return fx;
}

/* HUGSLinks shared signature paper transition. The live reader owns its pages,
   media, messages and navigation. This decoration never clones active media. */
function createHugsPaperTurn(stage) {
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let active=null;
  const props=[
    'display','position','top','right','bottom','left','box-sizing','width','height','min-width','min-height','max-width','max-height',
    'padding','margin','border','border-radius','background','box-shadow','color','font-family','font-size','font-weight','font-style',
    'line-height','letter-spacing','text-align','text-decoration','white-space','overflow-wrap','align-content','align-items','align-self',
    'justify-content','justify-items','justify-self','gap','grid-template-columns','grid-template-rows','grid-area','flex-direction',
    'flex-wrap','flex','object-fit','object-position','overflow','opacity','visibility','filter','vertical-align','text-shadow'
  ];
  if(getComputedStyle(stage).position==='static')stage.style.position='relative';
  stage.style.isolation='isolate';stage.style.perspective='1800px';
  const doc=stage.ownerDocument;
  if(!doc.querySelector('style[data-hugs-paper-turn]')){
    const css=doc.createElement('style');css.dataset.hugsPaperTurn='';
    css.textContent='.hugs-universal-turning .hugs-farewell span,.hugs-universal-turning .signature-hearts span{animation:none!important}.hugs-universal-fold-sheet::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(90deg,rgba(4,17,39,.08),transparent 16%,transparent 84%,rgba(4,17,39,.08))}@media(prefers-reduced-motion:reduce){.hugs-universal-fold-sheet{display:none!important}}';
    doc.head.append(css);
  }
  function snapshot(panel){
    const rect=panel.getBoundingClientRect(),bounds=stage.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    const sheet=panel.cloneNode(true),originals=[panel,...panel.querySelectorAll('*')],copies=[sheet,...sheet.querySelectorAll('*')];
    originals.forEach((node,i)=>{
      const copy=copies[i],style=getComputedStyle(node);
      for(const key of props){const v=style.getPropertyValue(key);if(v)copy.style.setProperty(key,v)}
      for(const attr of [...copy.attributes])if(/^on/i.test(attr.name)||['id','tabindex','autofocus','name','for'].includes(attr.name))copy.removeAttribute(attr.name);
      copy.style.setProperty('animation','none','important');
      copy.style.setProperty('transition','none','important');
    });
    for(const media of sheet.querySelectorAll('video')){
      if(media.hidden||media.style.display==='none'){media.remove();continue}
      const image=doc.createElement('img');
      const source=media.getAttribute('poster')||panel.querySelector('.inside-art, #wish-art, #insidePhoto img')?.currentSrc;
      if(source)image.src=source;
      image.alt='';image.style.cssText=media.style.cssText;media.replaceWith(image);
    }
    sheet.querySelectorAll('audio,iframe,script,form,button,input,select,textarea,.hugs-farewell,.signature-hearts,.hugs-connection-fx').forEach(node=>node.remove());
    sheet.className='hugs-universal-fold-sheet';sheet.removeAttribute('hidden');sheet.setAttribute('aria-hidden','true');sheet.inert=true;
    Object.assign(sheet.style,{position:'absolute',left:(rect.left-bounds.left-stage.clientLeft)+'px',top:(rect.top-bounds.top-stage.clientTop)+'px',
      right:'auto',bottom:'auto',width:panel.offsetWidth+'px',height:panel.offsetHeight+'px',minHeight:'0',maxHeight:'none',maxWidth:'none',
      margin:'0',transform:'none',opacity:'1',visibility:'visible',zIndex:'30',pointerEvents:'none',backfaceVisibility:'hidden',webkitBackfaceVisibility:'hidden',overflow:'hidden',willChange:'transform,opacity'});
    return {sheet,scrollTop:panel.scrollTop};
  }
  function finish(runAfter=true){
    const turn=active;if(!turn)return;
    active=null;clearTimeout(turn.timer);turn.animation?.cancel();turn.sheet.remove();stage.classList.remove('hugs-universal-turning');
    if(runAfter&&stage.isConnected){turn.after();if(typeof hugsSignatureMotion==='function')hugsSignatureMotion(stage,{hearts:false});}
  }
  function openEnvelope(scene,options,reveal,after=()=>{}){
    if(active)return false;
    const fx=hugsSignatureMotion(scene,options);
    if(!fx){reveal();after();return true;}
    const entry={sheet:fx,after:()=>{reveal();after()},timer:null,animation:null};active=entry;
    entry.timer=setTimeout(()=>{if(active===entry)finish()},1400);return true;
  }
  function turn(panel,backward,reveal,after=()=>{}){
    if(active)return false;
    let visual=null;
    if(!motion.matches&&typeof stage.animate==='function'&&panel){
      try{visual=snapshot(panel)}catch{}
    }
    if(!visual){reveal();after();return true}
    const entry={sheet:visual.sheet,after,timer:null,animation:null};active=entry;
    stage.classList.add('hugs-universal-turning');stage.append(entry.sheet);entry.sheet.scrollTop=visual.scrollTop;
    try{reveal()}catch(error){finish(false);throw error}
    const angle=backward?-88:88,hinge=backward?'right center':'left center';
    try{
      entry.animation=entry.sheet.animate([
        {transform:'rotateY(0deg)',transformOrigin:hinge,filter:'brightness(1)',opacity:1},
        {transform:'rotateY('+(angle*.48)+'deg)',transformOrigin:hinge,filter:'brightness(.94)',opacity:1,offset:.42},
        {transform:'rotateY('+(angle*.88)+'deg)',transformOrigin:hinge,filter:'brightness(.82)',opacity:.94,offset:.82},
        {transform:'rotateY('+angle+'deg)',transformOrigin:hinge,filter:'brightness(.76)',opacity:0}
      ],{duration:700,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
      entry.animation.onfinish=()=>{if(active===entry)finish()};
      entry.timer=setTimeout(()=>{if(active===entry)finish()},850);
    }catch{finish()}
    return true;
  }
  motion.addEventListener?.('change',()=>{if(motion.matches)finish()});
  return {turn,openEnvelope,cancel:()=>finish(false),get busy(){return Boolean(active)}};
}
