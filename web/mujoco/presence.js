import {Physics} from './engine.js';
import {AdaptiveBalance} from './adaptive-balance.js';
import {loadLiveAssets} from './balance-getup.js';
import {startWaiting} from './waiting.js';
import {Recorder} from './recorder.js';
import {reuseViews} from './wasm-views.js';
import {FrameBudget} from './mobile-performance.js';
import {PresenceAttention} from './presence-attention.js';
import {handInteraction} from './presence-interaction.js';
import {PresenceScene} from './presence-scene.js';

const $=id=>document.getElementById(id);
const canvas=$('presence'),controls=$('controls'),pause=$('pause'),reset=$('reset'),fullscreen=$('fullscreen');
const options={adaptiveRecovery:true,intent:'auto',loading:true};
const budget=new FrameBudget();
const mobile=matchMedia('(max-width: 960px), (pointer: coarse)');
budget.tier=mobile.matches?1:0;
let scene,physics,balance,attention,interaction,samples,frame;
let paused=false,failed=false,acc=0,last,timer,catchUpTimer;

function icon(button,name,label){
  button.querySelector('use').setAttribute('href','icons.svg#'+name);
  button.setAttribute('aria-label',label);
}
function wake(){
  controls.classList.remove('idle');
  clearTimeout(timer);
  timer=setTimeout(()=>controls.classList.add('idle'),5000);
}
for(const type of ['pointermove','pointerdown','pointerup','touchstart','keydown','focusin']){
  document.addEventListener(type,wake,{passive:true,capture:true});
}

const root=document.documentElement;
const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
function syncFullscreen(){
  if(full())icon(fullscreen,'minimize','Quitter le plein écran');
  else icon(fullscreen,'maximize','Plein écran');
}
fullscreen.disabled=!(document.fullscreenEnabled??document.webkitFullscreenEnabled);
fullscreen.onclick=async()=>{
  try{
    if(full())await (document.exitFullscreen??document.webkitExitFullscreen).call(document);
    else await (root.requestFullscreen??root.webkitRequestFullscreen).call(root);
  }catch(error){console.warn('Plein écran indisponible.',error)}
  syncFullscreen();
};
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,syncFullscreen);

function fail(error){
  failed=true;
  interaction?.clear();
  pause.disabled=true;
  $('error').textContent='Présence indisponible. '+error.message;
  $('error').hidden=false;
  console.error(error);
}
function paint(){
  scene.render(frame,budget.tier);
}
function sample(){
  // Ne garder que les échantillons utiles aux ressorts de sampleExpression.
  // Les intentions de Présence s'appliquent à une copie réservée au rendu.
  const source=samples.capture(physics,'omni',balance);
  frame=attention.sample(source,balance,scene.track(source,balance.memory.frame));
  paint();
}
function resetWorld(){
  clearTimeout(catchUpTimer);
  interaction.clear();
  balance?.dispose();
  physics.setMode('balance');
  physics.reset();
  balance=new AdaptiveBalance(physics,options);
  startWaiting(balance);
  samples=new Recorder(3);
  attention=new PresenceAttention();
  scene.reset();
  sample();
  last=performance.now();
  acc=0;
  failed=false;
  $('error').hidden=true;
  pause.disabled=reset.disabled=false;
}
pause.onclick=()=>{
  clearTimeout(catchUpTimer);
  if(physics.data.time!==frame.t)sample();
  interaction.clear();
  paused=!paused;
  last=performance.now();
  acc=0;
  if(paused)icon(pause,'play','Reprendre');
  else icon(pause,'pause','Mettre en pause');
};
reset.onclick=()=>{
  try{resetWorld()}
  catch(error){fail(error)}
};
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  if(e.key==='Escape')interaction?.clear();
  if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
    e.preventDefault();
    pause.click();
  }
  if(e.key.toLowerCase()==='r')reset.click();
  if(e.key.toLowerCase()==='f')fullscreen.click();
});
document.addEventListener('visibilitychange',()=>{
  clearTimeout(catchUpTimer);
  interaction?.clear();
  last=performance.now();
  acc=0;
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
    interaction.step();
    balance.step();
    acc-=dt;
    steps++;
    if(budget.lastStep(steps,performance.now()-start,between))break;
  }
  if(acc>=.005)catchUpTimer=setTimeout(catchUp,0);
}
function catchUp(){
  if(document.hidden||paused||failed)return;
  try{advance(performance.now(),true)}
  catch(error){fail(error)}
}
function tick(now,between=false){
  if(!between)requestAnimationFrame(tick);
  clearTimeout(catchUpTimer);
  if(document.hidden||paused||failed||now<=last)return;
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
  const ready=Physics.create();
  scene=new PresenceScene(canvas,controls);
  physics=reuseViews(await ready);
  interaction=handInteraction(canvas,scene,physics,{
    enabled:()=>!paused&&!failed,
    approach:body=>attention.approach(body),
    flush:()=>tick(performance.now(),true),
    release:body=>attention.release(body)
  });
  resetWorld();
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
  return structuredClone({
    t,paused,failed,steps:physics.steps,dt:physics.dt,phase,com,velocity,left,right,
    fallen:physics.fallen,falls:balance.falls,walked:balance.stepsTaken,action:balance.intent.action,
    grab:physics.grab&&{body:physics.grab.body,pace:physics.grab.pace,point:grab?.point,
      screen:grab&&scene.project(grab.point)},
    force:physics.lastForce,expression,wrist,focus:attention.focus,approach:attention.lastApproach,
    hands:scene.hands,head:scene.project(scene.pose.matrices[2].elements.slice(12,15)),
    feet:[7,10].map(id=>scene.project(frame.xpos.subarray(3*id,3*id+3))),
    camera:{center:scene.center,eye:scene.eye,origin:scene.project([0,0,0])},
    renderer:scene.rig&&!scene.rig.gl.isContextLost()?'WebGL2':'Canvas 2D'
  });
}};
