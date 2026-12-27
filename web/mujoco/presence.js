import {openingWorld,LiveRecorder as Recorder} from './live-session.js';
import {PresenceBalance} from './presence-behavior.js';
import {PresenceMemory,memoryKey} from './presence-memory.js';
import {journal} from './presence-journal.js';
import {loadLiveAssets} from './balance-getup.js';
import {startWaiting} from './waiting.js';
import {displayChoice} from './display-choice.js';
import {FrameBudget} from './mobile-performance.js';
import {PresenceAttention} from './presence-attention.js';
import {presenceInteraction} from './presence-interaction.js';
import {touchMode} from './presence-touch.js';
import {PresenceScene} from './presence-scene.js';
import {rooms} from './rooms.js';

const $=id=>document.getElementById(id);
const canvas=$('presence'),controls=$('controls'),pause=$('pause'),reset=$('reset'),fullscreen=$('fullscreen');
const options={adaptiveRecovery:true,intent:'auto',loading:true};
const budget=new FrameBudget();
const mobile=matchMedia('(max-width: 960px), (pointer: coarse)');
budget.tier=mobile.matches?1:0;
const {detailedFur,illustration}=displayChoice(mobile,redraw);
const life=new PresenceMemory();
let scene,physics,balance,attention,interaction,samples,frame,preparing;
let paused=false,failed=false,away=false,here=true,acc=0,last,timer,catchUpTimer,navigating=false;
const book=journal(life,{
  clear:()=>interaction?.clear(),
  start(id,routine){
    if(!balance||failed||away)return;
    if(paused)pause.click();
    interaction.clear();
    balance.activities.start(id,routine);
    wake();
    canvas.focus({preventScroll:true});
    sample();
  },
  signal,
  forget:()=>{
    const ok=life.forget();
    if(balance)resetWorld();
    return ok;
  }
});

for(const button of $('toys').querySelectorAll('button')){
  button.onclick=()=>{
    if(!balance||failed||away)return;
    $('notebook').close();
    interaction.clear();
    if(balance.activities.current)balance.activities.clear();
    balance.selectToy(button.dataset.toy);
    if(balance.freeToy)scene.resetBallView();
    scene.armGuide=null;
    wake();
    canvas.focus({preventScroll:true});
    sample();
  };
}

// Une aide pour le prochain geste libre, sans ouvrir de partie.
for(const button of $('arm-guide').querySelectorAll('button')){
  button.onclick=()=>{
    if(!balance||balance.activities.current||away||failed)return;
    $('notebook').close();
    if(paused)pause.click();
    scene.armGuide=button.dataset.arm;
    canvas.focus({preventScroll:true});
    wake();
    interaction.paint();
    book.update(balance,paused,scene.armGuide);
  };
}

function signal(action){
  if(!balance||failed||away||paused&&action!=='quit')return;
  balance.activities.signal(action);
  if(action==='quit'||action==='stop')interaction.clear();
  canvas.focus({preventScroll:true});
  sample();
}

function icon(button,name,label){
  button.querySelector('use').setAttribute('href','icons.svg#'+name);
  button.setAttribute('aria-label',label);
  button.title=label+(button===pause?' (Espace)':' (F)');
}
function wake(event){
  if(event?.type==='pointerdown')navigating=false;
  if(event?.type==='keydown')document.documentElement.classList.add('keys');
  if(event?.key==='Tab')navigating=true;
  controls.classList.remove('idle');
  document.querySelector('main').classList.remove('quiet');
  clearTimeout(timer);
  timer=setTimeout(()=>{
    if(paused||book.open||navigating&&document.activeElement?.matches(':focus-visible'))return;
    controls.classList.add('idle');
    document.querySelector('main').classList.add('quiet');
  },5000);
}
for(const type of ['pointermove','pointerdown','pointerup','touchstart','keydown','focusin']){
  document.addEventListener(type,wake,{passive:true,capture:true});
}

