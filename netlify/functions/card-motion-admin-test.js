"use strict";
const crypto=require("node:crypto");
const {configuration}=require("./lib/card-fal-provider.cjs");
const creative=require("./lib/card-motion-test-creative.cjs");
const reply=(statusCode,data)=>({statusCode,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},body:JSON.stringify(data)});
exports.handler=async event=>{
 if(process.env.CONTEXT!=="deploy-preview")return reply(404,{error:"Unavailable"});
 if(event.httpMethod!=="POST")return reply(405,{error:"POST required"});
 const secret=process.env.CARD_MOTION_ADMIN_TEST_SECRET;
 const supplied=event.headers?.authorization||event.headers?.Authorization||"";
 if(!secret||!crypto.timingSafeEqual(crypto.createHash("sha256").update(supplied).digest(),crypto.createHash("sha256").update("Bearer "+secret).digest()))return reply(401,{error:"Unauthorized"});
 return reply(200,{providerConfigured:configuration().configured,databaseConfigured:Boolean(process.env.CARD_MOTION_TEST_DATABASE_URL),generationAvailable:false,creative,limitCents:200,reason:"Model manifest and reference asset validation required before paid submission"});
};
