import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseInfo,engineSide,engineCommands} from '../engine-protocol.js';
test('White score and rank',()=>assert.deepEqual(parseInfo('info depth 14 multipv 2 score cp 35 pv e2e4 e7e5','w'),{rank:2,depth:14,score:'+0.35',bound:false,moves:['e2e4','e7e5']}));
test('Black score converted to white perspective',()=>assert.equal(parseInfo('info depth 10 score cp 175 pv e7e5','b').score,'-1.75'));
test('Mate score and bounds',()=>{let p=parseInfo('info depth 8 score mate -2 upperbound pv e7e5','b');assert.equal(p.score,'M2');assert.equal(p.bound,true);});
test('Incomplete lines ignored',()=>assert.equal(parseInfo('info depth 2','w'),null));
test('Player colors',()=>{assert.equal(engineSide('engine'),'b');assert.equal(engineSide('engine-black'),'w');assert.equal(engineSide('analysis'),null)});
test('Analysis full strength, game single PV',()=>{let opts={skill:5,multipv:3,fen:'test',depth:8};assert.deepEqual(engineCommands('analysis',opts),['setoption name Skill Level value 20','setoption name MultiPV value 3','position fen test','go depth 8']);assert.deepEqual(engineCommands('move',opts).slice(0,2),['setoption name Skill Level value 5','setoption name MultiPV value 1']);});
