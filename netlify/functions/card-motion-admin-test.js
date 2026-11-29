"use strict";
const crypto=require("node:crypto");
const {configuration}=require("./lib/card-fal-provider.cjs");
const {submit}=require("./lib/card-motion-submit.cjs");
const pika=require("./lib/card-motion-pika.cjs");
const creative=require("./lib/card-motion-test-creative.cjs");
const reply=(statusCode,data)=>({statusCode,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},body:JSON.stringify(data)});
exports.handler=async event=>{
 if(process.env.CONTEXT!=="deploy-preview")return reply(404,{error:"Unavailable"});
 if(event.httpMethod!=="POST")return reply(405,{error:"POST required"});
 const secret=process.env.CARD_MOTION_ADMIN_TEST_SECRET;
 const supplied=event.headers?.authorization||event.headers?.Authorization||"";
 if(!secret||!crypto.timingSafeEqual(crypto.createHash("sha256").update(supplied).digest(),crypto.createHash("sha256").update("Bearer "+secret).digest()))return reply(401,{error:"Unauthorized"});
 let body;try{body=JSON.parse(event.body||"{}")}catch{return reply(400,{error:"Invalid JSON"})}
 if(body.action==="generate"){
 if(body.model==="pika"){try{return reply(202,await pika.submit(body.script,body.language))}catch{return reply(409,{error:"Pika blocked or requires reconciliation; do not retry"})}}

 if(!["kling","veo"].includes(body.model))return reply(400,{error:"Invalid model"});
 try{return reply(202,await submit(body.model))}catch{return reply(409,{error:"Generation blocked or requires reconciliation; do not retry"})}
 }
 return reply(200,{pika:pika.configuration(),providerConfigured:configuration().configured,databaseConfigured:Boolean(process.env.CARD_MOTION_TEST_DATABASE_URL),generationAvailable:process.env.CARD_MOTION_TEST_ENABLED==="true",creative,limitCents:200,reason:"Model manifest and reference asset validation required before paid submission"});
};
