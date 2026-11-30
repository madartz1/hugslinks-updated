"use strict";
import { reserve } from "./card-motion-reservation.mjs";
import { neon } from "@neondatabase/serverless";
import creative from "./card-motion-test-creative.cjs";
const { prompt } = creative;
const image="https://cdn.pika.art/v2/creation/uploads/2da8db2d-39d6-4eef-af1b-4c96a7c32d88/4e83673647e945b9a8ab3f21b79b8d48.jpg";
const specs=Object.freeze({
 kling:{model:"fal-ai/kling-video/v3/pro/image-to-video",cents:84,input:{start_image_url:image,prompt,duration:"5",generate_audio:true}},
 veo:{model:"fal-ai/veo3.1/fast/image-to-video",cents:60,input:{image_url:image,prompt,duration:"4s",resolution:"720p",aspect_ratio:"9:16",generate_audio:true,auto_fix:false}}
});
async function submit(which){
 if(process.env.CONTEXT!=="deploy-preview"||process.env.CARD_MOTION_TEST_ENABLED!=="true"||!process.env.HL_STUDIO_FAL_KEY||!process.env.CARD_MOTION_TEST_DATABASE_URL)throw Error("Generation disabled");
 if(!Object.hasOwn(specs,which))throw Error("Invalid model");
 const s=specs[which],batchId="penguin-pilot-01",jobId=batchId+"-"+which;
 const sql=neon(process.env.CARD_MOTION_TEST_DATABASE_URL);
 await reserve({batchId,jobId,model:s.model,cents:s.cents});
 try{
 const response=await fetch("https://queue.fal.run/"+s.model,{method:"POST",headers:{Authorization:"Key "+process.env.HL_STUDIO_FAL_KEY.trim(),"Content-Type":"application/json"},body:JSON.stringify(s.input),redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error("Provider response "+response.status);
 const data=await response.json();
 if(typeof data.request_id!=="string"||!data.request_id)throw Error("Missing request ID");
 await sql`UPDATE card_motion_preview_jobs SET state='submitted',provider_request_id=${data.request_id} WHERE job_id=${jobId}`;
 return {jobId,requestId:data.request_id,reservedCents:s.cents};
 }catch(e){await sql`UPDATE card_motion_preview_jobs SET state='unknown' WHERE job_id=${jobId} AND state='reserved'`;throw Error("Submission requires reconciliation; do not retry");}
}
export {submit};
