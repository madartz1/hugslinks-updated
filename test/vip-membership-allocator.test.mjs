import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {allocateVipMembership,getVipByEmail,getVipByLegacyToken,hashVipValue,isVipLegacyCutoverOpen,recordVipPaymentReversal} from "../netlify/functions/_shared/vip-membership.mjs";
import {legacyStores,planVipReconciliation,readVipLegacySources} from "../scripts/vip-legacy-reconciliation.mjs";

const at="2026-12-07T01:00:00.000Z",token="c".repeat(48);
const original={number:1,email:"legacy@example.invalid",createdAt:at,token,stripeSessionId:"cs_live_LegacyOne"};
const campaign={member_number:"002",email:"existing@example.invalid",joined_at:at,status:"active",payment_status:"paid",amount_total:200,stripe_session_id:"cs_live_LegacyTwo"};
const snap=(extra={})=>({
 originalMembers:[{key:"member:001",value:original}],originalTokens:[{key:"token:"+token,value:original}],
 campaignMembers:[{key:"member-002",value:campaign}],campaignIndexes:[{key:"existing%40example.invalid",value:{member_number:"002",email:campaign.email}}],
 campaignPayments:[],...extra
});
test("dry reconcile preserves exact numbers/token credentials, never returns raw email, key or checkout ID",()=>{
 const x=planVipReconciliation(snap());
 assert.equal(x.ready,true);assert.deepEqual(x.counts,{claims:2,accounts:2,credentials:1,receipts:2});
 assert.equal(x.plan.credentials[0].number,1);assert.match(x.fingerprint,/^[a-f0-9]{64}$/);
 for(const secret of [token,original.email,campaign.email,original.stripeSessionId,campaign.stripe_session_id])assert.ok(!JSON.stringify(x).includes(secret));
 const dupe={...campaign,member_number:"003",status:"duplicate-email-reservation",replaced_by_member_number:"002",stripe_session_id:"cs_live_DuplicateThree"};
 const newer=planVipReconciliation(snap({campaignMembers:[...snap().campaignMembers,{key:"member-003",value:dupe}]}));
 assert.equal(newer.ready,true);assert.deepEqual(newer.counts,{claims:3,accounts:2,credentials:1,receipts:3});
});
test("conflicting numbers, accounts, or original tokens block the entire import; no silent resolution",()=>{
 for(const [overrides,code] of [
  [{campaignMembers:[{key:"member-001",value:{...campaign,member_number:"001"}}]}, "number_claimed_by_distinct_identities"],
  [{campaignMembers:[{key:"member-002",value:{...campaign,email:original.email}}]}, "identity_claimed_distinct_numbers"],
  [{originalTokens:[{key:"token:"+token,value:{...original,email:"wrong@example.invalid"}}]}, "original_token_owner_conflict"]
 ]){
  const x=planVipReconciliation(snap(overrides));
  assert.equal(x.ready,false);assert.ok(x.issues.some(y=>y.code===code));
  assert.ok(!Object.hasOwn(x,"plan"));
 }
});
test("read-only inventory scans original slots and tokens plus campaign slots, email index, and payments",async()=>{
 const sources={
  [legacyStores.originals]:Object.fromEntries([...snap().originalMembers,...snap().originalTokens].map(x=>[x.key,x.value])),
  [legacyStores.campaign]:Object.fromEntries(snap().campaignMembers.map(x=>[x.key,x.value])),
  [legacyStores.indexes]:Object.fromEntries(snap().campaignIndexes.map(x=>[x.key,x.value])),
  [legacyStores.payments]:{}
 };
 const raw=await readVipLegacySources(async name=>{
  const entries=sources[name];assert.ok(entries);
  return {async *list({prefix,paginate}){assert.equal(paginate,true);yield {blobs:Object.keys(entries).filter(k=>!prefix||k.startsWith(prefix)).map(key=>({key}))};},
   async get(key,options){assert.equal(options.consistency,"strong");return entries[key];}};
 });
 assert.equal(planVipReconciliation(raw).ready,true);
});
test("unverified inputs and test checkouts are rejected before querying canonical DB",async()=>{
 const sql=()=>{throw Error("should not be queried");};
 for(const bad of [{checkoutSessionId:"cs_test_fixture"},{verifiedAccountEmail:"invalid"},{paidAmountCents:0},{currency:"eur"}]){
  await assert.rejects(allocateVipMembership(sql,{verifiedAccountEmail:"safe@example.invalid",checkoutSessionId:"cs_live_New",paidAmountCents:99,currency:"usd",...bad}),/verified live/);
 }
 await assert.rejects(recordVipPaymentReversal(sql,{checkoutSessionId:"cs_test_bad",eventId:"evt_Fixture",kind:"fraud"}),/verified live/);
});

