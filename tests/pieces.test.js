import test from 'node:test';
import assert from 'node:assert/strict';
import {stauntonSvg} from '../pieces.js';
test('all twelve Staunton chessmen have distinct valid-looking scalable SVG markup',()=>{
 const images=[];
 for(const color of ['w','b'])for(const type of ['k','q','r','b','n','p']){
  const svg=stauntonSvg(type,color);
  assert.match(svg,/^<svg /);assert.match(svg,/viewBox="0 0 64 64"/);
  assert.ok(svg.includes('data-piece="'+color+type+'"'));
  assert.ok(svg.endsWith('</svg>'));
  assert.ok(!svg.includes('<style>'));images.push(svg);
 }
 assert.equal(new Set(images).size,12);
});
test('unknown piece codes do not produce markup',()=>{
 assert.equal(stauntonSvg('constructor','w'),'');
 assert.equal(stauntonSvg('k','x'),'');
});
