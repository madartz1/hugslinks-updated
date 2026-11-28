"use strict";
const { reserve } = require("./card-motion-reservation.cjs");
// Internal only. No public handler. Fail closed until a reviewed model manifest is installed.
const APPROVED_MODELS = Object.freeze({});
async function submit({jobId,model,input}) {
  if(process.env.CONTEXT!=="deploy-preview" || process.env.CARD_MOTION_TEST_ENABLED!=="true") throw new Error("Generation disabled");
  const spec=Object.hasOwn(APPROVED_MODELS,model)?APPROVED_MODELS[model]:null;
  if(!spec || !process.env.HL_STUDIO_FAL_KEY || !process.env.CARD_MOTION_AUTHORIZED_BATCH) throw new Error("Unapproved model or configuration");
  const payload=spec.validate(input);
  await reserve({batchId:process.env.CARD_MOTION_AUTHORIZED_BATCH,jobId,model,cents:spec.maxCents});
  // Never retry automatically: a timeout can still incur a charge.
  const response=await fetch("https://queue.fal.run/"+model,{method:"POST",headers:{Authorization:"Key "+process.env.HL_STUDIO_FAL_KEY.trim(),"Content-Type":"application/json"},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error("Provider submission requires reconciliation");
  const data=await response.json();
  if(typeof data.request_id!=="string") throw new Error("Provider submission requires reconciliation");
  return {requestId:data.request_id};
}
module.exports={submit};