const root=document.documentElement;
const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
let noticeTimer;
function clearNotice(){
  clearTimeout(noticeTimer);
  if(!failed)$('error').hidden=true;
}
function syncFullscreen(){
  clearNotice();
  if(full())icon(fullscreen,'minimize','Quitter le plein écran');
  else icon(fullscreen,'maximize','Plein écran');
}
fullscreen.disabled=!(document.fullscreenEnabled??document.webkitFullscreenEnabled);
if(fullscreen.disabled)fullscreen.title='Plein écran indisponible sur cet appareil';
fullscreen.onclick=async()=>{
  try{
    if(full())await (document.exitFullscreen??document.webkitExitFullscreen).call(document);
    else await (root.requestFullscreen??root.webkitRequestFullscreen).call(root);
    syncFullscreen();
  }catch(error){
    console.warn('Plein écran indisponible.',error);
    if(failed)return;
    clearNotice();
    $('issue').textContent=full()?'Appuyez sur Échap pour quitter le plein écran.':
      'Le plein écran est indisponible. Vous pouvez continuer à jouer ici.';
    $('reload').hidden=true;
    $('error').hidden=false;
    noticeTimer=setTimeout(clearNotice,4800);
  }
};
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,syncFullscreen);

$('reload').onclick=()=>location.reload();
function fail(error){
  clearNotice();
  failed=true;
  interaction?.clear();
  pause.disabled=true;
  $('issue').textContent='La scène ne répond plus. Rechargez-la pour retrouver votre compagnon.';
  $('reload').hidden=false;
  $('error').hidden=false;
  if(!frame){
    document.body.classList.add('unavailable');
    if(!book.open)$('reload').focus();
  }
  console.error(error);
}
function paint(){
  const target=paused?scene.rig?.target:null;
  const w=target?.width,h=target?.height;
  scene.render(frame,budget.tier,detailedFur(),paused,illustration());
  if(target&&(target.width!==w||target.height!==h))reveal();
  interaction.paint();
  book.update(balance,paused,scene?.armGuide);
}
function redraw(){
  if(frame&&!failed)paint();
}
// WebKit can clear a WebGL layer as it resizes or is uncovered. Give
// the compositor a frame with the new size, then redraw the same sample.
// Never advance the simulation, memory or gaze during this repaint.
let repaint;
function reveal(){
  if(!paused||repaint!=null)return;
  repaint=requestAnimationFrame(()=>requestAnimationFrame(()=>{
    repaint=null;
    if(paused&&here&&!document.hidden&&!book.open)redraw();
  }));
}
$('notebook').addEventListener('close',reveal);
function save(){
  const change=life.save(paused,balance?.ownsRoom?balance.snapshot():undefined);
  if(change==='updated'&&balance)balance.ownsRoom=false;
  return change;
}
function sample(){
  // Ne garder que les échantillons utiles aux ressorts de sampleExpression.
  // Les intentions de Présence s'appliquent à une copie réservée au rendu.
  const source=samples.capture(physics,'omni',balance);
  const {point,target,anchor,radius,length,carriage}=balance.toy;
  const playing=!balance.freeToy&&!carriage&&(target?!!balance.contact.current?.moved:
    balance.gesture?.kind==='play'||balance.pending?.kind==='play'||
    balance.ball.speed>.16&&physics.data.time-balance.ball.lastHit<3);
  const activity=balance.activities.current?.observe()??null;
  const game=balance.activities.occupied&&!!activity?.target?.hand;
  const eye=scene.track(source,balance.memory.frame,!!carriage||!!balance.route,game||playing,!!target,balance.activities.hand,game);
  frame=attention.sample(source,balance,eye);
  const light=balance.gesture?.light;
  if(light&&attention.invitation?.subject==='firefly')frame.light={...light,point:[...light.point]};
  frame.brush=balance.contact.field?.capture(source.t);
  frame.activity=activity;
  frame.bracing=!activity&&['push','startle'].includes(balance.reaction?.kind)&&
    source.t-balance.reaction.at<1.6;
  if(!balance.freeToy){
    frame.ball={point:[...point],target:target&&[...target],anchor:[...anchor],radius,length,reeling:!!carriage};
  }else if(!balance.activities.suspendsToy){
    frame.toy=balance.toy.sample();
    frame.toy.space=balance.toy.space;
    if(balance.toy.shift)frame.toy.shift={...balance.toy.shift};
  }
  if((life.changed||life.now()-life.saved>=10000)&&save()==='erased'){
    resetWorld();
    return;
  }
  paint();
}
// Un retour peut demander plusieurs centaines de pas. Céder régulièrement
// la main au navigateur et accepter une interruption pendant le calcul.
async function arrive(arrival){
  const world=balance,token=preparing={};
  try{
    await world.beginActivity(arrival,async count=>{
      let start=performance.now();
      for(let i=0;i<count;i++){
        if(preparing!==token||world.contact.current||document.hidden||!here||paused)return;
        world.step();
        if(i%8===7&&performance.now()-start>10){
          if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
          else await new Promise(resolve=>setTimeout(resolve,0));
          start=performance.now();
        }
      }
    });
    if(world!==balance||preparing!==token)return;
    if(arrival.seconds>=30)attention.welcome(world);
    else attention.rest();
  }finally{
    if(preparing===token)preparing=null;
  }
}
function resetWorld(arrival){
  clearTimeout(catchUpTimer);
  preparing=null;
  interaction.clear();
  balance?.dispose();
  physics.setMode('balance');
  physics.reset();
  balance=new PresenceBalance(physics,options,life);
  const place=arrival&&life.place;
  startWaiting(balance,{wristRaised:!arrival,place});
  if(place)balance.ball.resume(physics,place,arrival.seconds);
  samples=new Recorder(3);
  attention=new PresenceAttention();
  const world=balance;
  function ready(){
    if(balance!==world)return;
    scene.reset(place);
    sample();
    last=performance.now();
    acc=0;
    failed=false;
    $('error').hidden=true;
    pause.disabled=reset.disabled=false;
  }
  if(arrival)return arrive(arrival).then(ready);
  ready();
}
pause.onclick=()=>{
  preparing=null;
  clearTimeout(catchUpTimer);
  if(physics.data.time!==frame.t)sample();
  interaction.clear();
  balance.activities.breakSequence();
  paused=!paused;
  wake();
  last=performance.now();
  acc=0;
  if(paused)icon(pause,'play','Reprendre');
  else icon(pause,'pause','Mettre en pause');
  save();
  if(paused&&scene.fineFur&&devicePixelRatio>1)paint();
  else book.update(balance,paused,scene?.armGuide);
};
reset.onclick=()=>{
  try{
    balance?.contact.finishWalk();
    life.goal=null;
    resetWorld();
    save();
  }
  catch(error){fail(error)}
};
$('recall').onclick=()=>{
  if(paused||failed||away||book.open)return;
  balance.recall();
  book.update(balance,paused,scene?.armGuide);
};
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||book.open)return;
  if(e.key==='Escape'){
    if(interaction?.active||scene?.armGuide)interaction.clear();
    else if(balance?.activities.current)signal('quit');
    return;
  }
  // Après un clic sur Replacer ou Souvenirs, Espace doit encore suspendre
  // la scène. Avec Tab il active le bouton qui porte le focus visible.
  if(e.code==='Space'&&(!navigating||!(e.target instanceof HTMLButtonElement))){
    e.preventDefault();
    pause.click();
  }
  if(e.key.toLowerCase()==='r')reset.click();
  if(e.key.toLowerCase()==='f')fullscreen.click();
  if(e.key.toLowerCase()==='g')$('guide').click();
  if(e.key.toLowerCase()==='j')$('journal').click();
  interaction?.press(e);
});
function leave(){
  if(!balance||away)return;
  away=true;
  balance.activities.breakSequence();
  preparing=null;
  clearTimeout(catchUpTimer);
  interaction.clear();
  balance.contact.finishWalk();
  save();
}
async function resume(){
  if(!away||document.hidden||!here)return;
  away=false;
  reveal();
  if(life.sync()==='erased')resetWorld();
  const arrival=life.resume(paused);
  if(arrival.seconds>=30){
    balance.activities.clear();
    balance.activities.arrive();
    try{
      // Même amortissement au retour d'un autre onglet ou de l'atelier
      // qu'après une fermeture. Le corps conserve tous ses appuis.
      const ball=balance.ball;
      if(!balance.freeToy&&(ball.carriage||ball.speed>1e-5))ball.resume(physics,balance.snapshot(),arrival.seconds);
      await arrive(arrival);
    }
    catch(error){fail(error);return}
    if(away)return;
    save();
    wake();
  }
  last=performance.now();
  acc=0;
}
document.addEventListener('visibilitychange',()=>document.hidden?leave():resume());
rooms($('atelier'),active=>{
  here=active;
  if(here){resume();wake()}
  else leave();
});
window.addEventListener('pagehide',leave);
window.addEventListener('pageshow',resume);
window.addEventListener('storage',e=>{
  if(e.key!==memoryKey&&e.key!==null)return;
  const change=life.sync();
  if(!balance||!change)return;
  if(change==='erased')resetWorld();
  else{
    // L'onglet qui vient de recevoir ces souvenirs ne doit pas écraser
    // l'emplacement choisi ailleurs avant un nouvel échange ici.
    balance.ownsRoom=false;
    book.update(balance,paused,scene?.armGuide);
  }
});
window.addEventListener('resize',()=>{
  if(frame&&!failed){
    scene.layout();
    paint();
  }
});

