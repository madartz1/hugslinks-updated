import {createHmac,timingSafeEqual} from 'node:crypto';

const orderRefPattern=/^[a-f0-9]{64}$/;
export const comfortCardHashPattern=/^([a-f0-9]{64})\.([0-9]{13})\.([A-Za-z0-9_-]{43})$/;
const lifetime=24*60*60*1000;
const signed=(text,secret)=>createHmac('sha256',secret).update('hugslinks:comfort:recipient:sandbox:v1:'+text).digest('base64url');
export function comfortCardLink(orderRef,record,secret,now=Date.now()){
 const until=record?.cardExpiresAt;
 if(!record?.sessionDigest||record.card!=='included_no_vip'||!Number.isSafeInteger(until)||until<=now||
    until>now+lifetime||!orderRefPattern.test(orderRef))return null;
 const identity=orderRef+'.'+until;
 return '/app/comfort-hug-card-preview.html#'+identity+'.'+signed(identity,secret);
}
export function comfortCardProof(input,secret,now=Date.now()){
 if(typeof input!=='string')return null;
 const found=comfortCardHashPattern.exec(input);
 if(!found)return null;
 const [,order,stamp,sig]=found;
 const expires=Number(stamp);
 if(expires<=now||expires>now+lifetime)return null;
 const expected=signed(order+'.'+stamp,secret);
 return timingSafeEqual(Buffer.from(sig),Buffer.from(expected))?{order,expires}:null;
}
export const comfortSandboxCardExpiry=now=>now+lifetime;
