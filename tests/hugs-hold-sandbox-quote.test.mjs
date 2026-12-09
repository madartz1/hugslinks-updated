import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeComfortSandboxQuote} from '../netlify/functions/_shared/hugs-hold-sandbox-quote.mjs';
const ids=['hugslinks-comfort-signature-v1','hugslinks-comfort-mug-v1'];
function create({badVariant=false,badArt=false,badCost=false}={}){
 const requests=[];
 const fetchImpl=async(url,init)=>{
  const path=new URL(url).pathname;
  requests.push({path,method:init.method,data:init.body?JSON.parse(init.body):null});
  let result;
  if(path==='/stores')result=[{name:"hugslinks's Store",id:1}];
  else if(ids.some(x=>path==='/store/products/@'+x)){
   const i=ids.indexOf(path.split('@')[1]);
   assert.equal(init.headers['X-PF-Store-Id'],'1');
   result={sync_product:{id:50+i,external_id:ids[i]},sync_variants:[{id:69+i,external_id:ids[i]+'-s',variant_id:i===0?(badVariant?20426:20425):1320,
    is_ignored:false,synced:true,availability_status:'active',files:[{type:'default',status:'ok',id:i===0?29:1135714435,filename:badArt?'wrong.png':'hugs-hold-comfort-bear-print.png'}]}]};
  } else if(path==='/orders/estimate-costs')result={costs:{currency:'USD',subtotal:'32.60',shipping:'13.58',total:badCost?'invalid':'47.93'}};
  else assert.fail('Unexpected Printful endpoint');
  return Response.json({code:200,result});
 };
 return {requests,quote:makeComfortSandboxQuote({token:'synthetic_read_only_test_token',fetchImpl})};
}
test('requests only the reviewed bear and mug for a no-charge public sample estimate',async()=>{
 const f=create();
 assert.equal(await f.quote(),true);
 assert.deepEqual(f.requests.filter(x=>x.method==='POST'),[{path:'/orders/estimate-costs',method:'POST',data:{
  recipient:{name:'Comfort HUG Quote Test',address1:'421 8th Avenue',city:'New York',state_code:'NY',country_code:'US',zip:'10001'},
  shipping:'STANDARD',items:[{sync_variant_id:69,quantity:1},{sync_variant_id:70,quantity:1}]}}]);
});
test('rejects a wrong bear variant, wrong print file, or unverifiable supplier total',async()=>{
 for(const variant of [{badVariant:true},{badArt:true},{badCost:true}]) {
  const f=create(variant);
  await assert.rejects(f.quote());
  if(!variant.badCost)assert.equal(f.requests.some(x=>x.method==='POST'),false);
 }
});
