// Resolve public assets from the module location, not the current page URL.
// Vite emits the production module inside dist/assets; dev modules are at root.
export function engineAssetUrl(moduleUrl,dev=false){
 const root=new URL(dev?'./':'../',moduleUrl);
 return new URL('engine/19.0.1/stockfish-19-lite-single.js',root);
}
export function createStockfishWorker(){
 const url=engineAssetUrl(import.meta.url,import.meta.env.DEV);
 const worker=new Worker(url.href);
 return worker;
}
export function workerError(event,worker){
 return 'Stockfish could not load'+(event?.message?': '+event.message:'.')+' Refresh with Ctrl+F5 or retry. See browser console for worker/wasm requests.';
}
