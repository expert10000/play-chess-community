import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {evaluateCandidate,coachGuidance} from '../coach.js';
test('review compares original position even when move already committed',async()=>{
 const game=new Chess(),before=game.fen();
 game.move('e4');const after=game.fen(),calls=[];
 const search=async(fen,depth,move)=>{calls.push({fen,depth,move});return move?{kind:'cp',value:15,depth,pv:['e2e4','e7e5']}:{kind:'cp',value:35,depth,pv:['d2d4','d7d5']};};
 const r=await evaluateCandidate(before,12,'e2e4',new AbortController().signal,search);
 assert.deepEqual(calls.map(x=>x.fen),[before,before]);assert.equal(r.result.loss,20);assert.equal(r.result.level,'good');
 assert.equal(game.fen(),after);assert.deepEqual(game.history(),['e4']);
});
test('best candidate requires only one search',async()=>{
 let n=0;const r=await evaluateCandidate(new Chess().fen(),12,'e2e4',new AbortController().signal,async()=>{n++;return {kind:'cp',value:30,depth:12,pv:['e2e4','e7e5']};});
 assert.equal(n,1);assert.equal(r.result.loss,0);
});
test('aborted review cannot initiate second search',async()=>{
 const c=new AbortController();let n=0;
 await assert.rejects(evaluateCandidate(new Chess().fen(),12,'e2e4',c.signal,async()=>{n++;c.abort();return {kind:'cp',value:20,depth:12,pv:['d2d4']};}),/Cancelled/);
 assert.equal(n,1);
});
test('guidance prioritizes review over opponent or game over',()=>{
 assert.match(coachGuidance({reviewing:true,opponent:true,finished:true}),/Analyzing/);
 assert.match(coachGuidance({opponent:true,thinking:true}),/thinking/);
 assert.match(coachGuidance({opponent:true,thinking:false}),/Continue/);
 assert.match(coachGuidance({selected:true,quick:true}),/played and analyzed/);
 assert.match(coachGuidance({ready:true,selected:true}),/Play the proposed move/);
 assert.match(coachGuidance({preview:true,selected:true}),/Return to game/);
});
