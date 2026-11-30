"use strict";
// Preview-only server-side reservation. No public handler or provider submission.
const { neon } = require("@neondatabase/serverless");
function database() {
  if (process.env.CONTEXT !== "deploy-preview" || !process.env.CARD_MOTION_TEST_DATABASE_URL) throw new Error("Isolated preview database unavailable");
  return neon(process.env.CARD_MOTION_TEST_DATABASE_URL);
}
async function reserve({batchId,jobId,model,cents}) {
  if (![batchId,jobId,model].every(v=>typeof v==="string" && /^[a-zA-Z0-9/_-]{1,128}$/.test(v)) || !Number.isInteger(cents) || cents<1 || cents>200) throw new Error("Invalid reservation");
  const sql=database();
  const rows=await sql`SELECT reserve_card_motion_preview(${batchId},${jobId},${model},${cents}) AS allowed`;
  if(rows[0]?.allowed!==true) throw new Error("Budget reservation denied");
  return {jobId,reservedCents:cents};
}
module.exports={reserve};
