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
export function engineSide(mode) { return mode === 'engine' ? 'b' : mode === 'engine-black' ? 'w' : null; }
export function engineCommands(kind, {skill, multipv, fen, depth}) {
  return ['setoption name Skill Level value '+(kind==='move'?skill:20), 'setoption name MultiPV value '+(kind==='move'?1:multipv), 'position fen '+fen, 'go depth '+depth];
}
