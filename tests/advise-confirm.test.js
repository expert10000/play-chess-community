import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {createProposal,canConfirmProposal,bestAlternative} from '../coach.js';
test('proposal moves the piece in a disposable position without modifying FEN or history',()=>{
 const g=new Chess(),before=g.fen(),pgn=g.pgn();
 const p=createProposal(g,{from:'e2',to:'e4'});
 assert.equal(p.fen,before);assert.equal(p.level,'pending');
 const ghost=new Chess(p.after);
 assert.equal(ghost.get('e2'),undefined);assert.equal(ghost.get('e4').type,'p');
 assert.equal(g.fen(),before);assert.equal(g.pgn(),pgn);assert.deepEqual(g.history(),[]);
 assert.equal(canConfirmProposal(g,p),false);
 p.evidence={positions:[before,p.after]};assert.equal(canConfirmProposal(g,p),true);
 g.move('e4');assert.equal(g.fen(),p.after);assert.equal(canConfirmProposal(g,p),false);
});
test('bad legal moves remain confirmable while illegal moves never become proposals',()=>{
 const g=new Chess();
 assert.equal(createProposal(g,{from:'e2',to:'e5'}),null);
 const p=createProposal(g,{from:'f2',to:'f3'});p.level='bad';p.evidence={positions:[p.fen,p.after]};
 assert.equal(canConfirmProposal(g,p),true);
});
test('provisional castling moves both king and rook; cancellation leaves live rights intact',()=>{
 const g=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'),before=g.fen();
 const p=createProposal(g,{from:'e1',to:'g1'}),ghost=new Chess(p.after);
 assert.equal(ghost.get('g1').type,'k');assert.equal(ghost.get('f1').type,'r');
 assert.equal(g.fen(),before);assert.equal(g.get('h1').type,'r');
});
test('provisional capture and promotion preserve the original game',()=>{
 const g=new Chess('1r5k/P7/8/8/8/8/8/4K3 w - - 0 1'),before=g.fen();
 const p=createProposal(g,{from:'a7',to:'b8',promotion:'n'}),ghost=new Chess(p.after);
 assert.equal(ghost.get('b8').type,'n');assert.equal(ghost.get('b8').color,'w');
 assert.equal(g.fen(),before);assert.equal(g.get('b8').type,'r');
});

test('best alternative is legal in the original position and does not commit',()=>{
 const g=new Chess(),fen=g.fen(),p=createProposal(g,{from:'e2',to:'e4'});
 p.bestUci='d2d4';p.evidence={positions:[fen,p.after]};
 assert.equal(bestAlternative(g,p).san,'d4');
 const next=createProposal(g,bestAlternative(g,p));
 assert.equal(next.move.san,'d4');assert.equal(next.level,'pending');
 assert.equal(g.fen(),fen);assert.deepEqual(g.history(),[]);
 p.bestUci='e2e4';assert.equal(bestAlternative(g,p),null);
 p.bestUci='e2e5';assert.equal(bestAlternative(g,p),null);
 p.bestUci='d2d4';g.move('e4');assert.equal(bestAlternative(g,p),null);
});
test('different promotion on the same square remains an alternative',()=>{
 const g=new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
 const p=createProposal(g,{from:'a7',to:'a8',promotion:'q'});
 p.bestUci='a7a8n';p.evidence={positions:[p.fen,p.after]};
 assert.equal(bestAlternative(g,p).promotion,'n');
});
