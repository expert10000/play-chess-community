import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/engine',{recursive:true});
for(const name of ['stockfish-19-lite-single.js','stockfish-19-lite-single.wasm']) await copyFile('node_modules/stockfish/bin/'+name,'public/engine/'+name);
await copyFile('node_modules/stockfish/Copying.txt','public/engine/COPYING.txt');
await copyFile('node_modules/chess.js/LICENSE','public/engine/chess-js-LICENSE.txt');
