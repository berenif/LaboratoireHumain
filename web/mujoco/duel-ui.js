import {$,all,icon,pressed,put} from './inspector.js';
import {Stage} from './stage.js';
import {Duel,HoldTest,readReplay} from './duel.js';
import {HZ,OBSERVE} from './challenge.js';
import {paintLanes,paintActions} from './duel-display.js';
import {setupMeasures} from './duel-measures.js';

export function setupDuel(mj,suspend){
 const room=$('duel-room'),rules=$('duel-rules'),records=new Map();
 const progress=$('duel-progress');
 let stages,xml,world=null,phase='closed',hand='left',cm=33,shared=null;
 let seek=0,playing=false,record=false,assisted=false,inZone=false,invalidLink=false,drag;
 let previous=0,budget=0,request=0,generation=0,audio,sound=false;
 const key=()=>hand+'-'+cm;
 const current=()=>phase==='review'?world.at(seek):world.current();

 // Les sons sont facultatifs. Ils ne règlent pas l'horloge de la simulation.
 function chime(...frequencies){
  if(!sound||audio?.state!=='running')return;
  frequencies.forEach((f,i)=>{
   const t=audio.currentTime+i*.088,o=audio.createOscillator(),g=audio.createGain();
   o.frequency.value=f;
   g.gain.setValueAtTime(.0001,t);
   g.gain.exponentialRampToValueAtTime(.065,t+.012);
   g.gain.exponentialRampToValueAtTime(.0001,t+.19);
   o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.2);
  });
 }
 $('duel-sound').onclick=async()=>{
  try{
   audio??=new AudioContext();
   if(audio.state==='suspended')await audio.resume();
   sound=!sound;
   pressed($('duel-sound'),sound);
   $('duel-sound').innerHTML=icon(sound?'volume-2':'volume-x');
   chime(523,659);
  }catch{
   sound=false;$('duel-sound').disabled=true;
   $('duel-sound').title='Son indisponible sur cet appareil';
  }
 };
 if(!window.AudioContext)$('duel-sound').hidden=true;

 function paint(){
  if(!room.open||!world||phase==='error'||phase==='rebuild')return;
  const frame=current();
  paintLanes(stages,world,frame,phase);
  const target=paintActions(world,phase,frame,{assisted,record,best:records.get(key()),playing});
  if(phase==='ready'&&invalidLink){
   put('duel-message','Lien non reconnu');
   put('duel-tip','Choisissez la main et la distance pour lancer une nouvelle manche.');
  }
  if(!inZone&&target)chime(880);
  inZone=target;
 }
 function freeze(){
  cancelAnimationFrame(request);request=0;previous=0;budget=0;
  playing=false;
 }
 function fail(error){
  freeze();phase='error';
  world?.dispose();world=null;
  $('duel-board').hidden=true;$('duel-alert').hidden=false;
  progress.hidden=true;
  put('duel-notice','Duel interrompu. '+error.message+' Fermez le duel et réessayez.');
 }
 function finish(){
  phase='result';
  const {points}=world.result;
  if(!assisted&&points>(records.get(key())??0)){
   records.set(key(),points);record=true;
  }
  if(points)chime(523,659,784);else chime(392,294);
 }
 function loop(now){
  request=0;
  if(!room.open||!world)return;
  try{
   const elapsed=previous?Math.min(.08,Math.max(0,(now-previous)/1000)):0;
   previous=now;
   if(phase==='run'){
    // Un intervalle coûte 1/800 s, ou quatre fois plus pendant le vol.
    // Ne jamais sauter une intégration pour rattraper une image lente.
    budget+=elapsed;
    while(!world.done){
     const dt=1/(HZ*world.rate);
     if(budget<dt)break;
     budget-=dt;
     world.step();
    }
    if(world.done)finish();
   }else if(playing){
    seek=Math.min(world.tick,seek+elapsed*HZ/2);
    if(seek>=world.tick){playing=false;phase='result'}
   }
   paint();
   if(phase==='run'||playing)request=requestAnimationFrame(loop);
  }catch(error){fail(error)}
 }
 function pause(){
  if(phase==='run'){
   freeze();assisted=true;phase='pause';paint();
  }else if(playing){freeze();paint()}
 }
 function run(){
  if(!world||!['ready','pause'].includes(phase))return;
  freeze();phase='run';paint();request=requestAnimationFrame(loop);
 }
 function drop(){
  if(phase!=='run'||!world.drop())return;
  chime(440);paint();
 }
 function reset(replay=null,invalid=false){
  freeze();inZone=assisted=record=false;seek=0;
  invalidLink=invalid;
  world?.dispose();world=null;
  shared=replay;
  if(replay){hand=replay.side;cm=replay.cm}
  else if(location.hash!=='#duel')history.replaceState(history.state,'','#duel');
  put('duel-title',replay?'Duel · Relecture':'Duel d’équilibre');
  try{
   world=new Duel(mj,xml,hand,cm);
   if(replay){
    phase='rebuild';
    $('duel-board').hidden=true;$('duel-alert').hidden=false;
    put('duel-notice','Recalcul de la manche…');
    progress.max=replay.tick+OBSERVE;progress.value=0;progress.hidden=false;
    request=requestAnimationFrame(rebuild);
    return;
   }
   phase='ready';
   $('duel-board').hidden=false;$('duel-alert').hidden=true;
   for(const btn of all('[data-hand]'))pressed(btn,btn.dataset.hand===hand);
   for(const btn of all('[data-cm]'))pressed(btn,Number(btn.dataset.cm)===cm);
   paint();
  }catch(error){fail(error)}
 }
 // Le lien ne contient aucune pose. Repartir du modèle, garder la sortie
 // disponible et ne pas passer par finish(), qui attribue les records.
 function rebuild(){
  request=0;
  if(!room.open||!world||phase!=='rebuild')return;
  try{
   const stop=performance.now()+12;
   do{
    if(world.tick===shared.tick&&!world.release)world.drop();
    world.step();
   }while(!world.done&&performance.now()<stop);
   if(!world.done){
    progress.value=world.tick;
    request=requestAnimationFrame(rebuild);
    return;
   }
   if(world.release.tick!==shared.tick)throw Error('Instant du lâcher différent');
   phase='result';
   $('duel-board').hidden=false;$('duel-alert').hidden=true;
   paint();
  }catch(error){fail(error)}
 }
 function center(){
  if(stages)for(const s of stages){s.reset();s.yaw=.78;s.pitch=.155}
  paint();
 }

 // Les deux caméras restent solidaires, même en relecture.
 for(const canvas of all('.duel-lane canvas')){
  canvas.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||!world)return;
   canvas.setPointerCapture(e.pointerId);
   drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
   if(drag?.id!==e.pointerId||!world)return;
   for(const stage of stages)stage.orbit(e.clientX-drag.x,e.clientY-drag.y);
   drag.x=e.clientX;drag.y=e.clientY;paint();
  };
  canvas.onlostpointercapture=()=>{drag=null};
 }
 $('duel-center').onclick=center;
 const resize=new ResizeObserver(()=>{if(room.open&&phase!=='run'&&!playing)paint()});
 resize.observe($('duel-field'));

 async function open(){
  if($('duel').disabled||document.querySelector('dialog[open]'))return;
  const id=++generation;
  const hash=location.hash,replay=readReplay(hash);
  suspend();phase='loading';
  $('duel-board').hidden=true;$('duel-alert').hidden=false;
  progress.hidden=true;
  put('duel-notice','Préparation des deux mannequins…');
  room.showModal();$('duel-title').focus({preventScroll:true});
  try{
   if(!xml){
    const response=await fetch(new URL('./humanoid.xml',import.meta.url));
    if(!response.ok)throw Error('Modèle du mannequin indisponible.');
    const model=await response.text();
    if(!room.open||id!==generation)return;
    xml=model;
   }
   stages??=[new Stage($('lane-29')),new Stage($('lane-30'))];
   center();
   reset(replay,!replay&&hash!=='#duel');
  }catch(error){if(room.open&&id===generation)fail(error)}
 }
 $('duel').onclick=()=>{
  if(location.hash!=='#duel')history.replaceState(history.state,'','#duel');
  open();
 };
 const requested=()=>location.hash==='#duel'||location.hash.startsWith('#duel/');
 function leave(clear=true){
  if(phase==='closed')return;
  rules.close();$('duel-measures').close();room.close();
  generation++;freeze();phase='closed';drag=null;
  world?.dispose();world=null;shared=null;
  if(clear&&requested())history.replaceState(history.state,'',location.pathname+location.search);
  $('duel').focus({preventScroll:true});
 }
 $('duel-exit').onclick=()=>leave();
 room.addEventListener('cancel',e=>{e.preventDefault();leave()});
 // L'événement close peut arriver après une nouvelle ouverture.
 room.addEventListener('close',()=>{if(!room.open)leave()});
 window.addEventListener('hashchange',()=>{
  if(room.open)leave(false);
  if(requested())open();
 });
 $('duel-help').onclick=()=>{pause();rules.showModal()};
 $('duel-understood').onclick=()=>rules.close();
 $('duel-start').onclick=run;
 $('duel-again').onclick=()=>{reset();run()};
 $('duel-change').onclick=()=>reset();
 $('duel-pause').onclick=pause;
 $('duel-resume').onclick=run;
 $('duel-drop').onpointerdown=e=>{if(e.button===0&&e.isPrimary){e.preventDefault();drop()}};
 $('duel-drop').onclick=drop;
 for(const btn of all('[data-hand]'))btn.onclick=()=>{if(phase==='ready'){hand=btn.dataset.hand;reset()}};
 for(const btn of all('[data-cm]'))btn.onclick=()=>{if(phase==='ready'){cm=Number(btn.dataset.cm);reset()}};

 function review(tick,play=false){
  if(!world?.done)return;
  freeze();seek=tick;phase='review';playing=play;
  paint();if(playing)request=requestAnimationFrame(loop);
 }
 $('duel-replay').onclick=()=>{
  if(playing){pause();return}
  review(phase==='review'&&seek<world.tick?seek:Math.max(0,world.release.tick-HZ),true);
 };
 $('duel-instant').onclick=()=>review(world.release.tick);
 const compare=setupMeasures(review,duel=>new HoldTest(mj,xml,duel),download);
 $('duel-compare').onclick=()=>{
  if(!world?.done)return;
  pause();
  compare(world,phase==='review'?current().tick:world.release.tick);
 };
 $('duel-seek').oninput=e=>review(Number(e.target.value));
 function download(controls){
  if(!world?.done)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([world.csv(controls)],{type:'text/csv;charset=utf-8'}));
  a.download='duel-'+(hand==='left'?'gauche':'droite')+'-'+cm+'cm-'+world.release.tick+(controls?'-maintien':'')+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 $('duel-csv').onclick=()=>download();

 window.addEventListener('blur',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 window.addEventListener('keydown',e=>{
  if(!room.open||rules.open||$('duel-measures').open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.code==='KeyD'){e.preventDefault();drop()}
  else if(e.code==='KeyP'){e.preventDefault();phase==='pause'?run():pause()}
  else if(e.code==='Digit0')center();
  else if(e.key==='?')$('duel-help').click();
  else if(e.code==='Space'&&!e.target.matches('button,input')){
   e.preventDefault();
   if(phase==='ready'||phase==='pause')run();
   else if(phase==='run')drop();
   else if(world?.done)$('duel-replay').click();
  }
 });

 // Vue copiée pour les tests. Ni horloge ni commande modifiable de l'extérieur.
 window.__lhDuel={get state(){
  if(!world||!room.open)return null;
  return {...world.snapshot(),phase,playing,assisted,record,shared:!!shared,best:records.get(key())??null,
   shownTick:current().tick,cameras:stages.map(s=>s.camera),renderers:stages.map(s=>s.backend)};
 }};
 if(requested())open();
}
