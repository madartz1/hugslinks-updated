import {createHash} from 'node:crypto';

const base='https://api.printful.com';
const shipped=new Set(['pending','inprocess','partial','fulfilled']);
const statusSet=new Set(['draft','failed','pending','inprocess','onhold','partial','fulfilled','canceled','cancelled','returned','archived']);
const carriers=['fedex.com','ups.com','usps.com','dhl.com','dhl.de','royalmail.com','canadapost-postescanada.ca','auspost.com.au','evri.com','ontrac.com','lasership.com','dpd.com','gls-group.com'];
const fields=['name','address1','address2','city','state_code','country_code','zip','email','phone'];
const nonempty=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(s);
const id=(n)=>Number.isSafeInteger(n)&&n>0;
const validate=(ok,code)=>{if(!ok)throw new HoldPrintfulError(code);};

export class HoldPrintfulError extends Error {
  constructor(code,httpStatus=null){super(code);this.name='HoldPrintfulError';this.code=code;this.httpStatus=httpStatus;}
}
export function printfulHoldExternalId(orderId){
  validate(typeof orderId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(orderId),'INVALID_ORDER_ID');
  return 'HH'+createHash('sha256').update('hugslinks:hold:order:v1:'+orderId).digest('hex').slice(0,30);
}

function address(o){
  validate(o&&['name','address1','city','state_code','country_code','zip'].every(k=>nonempty(o[k])), 'INVALID_DESTINATION');
  const a={};
  for(const k of fields)if(o[k]!=null&&o[k]!==''){
    validate(nonempty(o[k],254),'INVALID_DESTINATION');a[k]=o[k].trim();
  }
  validate(/^[A-Z]{2}$/.test(a.country_code)&&/^[A-Z0-9-]{2,12}$/.test(a.state_code),'INVALID_DESTINATION');
  return a;
}
function itemList(lines){
  validate(Array.isArray(lines)&&lines.length>0&&lines.length<=8,'INVALID_VARIANT_MAPPING');
  const seen=new Set();
  return lines.map(l=>{
    validate(l&&id(l.syncVariantId)&&id(l.catalogVariantId)&&id(l.quantity)&&l.quantity<=10&&l.mappingVerified===true&&!l.personalized&&!seen.has(l.syncVariantId),'INVALID_VARIANT_MAPPING');
    seen.add(l.syncVariantId);
    return {sync_variant_id:l.syncVariantId,variant_id:l.catalogVariantId,quantity:l.quantity};
  });
}
function minor(v){
  if(typeof v==='number'&&Number.isFinite(v)&&v>=0)v=String(v);
  validate(typeof v==='string'&&/^\d{1,7}(\.\d{1,2})?$/.test(v),'INVALID_SUPPLIER_COST');
  const [a,b='']=v.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));
}
function costs(o) {
  validate(o?.currency==='USD','INVALID_SUPPLIER_CURRENCY');
  const total=minor(o.total),subtotal=minor(o.subtotal),shipping=minor(o.shipping);
  validate(total>0&&subtotal>0&&total>=shipping,'INVALID_SUPPLIER_COST');
  return {currency:'USD',totalCents:total,productionCents:subtotal,shippingCents:shipping};
}
const norm=x=>String(x??'').trim().replace(/\s+/g,' ').toUpperCase();
function validateOrder(o, externalId, input){
  validate(o&&id(o.id)&&o.external_id===externalId&&statusSet.has(o.status),'SUPPLIER_ORDER_UNVERIFIED');
  if(input){
    const a=address(input.recipient), expectedItems=itemList(input.lines), shipping=input.shipping;
    validate(o.shipping===shipping&&o.recipient&&fields.every(k=>norm(o.recipient[k])===norm(a[k])),'SUPPLIER_ORDER_DESTINATION_MISMATCH');
    validate(Array.isArray(o.items)&&o.items.length===expectedItems.length&&expectedItems.every(i=>o.items.filter(x=>x.sync_variant_id===i.sync_variant_id&&x.variant_id===i.variant_id&&x.quantity===i.quantity).length===1),'SUPPLIER_ORDER_ITEMS_MISMATCH');
  }
  return o;
}
function trackingLink(value){
  if(typeof value!=='string'||value.length>1000)return null;
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&carriers.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:null;
  }catch{return null;}
}
export function normalizeHoldShipments(shipments){
  if(!Array.isArray(shipments))return [];
  const output=[];
  for(const s of shipments.slice(0,50)){
    if(!s||!id(s.id)||!nonempty(s.carrier,64))continue;
    const tracking=String(s.tracking_number??'');
    const shipmentsItems=Array.isArray(s.items)?s.items.slice(0,20).filter(i=>id(i?.item_id)&&id(i?.quantity)).map(i=>({orderItemId:i.item_id,quantity:i.quantity})):[];
    const mapped={id:s.id,carrier:s.carrier.trim(),trackingNumber:tracking&&tracking!=='0'&&/^[0-9A-Za-z][0-9A-Za-z -]{1,100}$/.test(tracking)?tracking:null,trackingUrl:trackingLink(s.tracking_url),shipDate:/^\d{4}-\d{2}-\d{2}$/.test(s.ship_date??'')?s.ship_date:null,reshipment:s.reshipment===true,items:shipmentsItems};
    if(!output.some(x=>x.id===s.id))output.push(mapped);
  }
  return output;
}

