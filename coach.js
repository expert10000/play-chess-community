import {createStockfishWorker,workerError} from './engine-worker.js';
import { Chess } from 'chess.js';

export function parseCoachInfo(line) {
  const m=line.match(/\bscore (cp|mate) (-?\d+)/), d=line.match(/\bdepth (\d+)/), p=line.match(/\bpv (.+)/);
  if(!line.startsWith('info ')||!m||!d||!p||/\b(lowerbound|upperbound)\b/.test(line))return null;
  return {kind:m[1],value:Number(m[2]),depth:Number(d[1]),pv:p[1].trim().split(/\s+/)};
}
export function classify(best, trial) {
  if(best.kind==='mate'||trial.kind==='mate'){
    if(trial.kind==='mate'&&trial.value>0)return {level:'good',label:'Winning mate',loss:null};
    if(best.kind==='mate'&&best.value>0)return {level:'bad',label:'Missed forced mate',loss:null};
    if(trial.kind==='mate'&&trial.value<0&&!(best.kind==='mate'&&best.value<0))return {level:'bad',label:'Allows forced mate',loss:null};
    if(best.kind==='mate'&&best.value<0&&trial.kind==='mate'&&trial.value<0)
      return {level:'warning',label:'Forced mate against you',loss:null};
    return {level:'warning',label:'Mate evaluation changed — recheck',loss:null};
  }
  if(trial.value>best.value+20)return {level:'warning',label:'Search disagreement — recheck',loss:null};
  const loss=Math.max(0,best.value-trial.value);
  return {level:loss<=40?'good':loss<=100?'warning':'bad',label:loss<=40?'Good move':loss<=100?'Inaccuracy':'Mistake / blunder',loss};
}
const values={p:1,n:3,b:3,r:5,q:9,k:0};
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen'};
const uci=m=>({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});
export function describeLine(fen,pv) {
  const g=new Chess(fen), mover=g.turn(), sans=[], positions=[g.fen()];
  let balance=0, reply=null, replyCapture=null;
  for(const [i,m] of pv.slice(0,8).entries()){
    let move;try{move=g.move(uci(m))}catch{break}
    sans.push(move.san);positions.push(g.fen());
    const sign=move.color===mover?1:-1;
    if(move.captured)balance+=sign*values[move.captured];
    if(move.promotion)balance+=sign*(values[move.promotion]-1);
    if(i===1&&move.captured){
      const capturedSquare=move.flags.includes('e')?move.to[0]+move.from[1]:move.to;
      replyCapture={from:move.from,to:move.to,capturedSquare,piece:move.captured,pieceName:names[move.captured],san:move.san};
      reply='Opponent can capture your '+names[move.captured]+' with '+move.san+'.';
    }
  }
  const notes=[];
  if(reply)notes.push(reply);
  if(balance<0)notes.push('Net material loss of about '+(-balance)+' pawn units in this sampled continuation; compensation may exist.');
  if(balance>0)notes.push('Net material gain of about '+balance+' pawn units in this sampled continuation.');
  if(!notes.length)notes.push('No net material change detected in the sampled continuation; use the engine score to assess positional effects.');
  return {sans,positions,notes,replyCapture};
}
// Explain only engine evidence replayed legally from the original position.
export function explainAssessment(fen,{best,trial,result,evidence}){
 const optimal=describeLine(fen,best.pv), candidate=evidence??describeLine(fen,trial.pv);
 const bestSan=optimal.sans[0]??'unavailable', reply=candidate.sans[1];
 const reason=result.loss===null
   ? result.label+'. Mate scores and uncertain comparisons are not converted to material.'
   : 'Estimated loss: '+result.loss+' cp. '+(result.level==='good'?'Close to the best engine move.':result.level==='warning'?'The engine prefers an alternative.':'The engine sees a substantially stronger alternative.');
 const lines=[
  'Best: '+bestSan+' ('+formatScore(best)+') · Your move: '+(candidate.sans[0]??'unavailable')+' ('+formatScore(trial)+').',
  reason,
  reply?'Likely reply in the sampled line: '+reply+'.':'No opponent reply available in the sampled line.',
  ...candidate.notes,
  'Search depth: '+best.depth+'/'+trial.depth+' · scores from the moving side’s perspective.',
  'Sampled line: '+(candidate.sans.join(' ')||'unavailable')+'.'
 ];
 return {bestSan,reply,lines,text:lines.join(' ')};
}
export function formatScore(s){return s.kind==='mate'?(s.value>0?'Mate in '+s.value:s.value<0?'Mated in '+(-s.value):'Mate'):(s.value/100).toFixed(2);}
export function searchCoach(fen,depth,move,signal,makeWorker=createStockfishWorker){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(new Error('Cancelled'));return;}
    let w, timer, done=false, latest=null, phase='uci';
    function finish(error,result){if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);w?.terminate();error?reject(error):resolve(result);}
    function abort(){finish(new Error('Cancelled'))}
    signal.addEventListener('abort',abort,{once:true});
    try{
      w=makeWorker();
      timer=setTimeout(()=>finish(new Error('Engine timed out; reduce search depth.')),45000);
      w.onerror=e=>finish(new Error(workerError(e,w)));
      w.onmessage=e=>{if(done)return;for(const raw of String(e.data).split(/\r?\n/)){
        const line=raw.trim();
        if(line==='uciok'&&phase==='uci'){phase='ready';w.postMessage('setoption name Skill Level value 20');w.postMessage('setoption name MultiPV value 1');w.postMessage('isready')}
        else if(line==='readyok'&&phase==='ready'){phase='search';w.postMessage('position fen '+fen);w.postMessage('go depth '+depth+(move?' searchmoves '+move:''))}
        else if(phase==='search'&&line.startsWith('info ')){const info=parseCoachInfo(line);if(info&&(!move||info.pv[0]===move)&&(!latest||info.depth>=latest.depth))latest=info;}
        else if(phase==='search'&&line.startsWith('bestmove ')){
          const bestmove=line.split(/\s+/)[1];
          if(!latest||(latest.depth<depth&&latest.kind!=='mate')||latest.pv[0]!==bestmove||(move&&bestmove!==move)){finish(new Error('No complete engine evaluation; try again.'));return;}
          finish(null,latest);return;
        }
      }};
      w.postMessage('uci');
    }catch(e){finish(e)}
  });
}

