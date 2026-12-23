// Seule cette boucle avance le monde. L'inspecteur et la scène lisent des échantillons.
import {Physics,add,mul} from './engine.js';
import {flat,terrainXML,observeTerrain} from './terrain.js';
import {setupTerrain} from './terrain-ui.js';
import {startWaiting,attachGreeting,captureGreeting} from './waiting.js';
import {rooms} from './rooms.js';
import {Recovery} from './recovery.js';
import {AdaptiveRecovery} from './r28.js';
import {Decision} from './r29.js';
import {Balance,adaptiveRecoveryDefault} from './balance.js';
import {AdaptiveBalance} from './adaptive-balance.js';
import {approvedArmGain} from './arm-correction.js';
import {bodyXML,morphology,CompactBalance} from './compact.js';
import {intentions} from './hand-intent.js';
import {HandTrial,intentionalSuccess} from './hand-trial.js';
import {setupAdaptation,experimentLabel} from './adaptation-ui.js';
import {AdaptationMeter,experimentCSV} from './adaptation-meter.js';
import {displayChoice} from './display-choice.js';
import {FrameBudget,PerformanceLog} from './mobile-performance.js';
import {reuseViews,inspectContacts} from './wasm-views.js';
import {beginDrag} from './manual-interaction.js';
import {InteractionTape} from './manual-replay.js';
import {BalanceMeter} from './balance-meter.js';
import {GuidedBalance} from './guided-balance.js';
import {GaitObserver} from './gait-analysis.js';
import {selectPadMode,assistedGuidance} from './command-replay.js';
import {showCoordination,setupComparison} from './coordination-ui.js';
import {humanBank} from './reference-bank.js';
import {MotionReference} from './motion-reference.js';
import {WalkTrial,GestureTrial,orientStart} from './walk-trial.js';
import {setupWalk,showResult,showReport} from './walk-ui.js';
import {loadLiveAssets} from './balance-getup.js';
import {AdaptedStep} from './r30.js';
import {openingWorld,postureReader,LiveRecorder as Recorder,LiveGesture as PadGesture} from './live-session.js';
import {Challenge} from './challenge.js';
import {gameUI,recordResult} from './game-ui.js';
import {attachPad,PadDrive} from './push-pad.js';
import {Stage,footFraming} from './stage.js';
import {paintOverlay} from './overlay.js';
import {attachPointer,projected,bodies} from './pointer.js';
import {$,all,put,dec,icon,setup,toast,events,analyze,timeline,tab,closePanel,showInspector,pressed,mobile} from './inspector.js';

