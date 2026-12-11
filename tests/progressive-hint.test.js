import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {hintStage,resolveHint,proposalAction} from '../coach.js';
test('first hint reveals only piece; second reveals destination; third is explicit commit',()=>{
 assert.deepEqual(hintStage(0),{action:'Hint',source:false,destination:false});
 assert.deepEqual(hintStage(1),{action:'Show move',source:true,destination:false});
 assert.deepEqual(hintStage(2),{action:'Make move',source:true,destination:true});
});
test('hint revelation never changes the game and only a legal current hint can be applied',()=>{
 const g=new Chess(),fen=g.fen(),hint={from:'e2',to:'e4'};
 const m=resolveHint(g,hint,fen);assert.equal(m.san,'e4');assert.equal(g.fen(),fen);
 assert.equal(resolveHint(g,{from:'e2',to:'e5'},fen),null);
 g.move(m);assert.equal(resolveHint(g,hint,fen),null);
 assert.deepEqual(g.history(),['e4']);
});
test('promotion preserves the exact hinted promotion',()=>{
 const g=new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
 assert.equal(resolveHint(g,{from:'a7',to:'a8',promotion:'n'},g.fen()).promotion,'n');
 assert.equal(resolveHint(g,{from:'a7',to:'a8'},g.fen()),null);
});
test('advisor permits explicit override of bad moves without implying approval',()=>{
 assert.equal(proposalAction('good'),'Make move');
 assert.equal(proposalAction('warning'),'Play despite warning');
 assert.equal(proposalAction('bad'),'Play anyway');
});
