import {createStockfishWorker,workerError} from './engine-worker.js';
import { Chess } from 'chess.js';
import './style.css';
import {stauntonSvg} from './pieces.js';
import {searchCoach,classify,describeLine,formatScore,destinationQuality,evaluateCandidate,coachGuidance,hintStage,resolveHint,createProposal,canConfirmProposal,explainAssessment,bestAlternative,searchAlternatives} from './coach.js';
import {threats,patterns,linePatterns,pieceName} from './tactics.js';
import {parseInfo,engineSide,engineCommands,isCoach,canCoach,undoPlayerTurn,acceptsEngineMove} from './engine-protocol.js';
const $=id=>document.getElementById(id);
let game=new Chess(), selected=null, flipped=false, worker=null, epoch=0, puzzle=false, timeout=null;
const mode=()=>$('mode').value;
const engineTurn=()=>engineSide(mode())===game.turn();
const coaching=()=>canCoach(mode(),game);
const analysisLines=new Map();
let lastEngineMove=null, lastReview=null, reviewAbort=null, hintAbort=null, hintMove=null, hintText='', hintStep=0, hintFen=null;
const quick=()=>$('coach-flow').value==='quick';
let proposal=null, coachAbort=null, compareAbort=null, mapAbort=null, mapResults=new Map(), preview=null, previewIndex=0;
const moveKey=m=>m.from+m.to+(m.promotion||'');
function clearHint(){hintAbort?.abort();hintAbort=null;hintMove=null;hintText='';hintStep=0;hintFen=null;}
function clearReview(){reviewAbort?.abort();reviewAbort=null;lastReview=null;}
function showReview(){
 $('last-review').hidden=!lastReview||!isCoach(mode());
 if(!lastReview)return;
 $('last-review').dataset.level=lastReview.level;
 $('last-review-title').textContent=lastReview.title;
 $('last-review-body').textContent=lastReview.body;
}
function reviewData(move,data,fen){
 const explanation=explainAssessment(fen,data);
 return {from:move.from,to:move.to,level:data.result.level,title:move.san+' · '+data.result.label,body:explanation.text,details:explanation.lines};
}
async function quickPlay(move){
 if(!coaching()||preview||reviewAbort)return;
 cancel();
 const before=game.fen(), depth=Math.min(16,Number($('depth').value)), uci=moveKey(move);
 const played=game.move({from:move.from,to:move.to,promotion:move.promotion});
 const after=game.fen(), currentMode=mode(),controller=new AbortController();
 reviewAbort=controller;lastEngineMove=null;selected=null;clearLines();
 lastReview={from:played.from,to:played.to,level:'pending',title:played.san+' · Analyzing',body:'Your move is already played. Stockfish is evaluating the original position.'};
 $('score').textContent='—';$('pv').textContent='Reviewing your last move.';render();
 try{
  const data=await evaluateCandidate(before,depth,uci,controller.signal);
  if(controller.signal.aborted||reviewAbort!==controller||game.fen()!==after||mode()!==currentMode)return;
  lastReview=reviewData(played,data,before);
 }catch(e){
  if(controller.signal.aborted||reviewAbort!==controller)return;
  lastReview={from:played.from,to:played.to,level:'unknown',title:played.san+' · Analysis unavailable',body:e.message+' The move remains played.'};
 }finally{
  if(reviewAbort===controller){
   reviewAbort=null;render();
   if(engineTurn()&&!game.isGameOver())start('move');
  }
 }
}
async function showHint(){
 if(!coaching()||preview||proposal||reviewAbort||hintAbort)return;
 if(hintStep){
  const legal=resolveHint(game,hintMove,hintFen);
  if(!legal){clearHint();render();return;}
  if(hintStep===1){hintStep=2;selected=legal.from;hintText='Suggested move: '+legal.san+' ('+legal.from+' → '+legal.to+'). Press Make move to play it.';render();return;}
  // Explicit third click accepts the engine suggestion, even in Advisor mode.
  quickPlay(legal);return;
 }
 cancel();selected=null;
 const controller=new AbortController(),fen=game.fen();hintAbort=controller;hintText='Finding a strong move…';render();
 try{
  const best=await searchCoach(fen,Math.min(12,Number($('depth').value)),null,controller.signal);
  if(controller.signal.aborted||hintAbort!==controller||game.fen()!==fen)return;
  const move=game.moves({verbose:true}).find(m=>moveKey(m)===best.pv[0]);
  if(!move)throw Error('No legal hint returned.');
  hintMove=move;hintFen=fen;hintStep=1;selected=null;hintText='Suggested piece: '+pieceName(move.piece)+' on '+move.from+'. Press Show move to reveal its destination.';
 }catch(e){if(!controller.signal.aborted&&hintAbort===controller)hintText=e.message;}
 finally{if(hintAbort===controller){hintAbort=null;render();}}
}
$('hint-run').onclick=showHint;
$('coach-flow').onchange=()=>{clearCoach();selected=null;render();};
$('advisor-toggle').onclick=()=>{if(!coaching()||preview||reviewAbort)return;$('coach-flow').value=quick()?'confirm':'quick';clearCoach();selected=null;render();};
$('hint-clear').onclick=()=>{clearHint();selected=null;render();};
$('board-commit').onclick=()=>$('coach-play').click();
$('board-retry').onclick=()=>$('coach-retry').click();
$('best-toggle').onclick=()=>{
 if(preview||!bestAlternative(game,proposal))return;
 proposal.showBest=!proposal.showBest;render();
};
$('best-use').onclick=()=>{
 if(preview||!coaching()||reviewAbort)return;
 const alternative=bestAlternative(game,proposal);
 if(alternative)void propose(alternative);
};