const canvas=$('simulation'),stage=new Stage(canvas),getupAssets={assetBase:new URL('./getup-assets/',import.meta.url)};
const centeredLoads=matchMedia('(min-height:551px)');
const checkpoint=['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('continue')==='checkpoint';
let physics,posture,modelXML,recovery,getup,trial,pull,game=null,failed=false,busy=false,paused=true,finished=false;
let rec=new Recorder(),previous=null,compare=false,replay=null,playing=false,mode='omni';
const guidance=$('human-coordination'),liveBody=$('live-body');
let preferredBody='compact';
const small=()=>physics?.morphology?.id==='compact';
const liveBalance={assets:null,loading:false,error:null,adaptiveRecovery:adaptiveRecoveryDefault,guided:guidance.defaultChecked};
let experiment=null,adaptationMeter=null;
function balanceController(){
 if(small())return CompactBalance;
 if(experiment||physics.morphology)return AdaptiveBalance;
 return liveBalance.guided?GuidedBalance:Balance;
}
function balanceOptions(){
 if(!experiment)return liveBalance;
 return {adaptiveRecovery:true,intent:experiment.intent,armGain:experiment.learned?approvedArmGain:0,
  get assets(){return physics.morphology?null:liveBalance.assets},
  get loading(){return !physics.morphology&&liveBalance.loading}};
}
const constrainedDisplay=matchMedia('(max-width:960px), (pointer:coarse)');
const budget=new FrameBudget();
let timing=new PerformanceLog(),benchmark=null,readyMS=null,catchUpTimer,between=null;
const markBenchmark=issue=>{
 if(benchmark&&!benchmark.end&&!benchmark.issues.includes(issue))benchmark.issues.push(issue);
};
let tape=null,bank=null,bankReady;
let last=0,acc=0,speed=1,dirty=true,action='push',pendingFrame=false,auditStarted=false,auditContinued=false;
let perf=null,stats=null,meter=null,source=null,clip=null;
let drive=new PadDrive(),recording=null;
let movement=null,movementSource=null,motionReference=null,movementAdaptive=false;
function movementReport(detail){
 const report={...movement.snapshot(detail),morphology:physics.morphology?.id??'reference',adaptiveRecovery:movementAdaptive};
 if(experiment)report.experiment={...experiment,model:morphology(experiment.body),...adaptationMeter?.snapshot(),
  armGain:recovery.correction?.gain??0,hand:rec.walk instanceof HandTrial?handReport(meter.snapshot()):null};
 if(physics.terrain){
  const {id,value,surface}=physics.terrain;
  report.terrain={id,value,surface};
 }
 return report;
}
let pauseAtRest=null;
const invalidate=()=>{dirty=true};
// En pause et en relecture, redessiner aussi au retour du contexte WebGL.
for(const type of ['webglcontextlost','webglcontextrestored']){
 stage.rig?.target.addEventListener(type,invalidate);
}
const {layers,showing}=setup(invalidate);
const {detailedFur,illustration}=displayChoice(constrainedDisplay,invalidate);
const shown=()=>replay===null?rec.frames.at(-1):rec.at(replay);
const allowed=()=>physics&&!trial&&!rec.walk&&!pull&&!drive.active&&!physics.push&&!physics.grab&&!getup&&!failed&&!busy&&replay===null&&!finished;
function handReport(m){
 const {intent,measures,body,newtons,interrupted=false}=rec.walk;
 return {intent,...measures,body,newtons,interrupted,
  passed:m.complete&&!interrupted?intentionalSuccess(intent,{...m,...measures}):null};
}
function take(){
 const m=meter?.snapshot();
 if(m&&experiment)m.experiment={...experiment,...adaptationMeter.snapshot()};
 if(m&&rec.walk instanceof HandTrial){
  m.hand=handReport(m);
  if(m.hand.intent!=='follow')m.walk=m.walking=null;
 }
 if(m?.release!=null&&rec.walk?.id)m.trialId=rec.walk.id;
 if(m?.assist!=null&&drive.source)m.intent=drive.target.slice(0,2);
 // Conserver le dernier bilan sans prolonger les courbes après les quatre
 // secondes d'observation, même si la prise libre continue.
 if(m?.complete&&physics.data.time>m.release+4+1e-8){
  m.leftSlip=m.rightSlip=m.feet[7].copX=m.feet[10].copX=null;
 }
 const frame=rec.capture(physics,getup?(getup.continuation?'SLOW':'GetUp'):mode,recovery,getup,m);
 if(tape?.waiting)captureGreeting(rec,recovery);
 if(experiment){
  frame.morphology=physics.morphology;
  const action=recovery.intent?.action,correcting=!!recovery.correction?.active;
  frame.adaptation={...experiment,action,correcting};
  if(action)frame.decision=intentions[action];
  if(correcting)frame.decision='V4 · '+frame.phase;
 }
 if(movement)frame.movement=movementReport(false);
 if(m?.complete&&rec.walk?.gesture)rec.walk.finish(recording,m,frame.movement);
}
const title=(key=mode)=>[...$('mode').options].find(o=>o.value===key)?.textContent||key;
const zoom=n=>{stage.magnify(n);invalidate()};
const dragging=()=>pointer.dragging&&physics?.grab;
let heldDrag=null,invited=false,contactMade=false,feedback=null;
function clearContact(){
 if(!feedback)return;
 // Une perte de capture ou un changement de pièce peut suspendre la
 // prochaine image. Enlever la prise sans avancer la simulation.
 feedback=null;
 paintOverlay($('overlay'),stage,shown(),layers,rec.frames,null,false);
}
function inviteToPlay(){
 if(!contactMade||invited||!inWorkshop||document.hidden||game)return;
 invited=true;
 const hand=[13,16].includes(physics.grab?.body);
 $('presence-link').dispatchEvent(new CustomEvent('first-contact',{detail:hand?'hand':'play'}));
}
$('paused-drag').addEventListener('change',invalidate);
const pointer=attachPointer(canvas,stage,{
 frame:shown,redraw:invalidate,allowed,clearContact,
 showingGlove:()=>!paused&&stage.pose?.coat,
 // Même une tape entre deux images a son retour, sans armer de ressort.
 mark(){
  if(paused||!stage.pose?.coat)return;
  const contact={...pointer.hint(),active:true,origin:pointer.origin};
  feedback=paintOverlay($('overlay'),stage,shown(),layers,rec.frames,null,false,null,contact,null,contactObstacles());
 },
 select(id){if(allowed()&&(action==='push'||id===13||id===16))$('target').value=id},
 camera(){ $('view').value='free' },
 grab(id,local){
  const p=physics.worldPoint(id,local);
  physics.beginGrab(id,p);
  // Les expériences P2 conservent leur propre réponse aux prises de main.
  const p2Hand=experiment&&(id===13||id===16);
  heldDrag=mode==='omni'?beginDrag(recovery,p,!p2Hand):null;
  return p;
 },
 move(p,moved){
  if(!physics?.grab)return;
  if(heldDrag)heldDrag.point=p;
  if(!heldDrag||paused)physics.moveGrab(p);
  if(moved&&paused&&$('paused-drag').value!=='preview')run();
 },
 release(){
  heldDrag=null;
  if(physics&&!trial&&!pull){
   if(physics.grab)inviteToPlay();
   physics.release();
   clearContact();
  }
 }
});

function resetStats(){
 clearTimeout(catchUpTimer);
 stats={frames:0,wall:0,steps:0,cost:0,sim:0};last=performance.now();acc=0;
 if(!between)timing.resume(last);
}
function sampleStats(wall,ms,n,t){
 const s=stats;
 s.frames++;s.wall+=wall;s.steps+=n;s.cost+=ms;s.sim+=t;
 if(s.wall>=.5){
  perf={fps:s.frames/s.wall,physicsMsPerFrame:s.cost/s.frames,hz:s.steps/s.wall,ratio:s.sim/s.wall};
  stats={frames:0,wall:0,steps:0,cost:0,sim:0};
 }
}
function stop(){
 clearTimeout(catchUpTimer);
 if(!paused)markBenchmark('pause');
 pauseAtRest=null;
 pad.cancel();releasePush();
 if(game&&!game.done)game.assisted=true;
 paused=true;playing=false;pendingFrame=false;acc=0;pointer.clear();clearContact();invalidate();
}
function run(){
 if(!physics||failed||busy)return;
 if(replay!==null){
  if(clip&&replay>=clip.end-1e-8)replay=clip.start;
  else if(replay>=rec.frames.at(-1).t-1e-8)replay=rec.frames[0].t;
  playing=true;
 }else if(!getup?.done&&!finished)paused=false;
 resetStats();invalidate();
}
function fail(error){
 failed=true;busy=false;stop();physics?.release();
 if(getup&&!getup.done)getup.finish('Erreur pendant l’essai');
 $('loading').hidden=true;$('error').hidden=false;
 const canReset=!!physics&&readyMS!==null;
 document.body.classList.toggle('unavailable',!canReset);
 put('error-message',canReset?'La simulation s’est arrêtée. Vous pouvez reprendre au début.':
  'L’atelier n’a pas pu démarrer. Vérifiez le chargement des fichiers puis réessayez.');
 put('restart',canReset?'Revenir au début':'Recharger l’atelier');
 $('restart').onclick=()=>{
  if(!canReset){location.reload();return}
  if(reset())canvas.focus({preventScroll:true});
 };
 if(!canReset&&!document.querySelector('dialog[open]'))$('restart').focus();
 console.error(error);
}
// Charger les trois ressources au premier mouvement dans ce mode. Le
// scénario à départ connu conserve son chargement et sa vérification séparés.
async function prepareGetUp(){
 liveBalance.loading=true;
 try{
  liveBalance.assets=await loadLiveAssets(getupAssets);
 }catch(error){
  liveBalance.error=error;
  toast('Relevage automatique indisponible. '+error.message);
 }finally{
  liveBalance.loading=false;
  invalidate();
 }
}
function setMode(reset=false,yaw=0,free=true){
 const restoreModel=!reset&&physics.data.time===0&&recovery?.waiting;
 drive=new PadDrive();
 posture=postureReader(physics);
 recording=null;
 meter=source=adaptationMeter=null;
 movement=movementSource=null;
 recovery?.dispose();recovery=null;mode=$('mode').value;
 const Controller=mode==='omni'?balanceController():mode==='r30'?AdaptedStep:mode.startsWith('r29')?Decision:mode==='r28'?AdaptiveRecovery:mode==='recovery'?Recovery:null;
 physics.setMode(Controller?'balance':mode);
 if(reset||restoreModel){
  physics.reset();
  if(yaw)orientStart(physics,yaw);
 }
 if(Controller)recovery=new Controller(physics,mode==='omni'?balanceOptions():{action:mode==='r29-step'?'step':'auto'});
 tape=mode==='omni'&&!experiment&&physics.data.time===0?new InteractionTape(yaw):null;
 if(tape&&free&&!physics.terrain){
  startWaiting(recovery);
  tape.waiting=true;
 }
 if(physics.data.time===0){rec.title=experiment?experimentLabel(experiment):title();take()}
 else{rec.title='Commandes multiples';toast('Commande sélectionnée pour la reprise. La pose est conservée.')}
 invalidate();
}
function reset(capacity,yaw=0,terrain=physics?.terrain,nextExperiment=experiment,free=true,recordedBody){
 if(!physics||busy)return;
 // Compiler avant de libérer l’ancien monde. Une erreur laisse la prise intacte.
 let next;
 // Les essais identifiés, reliefs et anciens fichiers conservent leur étalonnage.
 const flatFloor=!terrain||terrain===flat||!terrain.blocks.length&&terrain.surface==='normal';
 const body=nextExperiment?.body??recordedBody??(free&&flatFloor&&mode==='omni'?preferredBody:'reference');
 if((terrain??flat)!==(physics.terrain??flat)||body!==(physics.morphology?.id??'reference')){
  try{
   next=reuseViews(new Physics(physics.mj,terrainXML(bodyXML(modelXML,body),terrain??flat)));
   if(body!=='reference')next.morphology=morphology(body);
   if(terrain&&(terrain.blocks.length||terrain.surface!=='normal'))next.terrain=terrain;
  }catch(error){toast('Modèle indisponible. '+error.message);return}
 }
 experiment=nextExperiment;
 timing=new PerformanceLog();benchmark=between=null;
 guidance.checked=!experiment&&liveBalance.guided;
 for(const field of switches){
  field.checked=!!experiment||liveBalance.adaptiveRecovery;
  field.disabled=!!experiment;
 }
 liveBalance.error=null;
 endGame();
 stop();pointer.deselect();$('mode').value=mode;
 if(rec.frames.length>1)previous=rec;
 replay=null;compare=false;trial=null;pull=null;finished=false;rec=new Recorder(capacity);
 if(getup){
  if(!getup.done)getup.finish('Fin demandée');
  getup.dispose();getup=null;physics.model.opt.timestep=.00125;
  if(!window.__lhGetupAudit&&!checkpoint)auditStarted=auditContinued=false;
 }
 if(next){
  recovery?.dispose();recovery=null;
  next.steps=physics.steps;next.resets=physics.resets;
  physics.dispose();physics=next;
  if(['iso','course'].includes($('view').value))view(defaultView());
 }
 physics.release();perf=null;failed=false;$('error').hidden=true;
 try{setMode(true,yaw,free);resetStats();refresh()}catch(e){fail(e)}
 return !failed;
}
async function loadModel(){
 if(!modelXML){
  const response=await fetch('./humanoid.xml');
  if(!response.ok)throw Error('Modèle indisponible');
  modelXML=await response.text();
 }
 return modelXML;
}
const updateTerrain=setupTerrain({
 open(){stop();return physics.terrain},
 async apply(terrain){
  // Ne charger la source du relief qu'au premier changement de terrain.
  if(!modelXML){
   busy=true;refresh();
   try{await loadModel()}catch(error){toast(error.message);return}
   finally{busy=false;invalidate()}
  }
  reset(undefined,0,terrain);
 }
});
function seek(t,inTrack=false){
 if(!Number.isFinite(t)||busy||!physics||rec.frames.length<2)return;
 if(clip&&!inTrack)restorePlayback();
 const start=clip?.start??rec.frames[0].t,end=clip?.end??rec.frames.at(-1).t;
 // Un curseur HTML peut arrondir le dernier chiffre de la borne.
 stop();replay=t>=end-1e-8?end:Math.max(start,t);invalidate();
}
function stepReplay(forward){
 // Relire les poses réellement enregistrées, même à cadence irrégulière.
 const time=shown().t;
 const frame=forward?rec.frames.find(f=>f.t>replay+1e-9):rec.frames.findLast(f=>f.t<time-1e-9);
 if(frame)seek(frame.t,true);
}
$('scrub').oninput=e=>seek(e.target.valueAsNumber,true);
$('scrub').onpointerdown=()=>{if(playing)stop()};
$('scrub').onkeydown=e=>{
 if(replay===null)return;
 // Une touche de borne doit suspendre la lecture même si la poignée
 // est déjà sur cette borne et que le navigateur n'émet pas « input ».
 if(e.key==='Home'||e.key==='End'){
  e.preventDefault();
  seek(e.key==='Home'?clip?.start??rec.frames[0].t:clip?.end??rec.frames.at(-1).t,true);
  return;
 }
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();
 stepReplay(e.key==='ArrowRight');
};
$('interval').onclick=()=>{seek(replay);$('scrub').focus({preventScroll:true})};
$('live').onclick=()=>{stop();replay=null;restorePlayback()};
events(seek,invalidate);
$('compare').onclick=()=>{
 if(!previous||rec.frames.length<2){toast('Terminez une prise, réinitialisez et démarrez une seconde prise pour les comparer.');return}
 compare=!compare;invalidate();
};
liveBody.onchange=()=>{
 if(!physics||!allowed()||experiment)return;
 preferredBody=liveBody.value;
 reset();
};
$('mode').onchange=()=>{
 if(!physics||!allowed())return;
 stop();pointer.deselect();
 if(small()||$('mode').value==='omni'&&mode!=='omni'&&preferredBody==='compact'){
  mode=$('mode').value;
  reset();
  return;
 }
 try{setMode();refresh()}catch(e){fail(e)}
};
$('pause').onclick=()=>{
 if(!paused||playing)stop();
 else if(finished&&replay===null){seek(rec.frames[0].t);run()}
 else run();
};
$('step').onclick=()=>{
 if(replay!==null)stepReplay(true);
 else if(paused&&!busy&&!finished)pendingFrame=true;
};
$('step').title='Image suivante · 20 ms en direct, 25 ms pour GetUp (.)';
$('speed').onchange=e=>{
 speed=+e.target.value;resetStats();
 if(speed!==1)markBenchmark('speed');
 if(clip)clip.originalSpeed=null;
 if(game&&!game.done&&speed!==1)game.assisted=true;
};
$('reset').onclick=()=>reset();
$('stance').onclick=()=>{
 if(!allowed()||mode!=='omni'||!paused||physics.data.time!==0)return;
 // Deux secondes visibles et enregistrées.
 // Une intervention libre rend aussitôt la main à l'utilisateur.
 pointer.deselect();
 canvas.focus({preventScroll:true});
 pauseAtRest=physics.steps+Math.round(2/physics.dt);
 run();
};
$('new-run').onclick=()=>{
 if(reset())$('choices').querySelector('button:enabled')?.focus({preventScroll:true});
};
$('library').addEventListener('beforetoggle',e=>{if(e.newState==='open'&&physics)refresh()});
$('library').addEventListener('toggle',e=>{if(e.newState==='open')$('library').scrollTop=0});

function restorePlayback(){
 const owner=clip??game;
 if(owner?.originalSpeed!=null){
  speed=owner.originalSpeed;$('speed').value=String(speed).replace(/^0\./,'.');
  owner.originalSpeed=null;
 }
 if(clip?.camera){
  stage.restore(clip.camera);
  $('view').value=clip.view;
 }
 clip=null;
}
function endGame(){
 restorePlayback();
 if(game){
  if(!game.done){
   stop();physics.release();trial=null;finished=true;
   rec.title+=' · interrompu';
  }
  game=null;invalidate();
 }
}
function startGame(side){
 if(!physics||busy)return;
 $('challenge-intro').close();
 closePanel();
 if(physics.terrain||small()){if(!reset(undefined,0,flat,experiment,false))return}
 else if(!paused||physics.data.time!==0||game||getup||trial||rec.walk||pull||failed||finished||physics.push)reset(undefined,0,flat,experiment,false);
 if(failed)return;
 if(!mobile())tab('setup');
 pointer.deselect();$('mode').value='r29-step';setMode();
 const reach=+document.querySelector('[name=reach]:checked').value;
 game=new Challenge(side,physics.steps,speed!==1,reach);
 trial=game.spring;
 rec.title='Défi · main '+(side==='left'?'gauche':'droite')+' · '+reach+' cm';
 canvas.focus({preventScroll:true});run();refresh();
}
$('challenge').onclick=()=>{
 if(!physics||busy||game)return;
 $('library').close();
 if(!paused||playing)stop();
 put('game-start-note',physics.terrain?'Choisir une main rétablit le sol plat et lance la manche.':physics.data.time||trial||getup||pull||failed||finished||physics.push?
   'Choisir une main réinitialise la simulation et lance la manche.':'Choisir une main lance la manche.');
 $('challenge-intro').showModal();
};
$('play-left').onclick=()=>startGame('left');
$('play-right').onclick=()=>startGame('right');
function releaseGame(){
 if(!game||paused||replay!==null||failed||!game.drop())return;
 // La prise se termine avant la prochaine intégration, sans modifier la dernière pose enregistrée.
 physics.release();invalidate();
}
$('let-go').onpointerdown=e=>{if(e.isPrimary&&e.button===0){e.preventDefault();releaseGame()}};
$('let-go').onclick=releaseGame;
$('game-exit').onclick=()=>{
 endGame();refresh();canvas.focus({preventScroll:true});
};
$('game-again').onclick=()=>{if(game?.done)startGame(game.side)};
$('game-slow').onclick=()=>{
 if(!game?.done)return;
 game.originalSpeed??=speed;speed=.5;$('speed').value='.5';
 seek(Math.max(0,game.release-.75));run();
};

function showSchedule(rows){
 rec.schedule=rows;
 $('milestones').replaceChildren(...rows.map(([s,name,description])=>{
  const li=document.createElement('li'),time=document.createElement('time');
  const step=document.createElement('span'),note=document.createElement('small');
  time.textContent=dec(s,s%1?2:0)+' s';
  time.title=String(Math.round(800*s)/800).replace('.',',')+' s';
  note.textContent=description;
  step.append(name,note);li.append(time,step);
  return li;
 }));
}
function releaseWalk(){
 if(!rec.walk||replay!==null||!physics.push&&!drive.active&&!physics.grab)return;
 markBenchmark('release');
 rec.walk.release(physics,drive);
 showSchedule(rec.walk.schedule);
 invalidate();
}
function startTrial(settings,gesture,assisted){
 mode='omni';
 // Jusqu'à 100 images/s plus les deux bornes. Pour un geste long,
 // conserver la fin du film sans limiter la durée de l’effort.
 const seconds=gesture?gesture.ticks/800:settings.seconds;
 const delay=gesture?gesture.startTick/800:2;
 if(!reset(Math.min(3602,Math.ceil((seconds+delay+4)*100)+2),settings?.yaw,physics.terrain,experiment,false,gesture?.body))return;
 launchTrial(settings,gesture,assisted);
}
function launchTrial(settings,gesture,assisted){
 if(gesture){
  recording=new PadGesture(gesture.startTick,physics.morphology?.id);
  // Même si le geste finit pendant la première mise en charge, garder
  // sa demande pour choisir un départ plus tardif ou la rejouer en direct.
  rec.gesture={start:null,input:recording};
  rec.walk=new GestureTrial(physics,gesture,assisted);
 }else rec.walk=new WalkTrial(physics,settings);
 rec.title=rec.walk.title+(experiment?' · '+experimentLabel(experiment):'');
 showSchedule(rec.walk.schedule);
 if(!mobile())tab('setup');
 canvas.focus({preventScroll:true});
 run();refresh();
}
const walkUI=setupWalk({
 open(){
  stop();
  return rec.frames.length>1;
 },
 start:startTrial,
 lastGesture:()=>rec.gesture?.input,
 retry(assisted){startTrial(null,rec.gesture.input,assisted)},
 release:releaseWalk,
 report(){
  stop();
  const m=clip?.measurement??shown().measurement;
  if(!m&&rec.walk?.gesture&&finished)return walkUI.edit();
  const gesture=m?.assist!=null&&m.release!=null&&m.start===rec.gesture?.start?rec.gesture.input:null;
  showReport(m,rec.frames[0].t,gesture);
 },
 review(key,foot=null){
  const measurement=clip?.measurement??shown().measurement;
  const t=foot?measurement?.feet[foot].peakTime:measurement?.[key];
  if(t==null)return;
  const peak=key==='peakTime',gesture=key==='start';
  seek(peak||gesture?t:t-.5);
  const end=gesture?measurement.release+2.25:t+(peak ? .5 : 2.25);
  clip={measurement,gesture,originalSpeed:speed,foot:peak?foot??measurement.peakFoot:null,
   start:replay,end:Math.min(rec.frames.at(-1).t,end)};
  if(peak){
   clip.camera=stage.camera;
   clip.view=$('view').value;
   const first=rec.at(clip.start),last=rec.at(clip.end);
   clip.framing=footFraming(rec.frames.filter(f=>f.t>=first.t&&f.t<=last.t));
   // Observer du côté de la semelle choisie, quelle que soit l’orientation initiale.
   const i=9*clip.foot;
   view('feet');
   stage.yaw=Math.atan2(first.xmat[i+3],first.xmat[i])+(clip.foot===7 ? .94 : Math.PI-.94);
  }
  speed=peak ? .25 : gesture ? 1 : .5;
  $('speed').value=peak?'.25':gesture?'1':'.5';
  canvas.focus({preventScroll:true});
  run();refresh();
 }
});

const tests={
 decide:['r29',.33,3040,'R29 · Automatique'],
 'step-test':['r29-step',.33,3040,'R29 · Pas demandé'],
 trial:['recovery',.25,3040,'R26 · Rattrapage'],
 'release-test':['r29-step',.33,1760,'R29 · Lâcher précoce'],
 'adaptive-test':['r30',.33,1760,'R30 · Lâcher précoce']
};
for(const [id,[value,distance,release,name]] of Object.entries(tests))$(id).onclick=()=>{
 if(!allowed()||physics.data.time!==0||!paused)return;
 if((physics.terrain||small())&&!reset(undefined,0,flat,experiment,false))return;
 $('library').close();pointer.deselect();$('mode').value=value;setMode();
 rec.title=name;
 showSchedule([[0,'Station','Entrée debout, sans saisie'],[10,'Traction','Main gauche · cible à '+Math.round(distance*100)+' cm'],[10+release/800,'Lâcher','Observation de la récupération'],[16,'Fin de l’essai','Arrêt de l’intégration']]);
 trial={start:physics.steps,distance,release,body:16,axis:[1,0,0],delay:8000};
 run();
};
function driveSpring(program){
 const n=physics.steps-program.start-program.delay;
 if(n===0){
  program.point=physics.worldPoint(program.body,[0,0,0]);physics.beginGrab(program.body,program.point);
 }
 if(n>=0&&n<program.release){
  const u=Math.min(1,n/(program.ramp??400));
  physics.moveGrab(add(program.point,mul(program.axis,program.distance*(u*u*u*(10+u*(6*u-15))))));
 }
 if(n===program.release){physics.release();if(program===pull)pull=null}
}
const directions={forward:[1,0,0],backward:[-1,0,0],lateral:[0,1,0],right:[0,-1,0],up:[0,0,1]};
for(const angle of [45,135,225,315]){
 const rad=angle*Math.PI/180;
 directions[angle]=[Math.cos(rad),Math.sin(rad),0];
}
const settings={push:[1,15,150],pull:[16,33,3800]};
function ranges(){
 const [a,d]=[$('intensity'),$('duration')];
 put('magnitude',a.value+(action==='push'?' N':' cm'));
 put('duration-value',action==='push'?d.value+' ms':dec(+d.value/1000,1)+' s');
 a.setAttribute('aria-valuetext',$('magnitude').textContent);
 d.setAttribute('aria-valuetext',$('duration-value').textContent);
 for(const el of [a,d])el.style.setProperty('--fill',100*(+el.value-el.min)/(el.max-el.min)+'%');
}
function edit(kind){
 if($('target').value)settings[action]=[+$('target').value,+$('intensity').value,+$('duration').value];
 action=kind;
 const push=kind==='push',[target,intensity,duration]=settings[kind];
 for(const el of all('[data-action]'))pressed(el,kind===el.dataset.action);
 const targetList=push?bodies.map((_,i)=>i).slice(1):[16,13];
 $('target').replaceChildren(...targetList.map(id=>new Option(bodies[id],id)));
 $('target').value=target;
 Object.assign($('intensity'),{min:push?5:1,max:push?120:60,step:push?5:1,value:intensity});
 Object.assign($('duration'),{min:push?50:500,max:push?600:5000,step:push?25:100,value:duration});
 put('intensity-label',push?'Intensité':'Déplacement cible');
 put('duration-label',push?'Durée':'Lâcher après');
 put('apply-label',push?'Appliquer la poussée':'Tirer la main');
 $('hold-push').hidden=!push||mode!=='omni';
 ranges();
}
for(const btn of all('[data-action]'))btn.onclick=()=>edit(btn.dataset.action);
$('intensity').oninput=$('duration').oninput=ranges;edit('push');
// La commande maintenue agit exactement au même point que la poussée minutée.
const holdPush=$('hold-push');
const assist=$('pad-assist');
assist.onchange=invalidate;
const adaptive=$('adaptive-recovery');
guidance.checked=liveBalance.guided;
guidance.onchange=()=>{
 liveBalance.guided=guidance.checked;
 // Ne remplacer le propriétaire de Physics.control qu'entre deux efforts.
 // Conserver l'état des appuis et les compteurs sans toucher à la pose.
 if(!finished&&mode==='omni'){
  const prev=recovery,Controller=balanceController();
  prev.dispose();
  recovery=new Controller(physics,liveBalance);
  for(const field of ['memory','state','stepsTaken','falls','rises'])recovery[field]=prev[field];
  if(prev.waiting)attachGreeting(recovery);
  if(recovery.fallback)toast('Profil indisponible. Équilibre 360° reste actif.');
 }
 invalidate();
};
// Un seul réglage pour le direct et les répétitions. La demande exportée
// reste indépendante du contrôleur choisi pour la rejouer.
const switches=[adaptive,$('load-adaptive'),$('try-adaptive')];
for(const input of switches){
 input.checked=liveBalance.adaptiveRecovery;
 input.onchange=()=>{
  liveBalance.adaptiveRecovery=input.checked;
  for(const other of switches)other.checked=input.checked;
  invalidate();
 };
}
const pad=attachPad($('push-pad'),{
 yaw:()=>stage.yaw,
 ready:()=>allowed()&&!dragging()&&mode==='omni',
 change(force){
  if(!force){
   drive.set(null);
   if(physics?.push?.pad)releasePush();
   invalidate();
   return;
  }
  if(drive.active)drive.set(force);
  else if(allowed()&&!dragging()){
   pointer.deselect();
   recording=new PadGesture(undefined,physics.morphology?.id);
   drive.set(force,assist.checked);
   run();
  }
  invalidate();
 }
});
function sustainPush(){
 if(!allowed()||dragging()||pad.active()||mode!=='omni'||action!=='push')return;
 pointer.deselect();
 const force=mul(directions[$('push-direction').value],+$('intensity').value);
 physics.push={body:+$('target').value,force,remaining:Infinity,held:true};
 pressed(holdPush,true);
 run();
}
function releasePush(){
 if(rec.walk||!physics?.push?.held)return;
 inviteToPlay();
 physics.push=null;
 clearContact();
 pressed(holdPush,false);
 invalidate();
}
holdPush.onpointerdown=e=>{
 if(e.isPrimary&&e.button===0){
  e.preventDefault();
  holdPush.setPointerCapture(e.pointerId);
  sustainPush();
 }
};
function releaseButton(){
 if(!physics?.push?.pad)releasePush();
}
holdPush.onpointerup=holdPush.onpointercancel=holdPush.onlostpointercapture=releaseButton;
holdPush.onkeydown=e=>{
 if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)sustainPush()}
};
holdPush.onkeyup=e=>{if(e.code==='Space'||e.code==='Enter')releaseButton()};
holdPush.onblur=releaseButton;
$('apply').onclick=()=>{
 if(!allowed()||dragging())return;
 pointer.deselect();closePanel();
 const body=+$('target').value,direction=$('push-direction').value,axis=directions[direction];
 const value=+$('intensity').value,ms=+$('duration').value;
 if(action==='push'){
  if(body===1&&value===15&&ms===150&&['forward','backward','lateral'].includes(direction))physics.smallPush(direction);
  else {
   // applyPush décrémente en secondes. Placer l'échéance au milieu du dernier
   // intervalle pour ne pas appliquer un pas de trop par arrondi binaire.
   const count=Math.round(ms/1000/physics.dt);
   physics.push={body,remaining:(count-.5)*physics.dt,force:mul(axis,value)};
  }
 }else pull={body,axis,delay:0,release:Math.round(ms*.8),start:physics.steps,distance:value/100};
 run();
};
$('push').onclick=()=>{
 if(!allowed())return;
 $('library').close();pointer.deselect();physics.pushBody();run();
};

