"use strict";
const MODEL="pika/pika-h3-flex/image-to-video";
const {reserve}=require("./card-motion-reservation.cjs");
const {neon}=require("@neondatabase/serverless");
function configuration(){
 const key=Boolean(process.env.CARD_MOTION_PIKA_API_KEY?.trim());
 let image=false;try{const u=new URL(process.env.CARD_MOTION_PIKA_PAGE2_URL);image=u.protocol==="https:"&&!u.username&&!u.password;}catch{}
 return {keyConfigured:key,page2Configured:image,enabled:process.env.CARD_MOTION_PIKA_ENABLED==="true",databaseConfigured:Boolean(process.env.CARD_MOTION_TEST_DATABASE_URL),preview:process.env.CONTEXT==="deploy-preview",estimatedCents:30,reservationCents:35};
}
async function submit(script,language){
 const c=configuration();
 if(!c.keyConfigured||!c.page2Configured||!c.enabled||!c.databaseConfigured||!c.preview)throw Error("Pika disabled");
 if(typeof script!=="string"||!script.trim()||script.length>240||typeof language!=="string"||!/^[\p{L} -]{2,40}$/u.test(language))throw Error("Invalid speech");
 const batchId="penguin-pilot-01",jobId=batchId+"-pika";
 const sql=neon(process.env.CARD_MOTION_TEST_DATABASE_URL);
 await reserve({batchId,jobId,model:MODEL,cents:c.reservationCents});
 try{
 const response=await fetch("https://api.dev.pika.art/v1/media/"+MODEL,{method:"POST",headers:{"X-API-Key":process.env.CARD_MOTION_PIKA_API_KEY.trim(),"Content-Type":"application/json"},body:JSON.stringify({image:process.env.CARD_MOTION_PIKA_PAGE2_URL,prompt:"Preserve the supplied page-two artwork, composition and characters. Natural festive animation and synchronized speech. Speak only the following dialogue in "+language+": "+JSON.stringify(script.trim())+". No captions, subtitles or new lettering.",duration:15,resolution:"768p",rewrite:false,output_mode:"video"}),redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error("Provider rejected");
 const data=await response.json();
 if(typeof data.id!=="string"||!/^media_[a-zA-Z0-9-]+$/.test(data.id))throw Error("Missing job ID");
 await sql`UPDATE card_motion_preview_jobs SET state='submitted',provider_request_id=${data.id} WHERE job_id=${jobId}`;
 return {jobId,requestId:data.id,reservedCents:c.reservationCents};
 }catch(e){await sql`UPDATE card_motion_preview_jobs SET state='unknown' WHERE job_id=${jobId} AND state='reserved'`;throw Error("Reconcile before retry");}
}
module.exports={configuration,submit};
