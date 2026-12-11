// Geometric attack analysis: pseudo-attacks include pinned attackers and are
// not a guarantee that a capture is legal, profitable, or forced.
import { Chess } from 'chess.js';
const files='abcdefgh';
const all=[...files].flatMap(f=>Array.from({length:8},(_,i)=>f+(i+1)));
const pos=s=>[files.indexOf(s[0]),Number(s[1])-1];
const square=(x,y)=>x>=0&&x<8&&y>=0&&y<8?files[x]+(y+1):null;
const opposite=c=>c==='w'?'b':'w';
const diag=[[1,1],[1,-1],[-1,1],[-1,-1]], orth=[[1,0],[-1,0],[0,1],[0,-1]];
const knight=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const directions=t=>t==='b'?diag:t==='r'?orth:t==='q'?[...diag,...orth]:[];
const value={p:1,n:3,b:3,r:5,q:9,k:100};
export const pieceName=t=>({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'})[t];
export function attacks(g,from){
 const p=g.get(from);if(!p)return [];
 const [x,y]=pos(from);
 const steps=p.type==='p'?[[-1,p.color==='w'?1:-1],[1,p.color==='w'?1:-1]]:p.type==='n'?knight:p.type==='k'?[...diag,...orth]:null;
 if(steps)return steps.map(([dx,dy])=>square(x+dx,y+dy)).filter(Boolean);
 const out=[];
 for(const [dx,dy] of directions(p.type))for(let k=1;k<8;k++){
  const s=square(x+k*dx,y+k*dy);if(!s)break;out.push(s);if(g.get(s))break;
 }
 return out;
}
export function threats(g,color){
 const pieces=all.filter(s=>g.get(s)?.color===color);
 const enemy=all.filter(s=>g.get(s)?.color===opposite(color));
 return pieces.map(s=>{
  const attackers=enemy.filter(a=>attacks(g,a).includes(s));
  const defenders=pieces.filter(a=>a!==s&&attacks(g,a).includes(s));
  return {square:s,piece:g.get(s).type,attackers,defenders};
 }).filter(t=>t.attackers.length||(!t.defenders.length&&t.piece!=='k'));
}
export function patterns(g,color){
 const out=[];
 for(const from of all){
  const p=g.get(from);if(p?.color!==color)continue;
  const targets=attacks(g,from).filter(s=>g.get(s)?.color===opposite(color)&&g.get(s).type!=='p');
  if(targets.length>=2)out.push({kind:'fork',from,targets,text:pieceName(p.type)+' '+from+' attacks '+targets.join(' and ')+'.'});
  const [x,y]=pos(from);
  for(const [dx,dy] of directions(p.type)){
   const hits=[];
   for(let k=1;k<8;k++){const s=square(x+k*dx,y+k*dy);if(!s)break;const q=g.get(s);if(q){hits.push({s,q});if(hits.length===2)break;}}
   if(hits.length!==2||hits.some(h=>h.q.color===color))continue;
   const [a,b]=hits;
   if(b.q.type==='k'||value[b.q.type]>value[a.q.type])out.push({kind:'pin',from,targets:[a.s,b.s],text:pieceName(p.type)+' '+from+' pins '+pieceName(a.q.type)+' '+a.s+' against '+pieceName(b.q.type)+' '+b.s+(b.q.type==='k'?' (absolute).':' (relative candidate).')});
   else if(value[a.q.type]>value[b.q.type])out.push({kind:'skewer',from,targets:[a.s,b.s],text:pieceName(p.type)+' '+from+' attacks '+pieceName(a.q.type)+' '+a.s+' with '+pieceName(b.q.type)+' '+b.s+' behind it (skewer candidate).'});
  }
 }
 return out;
}
export function discoveredAttacks(before,after,move){
 const out=[];
 for(const from of all){
  const p=before.get(from),q=after.get(from);
  if(from===move.from||!p||p.color!==move.color||!directions(p.type).length||!q||q.color!==p.color||q.type!==p.type)continue;
  const previous=new Set(attacks(before,from));
  const targets=attacks(after,from).filter(s=>!previous.has(s)&&after.get(s)?.color===opposite(p.color));
  if(targets.length)out.push({kind:'discovered',from,targets,text:move.san+' opens '+pieceName(p.type)+' '+from+' toward '+targets.join(', ')+'.'});
 }
 return out;
}
export function linePatterns(fen,pv){
 const g=new Chess(fen),out=[];
 for(const [i,uci] of pv.slice(0,8).entries()){
  const before=new Chess(g.fen());let move;
  try{move=g.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});}catch{break;}
  const prior=new Set(patterns(before,move.color).map(signature));
  const fresh=patterns(g,move.color).filter(p=>!prior.has(signature(p)));
  for(const p of [...fresh,...discoveredAttacks(before,g,move)])out.push({...p,ply:i+1,move:move.san,color:move.color});
 }
 return out;
}
const signature=p=>p.kind+':'+p.from+':'+p.targets.slice().sort().join(',');