async function startGetup(continuation){
 if(!physics||experiment||failed||busy||replay!==null||trial||rec.walk||pull)return;
 if(continuation?auditContinued||!(checkpoint&&!getup||getup?.done&&!getup.continuation&&getup.summary().observedHold):auditStarted||getup||physics.data.time!==0)return;
 $('library').close();closePanel();stop();pointer.deselect();busy=true;
 recovery?.dispose();recovery=null;refresh();
 let next=physics;
 try{
  const module=await import('./local-getup/cycle.js');
  const assets=getup?.assets??await module.loadCycleAssets(getupAssets);
  let cycle,identity=assets.identities;
  if(!getup)next=new Physics(physics.mj,assets.xml);
  if(continuation){
   const {SlowContinuation,loadFinalCheckpoint,FINAL_STATE_SHA}=await import('./local-getup/continuation.js');
   const saved=getup?null:await loadFinalCheckpoint();
   if(saved)next.model.opt.timestep=.00125;
   cycle=new SlowContinuation(next,assets,{checkpoint:saved,previousSummary:getup?.summary()});
   identity={...identity,checkpoint:saved?FINAL_STATE_SHA:null};
   auditContinued=true;
  }else{
   cycle=new module.GetUpCycle(next,assets);auditStarted=true;
  }
  if(next!==physics){physics.dispose();physics=next;rec=new Recorder();compare=false}
  meter=source=movement=movementSource=null;
  getup?.dispose();getup=cycle;
  rec.title=continuation?'GetUp · Suite SLOW':'GetUp · Départ connu';
  await window.__lhGetupAudit?.({kind:'start',row:cycle.last,summary:cycle.summary(),identities:identity,initialState:cycle.initialState});
  timing=new PerformanceLog();benchmark=between=null;
  take();busy=false;finished=cycle.done;perf=null;
  if(!finished)run();refresh();
 }catch(e){if(next!==physics)next.dispose();fail(e);refresh()}
}
$('getup-start').onclick=()=>startGetup(false);
$('getup-continue').onclick=()=>startGetup(true);
if(checkpoint)put('getup-continue','Restaurer le point final et continuer SLOW');
async function advanceGetup(){
 busy=true;
 try{
  await window.__lhGetupAudit?.({kind:'reserve',ticks:getup.ticks,pending:getup.nextTicks});
  const row=getup.advance();
  await window.__lhGetupAudit?.({kind:'sample',row,summary:getup.summary()});
  if(getup.done){
   paused=finished=true;acc=0;
   await window.__lhGetupAudit?.({kind:'final',summary:getup.summary(),state:getup.stateVector(),spec:getup.assets.entry.spec});
  }
 }finally{busy=false}
}
const notes={
 omni:'Tirez doucement un membre. Maintenez la traction sur un bras pour marcher, puis tirez plus loin pour courir.',
 r29:'Le mannequin tente de garder l’équilibre et peut décider de faire un pas.',
 'r29-step':'Le contrôleur prépare un pas sous traction. Le pied reste libre de prendre ou de perdre appui.',
 r30:'Expérimental. La posture s’adapte à la traction de la main. Le pied peut finir son pas après le lâcher.',
 r28:'Le contrôleur compare maintien, transfert de charge et pas avant de décider.',
 recovery:'Une traction vers l’avant peut déclencher un pas du côté de la main sollicitée.',
 balance:'Les moteurs corrigent la posture sans programmer de pas.',
 passive:'Les moteurs sont inactifs. La gravité et les contacts agissent sur les articulations.'
};
$('analyze-run').onclick=()=>{tab('analysis');invalidate()};
function refresh(){
 const f=shown();if(!f)return;
 const review=replay!==null,active=playing||!paused;
 document.body.classList.toggle('running',active);
 if(document.body.classList.contains('replay')!==review){
  document.body.classList.toggle('replay',review);
  showTool();
 }
 $('scene').classList.toggle('feet',stage.feet);
 $('scene').classList.toggle('pulling',!!dragging());
 const preview=paused&&!review&&!finished&&!game&&pointer.mode==='pick'&&$('paused-drag').value==='preview'&&(allowed()||dragging());
 const status=failed?'Arrêt sur erreur':busy?'Chargement…':review?'Relecture':finished?'Essai terminé':preview?'Aperçu seul':paused?'En pause':'En cours';
 put('status',status);
 put('session',getup||trial||rec.walk||finished||experiment?rec.title:mode==='omni'?'Équilibre 360°':'Manipulation libre');
 $('adapt').disabled=$('walk').disabled=!physics||busy||!!game;
 $('challenge').disabled=$('walk').disabled||!!experiment;
 $('release-walk').hidden=!rec.walk||review||!physics.push&&!drive.active&&!physics.grab;
 const unapplied=!!(finished&&!review&&rec.walk?.gesture&&!meter);
 showResult(f.measurement,clip,replay,unapplied);
 gameUI(game,f,{paused,playing,review});
 const phase=f.fallen&&f.mode!=='omni'?'Chute détectée':f.decision||f.phase;
 const onset=trial?trial.delay/800:0;
 let detail=trial&&f.t<onset?'Traction dans '+dec(onset-f.t,1)+' s':f.t>0||mode==='r28'?phase:'';
 if(rec.walk&&f.t<rec.walk.onset-1e-8)detail=(rec.walk instanceof HandTrial?'Traction':'Poussée')+' dans '+dec(rec.walk.onset-f.t,1)+' s';
 if(unapplied)detail='Geste terminé avant l’appui';
 if(tape?.waiting&&!review&&paused&&!meter&&Math.abs(f.t-2)<1e-8&&f.left>30&&f.right>30&&!f.fallen)detail='Équilibre acquis';
 if(pauseAtRest!==null)detail='Pause dans '+dec(2-f.t,1)+' s';
 if(drive.active&&!physics.push)detail=(drive.turn?'Freinage':'Mise en appui')+' · 0 N';
 if(review&&f.measurement?.waiting)detail='Reprise d’appui · 0 N';
 if(game)detail=detail.replace(' · appui ',' · appui visé ');
 else if((!f.t&&mode==='r28')||detail.includes(' · appui '))detail+=' · consigne';
 if(f.measurement?.pull&&!f.measurement.complete&&!f.fallen)
  detail+=' · '+dec(Math.hypot(f.velocity[0],f.velocity[1]),2)+' m/s';
 if(f.force>.01)detail+=' · '+dec(f.force,1)+' N';
 if(f.forecast!=null&&(!game||!mobile()))detail+=' · Marge à +100 ms estimée à '+dec(1000*f.forecast)+' mm';
 if(mobile()&&!review&&getup?.done&&getup.summary().observedHold&&!getup.continuation)detail='Suite SLOW dans Simulation';
 if(review)detail=(playing?'Lecture':'Pause')+' · '+detail;
 put('progress',detail);
 // Une invitation tant que ses pattes sont libres, sans remplacer les mesures.
 $('invitation').hidden=preview||!small()||!allowed()||contactMade||meter!=null||!!game||
  !f.t||f.fallen||layers.raw||stage.feet||pointer.mode!=='pick'||pauseAtRest!==null;
 const label=active?'Pause':finished&&!review?'Revoir':review?'Lire':f.t>0?'Reprendre':'Démarrer';
 const pause=$('pause');
 if(pause.dataset.label!==label){
  pause.dataset.label=label;pause.innerHTML=icon(active?'pause':'play')+'<span>'+label+'</span>';pause.title=label+' (Espace)';
 }
 pause.disabled=failed||busy;
 $('step').disabled=active||busy||failed||(review?replay>=(clip?.end??rec.frames.at(-1).t)-1e-8:finished);
 $('reset').disabled=busy;
 $('terrain').disabled=busy||!!game||!!experiment;
 updateTerrain(physics.terrain);
 $('mode').disabled=!allowed()||!!experiment;
 liveBody.parentElement.hidden=!!experiment||!!physics.terrain||!!getup||mode!=='omni';
 showMotionReference();
 liveBody.disabled=!allowed();
 liveBody.value=small()?'compact':'reference';
 $('adapt').dataset.active=!!experiment;
 $('leave-adapt').hidden=!experiment;
 $('leave-adapt').disabled=busy;
 $('p2-scenario').hidden=!experiment;
 put('adapt-summary',experiment?experimentLabel(experiment):'Morphologie, intentions et mesure mobile');
 put('model-mass',dec(physics.model.body_subtreemass[1],3)+' kg');
 const displayed=review&&!getup?f.mode:mode;
 if($('mode').value!==displayed)$('mode').value=displayed;
 $('mode').parentElement.hidden=!!getup;
 $('protocol').hidden=!rec.schedule;
 $('perturb').hidden=!!getup||!!rec.schedule||!!game;
 if(rec.schedule){
  const n=rec.schedule.findLastIndex(([t])=>t<=f.t+1e-8);
  Array.from($('milestones').children).forEach((el,i)=>el.className=i===n?'active':i<n?'done':'');
 }
 const note=rec.walk instanceof HandTrial?'La même force est appliquée au centre de la main. Ouvrez le bilan pour vérifier l’intention.':
  rec.walk?'La poussée cesse au lâcher. Sélectionnez le bilan sur la scène pour revoir le pic de glissement.':
  experiment?'Balance · V2 sur sol plat, sans guidage CMU.'+(physics.morphology?' GetUp désactivé sur cette morphologie.':'')+
    (experiment.intent!=='standard'?' Tirez une main pour observer la réponse.':''):
  displayed==='omni'&&liveBalance.error?'Relevage indisponible. Réinitialisez pour réessayer.':notes[displayed];
 const welcome=small()&&!experiment&&!getup&&!rec.walk&&!review&&!liveBalance.error;
 put('mode-note',getup?'GetUp utilise une entrée connue et sa propre commande.':
  welcome?'Prenez sa patte et tirez doucement pour marcher ensemble. Tirez un peu plus loin pour courir.':note);
 $('getup-panel').hidden=!getup&&!checkpoint;
 $('getup-result').hidden=!getup;
 $('getup-previous').hidden=!getup?.continuation;
 $('getup-continue').hidden=!!getup?.continuation;
 put('getup-previous',getup?.continuation?'GetUp · '+getup.previousSummary.ticks+' pas · '+dec(getup.previousSummary.calmSeconds,3)+' s de calme':'');
 if(!getup)put('getup-result','');
 $('getup-continue').disabled=review||busy||failed||auditContinued||!(checkpoint&&!getup||getup?.done&&getup.summary().observedHold);
 if(getup){
  const n=getup.continuation?4000:10200;
  const s=getup.summary();
  const line=getup.continuation?'\nPoussée 15 N · '+s.pushAppliedTicks+' / 120 pas'+(!s.pushAppliedTicks?' après 1 s calme':''):'';
  put('getup-result',review?'Relecture · '+f.phase:f.phase+' · '+getup.ticks+' / '+n+' pas'+line+
    '\nCalme continu · '+dec(s.calmSeconds,3)+' s'+(getup.done?'\n'+getup.reason+'\n'+(s.observedHold?'Calme observé sur ce cas.':'Tous les critères ne sont pas atteints.'):''));
 }
 const start=allowed()&&f.t===0&&paused;
 $('stance').hidden=!start||mode!=='omni';
 if(!$('stance').hidden){
  put('stance-label',recovery?.waiting?'Le saluer':'Poser les pieds');
  const label=recovery?.waiting?'Le saluer et faire une pause après deux secondes':'Poser les pieds et faire une pause après deux secondes';
  $('stance').title=label;
  $('stance').setAttribute('aria-label',label);
 }
 for(const id of Object.keys(tests))$(id).disabled=!start||!!experiment;
 $('scenarios').disabled=!!game;
 $('push').disabled=!allowed();
 $('getup-start').disabled=!start||auditStarted||checkpoint||!!experiment;
 $('reset-note').hidden=$('new-run').hidden=start;
 $('new-run').disabled=busy;
 $('options').disabled=!allowed();
 holdPush.hidden=action!=='push'||displayed!=='omni';
 holdPush.disabled=!allowed()&&(!physics.push?.held||physics.push.pad===true);
 const gesture=review&&clip?.gesture,scheduled=!review&&rec.walk?.gesture&&drive.active;
 $('push-pad').hidden=!gesture&&!scheduled&&(mode!=='omni'||review||!!rec.walk||!!trial||!!getup||!!game||finished||failed);
 $('pad').disabled=!!rec.walk||!allowed()&&!drive.active||!!dragging();
 assist.parentElement.hidden=$('push-pad').hidden||review||!!scheduled;
 assist.disabled=pad.active();
 put('assist-note',assist.checked?'Le disque accompagne la montée en force et les virages. Un geste brusque attend la reprise des appuis.':'Le disque applique immédiatement la force demandée. Un geste brusque peut provoquer une chute.');
 assist.parentElement.title=$('assist-note').textContent;
 adaptive.parentElement.hidden=displayed!=='omni'||review||!!game||!!getup||!!trial||!!experiment;
 adaptive.disabled=!!experiment||busy||failed||!finished&&!allowed();
 adaptive.parentElement.title=$('adaptive-note').textContent;
 $('adaptive-note').hidden=adaptive.parentElement.hidden||!adaptive.checked;
 guidance.parentElement.hidden=adaptive.parentElement.hidden||small();
 guidance.disabled=adaptive.disabled||!finished&&(!!physics.fallen||!!recovery?.getup||!!movement&&!movement.complete);
 $('guidance-note').hidden=guidance.parentElement.hidden||!guidance.checked;
 if(!$('guidance-note').hidden)put('guidance-note',recovery?.fallback?
  'Profil absent ou incompatible. Équilibre 360° reste actif.':
  physics.terrain?'Le terrain conserve sa commande spécifique, sans influence CMU.':
  assistedGuidance?'Le profil guide les marches, les tractions et le disque assisté. Sans aide du disque, le témoin reste actif.':
  'Le profil guide les marches à cap fixe et les tractions. Le disque conserve la commande témoin.');
 $('compare-coordination').disabled=!!experiment||busy||failed||!!getup||!!game||!!trial||!!pull||!!physics.push||!!physics.grab||drive.active;
 const intent=scheduled?drive.target:gesture&&f.measurement?.start===clip.measurement.start?f.measurement.intent:null;
 pad.display(gesture?f.forceVector:physics.push?.pad?physics.push.force:null,gesture||scheduled?{intent}:null);
 for(const button of all('[data-action]'))button.disabled=!allowed();
 $('locked').hidden=!!allowed()||drive.active||!!physics.push?.held||!!dragging();
 if(!allowed())put('locked',review?'Revenez au direct pour manipuler le mannequin.':finished?'Réinitialisez pour préparer un autre essai.':trial||getup?'Les sollicitations libres sont suspendues pendant ce scénario.':paused?'Reprenez la simulation pour terminer l’effort.':'Effort en cours.');
 const showLoads=!failed&&f.left!=null;
 $('loads').hidden=!showLoads;$('hint').hidden=showLoads||failed;
 if(showLoads){
  const load=x=>x>0&&x<3?'< 3 N':dec(x)+' N';
  put('left-load',load(f.left));put('right-load',load(f.right));put('support',f.support);
  $('balance-bar').parentElement.style.visibility=f.left+f.right>0?'visible':'hidden';
  $('balance-bar').style.width=100*f.left/(f.left+f.right||1)+'%';
 }else put('hint-text',review?'Relecture de la pose initiale':dragging()&&paused?'Le geste reste en pause':experiment?experimentLabel(experiment):recovery?.waiting&&!paused?'Il vous remarque':recovery?.waiting?'Il vous attend · '+(mobile()?'Touchez Le saluer':'Espace pour démarrer'):mode==='omni'?'Tirez une main plus loin pour courir':mobile()?'Démarrez pour poser les pieds':'Glissez un membre ou démarrez pour poser les pieds');
 const id=review?null:pointer.hover||pointer.selected;
 $('pick-label').hidden=!id;
 const tip=!mobile()&&paused&&!preview&&pointer.hover&&allowed()?' · Ctrl pour un aperçu':'';
 if(id)put('pick-label',bodies[id]+tip+(dragging()&&!layers.force?' · '+dec(physics.lastForce,1)+' N':''));
 $('perf-label').hidden=!perf||!paused||review;
 if(perf&&!review){
  put('hz',dec(perf.hz)+' Hz');put('fps',dec(perf.fps)+' FPS');put('rtf',dec(perf.ratio,2)+' ×');
 }else{put('hz','— Hz');put('fps','— FPS');put('rtf','— ×')}
 if($('exports').open)exportSummary();
 timeline(f,rec,rec.walk?rec.walk.end/800:rec.schedule?16:getup?rec.frames[0].t+(getup.continuation?19.25:14.25):0,replay,clip);
 analyze(f,rec,compare?previous:null,previous,physics.joints,dirty||!active,showCoordination);
}
// Conserver la pointe de la prise et sa valeur hors des outils flottants.
function contactObstacles(){
 const {x,y}=canvas.getBoundingClientRect(),boxes=[];
 for(const el of $('scene').querySelectorAll('#loads,.views,#corner,#tools,#zoom,#push-pad,#pick-label')){
  const b=el.getBoundingClientRect();
  if(b.width&&b.height&&getComputedStyle(el).visibility!=='hidden')
   boxes.push({left:b.left-x,right:b.right-x,top:b.top-y,bottom:b.bottom-y});
 }
 return boxes;
}
function paintFrame(tier=constrainedDisplay.matches?budget.tier:0){
 const f=shown();if(!f)return;
 showing(f.morphology?.id==='compact');
 const grab=dragging();
 const selected=replay===null&&!grab?pointer.selected:null;
 // Réserver la bande des charges dès le départ, sans recadrer au premier contact.
 const bottomSpace=centeredLoads.matches?(innerWidth<=650?52:64):0;
 stage.render(f,{...layers,tier,illustration:illustration(),fineFur:detailedFur(),still:paused&&!playing,selected,highlight:clip?.foot,framing:clip?.framing,bottomSpace});
 // La relecture et les essais programmés conservent leurs mesures mais
 // ne donnent pas la main. Le disque ne pousse pas en attente d'appui.
 let contact=pointer.hint(),spring=replay!==null||trial||pull?f.grab:null;
 if(contact?.armed&&!paused&&stage.pose?.coat)contact={...contact,active:true,origin:pointer.origin};
 if(grab){
  const {body,local,target}=grab;
  const force=physics.lastForce>0?f.external.find(r=>r.body===body)?.force:null;
  contact={body,point:physics.worldPoint(body,local),force,active:!paused,
   finger:pointer.finger,pose:pointer.pose,origin:pointer.origin};
  if(paused)spring={...contact,target}; // aperçu de la cible avec Ctrl
 }else if(replay===null&&!paused&&!rec.walk&&physics.push?.held){
  const applied=f.external.find(r=>r.body===physics.push.body);
  if(applied)contact={...applied,active:true,pose:'touch'};
 }
 // Une image de relecture en pause peut être la seule à être peinte.
 // Mesurer les outils à leur nouvelle place dès cette image.
 refresh();
 const reserved=contact?.active||spring||layers.reaction?contactObstacles():[];
 const discover=pointer.discover&&!layers.raw&&(!f.t||!paused&&f.waiting);
 const ref=compare&&replay!==null&&f.t>=previous.frames[0].t&&f.t<=previous.frames.at(-1).t+1e-9?previous.at(f.t):null;
 feedback=paintOverlay($('overlay'),stage,f,layers,rec.frames,spring,discover,ref,contact,selected,reserved);
 dirty=false;
}
// Les images dépendent de l'écran. Chaque contact et chaque fenêtre du bilan
// sont mesurés à 800 Hz, même pendant une image lente ou un pas manuel.
function stepBalance(inspect){
 const fallback=selectPadMode(recovery,drive);
 tape?.record(physics,drive,heldDrag,liveBalance.adaptiveRecovery);
 // Inclure l’attente initiale du disque, même avant le premier effort livré.
 const intent=drive.request??physics.grab??physics.push;
 if(intent&&intent!==movementSource){
  movement=observeTerrain(physics,new GaitObserver(physics,{controller:recovery,
    reference:physics.morphology?null:motionReference,bank:physics.morphology?null:bank}));
  if(fallback)movement.fallback=fallback;
  movementAdaptive=!!experiment||liveBalance.adaptiveRecovery;
 }
 movementSource=intent;
 const observing=movement&&!movement.complete;
 if(observing)movement.before(physics,recovery,drive.active?drive.target:physics.push?.force);
 // Une pause d'appui au milieu d'un virage appartient au même geste.
 // Démarrer le bilan au premier effort réel et le terminer au lâcher.
 const input=drive.source??physics.grab??physics.push;
 if(input&&input!==source){
  meter=observeTerrain(physics,new BalanceMeter(physics,rec.walk?.axis,drive.active?drive.assist:null));
  if(experiment)adaptationMeter=new AdaptationMeter();
  if(drive.active)rec.gesture={start:meter.start,input:recording};
 }
 source=input;
 const measuring=meter&&!meter.complete;
 if(measuring)meter.before(physics,!!input);
 recovery.step(measuring||observing||inspect?()=>{
  inspectContacts(physics,observing&&movement,measuring&&meter);
  if(inspect)rec.inspect(physics);
 }:null);
 const measured=measuring||observing?posture():null;
 if(measuring)meter.after(measured,recovery);
 if(!invited&&!contactMade&&input&&!trial&&!pull&&!rec.walk&&!experiment&&
   (physics.lastForce>2||physics.push?.held&&physics.data.xfrc_applied.some(f=>Math.abs(f)>2)))contactMade=true;
 if(measuring&&input)adaptationMeter?.observe(physics,recovery);
 if(observing)movement.after(measured,recovery);
 if(rec.walk instanceof HandTrial)rec.walk.observe(physics);
}