export function createHoldPrintfulAdapter({token,storeId,fetchImpl=fetch,permitLiveDraft=false,permitLiveConfirm=false,verifyPaidOrder,claimWrite}={}){
  validate(typeof token==='string'&&token.length>=16&&!/\s/.test(token),'INVALID_SUPPLIER_CREDENTIAL');
  validate(id(storeId),'INVALID_SUPPLIER_STORE');
  async function api(method,path,body){
    let res;try{
      res=await fetchImpl(base+path,{
        method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6500),
        headers:{Authorization:'Bearer '+token,'X-PF-Store-Id':String(storeId),Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})
      });
    }catch{throw new HoldPrintfulError('SUPPLIER_TRANSPORT_ERROR');}
    let x; try{x=await res.json();}catch{throw new HoldPrintfulError('SUPPLIER_INVALID_RESPONSE',res.status);}
    if(!res.ok||!x||typeof x!=='object'||x.code!==res.status||x.result==null){
      // An HTML 404, mismatched provider status, or invalid body is never verified order absence.
      throw new HoldPrintfulError(!res.ok&&x?.code===res.status?'SUPPLIER_HTTP_ERROR':'SUPPLIER_INVALID_RESPONSE',res.status);
    }
    return x.result;
  }
  async function find(externalId,input){
    try{return validateOrder(await api('GET','/orders/@'+externalId),externalId,input);}
    catch(e){if(e instanceof HoldPrintfulError&&e.code==='SUPPLIER_HTTP_ERROR'&&e.httpStatus===404)return null;throw e;}
  }
  async function verifyVariants(lines){
    const items=itemList(lines);
    await Promise.all(items.map(async i=>{
      const v=(await api('GET','/store/variants/'+i.sync_variant_id)).sync_variant;
      validate(v&&v.id===i.sync_variant_id&&v.variant_id===i.variant_id&&v.availability_status==='active'&&v.is_ignored===false,'SUPPLIER_VARIANT_UNAVAILABLE');
    }));
    return items.map(i=>({sync_variant_id:i.sync_variant_id,quantity:i.quantity}));
  }
  async function payload(input){
    validate(input&&nonempty(input.shipping,48)&&/^[A-Za-z0-9_-]+$/.test(input.shipping),'INVALID_SHIPPING_METHOD');
    return {recipient:address(input.recipient),shipping:input.shipping,items:await verifyVariants(input.lines)};
  }
  async function quote(input){
    const p=await payload(input);
    return costs((await api('POST','/orders/estimate-costs',p)).costs);
  }
  async function authorize(input,stage,allowed){
    validate(allowed===true&&typeof verifyPaidOrder==='function'&&typeof claimWrite==='function','SUPPLIER_WRITE_DISABLED');
    const proof=await verifyPaidOrder(input,stage);
    validate(proof?.verified===true&&proof.livemode===true&&proof.paid===true&&proof.refunded===false&&proof.disputed===false&&proof.orderId===input.orderId&&proof.currency==='USD'&&id(proof.maxSupplierCostCents)&&proof.fulfillmentAllowed===true,'ORDER_NOT_AUTHORIZED');
    return proof.maxSupplierCostCents;
  }
  const summarize=o=>({id:o.id,externalId:o.external_id,status:o.status,shipments:normalizeHoldShipments(o.shipments)});
  async function prepareDraft(input){
    const ext=printfulHoldExternalId(input.orderId);
    const cap=await authorize(input,'draft',permitLiveDraft);
    const found=await find(ext,input);
    if(found){validate(found.status==='draft'||shipped.has(found.status),'SUPPLIER_ORDER_NOT_ACTIONABLE');return summarize(found);}
    const p=await payload(input);
    const estimate=costs((await api('POST','/orders/estimate-costs',p)).costs);
    validate(estimate.totalCents<=cap,'SUPPLIER_COST_CAP_EXCEEDED');
    validate(await claimWrite(ext,'draft')===true,'SUPPLIER_DRAFT_RECONCILIATION_REQUIRED');
    try {
      const o=validateOrder(await api('POST','/orders?confirm=false&update_existing=false',{external_id:ext,...p}),ext,input);
      validate(o.status==='draft'||shipped.has(o.status),'SUPPLIER_ORDER_NOT_ACTIONABLE');
      return summarize(o);
    }catch{
      const recovered=await find(ext,input);
      if(recovered&&(recovered.status==='draft'||shipped.has(recovered.status)))return summarize(recovered);
      throw new HoldPrintfulError('SUPPLIER_DRAFT_RECONCILIATION_REQUIRED');
    }
  }
  async function confirmDraft(input){
    const ext=printfulHoldExternalId(input.orderId);
    const cap=await authorize(input,'confirm',permitLiveConfirm);
    const found=await find(ext,input);
    validate(found,'SUPPLIER_DRAFT_REQUIRED');
    if(shipped.has(found.status))return summarize(found);
    validate(found.status==='draft','SUPPLIER_ORDER_NOT_ACTIONABLE');
    validate(costs(found.costs).totalCents<=cap&&(await quote(input)).totalCents<=cap,'SUPPLIER_COST_CAP_EXCEEDED');
    // Re-check paid, undisputed and authorized just before reserving the irreversible write.
    const stillAuthorized=await authorize(input,'confirm',permitLiveConfirm);
    validate(stillAuthorized>=cap,'SUPPLIER_COST_CAP_CHANGED');
    validate(await claimWrite(ext,'confirm')===true,'SUPPLIER_CONFIRM_RECONCILIATION_REQUIRED');
    try{
      const o=validateOrder(await api('POST','/orders/'+found.id+'/confirm'),ext,input);
      validate(o.id===found.id&&shipped.has(o.status),'SUPPLIER_CONFIRM_RECONCILIATION_REQUIRED');
      return summarize(o);
    }catch{
      const o=await find(ext,input);
      if(o?.id===found.id&&shipped.has(o.status))return summarize(o);
      throw new HoldPrintfulError('SUPPLIER_CONFIRM_RECONCILIATION_REQUIRED');
    }
  }
  return {verifyVariants,quote,prepareDraft,confirmDraft,async tracking(orderId){
    const o=await find(printfulHoldExternalId(orderId));
    return o?summarize(o):null;
  }};
}
