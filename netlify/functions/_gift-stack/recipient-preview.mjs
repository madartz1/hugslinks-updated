import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { rehearsalPrefix, webhookSecretPattern } from './stripe.mjs';

export const RECIPIENT_PREVIEW_ORIGIN='https://deploy-preview-80--hugslinks-web-build.netlify.app';
const purpose='HUGSLinks/Stripe-Sandbox/Recipient-Winter-HUG/v1';
const lifetimeMs=24*60*60*1000;
// v1 envelope: version (1), random IV (12), encrypted expiry+blob digest (40), tag (16).
const capabilityPattern=/^[A-Za-z0-9_-]{92}$/;
const digestPattern=/^[a-f0-9]{64}$/;

function keyFor(config) {
  if (config?.origin!==RECIPIENT_PREVIEW_ORIGIN || !webhookSecretPattern.test(config.webhookSecret ?? '')) return null;
  const salt=Buffer.from(config.origin);
  return hkdfSync('sha256',Buffer.from(config.webhookSecret),salt,Buffer.from(purpose),32);
}
const aadFor=(config)=>Buffer.from(purpose+'\n'+config.origin);
function paidExpiry(record,origin,nowMs) {
  if (record?.schema!==1 || record.previewOrigin!==origin || record.status!=='draft_rehearsed_not_submitted' ||
      !digestPattern.test(record.sessionHash??'') || !/^DEMO-[A-F0-9]{12}$/.test(record.reference??'') ||
      record.selection?.sku!=='warm-hug' || record.selection.cardId!=='winter-hug' ||
      record.supplierOrderCreated!==false || record.physicalShipment!==false || record.cardDelivered!==false ||
      record.trackingCreated!==false) return null;
  const created=typeof record.createdAt==='string'?Date.parse(record.createdAt):NaN;
  const expires=created+lifetimeMs;
  if (!Number.isSafeInteger(nowMs) || !Number.isSafeInteger(created) || created<0 || created>nowMs || nowMs>=expires) return null;
  return expires;
}

export function issueRecipientPreview(config, blobKey, record, nowMs) {
  const key=keyFor(config);
  if (!key) return null;
  const expires=paidExpiry(record,config.origin,nowMs);
  if (expires===null) return null;
  const prefix=rehearsalPrefix(config.origin);
  if (typeof blobKey!=='string' || !blobKey.startsWith(prefix)) return null;
  const digest=blobKey.slice(prefix.length);
  if (!digestPattern.test(digest)) return null;
  const iv=randomBytes(12);
  const plaintext=Buffer.alloc(40);
  plaintext.writeBigUInt64BE(BigInt(expires));
  Buffer.from(digest,'hex').copy(plaintext,8);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(aadFor(config));
  const encrypted=Buffer.concat([cipher.update(plaintext),cipher.final()]);
  return {fragment:Buffer.concat([Buffer.from([1]),iv,encrypted,cipher.getAuthTag()]).toString('base64url'),
    expiresAt:new Date(expires).toISOString()};
}

export function openRecipientCapability(config,capability,nowMs) {
  const key=keyFor(config);
  if (!key || typeof capability!=='string' || !capabilityPattern.test(capability) || !Number.isSafeInteger(nowMs)) return null;
  const token=Buffer.from(capability,'base64url');
  if (token.length!==69 || token[0]!==1 || token.toString('base64url')!==capability) return null;
  let data;
  try {
    const decipher=createDecipheriv('aes-256-gcm',key,token.subarray(1,13));
    decipher.setAAD(aadFor(config));
    decipher.setAuthTag(token.subarray(53,69));
    data=Buffer.concat([decipher.update(token.subarray(13,53)),decipher.final()]);
  } catch { return null; }
  const expires=Number(data.readBigUInt64BE());
  if (!Number.isSafeInteger(expires) || nowMs>=expires || expires-nowMs>lifetimeMs) return null;
  return {blobKey:rehearsalPrefix(config.origin)+data.subarray(8).toString('hex'), expires};
}

export function recipientCardDetails(config,capability,record,nowMs) {
  if (paidExpiry(record,config.origin,nowMs)!==capability.expires) return null;
  return {mode:'sandbox-recipient-preview',cardId:'winter-hug',title:'A Winter HUG for You',
    expiresAt:new Date(capability.expires).toISOString(),privatePreview:true,deliverySent:false};
}
