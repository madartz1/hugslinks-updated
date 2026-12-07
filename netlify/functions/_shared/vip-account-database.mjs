import {neon} from '@neondatabase/serverless';
const testHost='deploy-preview-82--hugslinks-web-build.netlify.app';
export function vipAccountDatabase(url,env=process.env){
 const hostname=new URL(url).hostname;
 const db=hostname===testHost?env.HUGS_VIP_PR82_DATABASE_URL:
  (['hugslinks.com','www.hugslinks.com'].includes(hostname)?env.HUGS_VIP_DATABASE_URL:null);
 return db?neon(db):null;
}
