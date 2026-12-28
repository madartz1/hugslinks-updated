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
    sheet.querySelectorAll('audio,iframe,script,form,button,input,select,textarea,.hugs-farewell,.signature-hearts').forEach(node=>node.remove());
    sheet.className='hugs-universal-fold-sheet';sheet.removeAttribute('hidden');sheet.setAttribute('aria-hidden','true');sheet.inert=true;
    Object.assign(sheet.style,{position:'absolute',left:(rect.left-bounds.left-stage.clientLeft)+'px',top:(rect.top-bounds.top-stage.clientTop)+'px',
      right:'auto',bottom:'auto',width:panel.offsetWidth+'px',height:panel.offsetHeight+'px',minHeight:'0',maxHeight:'none',maxWidth:'none',
      margin:'0',transform:'none',opacity:'1',visibility:'visible',zIndex:'30',pointerEvents:'none',backfaceVisibility:'hidden',webkitBackfaceVisibility:'hidden',overflow:'hidden',willChange:'transform,opacity'});
    return {sheet,scrollTop:panel.scrollTop};
  }
  function finish(runAfter=true){
    const turn=active;if(!turn)return;
    active=null;clearTimeout(turn.timer);turn.animation?.cancel();turn.sheet.remove();stage.classList.remove('hugs-universal-turning');
    if(runAfter&&stage.isConnected)turn.after();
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
  return {turn,cancel:()=>finish(false),get busy(){return Boolean(active)}};
}