function advanceWorld(start,steps,limited,between=false){
 const dt=physics.dt;
 while(acc>=dt-1e-12){
  if(game)game.prepare(physics);
  if(trial)driveSpring(trial);
  if(pull)driveSpring(pull);
  heldDrag?.step(physics);
  const final=rec.walk?rec.walk.prepare(physics,drive):trial&&physics.steps-trial.start===(game?game.stop:12800)-1;
  if(mode==='omni'){
   const push=drive.step(posture());
   if(drive.active){
    recording.sample(drive.target,push?.force??null);
    physics.push=push;
   }
  }
  // Un écran lent ne doit pas réduire le ralenti d'un contact à quelques
  // images. Garder un échantillon intermédiaire tous les 16 pas au besoin.
  const yieldFrame=limited&&budget.lastStep(physics.steps-steps+1,performance.now()-start,between);
  const extra=!yieldFrame&&mode==='omni'&&(physics.grab||physics.push||meter&&!meter.complete)
   &&(physics.steps+1)%16===0&&acc>=2*dt-1e-12&&!final;
  const resting=physics.steps+1===pauseAtRest;
  const inspect=yieldFrame||acc<2*dt-1e-12||final||extra||resting;
  if(mode==='omni')stepBalance(inspect);
  else if(recovery)recovery.step(inspect?()=>rec.inspect(physics):null);
  else{physics.step();if(inspect)rec.inspect(physics)}
  if(extra)take();
  if(game){game.observe(physics);if(game.done)recordResult(game)}
  acc=Math.max(0,acc-dt);
  if(resting){pauseAtRest=null;paused=true;acc=0;break}
  if(final){trial=null;paused=finished=true;acc=0;break}
  if(yieldFrame)break;
 }
 if(!recovery&&physics.steps!==steps)physics.forward();
 if(physics.steps!==steps)take();
}

