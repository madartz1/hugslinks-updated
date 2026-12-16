import {PRODUCTS, RETAIL_CENTS, bundleSubtotal, updateLine, lineDetail, money} from './hugs-bundle-model.mjs';

const assortment=document.querySelector('#assortment'), list=document.querySelector('#cart-lines'), subtotal=document.querySelector('#subtotal');
const mugs=PRODUCTS.filter(p=>['hugs-mug','fluff-mug'].includes(p.id));
const cards=new Map();
let cart={cardId:null,lines:[]};
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
const buttons=new Map();
for(const mug of mugs){
  const article=el('article'), image=el('img');
  image.alt=mug.title+' in white';
  image.src=mug.image;
  const button=el('button','Add to preview cart');
  button.type='button';
  button.setAttribute('aria-label','Add '+mug.title+' to preview cart');
  button.addEventListener('click',()=>change(mug.variants[0].id,1));
  buttons.set(mug.variants[0].id,button);
  article.append(image,el('h2',mug.title),el('p',mug.description),el('p',mug.status,'muted'),
    el('p',money(RETAIL_CENTS[mug.id]),'price'),button);
  assortment.append(article);
}
function change(id,amount){
  cart=updateLine(cart,id,amount);
  render();
  if(amount<0) (list.querySelector('[data-remove="'+id+'"]')??buttons.get(id))?.focus();
}
function render(){
  list.replaceChildren();
  for(const row of cart.lines){
    const {product}=lineDetail(row), line=el('li'), controls=el('div'), remove=el('button','Remove one');
    remove.type='button';
    remove.dataset.remove=row.variantId;
    remove.setAttribute('aria-label','Remove one '+product.title);
    remove.addEventListener('click',()=>change(row.variantId,-1));
    controls.append(el('span','Qty '+row.quantity),remove);
    line.append(el('span',product.title),controls);
    list.append(line);
  }
  for(const [id,b] of buttons) b.disabled=(cart.lines.find(l=>l.variantId===id)?.quantity??0)>=5;
  subtotal.textContent=cart.lines.length?'Items subtotal: '+money(bundleSubtotal(cart,cards).products):'Your cart is empty.';
}
render();