$('compare-run').onclick=async()=>{
 if(preview||!coaching()||!canConfirmProposal(game,proposal))return;
 if(compareAbort){compareAbort.abort();compareAbort=null;proposal.compareStatus='Comparison cancelled.';render();return;}
 const current=proposal,fen=current.fen,controller=new AbortController();
 compareAbort=controller;current.compareRows=null;current.compareStatus='Comparing legal moves with Stockfish…';render();
 try{
  const rows=await searchAlternatives(fen,Math.min(12,Number($('depth').value)),controller.signal);
  if(controller.signal.aborted||compareAbort!==controller||proposal!==current||game.fen()!==fen)return;
  current.compareRows=rows;current.compareStatus=rows.length?'Ranked from the original position · MultiPV depth '+rows[0].depth+' · estimates, not guarantees.':'No legal alternatives.';
 }catch(error){if(!controller.signal.aborted&&compareAbort===controller&&proposal===current)current.compareStatus=error.message;}
 finally{if(compareAbort===controller){compareAbort=null;render();}}
};
function renderComparison(){
 const current=!preview&&proposal?.comparison?proposal:null;
 $('multi-compare').hidden=!current;
 $('compare-run').textContent=compareAbort?'Cancel comparison':current?.compareRows?'Refresh top moves':'Compare top 3 moves';
 $('compare-status').textContent=current?.compareStatus??'Optional: compare up to three engine moves in a single MultiPV search.';
 const list=$('compare-list');list.replaceChildren();
 if(!current?.compareRows)return;
 for(const row of current.compareRows){
  const item=document.createElement('div');item.className='compare-row';item.dataset.level=row.level;item.dataset.uci=row.uci;
  const content=document.createElement('div');content.className='compare-row-content';
  const title=document.createElement('strong');title.textContent='#'+row.rank+' · '+row.san+' · '+row.score+(row.uci===moveKey(current.move)?' · Your move':'');
  const detail=document.createElement('small');detail.textContent=(row.rank===1?'Top line':row.label)+(row.loss===null?'':' · '+row.loss+' cp loss')+(row.reply?' · Reply: '+row.reply:'')+(row.capture?' · Captures '+row.capture.pieceName:'');
  content.append(title,detail);
  const use=document.createElement('button');use.type='button';use.textContent=row.uci===moveKey(current.move)?'Selected':'Use '+row.san;use.disabled=row.uci===moveKey(current.move);
  use.onclick=()=>{
   if(proposal!==current||preview||!coaching()||!canConfirmProposal(game,current))return;
   const move=game.moves({verbose:true}).find(m=>moveKey(m)===row.uci);
   if(move)void propose(move);
  };
  item.append(content,use);list.append(item);
 }
}