// Comme dans l'atelier, répartir les pas en retard entre deux images. Ne
// jamais allonger le pas de MuJoCo, ni intégrer au-delà du temps écoulé.
function advance(start,between=false){
  const dt=physics.dt;
  let steps=0;
  while(acc>=dt-1e-12){
    balance.step();
    acc-=dt;
    steps++;
    if(budget.lastStep(steps,performance.now()-start,between))break;
  }
  if(acc>=.005)catchUpTimer=setTimeout(catchUp,0);
}
// Un défi ne doit pas expirer pendant la lecture du carnet. En jeu libre,
// les souvenirs continuent à suivre son humeur en temps réel.
function reading(){
  return book.guiding||book.open&&!!balance.activities.current;
}
function catchUp(){
  if(preparing||away||document.hidden||paused||failed||reading())return;
  try{
    advance(performance.now(),true);
    // Une pression peut finir entre deux rendus, même doigt immobile.
    if(scene.feedback&&!balance.contact.current)interaction.paint();
  }
  catch(error){fail(error)}
}
function tick(now,between=false){
  if(!between)requestAnimationFrame(tick);
  clearTimeout(catchUpTimer);
  if(preparing||away||document.hidden||paused||failed||now<=last)return;
  if(reading()){last=now;return}
  const wall=now-last;
  last=now;
  acc=Math.min(.1,acc+wall/1000);
  const start=performance.now();
  try{
    advance(start,between);
    if(physics.data.time!==frame.t)sample();
    if(!between)budget.sample(wall,performance.now()-start);
  }catch(error){fail(error)}
}

