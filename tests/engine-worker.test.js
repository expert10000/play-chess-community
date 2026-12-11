import test from 'node:test';
import assert from 'node:assert/strict';
import {engineAssetUrl} from '../engine-worker.js';
test('production worker resolves to Pages project root, not bundled assets',()=>{
 assert.equal(engineAssetUrl('https://example.github.io/play-chess-community/assets/index-a.js').href,'https://example.github.io/play-chess-community/engine/19.0.1/stockfish-19-lite-single.js');
});
test('development worker resolves from source root',()=>{
 assert.equal(engineAssetUrl('http://localhost:5173/engine-worker.js',true).href,'http://localhost:5173/engine/19.0.1/stockfish-19-lite-single.js');
});