// MultiPV is a separate, optional search: compare only a complete set from
// one search iteration, never mix ranks or depths or reuse bound-only scores.
export function searchAlternatives(fen,depth,signal,makeWorker=createStockfishWorker){
 const game=new Chess(fen), count=Math.min(3,game.moves().length);
 if(signal.aborted)return Promise.reject(new Error('Cancelled'));
 if(!count)return Promise.resolve([]);
 return new Promise((resolve,reject)=>{
  let w,timer,done=false,phase='uci',batch=[],batchDepth=null,complete=null;
  function finish(error,result){if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);w?.terminate();error?reject(error):resolve(result);}
  function abort(){finish(new Error('Cancelled'));}
  signal.addEventListener('abort',abort,{once:true});
  try{
   w=makeWorker();timer=setTimeout(()=>finish(new Error('Comparison timed out. Try again.')),45000);
   w.onerror=e=>finish(new Error(workerError(e,w)));
   w.onmessage=e=>{if(done)return;for(const raw of String(e.data).split(/\r?\n/)){
    const line=raw.trim();
    if(line==='uciok'&&phase==='uci'){phase='ready';w.postMessage('setoption name Skill Level value 20');w.postMessage('setoption name MultiPV value '+count);w.postMessage('isready');}
    else if(line==='readyok'&&phase==='ready'){phase='search';w.postMessage('position fen '+fen);w.postMessage('go depth '+depth);}
    else if(phase==='search'&&line.startsWith('info ')){
     const rankMatch=line.match(/\bmultipv (\d+)/);
     const rank=rankMatch?Number(rankMatch[1]):count===1?1:0;
     if(!rank||!line.includes(' score '))continue;
     const info=parseCoachInfo(line);
     if(rank===1){batch=[];batchDepth=info?.depth??null;}
     if(!info||info.depth!==batchDepth||rank!==batch.length+1||rank>count){batch=[];batchDepth=null;continue;}
     batch.push(info);
     if(batch.length===count&&new Set(batch.map(x=>x.pv[0])).size===count){
      if(!complete||batchDepth>=complete[0].depth)complete=batch.slice();
     }
    }else if(phase==='search'&&line.startsWith('bestmove ')){
     const bestmove=line.split(/\s+/)[1];
     if(!complete||complete[0].pv[0]!==bestmove||complete[0].depth<depth){
      finish(new Error('No complete comparable engine lines. Try again.'));return;
     }
     try{finish(null,comparisonRows(fen,complete));}catch(error){finish(error);}return;
    }
   }};
   w.postMessage('uci');
  }catch(e){finish(e);}
 });
}
export function comparisonRows(fen,lines){
 if(!lines.length)return [];
 const g=new Chess(fen),best=lines[0],seen=new Set();
 return lines.map((line,i)=>{
  if(line.depth!==best.depth||seen.has(line.pv[0]))throw Error('Inconsistent comparison lines.');
  const move=resolveHint(g,uci(line.pv[0]),fen);
  if(!move)throw Error('Engine returned an illegal comparison move.');
  seen.add(line.pv[0]);
  const evidence=describeLine(fen,line.pv);
  return {rank:i+1,uci:line.pv[0],san:move.san,score:formatScore(line),depth:line.depth,
   ...classify(best,line),reply:evidence.sans[1]??null,capture:evidence.replyCapture};
 });
}