try{
  const ready=openingWorld();
  scene=new PresenceScene(canvas,$('tray'),$('contact-layer'));
  // En pause le calque WebGL peut disparaître sans qu'un nouveau pas
  // déclenche le dessin Canvas. Réutiliser la pose courante dans les deux sens.
  for(const type of ['webglcontextlost','webglcontextrestored']){
    scene.rig?.target.addEventListener(type,redraw);
  }
  physics=(await ready).physics;
  interaction=presenceInteraction(canvas,scene,{
    enabled:()=>!!frame&&!paused&&!failed&&!away&&!book.open,
    world:()=>balance,
    signal,
    approach:body=>attention.approach(body,balance),
    flush:()=>tick(performance.now(),true),
    release:body=>attention.release(body)
  });
  const resizeTray=new ResizeObserver(()=>{
    if(!frame||failed)return;
    scene.layout();
    paint();
  });
  resizeTray.observe($('tray'));
  await resetWorld(life.arrival);
  save();
  if(document.hidden||!here)leave();
  wake();
  requestAnimationFrame(tick);
  loadLiveAssets({assetBase:new URL('./getup-assets/',import.meta.url)})
    .then(assets=>options.assets=assets)
    .catch(error=>console.warn('Relevage automatique indisponible.',error))
    .finally(()=>options.loading=false);
}catch(error){fail(error)}

