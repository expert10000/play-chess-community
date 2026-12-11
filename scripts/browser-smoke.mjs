import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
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
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
 page.on('requestfailed',r=>console.log('FAILED',r.url(),r.failure()));
 page.on('response',r=>{if(r.status()>=400||r.url().includes('/engine/'))console.log('HTTP',r.status(),r.url());});
 await page.goto('http://127.0.0.1:'+server.address().port+prefix+'?v=smoke#play');
 await page.locator('#hint-run').waitFor();
 assert.equal(await page.locator('#board').evaluate(el=>getComputedStyle(el).display),'grid');
 assert.equal(await page.locator('#startup-recovery').isVisible(),false);
 await mkdir('artifacts/studio',{recursive:true});
 assert.equal(await page.locator('#board .square').count(),64);
 assert.equal(await page.locator('#board svg.staunton-piece').count(),32);
 for(const color of ['w','b'])for(const type of ['k','q','r','b','n','p'])assert.ok(await page.locator('[data-piece="'+color+type+'"]').count()>0);
 assert.equal(await page.locator('[data-square="d1"] svg').getAttribute('data-piece'),'wq');
 assert.equal(await page.locator('[data-square="e8"] svg').getAttribute('data-piece'),'bk');
 await page.evaluate(()=>window.initialSquare=document.querySelector('[data-square="e2"]'));
 await page.screenshot({path:'artifacts/studio/desktop.png',fullPage:false});
 const fen=await page.locator('#fen').inputValue();
 await page.locator('#hint-run').click();
 await page.waitForFunction(()=>document.querySelector('#hint-run').textContent==='Show move',{},{timeout:60000});
 assert.equal(await page.locator('.hint-source').count(),1);
 assert.equal(await page.locator('.hint-target').count(),0);
 assert.equal(await page.locator('#hint-arrow-path').getAttribute('d'),null);
 assert.equal(await page.evaluate(()=>window.initialSquare===document.querySelector('[data-square="e2"]')),true);
 assert.equal(await page.locator('#fen').inputValue(),fen);
 await page.locator('#hint-run').click();
 assert.equal(await page.locator('#hint-run').textContent(),'Make move');
 assert.equal(await page.locator('.hint-target').count(),1);
 assert.match(await page.locator('#hint-arrow-path').getAttribute('d'),/^M /);
 await page.screenshot({path:'artifacts/studio/hint-arrow.png',fullPage:false});
 await page.locator('#flip').click();
 assert.equal(await page.locator('#board .square').first().getAttribute('data-square'),'h1');
 assert.match(await page.locator('#hint-arrow-path').getAttribute('d'),/^M /);
 await page.locator('#flip').click();
 assert.equal(await page.locator('#fen').inputValue(),fen);
 await page.locator('#hint-run').click();
 await page.waitForFunction(()=>document.querySelector('#moves').textContent!=='No moves yet.');
 await page.waitForFunction(()=>document.querySelector('#last-engine-move').textContent.includes('Stockfish'),{},{timeout:120000});
 assert.match(await page.locator('#status').textContent(),/White to move/);
 assert.equal(await page.locator('#hint-run').textContent(),'Hint');
 assert.notEqual(await page.locator('#fen').inputValue(),fen);
 assert.equal(await page.locator('#hint-arrow-path').getAttribute('d'),null);
 assert.equal(await page.evaluate(()=>window.initialSquare===document.querySelector('[data-square="e2"]')),true);
 // Confirm responsive studio has no horizontal overflow and controls stay accessible.
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#board').scrollIntoViewIfNeeded();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#board .square').count(),64);
 assert.ok(await page.locator('#hint-run').isVisible());
 assert.ok(await page.locator('#advisor-toggle').isVisible());
 await page.screenshot({path:'artifacts/studio/mobile.png',fullPage:false});
 assert.deepEqual(errors,[]);
 const broken=await browser.newPage();
 await broken.route('**/assets/*.js',route=>route.abort());
 await broken.goto('http://127.0.0.1:'+server.address().port+prefix+'?v=broken#play');
 await broken.locator('#startup-recovery').waitFor({state:'visible',timeout:15000});
 assert.ok(await broken.locator('#reload-studio').isVisible());
 await broken.unrouteAll();
 await broken.locator('#reload-studio').click();
 await broken.locator('#hint-run').waitFor();
 assert.equal(await broken.locator('#board .square').count(),64);
 assert.equal(await broken.locator('#startup-recovery').isVisible(),false);
 await broken.close();
 console.log('PASS: real WASM Hint → Show move → Make move → automatic reply at project subpath');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
