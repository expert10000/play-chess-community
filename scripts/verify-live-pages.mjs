import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const [mode,revision]=process.argv.slice(2);
assert.match(revision??'',/^[a-f0-9]{40}$/);
if(mode==='stamp'){
 const file='dist/index.html',html=await readFile(file,'utf8');
 assert.ok(html.includes('</head>'));
 await writeFile(file,html.replace('</head>','<meta name="play-chess-revision" content="'+revision+'"></head>'));
}else if(mode==='check'){
 const site=new URL('https://expert10000.github.io/play-chess-community/');
 let lastError;
 for(let attempt=1;attempt<=10;attempt++){
  try{
   const url=new URL(site);url.searchParams.set('verify',revision+'-'+attempt);
   const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   assert.ok(response.ok,'HTML HTTP '+response.status);
   const html=await response.text();
   assert.ok(html.includes('name="play-chess-revision" content="'+revision+'"'),'Wrong deployment revision (raw source, stale HTML or competing publisher)');
   const assets=[...new Set([...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(m=>m[1]))];
   assert.ok(assets.some(a=>a.endsWith('.js'))&&assets.some(a=>a.endsWith('.css')),'Missing compiled bundles');
   for(const asset of assets){
    const u=new URL(asset,site);
    assert.ok(u.origin===site.origin&&u.pathname.startsWith(site.pathname+'assets/'),'Unexpected bundle URL '+u);
    const r=await fetch(u,{signal:AbortSignal.timeout(15000)});
    assert.ok(r.ok,'Bundle HTTP '+r.status+' '+u);
    const mime=r.headers.get('content-type')??'';
    assert.match(mime,asset.endsWith('.css')?/text\/css/i:/(?:java|ecma)script/i);
    assert.ok((await r.arrayBuffer()).byteLength>0,'Empty bundle '+u);
   }
   console.log('PASS: live revision '+revision+' and '+assets.length+' compiled bundles');process.exit(0);
  }catch(e){lastError=e;console.warn('Live check '+attempt+': '+e.message);if(attempt<10)await new Promise(r=>setTimeout(r,15000));}
 }
 throw lastError;
}else throw Error('Use stamp or check');