// Lecture seule pour les essais navigateur. Ne pas avancer le monde, le
// regard ou la caméra lors d'une observation.
window.__lhPresence={get state(){
  if(!frame||!scene.pose)return null;
  const {t,expression,wrist,grab,com,velocity,left,right,phase}=frame;
  const activity=balance.activities.current?.observe()??null;
  const target=activity?.target,g=balance.contact.current;
  const floor=p=>scene.project([...p,0]);
  return structuredClone({
    activity,progress:activity?.progress??null,
    target:target?{...target,screen:target.hoop?scene.hoop:target.cursor?floor(target.cursor):
      target.point?floor(target.point):undefined,badge:scene.cursor,markersScreen:target.markers?.map(floor)}:null,
    limbs:scene.limbs,patReaction:balance.activities.patReaction,
    t,paused,failed,body:physics.morphology.id,renderTier:budget.tier,fineFur:scene.fineFur,steps:physics.steps,dt:physics.dt,phase,com,velocity,left,right,
    fallen:physics.fallen,falls:balance.falls,walked:balance.stepsTaken,action:balance.intent.action,
    grab:physics.grab&&{body:physics.grab.body,pace:physics.grab.pace,point:grab?.point,
      screen:grab&&scene.project(scene.pose.point(grab.body,grab.point))},
    force:frame.force,expression,wrist,focus:attention.focus,approach:attention.lastApproach,
    touchTargets:scene.touchTargets,lastTouch:balance.contact.recent,
    brush:frame.brush,
    contactDetail:g?{body:g.body,kind:g.kind,impulse:g.impulse,peak:g.peak,
      touch:g.touch&&{...g.touch,mode:g.pull?'grab':touchMode(g.touch,t)},
      transferred:g.transferred,raised:g.raised,clearance:g.clearance,displacement:g.displacement,
      braced:g.braced,tension:g.tension,guided:g.guided,lift:g.lift,bent:g.bent}:null,
    gesture:balance.gesture,contact:balance.contact.current?.kind,feedback:scene.feedback,
    reaction:balance.reaction,route:balance.route,
    ball:frame.ball?{...frame.ball,target:balance.ball.target,velocity:balance.ball.velocity,screen:scene.ball,hits:balance.ball.hits}:null,
    selection:balance.toy.kind,attempt:balance.attempt,firefly:scene.firefly,invitation:attention.invitation,
    toy:frame.toy?{...frame.toy,target:balance.toy.target,screen:scene.toy,hits:balance.toy.hits,lastHit:balance.toy.lastHit}:null,
    life:{relationship:life.relationship,traits:life.traits,mood:life.mood,moments:life.moments,lesson:life.lesson,repertoire:life.repertoire,
      routines:life.routines,favorites:life.favorites,familiarity:life.familiarity,recent:life.recent,
      achievements:life.achievements,proposals:life.proposals,
      visits:life.visits,arrival:life.arrival,thought:life.thought,goal:life.goal,
      discovery:life.discovery,persistent:life.persistent,rally:life.rally},
    torso:scene.project(scene.pose.geometries.find(g=>g.body===1).a),
    hands:scene.hands,head:scene.project(scene.pose.geometries.find(g=>g.body===2).a),
    feet:[7,10].map(id=>scene.project(scene.pose.geometries.find(g=>g.body===id).a)),
    camera:{center:scene.center,eye:scene.eye,origin:scene.project([0,0,0])},
    renderer:scene.rig&&!scene.rig.gl.isContextLost()?'WebGL2':'Canvas 2D'
  });
}};