// A promotion destination may represent four different legal moves. Display the
// best known classification, but require a specific promotion for final review.
export function destinationQuality(results,square){
 const rank={good:0,warning:1,bad:2,unknown:3};
 return [...results].filter(x=>x.move.to===square).sort((a,b)=>rank[a.level]-rank[b.level])[0];
}

export async function evaluateCandidate(fen,depth,move,signal,search=searchCoach){
 const best=await search(fen,depth,null,signal);
 if(signal.aborted)throw new Error('Cancelled');
 const trial=best.pv[0]===move?best:await search(fen,depth,move,signal);
 if(signal.aborted)throw new Error('Cancelled');
 return {best,trial,result:classify(best,trial),evidence:describeLine(fen,trial.pv)};
}
export function coachGuidance({preview,finished,reviewing,opponent,thinking,proposing,ready,selected,quick}){
 if(preview)return 'Preview only · Return to game to continue.';
 if(reviewing)return 'Move played · Analyzing your decision automatically.';
 if(finished)return 'Game finished · Review your last move or start a new game.';
 if(opponent)return thinking?'Stockfish is thinking…':'Stockfish paused · Continue to resume.';
 if(ready)return 'Review the advice · Play the proposed move or try another.';
 if(proposing)return 'Analyzing your proposed move…';
 if(selected)return quick?'Choose a destination · Your move will be played and analyzed.':'Choose a destination · Review before playing.';
 return 'Your turn · Select a piece, or ask for a hint.';
}

export function hintStage(stage){
 return [
  {action:'Hint',source:false,destination:false},
  {action:'Show move',source:true,destination:false},
  {action:'Make move',source:true,destination:true}
 ][stage]||{action:'Hint',source:false,destination:false};
}
export function resolveHint(game,hint,fen){
 if(!hint||game.isGameOver()||game.fen()!==fen)return null;
 return game.moves({verbose:true}).find(m=>m.from===hint.from&&m.to===hint.to&&(m.promotion||'')===(hint.promotion||''))||null;
}
export function proposalAction(level){return level==='bad'?'Play anyway':level==='warning'?'Play despite warning':'Make move';}

/** A proposed move is rendered from a disposable position, never the live game. */
export function createProposal(game,move){
 const fen=game.fen(), legal=resolveHint(game,move,fen);
 if(!legal)return null;
 const simulated=new Chess(fen);
 simulated.move({from:legal.from,to:legal.to,promotion:legal.promotion});
 return {move:legal,fen,after:simulated.fen(),level:'pending'};
}
/** Validate the best alternative against the unchanged live position. */
export function bestAlternative(game,proposal){
 const u=proposal?.bestUci;
 if(!u||!proposal.evidence||!canConfirmProposal(game,proposal))return null;
 const best=resolveHint(game,uci(u),proposal.fen);
 if(!best)return null;
 const m=proposal.move;
 return best.from===m.from&&best.to===m.to&&(best.promotion||'')===(m.promotion||'')?null:best;
}
export function canConfirmProposal(game,proposal){
 return !!proposal?.evidence&&!!resolveHint(game,proposal.move,proposal.fen);
}