// Un écran lent peut laisser du temps entre deux images. Consommer
// seulement le retard déjà accumulé, par tranches de 16 pas au plus.
// La dernière intégration d’un essai reste dans la boucle d’affichage.
function queueCatchUp(){
 if(!paused&&!failed&&!busy&&!document.hidden&&mode==='omni'&&!getup&&!game&&!trial&&!pull&&
    pauseAtRest===null&&acc>=.005&&(!rec.walk||rec.walk.start+rec.walk.end-physics.steps>16))
  catchUpTimer=setTimeout(catchUp,0);
}
function catchUp(){
 if(!inWorkshop||paused||failed||busy||document.hidden||getup||game||trial||pull||pauseAtRest!==null)return;
 // Un lâcher ou une nouvelle prise peut avoir déplacé la borne.
 if(rec.walk&&rec.walk.start+rec.walk.end-physics.steps<=16)return;
 const start=performance.now(),steps=physics.steps,before=physics.data.time;
 try{
  advanceWorld(start,steps,true,true);
  between??={ms:0,n:0,elapsed:0};
  between.ms+=performance.now()-start;
  between.n+=physics.steps-steps;
  between.elapsed+=physics.data.time-before;
  queueCatchUp();
 }catch(error){fail(error)}
}

async function tick(now){
 clearTimeout(catchUpTimer);
 const wall=Math.max(0,(now-last)/1000);last=now;
 try{
  if(!inWorkshop||!physics||busy||document.hidden)return;
  if(failed){if(dirty){refresh();dirty=false}return}
  const limited=constrainedDisplay.matches;
  let sample;
  if(playing){
   const end=clip?.end??rec.frames.at(-1).t;
   replay=Math.min(end,replay+wall*speed);
   if(replay>=end)playing=false;
  }else if(!paused||pendingFrame){
   if(pauseAtRest!==null&&!allowed())pauseAtRest=null;
   const single=pendingFrame;pendingFrame=false;
   const start=performance.now(),before=physics.data.time,steps=physics.steps;
   if(single)acc=getup ? .025 : 16*physics.dt;
   else acc=Math.min(.1,acc+Math.min(.1,wall)*speed);
   if(getup){
    // Même cadence de décision à faible FPS. Conserver chaque observation à 40 Hz.
    while(acc>=.025-1e-10&&!getup.done&&(!paused||single)){
     acc=Math.max(0,acc-.025);await advanceGetup();take();
     if(limited&&performance.now()-start>=19)break;
    }
   }else{
    if(mode==='omni'&&(!physics.morphology||small())&&!liveBalance.assets&&!liveBalance.loading&&!liveBalance.error)prepareGetUp();
    advanceWorld(start,steps,limited&&!single);
   }
   if(single)acc=0;
   if(!single){
    const end=performance.now(),n=physics.steps-steps,elapsed=physics.data.time-before;
    sample={start,end,n,elapsed};
   }
  }else if(!dirty&&!between)return;
  if(between&&!sample){
   const start=performance.now();
   sample={start,end:start,n:0,elapsed:0};
  }
  const tier=limited?budget.tier:0;
  paintFrame(tier);
  if(sample){
   const {start,end}=sample,submitted=performance.now(),ms=between?.ms??0;
   const n=sample.n+(between?.n??0),elapsed=sample.elapsed+(between?.elapsed??0);
   between=null;
   sampleStats(wall,end-start+ms,n,elapsed);
   timing.record(start,end,submitted,n,elapsed,tier,speed,ms);
   if(limited){
    budget.sample(wall*1000,submitted-start+ms);
    if(budget.tier===2)queueCatchUp();
   }
   if(benchmark&&!benchmark.end&&finished){
    benchmark.end=environment();
    adaptation.show(true);
   }
  }
 }catch(e){fail(e);refresh()}
 finally{requestAnimationFrame(tick)}
}

