import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const prefix='/play-chess-community/', root=resolve('dist');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith(prefix)){res.writeHead(404).end();return;}
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(await readFile(file));
 }catch(e){if(!res.headersSent)res.writeHead(404);res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
 page.on('requestfailed',r=>console.log('FAILED',r.url(),r.failure()));
 page.on('response',r=>{if(r.status()>=400||r.url().includes('/engine/'))console.log('HTTP',r.status(),r.url());});
 await page.goto('http://127.0.0.1:'+server.address().port+prefix+'?v=smoke#play');
 await page.locator('#hint-run').waitFor();
 const fen=await page.locator('#fen').inputValue();
 await page.locator('#hint-run').click();
 await page.waitForFunction(()=>document.querySelector('#hint-run').textContent==='Show move',{},{timeout:60000});
 assert.equal(await page.locator('.hint-source').count(),1);
 assert.equal(await page.locator('.hint-target').count(),0);
 assert.equal(await page.locator('#fen').inputValue(),fen);
 await page.locator('#hint-run').click();
 assert.equal(await page.locator('#hint-run').textContent(),'Make move');
 assert.equal(await page.locator('.hint-target').count(),1);
 assert.equal(await page.locator('#fen').inputValue(),fen);
 await page.locator('#hint-run').click();
 await page.waitForFunction(()=>document.querySelector('#moves').textContent!=='No moves yet.');
 await page.waitForFunction(()=>document.querySelector('#last-engine-move').textContent.includes('Stockfish'),{},{timeout:120000});
 assert.match(await page.locator('#status').textContent(),/White to move/);
 assert.equal(await page.locator('#hint-run').textContent(),'Hint');
 assert.notEqual(await page.locator('#fen').inputValue(),fen);
 assert.deepEqual(errors,[]);
 console.log('PASS: real WASM Hint → Show move → Make move → automatic reply at project subpath');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
