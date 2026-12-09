import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const items=JSON.parse(await readFile(new URL('./gifs/catalog.json',import.meta.url),'utf8'));
const dir=new URL('./assets/hugs-gifs/',import.meta.url);
await mkdir(dir,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
for(const item of items){
 const path=new URL(item.id+'.gif',dir);
 let bytes;try{bytes=await readFile(path)}catch{}
 if(!bytes||hash(bytes)!==item.sha256){
  if(!item.source)throw new Error('Missing or changed local GIF: '+item.id);
  const res=await fetch(item.source,{signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw new Error('GIF download failed: '+item.id+' '+res.status);
  bytes=Buffer.from(await res.arrayBuffer());
  if(hash(bytes)!==item.sha256||!/^GIF8[79]a$/.test(bytes.subarray(0,6).toString('ascii')))throw new Error('GIF validation failed: '+item.id);
  await writeFile(path,bytes);
 }
 if(!/^GIF8[79]a$/.test(bytes.subarray(0,6).toString('ascii')))throw new Error('GIF header invalid: '+item.id);
 console.log('Verified HUGSLinks GIF: '+item.id);
}
