import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {attacks,threats,patterns,discoveredAttacks,linePatterns} from '../tactics.js';
import {describeLine,searchCoach,destinationQuality} from '../coach.js';
test('attacks stop at first blocker and include defended pieces',()=>{
 const g=new Chess('4k3/8/8/8/3p4/8/3R4/4K3 w - - 0 1');
 assert.ok(attacks(g,'d2').includes('d4'));assert.ok(!attacks(g,'d2').includes('d5'));
});
test('attacked and undefended queen vs rook',()=>{
 const g=new Chess('4k3/8/8/8/3r4/8/3Q4/K7 w - - 0 1');
 const t=threats(g,'w').find(x=>x.square==='d2');
 assert.deepEqual(t.attackers,['d4']);assert.deepEqual(t.defenders,[]);
 const defended=threats(new Chess('4k3/8/8/8/3r4/8/3Q4/4K3 w - - 0 1'),'w').find(x=>x.square==='d2');
 assert.deepEqual(defended.defenders,['e1']);
});
test('king and queen knight fork in replay',()=>{
 const fen='4k3/5q2/8/8/2N5/8/8/4K3 w - - 0 1';
 const found=linePatterns(fen,['c4d6']).find(p=>p.kind==='fork'&&p.from==='d6');
 assert.ok(found);assert.deepEqual(found.targets.sort(),['e8','f7']);assert.equal(found.ply,1);
});
test('absolute pin and skewer are distinct',()=>{
 const p=new Chess('4k3/4n3/8/8/8/8/8/K3R3 w - - 0 1');
 assert.ok(patterns(p,'w').some(x=>x.kind==='pin'&&x.targets.join(',')==='e7,e8'));
 const s=new Chess('8/4q3/4k3/8/8/8/8/K3R3 b - - 0 1');
 assert.ok(patterns(s,'w').some(x=>x.kind==='skewer'&&x.targets.join(',')==='e6,e7'));
});
test('discovered attack from stationary rook after moving knight',()=>{
 const g=new Chess('4k3/8/8/8/8/4N3/8/K3R3 w - - 0 1'),before=new Chess(g.fen());
 const move=g.move('Nc4');
 assert.ok(discoveredAttacks(before,g,move).some(x=>x.from==='e1'&&x.targets.includes('e8')));
});
test('read-only PV contains exact successive FEN including promotion',()=>{
 const g=new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1'),fen=g.fen(),pgn=g.pgn();
 assert.equal(g.moves({square:'a7',verbose:true}).filter(x=>x.to==='a8').length,4);
 const preview=describeLine(fen,['a7a8n','h8g7']);
 assert.equal(preview.positions.length,3);assert.equal(new Chess(preview.positions[1]).get('a8').type,'n');
 assert.equal(g.fen(),fen);assert.equal(g.pgn(),pgn);assert.equal(g.history().length,0);
});
test('completed mate line may finish earlier than requested depth',async()=>{
 const w={postMessage(msg){if(msg==='uci')queueMicrotask(()=>w.onmessage({data:'uciok'}));if(msg==='isready')queueMicrotask(()=>w.onmessage({data:'readyok'}));if(msg.startsWith('go '))queueMicrotask(()=>w.onmessage({data:'info depth 1 score mate 1 pv f7g7\nbestmove f7g7'}));},terminate(){}};
 const result=await searchCoach('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',12,'f7g7',new AbortController().signal,()=>w);
 assert.equal(result.kind,'mate');assert.equal(result.value,1);
});

test('quality map aggregates best known promotion, never colors another square',()=>{
 const result=[{move:{to:'a8',promotion:'q'},level:'bad'},{move:{to:'a8',promotion:'n'},level:'good'},{move:{to:'a8',promotion:'r'},level:'unknown'}];
 assert.equal(destinationQuality(result,'a8').move.promotion,'n');assert.equal(destinationQuality(result,'b8'),undefined);
});
