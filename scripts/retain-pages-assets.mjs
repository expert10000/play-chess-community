// Keep recent content-addressed bundles available across Pages releases.
// HTML can remain cached while a new release replaces the site.
import {mkdir,readdir,copyFile,stat,unlink,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {constants} from 'node:fs';
const cache=resolve('.pages-assets'),dest=resolve('dist/assets');
const hashed=/^[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/;
await mkdir(cache,{recursive:true});
const current=(await readdir(dest)).filter(n=>hashed.test(n));
for(const file of current)await copyFile(join(dest,file),join(cache,file));
// On first use, recover the currently published entry bundles if reachable.
const site='https://expert10000.github.io/play-chess-community/';
try{
 const response=await fetch(site,{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('HTTP '+response.status);
 const html=await response.text();
 const found=new Set();
 for(const m of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)){
  const u=new URL(m[1],site),name=u.pathname.split('/').pop();
  if(u.origin===new URL(site).origin&&u.pathname===new URL(site).pathname+'assets/'+name&&hashed.test(name))found.add(name);
 }
 for(const name of found){
  try{await stat(join(cache,name));continue;}catch{}
  const r=await fetch(new URL('assets/'+name,site),{signal:AbortSignal.timeout(10000)});
  if(!r.ok||r.headers.get('content-type')?.includes('text/html'))continue;
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length>0&&bytes.length<5_000_000){
   const {writeFile}=await import('node:fs/promises');await writeFile(join(cache,name),bytes);
  }
 }
}catch(error){console.warn('Previous live bundles unavailable:',error.message);}
const entries=await Promise.all((await readdir(cache)).filter(n=>hashed.test(n)).map(async name=>({name,time:(await stat(join(cache,name))).mtimeMs})));
entries.sort((a,b)=>b.time-a.time);
const keep=new Set([...current,...entries.slice(0,20).map(e=>e.name)]);
for(const {name} of entries){
 if(!keep.has(name)){await unlink(join(cache,name));continue;}
 try{await copyFile(join(cache,name),join(dest,name),constants.COPYFILE_EXCL);}catch(e){if(e.code!=='EEXIST')throw e;}
}
console.log('Pages bundle retention:',keep.size,'files including',current.length,'current bundles');
