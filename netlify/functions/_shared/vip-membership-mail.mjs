// CONTEXT is build-only on Netlify. Configure the opt-in and DB for Production/Functions only.
export const vipMailEnabled=e=>e.SITE_ID==='87e6d732-ba69-413e-a912-35550c6e5106'&&e.HUGS_VIP_EMAIL_ENABLED==='1'&&!e.HUGS_VIP_PR82_DATABASE_URL&&(!e.CONTEXT||e.CONTEXT==='production');
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function membershipMail(number){
 if(!Number.isInteger(number)||number<1||number>3333)throw Error('Invalid member number');
 const badge=String(number).padStart(4,'0');
 const tier=number<=333?'Gold Founding Member':'Silver Club Member';
 const account='https://hugslinks.com/app/#account';
 return {
  subject:`You’re HUGSLinks ${tier} #${badge}`,
  text:`Welcome to the HUGSLinks Founding 3,333! Your membership number is #${badge}.\n\nYour numbered card is saved in My Cards. Sign in with the email you used for your HUGS Card purchase: ${account}\n\nGive a Hug. Get a Hug.\nHUGSLinks`,
  html:`<main style="background:#081b33;color:#fff;padding:28px;font:16px/1.6 Arial,sans-serif"><h1>Welcome, ${tier} #${badge}</h1><p>You’re part of the HUGSLinks Founding 3,333. Your numbered member card is saved in My Cards.</p><p>Sign in with the email you used for your HUGS Card purchase.</p><a style="color:#f4ca78" href="${escapeHtml(account)}">Open HUGSLinks My Cards</a><p>Give a Hug. Get a Hug.</p></main>`
 };
}
export function membershipMailQueue(sql){
 return {
  async claim(){
   return sql`WITH candidates AS (
    SELECT q.member_number FROM hugs_vip_membership_email_outbox q
     WHERE EXISTS (SELECT 1 FROM hugs_vip_active_accounts a WHERE a.number=q.member_number) AND sent_at IS NULL AND next_attempt_at<=now()
       AND (lease_until IS NULL OR lease_until<=now())
       AND attempts<6 AND (first_attempt_at IS NULL OR first_attempt_at>now()-interval '22 hours')
     ORDER BY next_attempt_at,member_number LIMIT 8 FOR UPDATE SKIP LOCKED
    )
    UPDATE hugs_vip_membership_email_outbox q
      SET lease_until=now()+interval '2 minutes',attempts=q.attempts+1,first_attempt_at=coalesce(q.first_attempt_at,now())
     FROM candidates c WHERE q.member_number=c.member_number
     RETURNING q.member_number,q.email,q.attempts`;
  },
  accept(row,id){return sql`UPDATE hugs_vip_membership_email_outbox SET sent_at=now(),provider_id=${id},lease_until=NULL WHERE member_number=${row.member_number} AND attempts=${row.attempts} AND sent_at IS NULL`;},
  retry(row){return sql`UPDATE hugs_vip_membership_email_outbox SET lease_until=NULL,next_attempt_at=now()+(${Math.min(360,5*2**(row.attempts-1))}::int*interval '1 minute') WHERE member_number=${row.member_number} AND attempts=${row.attempts} AND sent_at IS NULL`;}
 };
}
export async function drainVipMail(queue,send){
 const rows=await queue.claim();
 const outcomes=await Promise.allSettled(rows.map(async row=>{
  try{
   const id=await send(row.email,membershipMail(row.member_number),`hugs-vip-founder-${row.member_number}-v1`);
   if(typeof id!=='string'||!id)throw Error('Missing provider confirmation');
   await queue.accept(row,id);
   return true;
  }catch{await queue.retry(row);return false;}
 }));
 return {attempted:rows.length,accepted:outcomes.filter(outcome=>outcome.status==='fulfilled'&&outcome.value).length};
}
