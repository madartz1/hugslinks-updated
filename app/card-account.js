'use strict';
(() => {
 const get=id=>document.getElementById(id),api='/.netlify/functions/hugs-card-links';
 const musicApi="https://hugslinks-card-app.netlify.app/.netlify/functions/music-cards?action=library";
 const motionApi="https://hugslinks-card-app.netlify.app/.netlify/functions/card-motion-live-library";
 const anniversaryApi='https://hugslinks-card-app.netlify.app/.netlify/functions/anniversary-live';
 const t=(en,es)=>document.documentElement.lang==='es'?es:en;
 const read=(key,storage=sessionStorage)=>{try{return JSON.parse(storage.getItem(key));}catch{return null;}};
 let session=read('hugs-card-sender'),challenge=null,vipMembership=null,vipMembershipUnavailable=false,cards=[],anniversaries=[],animations=[],musicCards=[],traditional=[],complimentary=[],nextOffset=null,anniversaryOffset=null,busy=false,loaded=false,synced=false,version=0;
 const welcomePending='hugs-welcome-claim';
 let welcomeLink='',welcomeBusy=false;
 const welcomePanel=get('welcomeHug');
 function welcomeIntent(action){
  try{
   if(action==='set')return sessionStorage.setItem(welcomePending,'1');
   if(action==='clear')return sessionStorage.removeItem(welcomePending);
   return sessionStorage.getItem(welcomePending)==='1';
  }catch{return false;}
 }
 function updateWelcome(){
  if(!welcomePanel)return;
  get('welcomeHugSignIn').hidden=!!session;
  get('welcomeHugClaim').hidden=!session||!!welcomeLink;
  get('welcomeHugClaim').disabled=welcomeBusy;
  const open=get('welcomeHugOpen');open.hidden=!session||!welcomeLink;
  if(!open.hidden)open.href=welcomeLink;else open.removeAttribute('href');
 }
 function welcomeMessage(en,es){if(welcomePanel)get('welcomeHugStatus').textContent=t(en,es);}
 async function claimWelcome(){
  if(!welcomePanel||!session?.session||welcomeBusy||welcomeLink)return;
  const requesting=session;welcomeBusy=true;updateWelcome();welcomeMessage('Saving your free HUG…','Guardando tu HUG gratis…');
  try{
   const r=await fetch('/.netlify/functions/welcome-hug',{method:'POST',headers:{Authorization:'Bearer '+requesting.session},cache:'no-store',referrerPolicy:'no-referrer'});
   if(requesting!==session)return;
   if(r.status===401){
    welcomeIntent('set');clearSession();location.hash='account';
    say(t('Verify your email again to save your free HUG.','Vuelve a verificar tu correo para guardar tu HUG gratis.'));return;
   }
   if(r.status===410){welcomeIntent('clear');welcomeMessage('This free Winter HUG offer has ended.','Esta oferta de HUG de invierno gratis ha terminado.');return;}
   const data=await r.json();
   const prefix='/app/winter-hug.html#complimentary=';
   if(!r.ok||!data.ok||typeof data.link!=='string'||!data.link.startsWith(prefix)||!/^[a-f0-9-]{36}$/i.test(data.link.slice(prefix.length)))throw Error('Unavailable');
   welcomeLink=data.link;welcomeIntent('clear');loaded=false;
   welcomeMessage('Your free HUG is saved in My Cards.','Tu HUG gratis está guardado en Mis tarjetas.');
   await load();
  }catch{
   if(requesting===session)welcomeMessage('Could not save your free HUG. Try again.','No pudimos guardar tu HUG. Inténtalo de nuevo.');
  }finally{welcomeBusy=false;updateWelcome();}
 }
 if(welcomePanel){get('welcomeHugSignIn').addEventListener('click',()=>welcomeIntent('set'));get('welcomeHugClaim').addEventListener('click',claimWelcome);}
 const invitation=new URLSearchParams(location.search).get("claimMotion");
 if(invitation&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(invitation)){sessionStorage.setItem("hugs-pending-motion",invitation);history.replaceState(null,"",location.pathname+(session?"#saved":"#account"));}
 const ownerReturn="/app/birthday-hugs.html?card=18&owner-live-test=1";
 const ownerMode=new URLSearchParams(location.search).get("owner-live-test")==="1"||sessionStorage.getItem("hugs-owner-test-return")==="1";
 function resumeOwnerTest(){if(!ownerMode||!session?.session||session.email?.toLowerCase()!=="hugslinks@gmail.com")return false;sessionStorage.removeItem("hugs-owner-test-return");location.replace(ownerReturn);return true;}
 function resumeWinter(){if(!session?.session)return false;const path=sessionStorage.getItem("hugs-winter-return");if(!path||!/^\/app\/winter-hug\.html(?:#complimentary=[a-f0-9-]{36})?$/.test(path))return false;sessionStorage.removeItem("hugs-winter-return");location.replace(path);return true;}
 function resumeMusic(){
  if(!session?.session)return false;
  const path=sessionStorage.getItem("hugs-music-return");
  if(!path||!/^\/app\/pass-the-mic\.html(?:\?card=[a-z0-9-]{1,65}|#(?:music|complimentary)=[a-f0-9-]{36})$/.test(path))return false;
  sessionStorage.removeItem("hugs-music-return");
  location.replace(path);return true;
 }
 const say=text=>get('accountStatus').textContent=text;
 function clearSession(){bookOwned=null;bookError='';bookLoading=false;bookRequest++;session=null;welcomeLink='';welcomeMessage('','');version++;vipMembership=null;vipMembershipUnavailable=false;cards=[];anniversaries=[];animations=[];musicCards=[];traditional=[];complimentary=[];nextOffset=null;anniversaryOffset=null;loaded=false;synced=false;try{sessionStorage.removeItem('hugs-card-sender')}catch{}update();render();}
 function update(){
  updateWelcome();const signed=!!session;get('accountLogin').hidden=signed;get('accountSignedIn').hidden=!signed;get('librarySignedOut').hidden=signed;get('cardLibrary').hidden=!signed;
  get('accountIdentity').textContent=signed?session.email:'';let test=get('ownerLiveTestLink');if(!test){test=document.createElement('a');test.id='ownerLiveTestLink';test.className='button navy';test.href='/app/birthday-hugs.html?card=18&owner-live-test=1';test.textContent='Start $0.50 live animated card test';get('accountIdentity').after(test);}test.hidden=!(signed&&session.email?.toLowerCase()==='hugslinks@gmail.com');test.style.display=test.hidden?'none':'inline-flex';get('libraryIdentity').textContent=signed?session.email:'';
  const entry=get('memberEntry');entry.dataset.en=signed?'Account':'Sign in';entry.dataset.es=signed?'Cuenta':'Entrar';entry.textContent=t(entry.dataset.en,entry.dataset.es);
 }
 async function request(action,{body,id,offset}={}){
  const q=new URLSearchParams({action});if(id)q.set('id',id);if(offset!==undefined)q.set('offset',offset);
  const currentSession=session,isGet=action==='list',headers={};if(currentSession)headers.Authorization='Bearer '+currentSession.session;if(body)headers['Content-Type']='application/json';
  const r=await fetch(api+'?'+q,{method:isGet?'GET':'POST',headers,body:body?JSON.stringify(body):undefined,cache:'no-store',referrerPolicy:'no-referrer'});
  let result;try{result=await r.json()}catch{throw Error(t('The connection was interrupted. Try again.','La conexión se interrumpió. Inténtalo de nuevo.'));}
  if(!r.ok){if(r.status===401&&currentSession===session&&currentSession&&['list','delete','send','remember-link'].includes(action)){clearSession();say(t('Your session expired. Sign in again to open your cards.','Tu sesión caducó. Entra de nuevo para abrir tus tarjetas.'));}throw Error(result.error||t('Unable to load your cards.','No se pudieron cargar tus tarjetas.'));}
  return result;
 }
 get('cardLoginForm').onsubmit=async event=>{
  event.preventDefault();if(!get('cardLoginForm').reportValidity())return;const button=get('accountRequestCode');button.disabled=true;say(t('Sending your sign-in code…','Enviando tu código…'));
  try{const result=await request('request-code',{body:{email:get('accountEmail').value.trim()}});challenge=result.challenge;get('cardCodeForm').hidden=false;say(t('Check your inbox and spam folder for a six-digit code. It expires in 10 minutes.','Busca el código de seis dígitos en tu correo o spam. Caduca en 10 minutos.'));get('accountCode').focus();}catch(e){say(e.message);}finally{button.disabled=false;}
 };
 get('accountEmail').addEventListener('input',()=>{challenge=null;get('cardCodeForm').hidden=true;get('accountCode').value='';});
 get('cardCodeForm').onsubmit=async event=>{
  event.preventDefault();if(!challenge||!get('cardCodeForm').reportValidity())return;const button=get('accountVerifyCode');button.disabled=true;
  try{session=await request('verify-code',{body:{challenge,code:get('accountCode').value.trim()}});version++;bookOwned=null;bookError='';bookLoading=false;bookRequest++;vipMembership=null;vipMembershipUnavailable=false;renderMembership();try{sessionStorage.setItem('hugs-card-sender',JSON.stringify(session))}catch{}get('accountCode').value='';get('cardCodeForm').hidden=true;loaded=false;synced=false;update();say(t('Signed in. Your cards are ready below.','Sesión iniciada. Tus tarjetas están listas.'));if(resumeMusic())return;if(resumeWinter())return;if(resumeOwnerTest())return;location.hash='saved';if(welcomeIntent())await claimWelcome();else await load();}catch(e){say(e.message);}finally{button.disabled=false;}
 };
 if(ownerMode){if(!resumeOwnerTest()){get('accountEmail').value='hugslinks@gmail.com';say('Sign in as the owner to return automatically to your $0.50 live card test.');}}
 get('cardSignOut').onclick=()=>{fetch('/.netlify/functions/resile-library?op=logout',{method:'POST',credentials:'same-origin',cache:'no-store'}).catch(()=>{});welcomeIntent('clear');clearSession();location.hash='account';say(t('Signed out of this tab. Your online cards are still saved.','Se cerró la sesión de esta pestaña. Tus tarjetas siguen guardadas en línea.'));};
 async function restoreLinks(){
  if(synced||!session)return;synced=true;
  const previous=read('hugs-private-card-links',localStorage);if(!Array.isArray(previous))return;
  const items=previous.filter(r=>r.owner===session.email&&/^[a-f0-9]{32}$/.test(r.id)&&/^[a-f0-9]{64}$/.test(r.viewToken)).slice(0,30);
  for(let i=0;i<items.length;i+=3)await Promise.all(items.slice(i,i+3).map(r=>request('remember-link',{id:r.id,body:{viewToken:r.viewToken}}).catch(()=>{})));
 }
 async function anniversaryRequest(action,body={}){
  const r=await fetch(anniversaryApi,{method:'POST',headers:{Authorization:'Bearer '+session.session,'Content-Type':'application/json'},body:JSON.stringify({...body,action}),cache:'no-store',referrerPolicy:'no-referrer'});
  const result=await r.json();
  if(!r.ok)throw Error(result.error||t('Unable to load Anniversary Cards.','No se pudieron cargar las tarjetas de aniversario.'));
  return result;
 }
 const traditionalCollections=["anytime-hugs","all-infinity","birthday-hugs","thinking-of-you","thanksgiving-truth","christmas","thanksgiving","gen-z-holiday-hugs","new-year-2027"];
 const ownerTestViewer=c=>["anytime-hugs","all-infinity","thinking-of-you","new-year-2027","pass-the-mic"].includes(c)?c:"birthday-hugs";
 const traditionalPage=c=>({christmas:"winter-holidays",thanksgiving:"thanksgiving-2026"}[c]||c);
 async function traditionalRequest(collection,token){
  if(!traditionalCollections.includes(collection)||!session?.session)throw Error("Sign in to claim your HUG.");
  const url=new URL("https://hugslinks-card-app.netlify.app/.netlify/functions/"+collection+"-live");
  const headers={Authorization:"Bearer "+session.session};
  if(!token)url.searchParams.set("library","1");else headers["Content-Type"]="application/json";
  const res=await fetch(url,{method:token?"POST":"GET",headers,body:token?JSON.stringify({action:"claim",token}):undefined,cache:"no-store"});
  const data=await res.json();if(!res.ok)throw Error(data.error||"Unable to load this collection.");return data;
 }
 async function musicLibraryRequest(){
  const response=await fetch(musicApi,{headers:{Authorization:"Bearer "+session.session},cache:"no-store",referrerPolicy:"no-referrer"});
  if(response.status===404)return {cards:[]};
  if(!response.ok)throw Error(t("Unable to load music cards.","No se pudieron cargar las tarjetas musicales."));
  return response.json();
 }
 async function animationRequest(action,body={}){
 const r=await fetch(motionApi,{method:"POST",headers:{Authorization:"Bearer "+session.session,"Content-Type":"application/json"},body:JSON.stringify({...body,action}),cache:"no-store",referrerPolicy:"no-referrer"});
 const result=await r.json();if(!r.ok)throw Error(result.error||"Unable to load animated HUGs");return result;
 }
 async function load(more=false){
  if(!session||busy)return;busy=true;const stamp=version;
  if(!more){vipMembership=null;vipMembershipUnavailable=false;renderMembership();}get('refreshLibrary').disabled=true;get('moreLibrary').disabled=true;get('libraryStatus').textContent=t('Loading your cards…','Cargando tus tarjetas…');
  try{
   await restoreLinks();
   if(!session||stamp!==version)return;
   const customInvite=read("hugs-pending-custom");
   let customError;
   if(customInvite){try{await request("claim",{id:customInvite.id,body:{viewToken:customInvite.viewToken}});sessionStorage.removeItem("hugs-pending-custom");}catch(e){customError=e.message;}}
   let complimentaryError;
   const pendingGift=read("hugs-pending-complimentary");
   const giftApi="/.netlify/functions/admin-send-birthday-hug";
   const giftRequest=async query=>{
    const res=await fetch(giftApi+"?"+query,{headers:{Authorization:"Bearer "+session.session},cache:"no-store",referrerPolicy:"no-referrer"});
    const data=await res.json();if(!res.ok)throw Error(data.error||"Unable to load complimentary HUGs.");return data;
   };
   if(pendingGift){try{const gift=await giftRequest("hug="+encodeURIComponent(pendingGift.token));if(stamp!==version||!session)return;sessionStorage.removeItem("hugs-pending-complimentary");if(gift.card?.collection==="new-year-2027"){location.replace("/app/new-year-2027.html#complimentary="+encodeURIComponent(pendingGift.token));return;}}catch(e){complimentaryError=e.message;}}
   if(!more){try{const gifts=await giftRequest("library=1");if(stamp!==version)return;complimentary=gifts.cards||[];}catch(e){complimentaryError=complimentaryError||e.message;}}
   const traditionalInvite=read("hugs-pending-traditional");let traditionalError;
   if(traditionalInvite){try{await traditionalRequest(traditionalInvite.collection,traditionalInvite.token);sessionStorage.removeItem("hugs-pending-traditional");}catch(e){traditionalError=e.message;}}
   if(!more){
    const results=await Promise.allSettled(traditionalCollections.map(collection=>traditionalRequest(collection).then(data=>(data.cards||[]).map(card=>({...card,collection})))));
    if(stamp!==version)return;
    traditional=results.flatMap((result,i)=>result.status==="fulfilled"?result.value:traditional.filter(card=>card.collection===traditionalCollections[i]));
    if(results.some(result=>result.status==="rejected")&&!traditionalError)traditionalError="Some traditional cards could not load. Refresh to retry.";
   }
   const motionInvite=sessionStorage.getItem("hugs-pending-motion");
   let motionError;
   if(motionInvite){try{await animationRequest("claim",{token:motionInvite});sessionStorage.removeItem("hugs-pending-motion");}catch(e){motionError=e.message;}}
   const pending=read('hugs-pending-anniversary');
   let pendingError;
   if(pending){
    try{
     await anniversaryRequest('library-claim',{order_id:pending.order_id,access_key:pending.access_key});
     sessionStorage.removeItem('hugs-pending-anniversary');
    }catch(e){pendingError=e.message;}
   }
   if(!session||stamp!==version)return;
   const [custom,motion,animated,music]=await Promise.allSettled([
    !more||nextOffset!==null?request('list',{offset:more?nextOffset:0}):null,
    !more||anniversaryOffset!==null?anniversaryRequest('library-list',{offset:more?anniversaryOffset:0}):null,
    more?null:animationRequest('list'),
    more?null:musicLibraryRequest()
   ]);
   if(stamp!==version)return;
   if(custom.status==='fulfilled'&&custom.value){
    cards=more?[...cards,...custom.value.cards]:custom.value.cards;nextOffset=custom.value.nextOffset;
    if(!more){
     vipMembershipUnavailable=custom.value.vipMembershipUnavailable===true;
     vipMembership=vipMembershipUnavailable?null:verifiedMembership(custom.value.vipMembership);
    }
   }
   if(motion.status==='fulfilled'&&motion.value){
    anniversaries=more?[...anniversaries,...motion.value.cards]:motion.value.cards;anniversaryOffset=motion.value.nextOffset;
   }
   if(animated.status==="fulfilled"&&animated.value)animations=animated.value.cards||[];
   if(music.status==='fulfilled'&&music.value)musicCards=music.value.cards||[];
   loaded=true;render();
   const savedAnniversary=read("hugs-pending-saved-anniversary");
   if(savedAnniversary && /^ANNIVERSARY-\d{4}-[A-F0-9]{12}$/.test(savedAnniversary.order_id||"") && ["sent","received"].includes(savedAnniversary.direction)){
    try{
     await anniversaryRequest("library-open",{order_id:savedAnniversary.order_id,direction:savedAnniversary.direction});
     if(!session||stamp!==version)return;
     sessionStorage.removeItem("hugs-pending-saved-anniversary");
     location.replace("/app/open-hug.html#saved."+savedAnniversary.direction+"."+savedAnniversary.order_id);
     return;
    }catch(e){pendingError=e.message;}
   }
   if(customError)get('libraryStatus').textContent=customError;
   else if(complimentaryError)get('libraryStatus').textContent=complimentaryError;
   else if(traditionalError)get('libraryStatus').textContent=traditionalError;
   else if(motionError)get('libraryStatus').textContent=motionError;
   else if(pendingError)get('libraryStatus').textContent=pendingError;
   else if(custom.status==='rejected'||motion.status==='rejected'||music.status==='rejected')get('libraryStatus').textContent=t('Some cards could not load. Use Refresh to try again.','No se pudieron cargar algunas tarjetas. Pulsa Actualizar para reintentar.');
  }
  catch(e){get('libraryStatus').textContent=e.message;}
  finally{busy=false;get('refreshLibrary').disabled=false;get('moreLibrary').disabled=false;}
 }
 get('refreshLibrary').onclick=()=>{if(booksTab)loadBooks();else load();};get('moreLibrary').onclick=()=>{if(nextOffset!==null||anniversaryOffset!==null)load(true);};
 let booksTab=new URLSearchParams(location.search).get('books')==='1',musicTab=!booksTab&&new URLSearchParams(location.search).get('music')==='1';
 let bookOwned=null,bookError='',bookLoading=false,bookRequest=0;
 const bookApi='/.netlify/functions/resile-library?op=';
 function renderBooks(){
  const panel=get('bookLibrary');if(!panel)return;
  panel.hidden=!booksTab||!session;
  get('resileLibraryBook').hidden=bookOwned!==true||!session;
  get('browseResileBook').hidden=bookOwned!==false||!session;
  get('bookLibraryStatus').textContent=bookError|| (bookLoading?t('Finding your books…','Buscando tus libros…'):bookOwned===false?t('No purchased books yet. Use the same email you used at checkout.','Aún no tienes libros comprados. Usa el correo de tu compra.'):bookOwned===true?'':t('Loading your books…','Cargando tus libros…'));
 }
 async function loadBooks(){
  if(!session?.session||bookLoading)return;
  const active=session,requestId=++bookRequest;bookLoading=true;bookError='';bookOwned=null;renderBooks();
  try{
   const r=await fetch(bookApi+'library',{headers:{Authorization:'Bearer '+active.session},cache:'no-store',referrerPolicy:'no-referrer'});
   if(active!==session||requestId!==bookRequest)return;
   if(r.status===401){clearSession();location.hash='account';say(t('Verify your email again to open My Books.','Verifica tu correo para abrir Mis libros.'));return;}
   if(!r.ok)throw Error(t('My Books is temporarily unavailable. Try Refresh.','Mis libros no está disponible. Pulsa Actualizar.'));
   const data=await r.json();if(typeof data.owned!=='boolean')throw Error(t('Could not check your books.','No se pudieron comprobar tus libros.'));
   if(active===session&&requestId===bookRequest)bookOwned=data.owned;
  }catch(e){if(active===session&&requestId===bookRequest)bookError=e.message;}
  finally{if(active===session&&requestId===bookRequest){bookLoading=false;renderBooks();}}
 }
 get('openResileBook')?.addEventListener('click',async()=>{
  if(!session?.session||bookOwned!==true)return;
  const active=session,button=get('openResileBook');button.disabled=true;
  try{
   const r=await fetch(bookApi+'library-open',{method:'POST',headers:{Authorization:'Bearer '+active.session},cache:'no-store',referrerPolicy:'no-referrer'});
   if(active!==session)return;if(r.status===401){clearSession();location.hash='account';return;}
   if(!r.ok){if(r.status===403){bookOwned=false;renderBooks();}throw Error(t('Unable to open the book. Refresh your library and try again.','No se pudo abrir el libro. Actualiza tu biblioteca.'));}
   location.assign('/app/books/resile/#library');
  }catch(e){if(active===session){bookError=e.message;renderBooks();}}
  finally{button.disabled=false;}
 });
 function setMusicTab(active){booksTab=false;musicTab=active;render();}
 function setBooksTab(){booksTab=true;musicTab=false;render();loadBooks();}
 get('library-books-tab')?.addEventListener('click',setBooksTab);
 get('library-all-tab')?.addEventListener('click',()=>setMusicTab(false));get('library-music-tab')?.addEventListener('click',()=>setMusicTab(true));
 get('libraryFilter').onchange=render;
 const date=value=>new Date(value).toLocaleDateString(document.documentElement.lang==='es'?'es':'en-US');
 function verifiedMembership(value){
  const tier=window.HugsMemberTier?.fromNumber(value?.memberNumber);
  if(!session?.session||!tier)return null;
  const issued=typeof value.issuedAt==="string"&&/^\d{4}-\d\d-\d\dT/.test(value.issuedAt)?Date.parse(value.issuedAt):NaN;
  // Do not use a returned token or URL outside the existing same-origin member-card viewer.
  const cardUrl=value.cardUrl==='/member-card.html#account'?value.cardUrl:null;
  return {tier,issued,cardUrl};
 }
 function renderMembership(){
  const panel=get('vipMembershipCard');
  if(!panel)return;
  const member=session?.session?vipMembership:null;
  panel.hidden=!member;
  get('vipMembershipNotice').hidden=!session?.session||!vipMembershipUnavailable;
  const artwork=get('vipMembershipArt');
  const title=get('vipMembershipTitle');
  if(member){
   panel.dataset.tier=member.tier.key;
   title.textContent=t(member.tier.en,member.tier.es);
   if(artwork.getAttribute('src')!==member.tier.art)artwork.setAttribute('src',member.tier.art);
  }else{
   delete panel.dataset.tier;
   title.textContent='';
   artwork.removeAttribute('src');
  }
  const number=get('vipMembershipNumber'),since=get('vipMembershipSince'),issued=get('vipMembershipIssued'),open=get('vipMembershipOpen');
  number.textContent=member?member.tier.number:'';
  const hasDate=Number.isFinite(member?.issued);
  since.hidden=!hasDate;
  issued.textContent=hasDate?date(member.issued):'';
  if(hasDate)issued.dateTime=new Date(member.issued).toISOString();else issued.removeAttribute('datetime');
  open.hidden=!member?.cardUrl;
  if(member?.cardUrl)open.href=member.cardUrl;else open.removeAttribute('href');
 }
 function render(){
  renderMembership();
  const grid=get('onlineCardGrid');grid.replaceChildren();get('moreLibrary').hidden=(nextOffset===null&&anniversaryOffset===null)||!session;
  if(!session)return;
  const filter=get('libraryFilter').value;
  get('library-all-tab')?.setAttribute('aria-pressed',String(!musicTab&&!booksTab));get('library-music-tab')?.setAttribute('aria-pressed',String(musicTab&&!booksTab));get('library-books-tab')?.setAttribute('aria-pressed',String(booksTab));
  grid.hidden=booksTab;get('libraryFilterLabel').hidden=booksTab;get('libraryStatus').hidden=booksTab;renderBooks();
  if(booksTab||musicTab)get('moreLibrary').hidden=true;if(booksTab)return;
  const entries=[
   ...cards,
   ...complimentary.map(a=>({...a,collection:({birthday:"birthday-hugs"}[a.collection]||a.collection),state:"ready",received:a.direction!=="sent",complimentary:true})),
   ...traditional.map(a=>({...a,title:"HUG — "+a.collection.replace(/-/g," "),createdAt:a.paid_at,state:"ready",received:a.direction!=="sent",traditional:true})),
   ...musicCards.map(card=>({...card,state:"ready",createdAt:card.paid_at,received:card.direction==="received",music:true})),
   ...animations.map(a=>({...a,title:"Animated HUG — "+a.collection.replace(/-/g," "),createdAt:a.created_at,state:"ready",received:true,animated:true})),
   ...anniversaries.map(card=>({...card,state:'ready',received:card.direction==='received',anniversary:true}))
  ].filter(card=>(!musicTab||card.music||(card.complimentary&&card.collection==='pass-the-mic'))&&(filter==='all'||card.received===(filter==='received'))).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  get('libraryStatus').textContent=entries.length?'':vipMembership?t('No other cards in this view yet.','Todavía no hay otras tarjetas en esta vista.'):t('No cards in this view yet.','Todavía no hay tarjetas en esta vista.');
  for(const card of entries){
   const ready=card.state==='ready',article=document.createElement('article');article.className='card library-card';
   const state=document.createElement('span');state.className='pill';
   state.textContent=card.received?t('Received','Recibida'):(card.anniversary||card.music)?t('Purchased','Comprada'):ready?(card.emailState==='sent'?t('Sent','Enviada'):t('Ready to send','Lista para enviar')):t('Upload incomplete','Carga incompleta');
   const title=document.createElement('h2');title.textContent=card.music&&card.track_id==='they-cant-break-us-up'?'Love & Light (They Can’t Break Us Up)':card.music&&card.track_id==='jedi-bearz-first-story-rap'?'BJed':card.title;
   if(card.music&&/^(knowledge-of-self|jedi-bearz-first-story-rap|they-cant-break-us-up)$/.test(card.track_id)){
    const cover=document.createElement('img');cover.className='library-record-cover';cover.loading='lazy';cover.alt=title.textContent;cover.src=card.track_id==='jedi-bearz-first-story-rap'?'/assets/music/pass-the-mic/bjed-midnight-library-labeled.svg':card.track_id==='knowledge-of-self'?'/assets/music/pass-the-mic/knowledge-of-self-archaeology-labeled.svg':'/assets/music/pass-the-mic/they-cant-break-us-up-black-and-gold.webp';article.append(cover);
   }
   const recipient=document.createElement('p');
   const name=card.anniversary?card.name:!card.received?card.recipientName||card.recipientEmail||card.recipientPhone:'';
   recipient.textContent=name?(card.received?t('From ','De '):t('For ','Para '))+name:'';
   const dates=document.createElement('p');dates.textContent=t('Saved ','Guardada ')+date(card.createdAt);
   const actions=document.createElement('div');actions.className='card-actions';
   if(ready){
    const open=document.createElement('a');open.className='button navy';
    open.href=card.music?"/app/pass-the-mic.html#music="+encodeURIComponent(card.id):card.complimentary?"/app/"+ownerTestViewer(card.collection)+".html#complimentary="+encodeURIComponent(card.token):card.traditional?"/app/"+traditionalPage(card.collection)+".html#hug="+encodeURIComponent(card.card_token):card.animated?"/app/view-card.html#motion-live."+card.recipient_token:card.anniversary?'/app/open-hug.html#saved.'+card.direction+'.'+card.id:'/app/view-card.html#'+(card.received?'received':'owner')+'.'+card.id;
    open.textContent=card.music?t('Play','Reproducir'):t('View card','Ver tarjeta');actions.append(open);
    const again=document.createElement('a');again.href=card.music?"/app/pass-the-mic.html?card="+encodeURIComponent(card.track_id):card.complimentary?"/app/"+traditionalPage(card.collection)+".html":card.traditional?"/app/"+traditionalPage(card.collection)+".html":card.animated?"/app/"+card.collection+".html":card.anniversary?'/anniversary-motion.html':'/app/create-card.html';
    again.textContent=card.music?(card.track_id==='they-cant-break-us-up'?t('View album','Ver álbum'):t('Send as a gift','Enviar como regalo')):card.anniversary?t('Send this card again','Enviar esta tarjeta de nuevo'):t('Create a new card','Crear otra tarjeta');
    actions.append(again);
   }
   if(card.received||card.anniversary||card.music){
    article.append(state,title,recipient,dates,actions);grid.append(article);
    continue;
   }
   if(ready){
    if(card.viewToken){
     const copy=document.createElement('button');copy.textContent=t('Copy link','Copiar enlace');copy.onclick=async()=>{try{await navigator.clipboard.writeText(card.viewUrl);get('libraryStatus').textContent=t('Private link copied. The recipient must sign in to claim the card.','Enlace privado copiado. El destinatario debe iniciar sesión para reclamar la tarjeta.');}catch{window.prompt(t('Copy your private card link:','Copia tu enlace privado:'),card.viewUrl);}};actions.append(copy);
     if(card.recipientPhone){
      const text=document.createElement('a');text.textContent=t('Text card','Enviar por SMS');
      text.href=window.hugsCardTextUrl(card.recipientPhone,card.viewUrl);actions.append(text);
     }
     if(card.recipientEmail&&card.emailState!=='sent'){
      const send=document.createElement('button');send.textContent=t('Email card','Enviar tarjeta');send.onclick=async()=>{if(!confirm(t('Email this card to ','¿Enviar esta tarjeta a ')+card.recipientEmail+'?'))return;send.disabled=true;try{await request('send',{id:card.id,body:{viewToken:card.viewToken}});card.emailState='sent';render();get('libraryStatus').textContent=t('Email accepted for sending. Inbox delivery is not confirmed.','Correo aceptado para envío. La entrega no está confirmada.');}catch(e){get('libraryStatus').textContent=e.message;send.disabled=false;}};actions.append(send);
     }
    }else{const hint=document.createElement('p');hint.textContent=t('Your original share link stays on the sending device. Sign in there once to restore it here.','El enlace original está en el dispositivo desde el que enviaste. Entra allí una vez para restaurarlo aquí.');article.append(hint);}
   }
   const remove=document.createElement('button');remove.className='remove-card';remove.textContent=t('Remove card','Eliminar tarjeta');remove.onclick=async()=>{
    if(!confirm(t('Remove this online card and its media? The recipient link will stop working.','¿Eliminar esta tarjeta y sus archivos? El enlace dejará de funcionar.')))return;remove.disabled=true;
    try{await request('delete',{id:card.id,body:{}});cards=cards.filter(c=>c.id!==card.id);render();get('libraryStatus').textContent=t('Card removed. Its link no longer works.','Tarjeta eliminada. El enlace ya no funciona.');}catch(e){get('libraryStatus').textContent=e.message;remove.disabled=false;}
   };actions.append(remove);article.append(state,title,recipient,dates,actions);grid.append(article);
  }
 }
 document.addEventListener('cards:route',()=>{update();if(session&&location.hash==='#saved'&&booksTab&&bookOwned===null&&!bookLoading)loadBooks();if(session&&location.hash==='#saved'&&!loaded)load();else if(loaded||booksTab)render();});
 update();if(session){if(booksTab){render();loadBooks();}load();}
})();


