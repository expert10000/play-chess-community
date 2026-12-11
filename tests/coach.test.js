import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {parseCoachInfo,classify,describeLine,searchCoach} from '../coach.js';
const cp=value=>({kind:'cp',value});
const mate=value=>({kind:'mate',value});
test('moving-side score and bound rejection',()=>{
 assert.deepEqual(parseCoachInfo('info depth 12 score cp -150 pv e7e5 g1f3'),{kind:'cp',value:-150,depth:12,pv:['e7e5','g1f3']});
 assert.equal(parseCoachInfo('info depth 12 score cp 20 lowerbound pv e2e4'),null);
});
test('classification thresholds and search disagreement',()=>{
 assert.equal(classify(cp(50),cp(10)).level,'good');
 assert.equal(classify(cp(50),cp(-50)).level,'warning');
 assert.equal(classify(cp(50),cp(-51)).level,'bad');
 assert.equal(classify(cp(50),cp(100)).level,'warning');
});
test('mate scores are not ordinary centipawns',()=>{
 assert.equal(classify(cp(0),mate(-3)).label,'Allows forced mate');
 assert.equal(classify(mate(3),cp(200)).label,'Missed forced mate');
 assert.equal(classify(mate(3),mate(4)).level,'good');
});
test('queen capture and legal continuation replay do not mutate game',()=>{
 const fen='4k3/8/8/8/3r4/8/3Q4/4K3 w - - 0 1';
 const g=new Chess(fen);
 const r=describeLine(fen,['d2d3','d4d3']);
 assert.deepEqual(r.sans,['Qd3','Rxd3']);
 assert.match(r.notes.join(' '),/queen/);
 assert.match(r.notes.join(' '),/9 pawn units/);
 assert.equal(g.fen(),fen);
});
test('black perspective material loss',()=>{
 const fen='4k3/3q4/8/3R4/8/8/8/4K3 b - - 0 1';
 const r=describeLine(fen,['d7d6','d5d6']);
 assert.match(r.notes.join(' '),/queen/);
 assert.match(r.notes.join(' '),/9 pawn units/);
});
test('worker restricts candidate and terminates',async()=>{
 const commands=[];let terminated=false;
 const w={postMessage(msg){commands.push(msg);if(msg==='uci')queueMicrotask(()=>w.onmessage({data:'uciok'}));if(msg==='isready')queueMicrotask(()=>w.onmessage({data:'readyok'}));if(msg.startsWith('go '))queueMicrotask(()=>w.onmessage({data:'info depth 12 score cp 24 pv e2e4 e7e5\nbestmove e2e4'}));},terminate(){terminated=true}};
 const result=await searchCoach(new Chess().fen(),12,'e2e4',new AbortController().signal,()=>w);
 assert.equal(result.value,24);assert.ok(commands.includes('go depth 12 searchmoves e2e4'));assert.equal(terminated,true);
});
test('cancellation terminates worker',async()=>{
 const abort=new AbortController();let terminated=false;
 const pending=searchCoach(new Chess().fen(),12,null,abort.signal,()=>({postMessage(){},terminate(){terminated=true}}));
 abort.abort();await assert.rejects(pending,/Cancelled/);assert.equal(terminated,true);
});