function clearMap(){mapAbort?.abort();mapAbort=null;mapResults.clear();$('map-status').textContent='Select a piece, then evaluate its destinations.';}
function clearPreview(){preview=null;previewIndex=0;$('preview-controls').hidden=true;}
function updatePreview(){
 const active=!!preview;
 $('preview-controls').hidden=!active;
 $('preview-back').disabled=!active||previewIndex===0;
 $('preview-next').disabled=!active||previewIndex===preview.positions.length-1;
 $('preview-status').textContent=active?'Preview '+previewIndex+'/'+(preview.positions.length-1)+' · '+(previewIndex?preview.sans[previewIndex-1]:'Original position'):'';
 $('coach-play').disabled=active||!canConfirmProposal(game,proposal);
}
function openPreview(){
 if(!proposal?.evidence)return;
 preview=proposal.evidence;previewIndex=1;updatePreview();render();
}
$('preview-open').onclick=openPreview;
$('preview-back').onclick=()=>{if(preview&&previewIndex>0){previewIndex--;updatePreview();render();}};
$('preview-next').onclick=()=>{if(preview&&previewIndex<preview.positions.length-1){previewIndex++;updatePreview();render();}};
$('preview-close').onclick=()=>{clearPreview();updatePreview();render();};
async function mapMoves(){
 if(!selected||preview||proposal||reviewAbort||!coaching())return;
 const from=selected,fen=game.fen(),moves=game.moves({square:from,verbose:true});
 if(!moves.length){$('map-status').textContent='No legal destinations.';return;}
 cancel();const controller=new AbortController();mapAbort=controller;
 const depth=Math.min(10,Number($('depth').value));
 $('map-status').textContent='Evaluating '+moves.length+' legal moves at depth '+depth+'…';render();
 try{
  const best=await searchCoach(fen,depth,null,controller.signal);
  for(const [i,m] of moves.entries()){
   if(controller.signal.aborted||mapAbort!==controller||game.fen()!==fen||selected!==from)return;
   const uci=moveKey(m);
   try{
    const trial=best.pv[0]===uci?best:await searchCoach(fen,depth,uci,controller.signal);
    if(controller.signal.aborted||mapAbort!==controller)return;
    mapResults.set(uci,{...classify(best,trial),move:m,score:formatScore(trial)});
   }catch(e){if(controller.signal.aborted||mapAbort!==controller)return;mapResults.set(uci,{level:'unknown',label:'Unavailable',move:m,score:'—'});}
   $('map-status').textContent='Evaluated '+(i+1)+'/'+moves.length+' · depth '+depth;render();
  }
  $('map-status').textContent+=' · choose a destination for deeper review. Promotion squares show the best known variant.';
 }catch(e){if(!controller.signal.aborted&&mapAbort===controller)$('map-status').textContent=e.message;}
 finally{if(mapAbort===controller){mapAbort=null;render();}}
}
$('map-run').onclick=mapMoves;
$('map-stop').onclick=()=>{clearMap();render();};
$('show-threats').onchange=render;
$('show-tactics').onchange=render;
function overlays(board){
 const coach=isCoach(mode()), marks=new Map(), details=[];
 if(coach&&$('show-threats').checked){
  for(const color of ['w','b'])for(const t of threats(board,color)){
   const attacked=t.attackers.length>0, undefended=!t.defenders.length;
   marks.set(t.square,attacked?(undefended?'unprotected':'attacked'):'undefended');
   if(attacked)details.push((color==='w'?'White ':'Black ')+pieceName(t.piece)+' '+t.square+' attacked by '+t.attackers.join(', ')+(undefended?' · undefended':' · defended by '+t.defenders.join(', ')));
  }
 }
 $('threat-list').replaceChildren();
 if(coach&&$('show-threats').checked)for(const detail of details.length?details:['No geometrically attacked pieces.']){const li=document.createElement('li');li.textContent=detail;$('threat-list').append(li);}
 const tactical=new Map(), found=coach&&$('show-tactics').checked?[...patterns(board,'w'),...patterns(board,'b')]:[];
 $('tactic-list').replaceChildren();
 for(const p of found){const li=document.createElement('li');li.textContent=p.kind+': '+p.text;$('tactic-list').append(li);tactical.set(p.from,'source');for(const t of p.targets)if(!tactical.has(t))tactical.set(t,'target');}
 if(coach&&$('show-tactics').checked&&!found.length){const li=document.createElement('li');li.textContent='No fork, pin or skewer candidates detected.';$('tactic-list').append(li);}
 return {marks,tactical};
}
function clearCoach(){compareAbort?.abort();compareAbort=null;clearHint();clearMap();clearPreview();$('preview-open').disabled=true;$('line-tactics').replaceChildren();coachAbort?.abort();coachAbort=null;proposal=null;$('coach-result').dataset.level='';$('coach-result').textContent='Select a piece and propose a legal move.';$('coach-play').disabled=true;$('coach-retry').disabled=true;$('coach-line').textContent='';}
async function propose(move){
 if(!coaching()||preview||reviewAbort)return;
 cancel();clearLines();$('score').textContent='—';$('pv').textContent='Coach analysis uses the moving player’s perspective.';
 const fen=game.fen(), depth=Math.min(16,Number($('depth').value)), uci=move.from+move.to+(move.promotion||'');
 proposal=createProposal(game,move);if(!proposal)return;
 const controller=new AbortController();coachAbort=controller;
 $('coach-result').textContent='Analyzing '+move.san+'…';$('coach-result').dataset.level='pending';$('coach-retry').disabled=false;render();
 try{
  const data=await evaluateCandidate(fen,depth,uci,controller.signal);
  if(controller.signal.aborted||coachAbort!==controller||game.fen()!==fen)return;
  const {best,trial,result,evidence}=data;proposal.review=reviewData(move,data,fen);
  proposal.level=result.level;proposal.evidence=evidence;
  proposal.bestUci=best.pv[0];proposal.showBest=true;
  const bestMove=resolveHint(game,{from:proposal.bestUci.slice(0,2),to:proposal.bestUci.slice(2,4),promotion:proposal.bestUci[4]},fen);
  proposal.comparison={bestSan:bestMove?.san??'Unavailable',bestScore:formatScore(best),candidateSan:move.san,candidateScore:formatScore(trial),loss:result.loss};
  $('preview-open').disabled=evidence.positions.length<2;
  for(const p of linePatterns(fen,trial.pv)){const li=document.createElement('li');li.textContent='Ply '+p.ply+' ('+p.move+'): '+p.kind+' — '+p.text;$('line-tactics').append(li);}
  $('coach-result').dataset.level=result.level;
  $('coach-result').textContent=proposal.review.title+' · '+proposal.review.body;
  $('coach-line').textContent='Sampled continuation: '+evidence.sans.join(' ');
  $('coach-play').disabled=false;render();
 }catch(e){if(controller.signal.aborted||coachAbort!==controller)return;proposal.level='unknown';$('coach-result').dataset.level='unknown';$('coach-result').textContent=e.message+' Choose another move or retry.';render();}
 finally{if(coachAbort===controller)coachAbort=null;}
}
$('coach-play').onclick=()=>{if(preview||!coaching()||!canConfirmProposal(game,proposal)||$('coach-play').disabled)return;const review=proposal.review;game.move({from:proposal.move.from,to:proposal.move.to,promotion:proposal.move.promotion});changed();lastReview=review;render();};
$('coach-retry').onclick=()=>{clearCoach();selected=null;render();};
function chooseMode(value){$('mode').value=value;flipped=engineSide(value)==='w';changed();location.hash='play';}
$('coach-launch').onclick=()=>chooseMode('coach-white');
$('coach-launch-black').onclick=()=>chooseMode('coach-black');
$('coach-launch-analysis').onclick=()=>chooseMode('coach');

