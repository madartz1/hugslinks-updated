import {STREETWEAR_PRODUCTS, RETAIL_CENTS, bundleSubtotal, updateLine, lineDetail, money} from './hugs-bundle-model.mjs';

const assortment=document.querySelector('#assortment'), list=document.querySelector('#cart-lines'), subtotal=document.querySelector('#subtotal');
const products=STREETWEAR_PRODUCTS;
const cards=new Map();
let locked=false;
let cart={cardId:null,lines:[]};
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
const buttons=new Map();
for(const mug of products){
  const article=el('article'), image=el('img');
  image.alt=mug.title+' artwork preview';
  image.src=mug.image;
  const button=el('button','Add to cart');
  button.type='button';
  button.setAttribute('aria-label','Add '+mug.title+' to cart');
  const size=el('select'); size.setAttribute('aria-label','Choose '+mug.title+' size');
  for(const v of mug.variants){const opt=el('option',v.size);opt.value=v.id;size.append(opt);}
  button.addEventListener('click',()=>change(size.value,1));
  size.addEventListener('change',()=>render());
  buttons.set(mug.id,{button,size});
  article.append(image,el('h2',mug.title),el('p',mug.description),el('p',mug.status,'muted'),
    el('p',money(RETAIL_CENTS[mug.id]),'price'),el('label','Select size','size-label'),size,button);
  assortment.append(article);
}
function change(id,amount){
  if(locked)return;
  cart=updateLine(cart,id,amount);
  render();
  if(amount<0) (list.querySelector('[data-remove="'+id+'"]')??buttons.get(lineDetail({variantId:id})?.product.id)?.button)?.focus();
}
function render(){
  list.replaceChildren();
  for(const row of cart.lines){
    const {product,variant}=lineDetail(row), line=el('li'), controls=el('div'), remove=el('button','Remove one');
    remove.type='button';
    remove.dataset.remove=row.variantId;
    remove.setAttribute('aria-label','Remove one '+product.title);
    remove.addEventListener('click',()=>change(row.variantId,-1));
    controls.append(el('span','Qty '+row.quantity),remove);
    line.append(el('span',product.title+' · '+variant.size),controls);
    list.append(line);
  }
  for(const {button,size} of buttons.values()){size.disabled=locked;button.disabled=locked||(cart.lines.find(l=>l.variantId===size.value)?.quantity??0)>=5;}
  subtotal.textContent=cart.lines.length?'Items subtotal: '+money(bundleSubtotal(cart,cards).products):'Your cart is empty.';
}
render();

const checkout=document.querySelector('#checkout'), details=document.querySelector('#details');
const review=document.querySelector('#review'), status=document.querySelector('#checkout-status');
const payment=document.querySelector('#payment-review'), pay=document.querySelector('#pay');
const params=new URLSearchParams(location.search);
document.querySelector('#pilot-label').hidden=params.get('pilot')!=='1';
if(params.get('result')==='return'){
 checkout.hidden=false;details.hidden=true;
 status.textContent='If your payment completed, Stripe will email your receipt. Do not pay again while you’re waiting for confirmation.';
}else{
 checkout.hidden=false;
 review.disabled=true;
 let available=false; const sync=()=>{review.disabled=locked||!cart.lines.length||!available;};
 fetch('/.netlify/functions/hugs-streetwear-status',{cache:'no-store'}).then(r=>r.json()).then(s=>{available=s.checkout===true||(s.pilot===true&&params.get('pilot')==='1');document.querySelector('#launch-state').textContent=available?'Ready to ship within the contiguous U.S.':'Preview only. Checkout is not open yet.';sync();}).catch(()=>sync());
 assortment.addEventListener('click',sync);
 list.addEventListener('click',sync);
 details.addEventListener('submit',async event=>{
  event.preventDefault();
  if(locked||!cart.lines.length||!available)return;
  locked=true;sync();render();
  status.textContent='Checking delivery and getting your final total…';
  const fields=new FormData(details), get=k=>String(fields.get(k)??'').trim();
  const code=get('pilot');
  try{
   const response=await fetch('/.netlify/functions/hugs-streetwear-checkout',{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json',...(code?{'X-HUGS-Streetwear-Access':code}:{})},
    body:JSON.stringify({lines:cart.lines,name:get('name'),email:get('email'),
     destination:{country_code:'US',address1:get('address1'),address2:get('address2'),
       city:get('city'),state_code:get('state').toUpperCase(),zip:get('zip')}})});
   if(!response.ok)throw new Error(response.status===429?'Please wait before trying again.':'Checkout is not available. No payment was taken.');
   const {clientSecret,publishableKey,totals}=await response.json();
   if(!totals||!/^pk_live_/.test(publishableKey)||!/^cs_live_.*_secret_/.test(clientSecret)||
     Object.values(totals).some(x=>!Number.isSafeInteger(x)||x<0)||
     totals.items+totals.shipping+totals.tax!==totals.total||
     totals.items!==bundleSubtotal(cart,cards).products||typeof window.Stripe!=='function')throw new Error('Payment form could not load.');
   const sdk=window.Stripe(publishableKey).initCheckoutElementsSdk({clientSecret:Promise.resolve(clientSecret)});
   const result=await sdk.loadActions();
   if(result.type!=='success')throw new Error('Payment form could not load.');
   document.querySelector('#final-total').textContent=
    'Items '+money(totals.items)+' · Shipping '+money(totals.shipping)+' · Tax '+money(totals.tax)+' · Total '+money(totals.total);
   const element=sdk.createPaymentElement({fields:{billingDetails:{email:'never'}}});
   element.on('ready',()=>{pay.disabled=false;});
   element.mount('#payment-element');
   pay.textContent='Pay '+money(totals.total);
   payment.hidden=false;details.hidden=true;status.textContent='';
   pay.addEventListener('click',async()=>{
    if(pay.disabled)return;
    pay.disabled=true;status.textContent='Submitting your payment…';
    try{
     const outcome=await result.actions.confirm();
     if(outcome?.type==='error'){status.textContent=outcome.error?.message||'Check your payment details and try again.';pay.disabled=false;return;}
     status.textContent='Payment submitted. Check your email for the Stripe receipt before trying again.';
    }catch{status.textContent='Payment status is uncertain. Check your email before trying again.';}
   },{passive:true});
  }catch(e){locked=false;sync();render();status.textContent=e.message||'Checkout could not load.';}
 });
}