function defaultView(){
 const t=physics.terrain;
 return t?.blocks.length&&t.id!=='slope'?'course':'iso';
}
function view(name){stage.reset(name);$('view').value=name;invalidate()}
$('view').onchange=e=>view(e.target.value);
$('camera-reset').onclick=()=>view(defaultView());
$('zoom-in').onclick=()=>zoom(1.15);$('zoom-out').onclick=()=>zoom(1/1.15);
$('expand').onclick=()=>{
 if($('inspector').contains(document.activeElement))$('expand').focus({preventScroll:true});
 showInspector(document.body.classList.contains('immersive'));
 invalidate();
};
// En relecture, glisser fait tourner la caméra, même sur un membre.
// Retrouver l’outil du direct sans perdre la sélection au retour.
const toolButtons=all('[data-tool]');
function showTool(){
 const review=replay!==null;
 const active=review&&pointer.mode==='pick'?'orbit':pointer.mode;
 for(const button of toolButtons){
  button.disabled=review&&button.dataset.tool==='pick';
  pressed(button,button.dataset.tool===active);
 }
}
for(const el of toolButtons)el.onclick=()=>{
 if(el.getAttribute('aria-pressed')==='true'&&replay!==null)return;
 pointer.tool(el.dataset.tool);
 showTool();
};
new ResizeObserver(invalidate).observe(canvas);
let inWorkshop=true,wasRunning=false;
rooms($('presence-link'),active=>{
 if(active===inWorkshop)return;
 inWorkshop=active;
 if(!active){
  wasRunning=playing||!paused;
  stop();
 }else{
  if(wasRunning&&!document.hidden)run();
  invalidate();
 }
});
window.addEventListener('blur',()=>{if(inWorkshop)stop()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else invalidate()});
window.addEventListener('keydown',e=>{
 if(document.body.classList.contains('unavailable')||document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
 // Suivre la lettre inscrite sur la touche. Sur AZERTY, M a le code
 // physique Semicolon et la virgule a le code KeyM.
 const key=e.key.toLowerCase();
 if(key==='d'&&!e.repeat&&!e.target.matches('input,select,summary')&&!document.body.classList.contains('panel')){
  e.preventDefault();if(game)releaseGame();else $('challenge').click();return;
 }
 if(e.key==='Escape'){
  if(document.body.classList.contains('panel')){releasePush();closePanel();return}
  if(clip){$('interval').click();return}
  releaseWalk();
  pad.cancel();releasePush();
  pointer.deselect();
  if(pull){physics.release();pull=null;toast('Traction interrompue')}
  return;
 }
 if(document.body.classList.contains('panel')&&key!=='a')return;
 if(e.target.matches('input,select,summary')&&!(e.target===$('scrub')&&(key==='b'||key==='m')))return;
 if(e.target.matches('button')&&e.code==='Space'||e.repeat&&key==='r')return;
 if(e.key.startsWith('Arrow')){
  const dx=e.key==='ArrowRight'?18:e.key==='ArrowLeft'?-18:0,dy=e.key==='ArrowUp'?-18:e.key==='ArrowDown'?18:0;
  e.preventDefault();if(e.shiftKey)stage.pan(dx,dy);else stage.orbit(dx,dy);
  $('view').value='free';invalidate();return;
 }
 const keys={' ':'pause',r:'reset','.':'step',t:'terrain',m:'walk',s:'scenarios',g:'raw',p:'apply','0':'camera-reset','+':'zoom-in','=':'zoom-in','-':'zoom-out'};
 const tools={h:'pan',v:'pick',o:'orbit'};
 if(e.key==='?')$('help').click();
 else if(key==='b'&&!$('balance-result').hidden)$('balance-result').click();
 else if(key==='f'&&!mobile())$('expand').click();
 else if(key==='l')$('layers').showModal();
 else if(key==='a'){tab('analysis');invalidate()}
 else if(Object.hasOwn(tools,key))document.querySelector('[data-tool="'+tools[key]+'"]').click();
 else if(Object.hasOwn(keys,key)){e.preventDefault();$(keys[key]).click()}
});

function save(blob,ext){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);
 link.download='Laboratoire-Humain-'+(replay===null?'direct':'relecture')+'-'+Math.round(shown().t*1000)+'ms.'+ext;
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
// Les expériences changent de monde uniquement après compilation du modèle.
// Les commandes historiques restent disponibles en quittant P2.
async function applyExperiment(config,hand,walk=false,body){
 if(busy||!physics)throw Error('Simulation occupée');
 stop();
 if(!modelXML){
  busy=true;
  try{await loadModel()}finally{busy=false;invalidate()}
 }
 const previousMode=mode;
 mode='omni';
 if(!reset(undefined,0,flat,config,true,body)){
  mode=previousMode;
  throw Error('Impossible de préparer le mannequin.');
 }
 if(walk){
  // Première entrée du plan de comparaison des sept morphologies.
  launchTrial({degrees:6.3125,newtons:35,seconds:3213/800});
 }else if(hand){
  rec.walk=new HandTrial(physics,hand);
  rec.title=rec.walk.title+' · '+morphology(config.body).label;
  showSchedule(rec.walk.schedule);
  run();
 }
 refresh();
}
$('leave-adapt').onclick=()=>applyExperiment(null).then(closePanel).catch(e=>toast(e.message));
function environment(){
 return {renderer:stage.backend,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
  offline:!navigator.onLine,view:$('view').value,layers:{...layers}};
}
window.addEventListener('online',()=>markBenchmark('network'));
window.addEventListener('offline',()=>markBenchmark('network'));
window.addEventListener('resize',()=>markBenchmark('resize'));
function performanceReport(){
 const current=rec.frames.at(-1),summary=getup?.summary();
 return {...timing.report(),morphology:current.body,scenario:rec.title,version:physics.mj.mj_versionString(),
  browser:navigator.userAgent,language:navigator.language,readyMS,
  ...(benchmark?.start??environment()),embedded:!!$('lh-vendor/mujoco.wasm'),benchmark,
  getup:summary?{ticks:getup.ticks,observedHold:summary.observedHold,done:getup.done}:null,
  controller:getup?'GetUp':recovery?.controllerName??mode,adaptiveRecovery:!!experiment||liveBalance.adaptiveRecovery,
  experiment,terrain:current.terrain??flat,measurement:current.measurement,complete:finished,
  interrupted:!!(rec.walk?.interrupted||benchmark?.issues.includes('release')),failed};
}
async function startBenchmark(type){
 const begin=performance.now();
 try{
  // Les deux étalons de la mesure mobile P2 restent sur le témoin.
  await applyExperiment(null,null,false,'reference');
  speed=1;$('speed').value='1';
  view('iso');
  if(type==='walk')launchTrial({degrees:152,newtons:45,seconds:5});
  else await startGetup(false);
  if(failed)return;
  if(paused)throw Error('Essai indisponible sur cette page.');
  benchmark={type,start:environment(),prepareMS:performance.now()-begin,issues:[]};
 }catch(error){toast(error.message)}
}
const adaptation=setupAdaptation({
 open(){stop();return experiment},
 apply:applyExperiment,benchmark:startBenchmark,report:performanceReport,save
});
for(const name of ['pointerdown','pointermove','pointerup','pointercancel','keydown']){
 document.addEventListener(name,e=>{
  if(paused||failed||busy||replay!==null||!$('scene').contains(e.target)&&
    !$('perturb').contains(e.target))return;
  timing.input(e,performance.now(),performance.timeOrigin);
 },{passive:true,capture:true});
}
function exportSummary(){
 if(!physics)return;
 put('extent',morphology(shown().body).label+' · '+rec.title+(physics.terrain?' · '+physics.terrain.label:'')+' · '+rec.frames.length+' images de '+dec(rec.frames[0].t,3)+' à '+dec(rec.frames.at(-1).t,3)+' s.'+(rec.truncated?' Début sorti de la fenêtre.':''));
 $('csv').disabled=rec.frames.length<2;
 $('export-movement').hidden=!movement;
 $('export-gesture').hidden=$('export-gesture-note').hidden=!rec.gesture?.input.ticks||drive.active;
}
$('export').addEventListener('click',exportSummary);
$('export-movement').onclick=()=>{
 save(new Blob([JSON.stringify(movementReport(true),null,2)+'\n'],{type:'application/json'}),'mouvement.json');
 $('exports').close();
};
function showMotionReference(){
 if(motionReference)put('motion-next',(physics.morphology?'Sélectionnez le corps de référence pour comparer · ':'Prochain effort · ')+motionReference.metadata.id);
}
$('choose-motion').onclick=()=>$('motion-file').click();
$('motion-file').onchange=async e=>{
 const file=e.target.files[0];
 if(!file)return;
 e.target.value='';
 try{
  motionReference=new MotionReference(JSON.parse(await file.text()));
  showMotionReference();
  $('remove-motion').hidden=false;
 }catch(error){toast('Référence refusée. '+error.message)}
};
$('remove-motion').onclick=()=>{
 motionReference=null;
 $('remove-motion').hidden=true;
 put('motion-next','Aucune référence sélectionnée.');
 $('choose-motion').focus({preventScroll:true});
};
$('csv').onclick=()=>{save(new Blob([experimentCSV(rec)],{type:'text/csv;charset=utf-8'}),'csv');$('exports').close()};
$('export-gesture').onclick=()=>{
 save(new Blob([rec.gesture.input.serialize()],{type:'application/json'}),'geste.json');
 $('exports').close();
};
$('capture').onclick=$('png').onclick=()=>{
 if(!physics)return;
 const image=document.createElement('canvas'),c=image.getContext('2d');
 image.width=canvas.width;image.height=canvas.height;
 c.drawImage(canvas,0,0);c.drawImage($('overlay'),0,0,image.width,image.height);
 c.scale(image.width/canvas.clientWidth,image.height/canvas.clientHeight);c.fillStyle='#24344c';c.font='600 12px Inter, Arial';
 c.fillText(morphology(shown().body).label+' · '+(replay===null?'Simulation':'Relecture')+' · '+(rec.title==='Commandes multiples'?title(shown().mode):rec.title)+(physics.terrain?' · '+physics.terrain.label:'')+' · '+dec(shown().t,3)+' s',12,22,canvas.clientWidth-24);
 image.toBlob(b=>{if(b)save(b,'png');else toast('Capture indisponible. Réessayez en pause.')});
 $('exports').close();
};
setupComparison({
 pause:stop,recorded:()=>tape?.finish(),adaptive:()=>liveBalance.adaptiveRecovery,save,
 async environment(terrain=physics.terrain){
  const [xml,assets,references]=await Promise.all([loadModel(),liveBalance.assets??loadLiveAssets(getupAssets),bankReady]);
  return {mj:physics.mj,xml:terrain?terrainXML(xml,terrain):xml,terrain,assets,bank:references};
 }
});
try{
 ({physics,xml:modelXML}=await openingWorld());
 bankReady=humanBank(physics.joints.map(j=>j.name)).then(refs=>{
  bank=refs;
  if(movement&&!physics.morphology&&!movement.complete)movement.bank=refs;
  invalidate();
  return refs;
 });
 const link=new URLSearchParams(location.hash.slice(1));
 setMode();
 // Les essais préconfigurés attendent leur validation à t = 0.
 if(checkpoint||link.has('marche')||link.has('geste')||link.get('pause')==='1')resetStats();
 else if(inWorkshop)run();
 else wasRunning=true;
 paintFrame();$('loading').hidden=true;readyMS=performance.now();
 walkUI.fromLink(link);
 document.fonts.ready.then(invalidate);
 requestAnimationFrame(tick);
}catch(e){fail(e)}
window.__lhMujoco={get state(){
 if(!physics||!shown())return null;
 return {...physics.state(),terrain:structuredClone(physics.terrain??flat),paused,failed,camera:stage.camera,geometries:physics.geometries(),getup:getup?.summary()||null,
 controller:getup?'GetUp':mode==='omni'?(recovery?.controllerName??'Balance'):mode,profile:recovery?.profileId??null,
 adaptation:shown().adaptation??null,body:physics.morphology?.id??'reference',renderTier:stage.tier,fineFur:stage.fineFur,
 recovery:recovery?.state??null,perf:perf&&{...perf},renderer:stage.backend,replay:replay!==null,shownTime:shown().t,
 feedback:feedback&&{...feedback},selected:pointer.selected,
 measurement:shown().measurement??null,movement:shown().movement??null,game:game?.snapshot()??null,screen:projected(stage,shown()).map(({body,name,scale,x,y})=>({body,name,scale,x,y}))};
}};