function clearLines(){analysisLines.clear();$('lines').replaceChildren();}
function renderLine(info,fen){
 const g=new Chess(fen),san=[];
 for(const m of info.moves){try{san.push(g.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]}).san)}catch{break}}
 if(!san.length)return;
 const last=analysisLines.get(info.rank);if(last&&last.depth>info.depth)return;
 analysisLines.set(info.rank,{...info,san});$('lines').replaceChildren();
 for(const line of [...analysisLines.values()].sort((a,b)=>a.rank-b.rank)){const el=document.createElement('div');el.textContent=line.rank+'. '+(line.bound?'≈':'')+line.score+' · d'+line.depth+' · '+line.san.join(' ');$('lines').append(el);}
 if(info.rank===1){$('score').textContent=(info.bound?'≈':'')+info.score;$('pv').textContent='Depth '+info.depth+' · '+san.join(' ');}
}
// Keep square nodes stable across engine updates and selection changes.
const squares=new Map();
let renderedFen=null,renderedFlip=null,renderedGame=null,renderedPreview=false;
function boardPoint(square){
 const file='abcdefgh'.indexOf(square[0]),rank=Number(square[1])-1;
 return flipped?[7.5-file,rank+.5]:[file+.5,7.5-rank];
}
function drawArrow(path,move){
 if(!move){path.removeAttribute('d');return;}
 const [x,y]=boardPoint(move.from),[tx,ty]=boardPoint(move.to);
 const length=Math.hypot(tx-x,ty-y);
 if(!length){path.removeAttribute('d');return;}
 const dx=(tx-x)/length,dy=(ty-y)/length;
 path.setAttribute('d','M '+(x+dx*.32)+' '+(y+dy*.32)+' L '+(tx-dx*.27)+' '+(ty-dy*.27));
}
function drawHintArrow(){
 drawArrow($('hint-arrow-path'),!preview&&hintStep===2?hintMove:null);
 const arrow=$('proposal-arrow-path');
 const color={good:'#15803d',warning:'#a16207',bad:'#b91c1c',pending:'#64748b',unknown:'#64748b'}[proposal?.level]||'#64748b';
 arrow.setAttribute('stroke',color);
 $('proposal-arrow-tip').setAttribute('fill',color);
 drawArrow(arrow,!preview&&proposal?proposal.move:null);
 const alternative=!preview&&proposal?.showBest?bestAlternative(game,proposal):null;
 drawArrow($('best-arrow-path'),alternative);
 drawArrow($('capture-arrow-path'),!preview?proposal?.evidence?.replyCapture:null);
}
function updatePlayers(display){
 const top=flipped?'w':'b',bottom=flipped?'b':'w',computer=engineSide(mode());
 for(const [slot,color] of [['top',top],['bottom',bottom]]){
  const name=computer===color?'Stockfish':computer?'You':color==='w'?'White player':'Black player';
  $(slot+'-player').textContent=name;
  $(slot+'-side').textContent=(color==='w'?'White':'Black')+(name==='Stockfish'?' · Local engine':'');
  $(slot+'-turn').hidden=display.turn()!==color||display.isGameOver();
  $(slot+'-turn').textContent=preview?'Preview turn':color===computer&&worker?'Thinking…':'To move';
  $(slot+'-player').closest('.game-strip').dataset.active=String(!$(slot+'-turn').hidden);
 }
}
function render(){
 const b=$('board');let files=[...'abcdefgh'],ranks=[8,7,6,5,4,3,2,1];if(flipped){files.reverse();ranks.reverse()}
 const provisional=!!proposal&&!preview;
 const display=preview?new Chess(preview.positions[previewIndex]):provisional?new Chess(proposal.after):game;
 b.dataset.provisional=String(provisional);
 const fen=display.fen(),last=game.history({verbose:true}).at(-1),inCheck=display.isCheck();
 const animate=!!last&&!preview&&!provisional&&!renderedPreview&&renderedGame===game&&renderedFlip===flipped&&renderedFen!==fen&&last.before===renderedFen;
 const targets=!preview&&!provisional&&!reviewAbort&&!engineTurn()&&selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[];
 const {marks,tactical}=overlays(display);
 $('map-run').disabled=!!preview||provisional||!selected||!!mapAbort||!!reviewAbort||!coaching();$('map-stop').disabled=!mapAbort;
 const reorder=squares.size===0||renderedFlip!==flipped;
 for(const [ri,r] of ranks.entries())for(const [fi,f] of files.entries()){
  const s=f+r,p=display.get(s),quality=preview?null:destinationQuality(mapResults.values(),s);
  let el=squares.get(s);
  if(!el){
   el=document.createElement('button');el.type='button';el.dataset.square=s;
   const piece=document.createElement('span');piece.className='piece';piece.setAttribute('aria-hidden','true');
   const rank=document.createElement('small');rank.className='rank';
   const file=document.createElement('small');file.className='file';
   const threat=document.createElement('span');threat.className='threat-marker';
   const tactic=document.createElement('span');tactic.className='tactic-marker';
   el.append(piece,rank,file,threat,tactic);el.onclick=()=>click(s);squares.set(s,el);
  }
  const [piece,rank,file,threat,tactic]=el.children;
  const capture=!preview?proposal?.evidence?.replyCapture:null;
  const level=!preview&&proposal?.move.to===s&&proposal.level?'coach-'+proposal.level:quality?'coach-'+quality.level:!preview&&!selected&&lastReview?.to===s?'review-'+lastReview.level:'';
  el.className=['square',(fi+ri)%2?'dark':'light',!preview&&!provisional&&s===selected?'selected':'',provisional&&proposal.move.from===s?'proposed-source':'',provisional&&proposal.move.to===s?'proposed-target':'',capture?.capturedSquare===s?'capture-risk':'',targets.includes(s)?'target':'',level,!preview&&hintStage(hintStep).destination&&hintMove?.to===s?'hint-target':'',!preview&&hintStage(hintStep).source&&hintMove?.from===s?'hint-source':'',p?(p.color==='w'?'white-piece':'black-piece'):'',!preview&&!provisional&&last&&(last.from===s||last.to===s)?'last-move':'',!provisional&&p?.type==='k'&&p.color===display.turn()&&inCheck?'king-check':''].filter(Boolean).join(' ');
  el.setAttribute('aria-label',s+(p?' '+(p.color==='w'?'white ':'black ')+pieceName(p.type):'')+(quality?' '+quality.label:'')+(!preview&&proposal?.move.to===s?' proposed '+(proposal.review?.title??'analysis pending'):'')+(capture?.capturedSquare===s?' at risk of capture in the sampled reply':'')+(marks.has(s)?' '+marks.get(s):''));
  el.title=quality?quality.label+' · '+quality.score:'';
  el.setAttribute('aria-disabled',String(!!preview||provisional||!!reviewAbort||engineTurn()||game.isGameOver()));
  const pieceKey=p?p.color+p.type:'';
  if(piece.dataset.key!==pieceKey){piece.innerHTML=p?stauntonSvg(p.type,p.color):'';piece.dataset.key=pieceKey;}
  rank.hidden=fi!==0;rank.textContent=fi===0?r:'';
  file.hidden=ri!==7;file.textContent=ri===7?f:'';
  threat.hidden=!marks.has(s);threat.className='threat-marker '+(marks.get(s)||'');threat.textContent=marks.get(s)==='unprotected'?'!':marks.get(s)==='attacked'?'×':'○';
  tactic.hidden=!tactical.has(s);tactic.className='tactic-marker '+(tactical.get(s)||'');tactic.textContent=tactical.get(s)==='source'?'T':'·';
  if(reorder)b.append(el);
  if(animate&&last.to===s&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&piece.animate){
   const [x,y]=boardPoint(last.from),[tx,ty]=boardPoint(last.to);
   piece.getAnimations().forEach(a=>a.cancel());
   piece.animate([{transform:'translate('+((x-tx)*100)+'%,'+((y-ty)*100)+'%)'},{transform:'translate(0,0)'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)'});
  }
 }
 renderedFen=fen;renderedFlip=flipped;renderedGame=game;renderedPreview=!!preview||provisional;
 drawHintArrow();updatePlayers(provisional?game:display);
 $('status').dataset.state=provisional?'proposed':preview?'preview':reviewAbort||worker&&engineTurn()?'busy':game.isGameOver()?'finished':engineTurn()?'opponent':'ready';
 $('status').textContent=provisional?'Proposed '+proposal.move.san+' · Not yet played':preview?'Read-only continuation preview · '+(display.turn()==='w'?'White':'Black')+' to move':game.isCheckmate()?(puzzle?'Puzzle complete! ':'')+'Checkmate — '+(game.turn()==='w'?'Black':'White')+' wins.':game.isDraw()?'Draw.':(game.turn()==='w'?'White':'Black')+' to move'+(game.isCheck()?' · Check':'');
 if(!preview&&!provisional&&!reviewAbort&&!game.isGameOver()&&engineTurn())$('status').textContent=(game.turn()==='w'?'White':'Black')+' · Stockfish '+(worker?'thinking…':'to move');
 $('resume-engine').hidden=!(engineTurn()&&!game.isGameOver()&&!worker&&!reviewAbort);
 $('pause-engine').hidden=!(engineTurn()&&!game.isGameOver()&&worker);
 $('last-engine-move').textContent=lastEngineMove?.fen===game.fen()&&lastEngineMove.mode===mode()?'Stockfish’s last move: '+lastEngineMove.san:'';
 if(engineTurn()&&!reviewAbort&&!game.isGameOver()&&!proposal)$('coach-result').textContent='Wait for Stockfish to play, then propose your next move.';
 $('coach-turn').textContent=provisional?'Your proposed move · confirmation required':game.isGameOver()?'Game finished.':engineTurn()?'Stockfish is the '+(game.turn()==='w'?'White':'Black')+' player.':(engineSide(mode())?'Your turn — ':'')+(game.turn()==='w'?'White':'Black');
 if(reviewAbort)$('status').textContent='Move played · Analyzing your decision…';
 $('coach-hint').textContent=provisional?(proposal.level==='pending'?'Assessing your proposed move. Nothing has been played.':proposal.evidence?'Review the result, then Confirm move or Cancel proposal.':'Analysis unavailable. Cancel and try again.'):hintStep===1?'Hint 1/3 · The blue piece is recommended. Press Show move.':hintStep===2?'Hint 2/3 · Press Make move or select the green destination.':coachGuidance({preview:!!preview,finished:game.isGameOver(),reviewing:!!reviewAbort,opponent:engineTurn(),thinking:!!worker,proposing:!!coachAbort&&proposal?.level==='pending',ready:!!proposal?.evidence,selected:!!selected,quick:quick()});
 $('assist-toolbar').hidden=!isCoach(mode());
 $('hint-run').disabled=!coaching()||!!preview||provisional||!!reviewAbort||!!hintAbort;
 $('hint-run').textContent=hintAbort?'Finding hint…':hintStage(hintStep).action;
 $('hint-step').textContent=hintStep===1?'1/3 · Piece':hintStep===2?'2/3 · Move':'Progressive hint · 3 steps';
 $('hint-progress').dataset.step=String(hintStep);
 $('hint-clear').hidden=!hintStep&&!hintAbort;
 $('advisor-toggle').disabled=!coaching()||!!preview||!!reviewAbort;
 $('advisor-toggle').setAttribute('aria-pressed',String(!quick()));
 $('advisor-toggle').textContent=quick()?'Advise':'Advise: On';
 $('advisor-label').textContent=quick()?'Advise: test your move before playing it. Normal play is active.':'Advise active · select a piece and destination, then confirm or cancel.';
 $('advise-progress').hidden=quick();
 $('advise-progress').dataset.step=provisional?(proposal.level==='pending'?'2':proposal.evidence?'3':'2'):'1';
 $('coach-play').textContent=proposal?.level==='bad'?'Confirm move · play anyway':'Confirm move';
 $('board-advisor').hidden=quick()||!proposal||!!preview;
 $('board-advisor').dataset.level=proposal?.level||'';
 $('board-advisor-text').textContent=proposal?.review?.title||$('coach-result').textContent;
 const comparison=!preview?proposal?.comparison:null;
 const alternative=!preview?bestAlternative(game,proposal):null;
 $('best-comparison').hidden=!comparison;
 $('best-move-value').textContent=comparison?comparison.bestSan+' · '+comparison.bestScore:'';
 $('your-move-value').textContent=comparison?comparison.candidateSan+' · '+comparison.candidateScore:'';
 $('move-loss-value').textContent=comparison?(comparison.loss===null?'Not comparable':comparison.loss+' cp'):'';
 $('best-alternative-actions').hidden=!alternative;
 $('best-toggle').textContent=proposal?.showBest?'Hide best move':'Show best move';
 $('best-toggle').setAttribute('aria-pressed',String(!!proposal?.showBest&&!!alternative));
 $('best-use').textContent=alternative?'Use '+alternative.san+' instead':'Use best move';
 $('best-overlay-note').hidden=!alternative||!proposal?.showBest;
 renderComparison();
 $('board-advisor-detail').replaceChildren();
 const details=proposal?.review?.details;
 for(const line of (details?(comparison?details.slice(1):details):['Your position and move history are unchanged until confirmation.'])){
  const item=document.createElement('span');item.className='assessment-line';item.textContent=line;$('board-advisor-detail').append(item);
 }
 const replyCapture=!preview?proposal?.evidence?.replyCapture:null;
 $('capture-warning').hidden=!replyCapture;
 $('capture-warning-text').textContent=replyCapture?' '+replyCapture.san+' can capture your '+replyCapture.pieceName+' on '+replyCapture.capturedSquare+'.':'';
 $('board').dataset.hintStep=String(hintStep);
 $('board').dataset.proposalLevel=proposal?.level||'';
 $('board-commit').textContent=proposal?.level==='bad'?'Confirm · play anyway':'Confirm move';
 $('board-commit').disabled=$('coach-play').disabled;
 $('hint-text').textContent=hintText;
 $('proposal-controls').hidden=quick();
 $('coach-result').hidden=quick();
 $('coach-line').hidden=quick();
 $('coach-flow').disabled=!!reviewAbort;
 showReview();
 $('fen').value=game.fen();$('moves').textContent=game.history().map((m,i)=>(i%2===0?Math.floor(i/2)+1+'. ':'')+m).join(' ')||'No moves yet.';
}
function cancel(){if(reviewAbort){reviewAbort.abort();reviewAbort=null;if(lastReview?.level==='pending')lastReview={...lastReview,level:'unknown',title:lastReview.title.replace('Analyzing','Review cancelled'),body:'Your move remains played.'};}clearCoach();clearTimeout(timeout);timeout=null;epoch++;if(worker)worker.terminate();worker=null;$('engine-status').textContent='Engine idle.';}
function changed(){
 clearReview();lastEngineMove=null;
 const coach=isCoach(mode());$('coach-panel').hidden=!coach;
 if($('studio').dataset.coach!==String(coach))$('advanced-engine').open=!coach;
 $('studio').dataset.coach=String(coach);
 $('studio-title').textContent=coach?'Interactive Coach':'Engine laboratory';
 cancel();clearLines();$('score').textContent='—';$('pv').textContent='Position changed.';selected=null;render();if(engineTurn()&&!game.isGameOver())start('move');}
function click(s){if(preview||proposal||reviewAbort||game.isGameOver()||engineTurn())return;const p=game.get(s);if(p?.color===game.turn()){const wasHintSource=hintStep===1&&hintMove?.from===s;clearCoach();selected=wasHintSource?s:selected===s?null:s;render();if(selected&&coaching()&&$('auto-map').checked)mapMoves();return}if(!selected)return;const m=game.moves({square:selected,verbose:true}).filter(x=>x.to===s);if(!m.length)return;let promotion;if(m.length>1){promotion=prompt('Promote to q, r, b or n','q');if(!['q','r','b','n'].includes(promotion))return}try{if(coaching()){const move=m.find(x=>x.promotion===promotion)||m[0];if(hintStep===2&&resolveHint(game,hintMove,hintFen)&&moveKey(move)===moveKey(hintMove))quickPlay(move);else if(quick())quickPlay(move);else propose(move);return;}game.move({from:selected,to:s,promotion});changed()}catch(e){$('status').textContent=e.message}}
function start(kind){
 if(reviewAbort||game.isGameOver()||(kind==='move'&&!engineTurn()))return;cancel();render();clearLines();$('score').textContent='—';$('pv').textContent='Searching…';
 const ticket=epoch,fen=game.fen(),turn=game.turn(),depth=$('depth').value;
 $('engine-status').textContent='Loading Stockfish…';
 const fail=msg=>{if(ticket!==epoch)return;cancel();$('engine-status').textContent=msg;render()};
 try{
 worker=createStockfishWorker();
 render();const send=s=>worker.postMessage(s);timeout=setTimeout(()=>fail('Engine initialization timed out. Check engine assets.'),30000);
 worker.onerror=e=>fail(workerError(e,worker));
 worker.onmessage=e=>{if(ticket!==epoch)return;for(const raw of String(e.data).split(/\r?\n/)){
 const line=raw.trim();
 if(line==='uciok'){send('isready')}
 else if(line==='readyok'){clearTimeout(timeout);$('engine-status').textContent='Searching at depth '+depth+'…';for(const cmd of engineCommands(kind,{skill:$('skill').value,multipv:$('multipv').value,fen,depth}))send(cmd);timeout=setTimeout(()=>fail('Search timed out. Try a lower depth.'),120000)}
 else if(line.startsWith('info ')){const info=parseInfo(line,turn);if(info)renderLine(info,fen)}
 else if(line.startsWith('bestmove ')){
 clearTimeout(timeout);const move=line.split(/\s+/)[1];$('engine-status').textContent='Best move: '+move;
 if(kind==='move'){
  if(!acceptsEngineMove(game,mode(),fen,move)){fail('Engine returned an invalid or outdated move.');return;}
  try{const played=game.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]});selected=null;lastEngineMove={fen:game.fen(),mode:mode(),san:played.san};clearCoach();$('engine-status').textContent='Stockfish played '+played.san;$('pv').textContent='Engine played '+played.san;$('score').textContent='—';clearLines()}catch{fail('Engine returned an invalid move.');return}
 }
 worker?.terminate();worker=null;render();return;
 }
 }};send('uci');
 }catch(e){fail(e.message)}
}
$('resume-engine').onclick=()=>start('move');
$('pause-engine').onclick=()=>{cancel();render();};
$('analyze').onclick=()=>start(engineTurn()?'move':'analysis');$('stop').onclick=()=>{cancel();render()};
$('reset').onclick=()=>{puzzle=false;game.reset();changed()};
$('undo').onclick=()=>{if(proposal){clearCoach();selected=null;render();return;}undoPlayerTurn(game,mode());changed()};
$('flip').onclick=()=>{flipped=!flipped;render()};
$('theme').onchange=e=>document.body.dataset.theme=e.target.value;
$('mode').onchange=()=>{flipped=engineSide(mode())==='w';changed()};
$('depth').onchange=()=>{changed();};
$('auto-map').onchange=()=>{if(reviewAbort||proposal)return;if(!$('auto-map').checked){clearMap();render();}else if(selected&&coaching()&&!preview&&!proposal)mapMoves();};
$('loadfen').onclick=()=>{try{game=new Chess($('fen').value.trim());puzzle=false;changed()}catch(e){$('status').textContent='Invalid FEN: '+e.message}};
$('loadpgn').onclick=()=>{try{const g=new Chess();g.loadPgn($('pgn').value);game=g;puzzle=false;changed()}catch(e){$('status').textContent='Invalid PGN: '+e.message}};
$('exportpgn').onclick=()=>$('pgn').value=game.pgn();
function lesson(){ $('mode').value='analysis';changed();location.hash='play'}
document.querySelectorAll('[data-training-fen]').forEach(el=>el.onclick=()=>{
 try{game=new Chess(el.dataset.trainingFen);puzzle=false;$('mode').value='coach';flipped=game.turn()==='b';$('show-threats').checked=true;$('show-tactics').checked=true;changed();location.hash='play';}
 catch(e){$('status').textContent='Invalid training position: '+e.message;}
});
document.querySelectorAll('[data-opening]').forEach(el=>el.onclick=()=>{game=new Chess();for(const m of el.dataset.opening.split(' '))game.move(m);puzzle=false;lesson()});
$('puzzle').onclick=()=>{game=new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');puzzle=true;lesson()};
$('puzzle2').onclick=()=>{game=new Chess('6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1');puzzle=true;lesson()};
changed();
// The recovery notice is dismissed only after the actual board and CSS initialize.
if(document.querySelectorAll('#board .square').length===64&&getComputedStyle($('board')).display==='grid')window.dispatchEvent(new Event('playchess-ready'));
