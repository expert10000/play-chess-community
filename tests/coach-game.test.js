import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {engineSide,isCoach,canCoach,undoPlayerTurn,acceptsEngineMove,engineCommands} from '../engine-protocol.js';
test('all six modes distinguish player and engine',()=>{
 const g=new Chess();
 for(const mode of ['analysis','coach','engine','engine-black','coach-white','coach-black']){
  assert.equal(isCoach(mode),mode.startsWith('coach'));
 }
 assert.equal(engineSide('coach-white'),'b');assert.equal(engineSide('coach-black'),'w');
 assert.equal(canCoach('coach-white',g),true);assert.equal(canCoach('coach-black',g),false);
 assert.equal(canCoach('coach',g),true);assert.equal(canCoach('engine',g),false);
});
test('White confirmation hands turn to engine, valid reply returns control',()=>{
 const g=new Chess();const original=g.fen();
 assert.equal(acceptsEngineMove(g,'coach-white',original,'e2e4'),false);
 g.move('e4');const fen=g.fen();
 assert.equal(canCoach('coach-white',g),false);
 assert.equal(acceptsEngineMove(g,'coach-white',fen,'e7e5'),true);
 assert.equal(acceptsEngineMove(g,'coach-white',fen,'e7e4'),false);
 g.move('e5');assert.equal(canCoach('coach-white',g),true);
 assert.equal(acceptsEngineMove(g,'coach-white',fen,'e7e5'),false);
 assert.equal(undoPlayerTurn(g,'coach-white'),2);assert.equal(g.fen(),original);
});
test('Black receives engine opening and undo retains it',()=>{
 const g=new Chess();assert.equal(acceptsEngineMove(g,'coach-black',g.fen(),'e2e4'),true);
 g.move('e4');const opening=g.fen();
 assert.equal(undoPlayerTurn(g,'coach-black'),0);
 assert.equal(canCoach('coach-black',g),true);
 g.move('e5');g.move('Nf3');assert.equal(undoPlayerTurn(g,'coach-black'),2);assert.equal(g.fen(),opening);
});
test('undo while reply pending restores player turn only',()=>{
 const g=new Chess();g.move('e4');assert.equal(undoPlayerTurn(g,'coach-white'),1);assert.equal(canCoach('coach-white',g),true);
});
test('terminal position never permits engine or coach move',()=>{
 const g=new Chess();for(const m of ['f3','e5','g4','Qh4#'])g.move(m);
 assert.equal(canCoach('coach-white',g),false);assert.equal(acceptsEngineMove(g,'coach-black',g.fen(),'e1f2'),false);
});
test('engine result cannot be applied after changing mode or FEN',()=>{
 const g=new Chess();const fen=g.fen();
 assert.equal(acceptsEngineMove(g,'coach',fen,'e2e4'),false);
 g.move('e4');assert.equal(acceptsEngineMove(g,'coach-white',fen,'e7e5'),false);
});
test('opponent strength independent of full-strength analysis',()=>{
 const args={skill:5,multipv:3,fen:new Chess().fen(),depth:12};
 assert.equal(engineCommands('move',args)[0],'setoption name Skill Level value 5');
 assert.equal(engineCommands('analysis',args)[0],'setoption name Skill Level value 20');
});
