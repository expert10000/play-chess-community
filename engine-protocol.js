export function parseInfo(line, turn) {
  if (!line.startsWith('info ')) return null;
  const score = line.match(/\bscore (cp|mate) (-?\d+)/);
  const pv = line.match(/\bpv (.+)/);
  const depth = line.match(/\bdepth (\d+)/);
  const rank = line.match(/\bmultipv (\d+)/);
  if (!score || !pv || !depth) return null;
  const n = Number(score[2]) * (turn === 'w' ? 1 : -1);
  const bound = /\b(lowerbound|upperbound)\b/.test(line);
  return { rank: Number(rank?.[1] || 1), depth: Number(depth[1]), score: score[1] === 'mate' ? 'M'+n : (n>0?'+':'')+(n/100).toFixed(2), bound, moves: pv[1].trim().split(/\s+/) };
}
export function engineSide(mode) { return ['engine','coach-white'].includes(mode) ? 'b' : ['engine-black','coach-black'].includes(mode) ? 'w' : null; }
export function isCoach(mode){return ['coach','coach-white','coach-black'].includes(mode);}
export function canCoach(mode,game){return isCoach(mode)&&!game.isGameOver()&&engineSide(mode)!==game.turn();}
export function undoPlayerTurn(game,mode){
 const side=engineSide(mode);
 if(!side)return game.undo()?1:0;
 const history=game.history({verbose:true});
 // Do not undo a lone opening move by the engine (e.g. player is Black).
 const playerIndex=history.findLastIndex(m=>m.color!==side);
 if(playerIndex<0)return 0;
 let count=0;for(let i=history.length-1;i>=playerIndex;i--){game.undo();count++;}
 return count;
}
export function acceptsEngineMove(game,mode,fen,move){
 return !game.isGameOver()&&game.fen()===fen&&engineSide(mode)===game.turn()&&game.moves({verbose:true}).some(m=>m.from+m.to+(m.promotion||'')===move);
}
export function engineCommands(kind, {skill, multipv, fen, depth}) {
  return ['setoption name Skill Level value '+(kind==='move'?skill:20), 'setoption name MultiPV value '+(kind==='move'?1:multipv), 'position fen '+fen, 'go depth '+depth];
}
