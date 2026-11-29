import crypto from "node:crypto";
import fal from "./lib/card-fal-provider.cjs";
import motion from "./lib/card-motion-submit.cjs";
import pika from "./lib/card-motion-pika.cjs";
import creative from "./lib/card-motion-test-creative.cjs";
const {configuration}=fal;
const {submit}=motion;
const reply=(statusCode,data)=>new Response(JSON.stringify(data),{status:statusCode,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export default async function handler(request, context){
 if(context.deploy.context!=="deploy-preview")return reply(404,{error:"Unavailable"});
 if(request.method!=="POST")return reply(405,{error:"POST required"});
 const secret=process.env.CARD_MOTION_ADMIN_TEST_SECRET;
 const supplied=request.headers.get("authorization")||"";
 if(!secret||!crypto.timingSafeEqual(crypto.createHash("sha256").update(supplied).digest(),crypto.createHash("sha256").update("Bearer "+secret).digest()))return reply(401,{error:"Unauthorized"});
 let body;try{body=await request.json()}catch{return reply(400,{error:"Invalid JSON"})}
 if(!body||typeof body!=="object")return reply(400,{error:"Invalid JSON"});
 if(body.action==="generate"){
 if(body.model==="pika"){try{return reply(202,await pika.submit(body.script,body.language))}catch{return reply(409,{error:"Pika blocked or requires reconciliation; do not retry"})}}

 if(!["kling","veo"].includes(body.model))return reply(400,{error:"Invalid model"});
 try{return reply(202,await submit(body.model))}catch{return reply(409,{error:"Generation blocked or requires reconciliation; do not retry"})}
 }
 return reply(200,{pika:pika.configuration(),providerConfigured:configuration().configured,databaseConfigured:Boolean(process.env.CARD_MOTION_TEST_DATABASE_URL),generationAvailable:process.env.CARD_MOTION_TEST_ENABLED==="true",creative,limitCents:200,reason:"Model manifest and reference asset validation required before paid submission"});
};