const driver=process.env.VIP_TEST_PGLITE_PATH;
const integration=driver?test:test.skip;
async function postgres(t){
 const {PGlite}=await import(driver);
 const db=new PGlite();
 t.after(()=>db.close());
 await db.exec(await readFile(new URL("../database/hugs-vip-3333.sql",import.meta.url),"utf8"));
 const sql=async(strings,...args)=>(await db.query(strings.reduce((q,s,i)=>q+(i?"$"+i:"")+s,""),args)).rows;
 async function importLegacy(s=snap()){
  const p=planVipReconciliation(s);assert.equal(p.ready,true);
  await db.query("SELECT hugs_vip_install_legacy($1::jsonb,$2)",[p.plan,p.fingerprint]);return p;
 }
 return {db,sql,importLegacy};
}
const off=(sql,session,email="fresh@example.invalid",amount=100)=>allocateVipMembership(sql,{
 verifiedAccountEmail:email,checkoutSessionId:session,paidAmountCents:amount,currency:"usd",paidAt:at
});
const reverse=(sql,session,id,kind="full_refund")=>recordVipPaymentReversal(sql,{checkoutSessionId:session,eventId:id,kind,occurredAt:at});
integration("Postgres allocation is closed before reconciliation; after import existing credentials survive, concurrency cannot duplicate, and outbox is one-time",async t=>{
 const {db,sql,importLegacy}=await postgres(t);
 assert.equal(await isVipLegacyCutoverOpen(sql),false);
 assert.deepEqual(await off(sql,"cs_live_One"),{status:"reconciliation_required",number:null});
 assert.deepEqual(await reverse(sql,"cs_live_One","evt_Off"),{status:"reconciliation_required"});
 await importLegacy();
 assert.equal(await isVipLegacyCutoverOpen(sql),true);
 assert.equal((await getVipByLegacyToken(sql,token)).number,1);
 assert.equal((await getVipByEmail(sql," EXISTING@example.invalid ")).number,2);
 assert.deepEqual(await off(sql,"cs_live_LegacyTwo",campaign.email,200),{status:"existing",number:2});
 const results=await Promise.all([off(sql,"cs_live_One"),off(sql,"cs_live_One"),off(sql,"cs_live_Two","FRESH@example.invalid")]);
 assert.equal(results.filter(x=>x.status==="issued").length,1);assert.ok(results.every(x=>x.number===3));
 assert.deepEqual((await db.query("SELECT member_number,email FROM hugs_vip_membership_email_outbox")).rows,[{member_number:3,email:"fresh@example.invalid"}]);
 await assert.rejects(off(sql,"cs_live_One","wrong@example.invalid"),/conflicts/);
});
integration("Postgres reversal can precede payment; inactive number never recycles and another qualifying payment restores the same number",async t=>{
 const {db,sql,importLegacy}=await postgres(t);await importLegacy();
 assert.deepEqual(await reverse(sql,"cs_live_Early","evt_Early"),{status:"recorded"});
 assert.deepEqual(await off(sql,"cs_live_Early"),{status:"ineligible",number:null});
 assert.deepEqual(await off(sql,"cs_live_One"),{status:"issued",number:3});
 assert.deepEqual(await reverse(sql,"cs_live_One","evt_R1"),{status:"recorded"});
 assert.deepEqual(await reverse(sql,"cs_live_One","evt_R1"),{status:"already_recorded"});
 assert.equal(await getVipByEmail(sql,"fresh@example.invalid"),null);
 assert.equal((await off(sql,"cs_live_Other","other@example.invalid")).number,4);
 assert.deepEqual(await off(sql,"cs_live_Restore"),{status:"existing",number:3});
 assert.equal((await getVipByEmail(sql,"fresh@example.invalid")).number,3);
 assert.deepEqual(await reverse(sql,"cs_live_LegacyOne","evt_Revoked","fraud"),{status:"recorded"});
 assert.equal(await getVipByLegacyToken(sql,token),null);
 assert.deepEqual((await db.query("SELECT member_number FROM hugs_vip_membership_email_outbox ORDER BY 1")).rows,[{member_number:3},{member_number:4}]);
});
integration("Postgres hard cap does not oversell, duplicate final receipt returns existing, new buyer stays sold out",async t=>{
 const {db,sql,importLegacy}=await postgres(t);await importLegacy();
 await db.exec("INSERT INTO hugs_vip_number_claims(number,identity_sha256,origin,created_at) SELECT n,lpad(n::text,64,'0'),'paid',now() FROM generate_series(3,3332) g(n)");
 const outcomes=await Promise.all([off(sql,"cs_live_CapOne"),off(sql,"cs_live_CapTwo","overflow@example.invalid")]);
 assert.deepEqual(outcomes.map(r=>r.status).sort(),["issued","sold_out"]);
 const [first,second]=outcomes;
 assert.equal(first.number??second.number,3333);
 assert.deepEqual(await off(sql,"cs_live_CapLast","last@example.invalid"),{status:"sold_out",number:null});
 await assert.rejects(db.exec("INSERT INTO hugs_vip_number_claims VALUES (3334,repeat('x',64),'paid',now())"),/violates check constraint/);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM hugs_vip_number_claims")).rows[0].n,3333);
});

integration("invalid legacy import rolls back every row and keeps the issuance gate closed",async t=>{
 const {db,sql}=await postgres(t);
 const planned=planVipReconciliation(snap());
 const invalid=structuredClone(planned.plan);
 invalid.accounts[0].number=333;
 await assert.rejects(db.query("SELECT hugs_vip_install_legacy($1::jsonb,$2)",[invalid,planned.fingerprint]),/foreign key constraint/);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM hugs_vip_number_claims")).rows[0].n,0);
 assert.equal(await isVipLegacyCutoverOpen(sql),false);
});
