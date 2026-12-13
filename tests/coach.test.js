import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {parseCoachInfo,classify,describeLine,searchCoach,explainAssessment,searchAlternatives,comparisonRows} from '../coach.js';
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

test('explanation names legal alternative, reply, evaluation and depth',()=>{
 const fen='4k3/8/8/8/3r4/8/3Q4/4K3 w - - 0 1';
 const best={...cp(80),depth:12,pv:['d2d4']};
 const trial={...cp(-110),depth:12,pv:['d2d3','d4d3']};
 const result=classify(best,trial);
 const explanation=explainAssessment(fen,{best,trial,result});
 assert.equal(explanation.bestSan,'Qxd4');
 assert.equal(explanation.reply,'Rxd3');
 assert.match(explanation.text,/190 cp/);
 assert.match(explanation.text,/queen/);
 assert.match(explanation.text,/12\/12/);
});
test('explanation does not invent a reply or convert mate to cp',()=>{
 const fen=new Chess().fen(),best={...mate(3),depth:12,pv:['e2e4']},trial={...cp(20),depth:12,pv:['d2d4','a1a8']};
 const explanation=explainAssessment(fen,{best,trial,result:classify(best,trial)});
 assert.equal(explanation.reply,undefined);
 assert.match(explanation.text,/No opponent reply available/);
 assert.doesNotMatch(explanation.text,/Estimated loss:/);
});

test('reply capture records exact attacker and victim without committing either move',()=>{
 const fen='4k3/8/8/8/3r4/8/3Q4/4K3 w - - 0 1';
 const g=new Chess(fen);
 const result=describeLine(fen,['d2d3','d4d3']);
 assert.deepEqual(result.replyCapture,{from:'d4',to:'d3',capturedSquare:'d3',piece:'q',pieceName:'queen',san:'Rxd3'});
 assert.equal(g.fen(),fen);
 assert.equal(g.history().length,0);
});
test('capture overlay ignores quiet or illegal replies, even if a later ply captures',()=>{
 const fen=new Chess().fen();
 assert.equal(describeLine(fen,['e2e4','e7e5','d2d4','e5d4']).replyCapture,null);
 assert.equal(describeLine(fen,['e2e4','a1a8']).replyCapture,null);
});
test('opponent en passant points to the actual captured pawn square',()=>{
 const fen='4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1';
 const capture=describeLine(fen,['e2e4','d4e3']).replyCapture;
 assert.deepEqual(capture,{from:'d4',to:'e3',capturedSquare:'e4',piece:'p',pieceName:'pawn',san:'dxe3'});
});

function multiWorker(lines,commands=[]){
 let terminated=false;
 const w={postMessage(msg){commands.push(msg);if(msg==='uci')queueMicrotask(()=>w.onmessage({data:'uciok'}));if(msg==='isready')queueMicrotask(()=>w.onmessage({data:'readyok'}));if(msg.startsWith('go '))queueMicrotask(()=>w.onmessage({data:lines.join('\n')}));},terminate(){terminated=true}};
 return {w,terminated:()=>terminated};
}
test('MultiPV compares one completed depth with legal ranked lines',async()=>{
 const commands=[],mock=multiWorker([
 'info depth 11 multipv 1 score cp 55 pv e2e4 e7e5',
 'info depth 12 multipv 1 score cp 40 pv d2d4 d7d5',
 'info depth 12 multipv 2 score cp 25 pv e2e4 e7e5',
 'info depth 12 multipv 3 score cp -10 pv g1f3 g8f6',
 'bestmove d2d4'],commands);
 const rows=await searchAlternatives(new Chess().fen(),12,new AbortController().signal,()=>mock.w);
 assert.deepEqual(rows.map(x=>[x.san,x.loss,x.reply]),[['d4',0,'d5'],['e4',15,'e5'],['Nf3',50,'Nf6']]);
 assert.ok(commands.includes('setoption name MultiPV value 3'));assert.ok(mock.terminated());
});
test('MultiPV rejects incomplete or bounded final lines instead of mixing ranks',async()=>{
 const mock=multiWorker([
 'info depth 11 multipv 1 score cp 10 pv e2e4',
 'info depth 11 multipv 2 score cp 5 pv d2d4',
 'info depth 11 multipv 3 score cp 0 pv g1f3',
 'info depth 12 multipv 1 score cp 20 pv e2e4',
 'info depth 12 multipv 2 score cp 5 upperbound pv d2d4',
 'info depth 12 multipv 3 score cp 0 pv g1f3','bestmove e2e4']);
 await assert.rejects(searchAlternatives(new Chess().fen(),12,new AbortController().signal,()=>mock.w),/No complete comparable/);
 assert.ok(mock.terminated());
});
test('MultiPV rejects illegal moves and inconsistent depths',()=>{
 const fen=new Chess().fen(),a={...cp(20),depth:12,pv:['e2e4']};
 assert.throws(()=>comparisonRows(fen,[a,{...cp(0),depth:12,pv:['a1a8']}]),/illegal/);
 assert.throws(()=>comparisonRows(fen,[a,{...cp(0),depth:11,pv:['d2d4']}]),/Inconsistent/);
});
test('MultiPV cancellation terminates worker',async()=>{
 const abort=new AbortController();let terminated=false;
 const pending=searchAlternatives(new Chess().fen(),12,abort.signal,()=>({postMessage(){},terminate(){terminated=true}}));
 abort.abort();await assert.rejects(pending,/Cancelled/);assert.ok(terminated);
});
