// Présentation et relecture seulement. Les images viennent des deux mondes mesurés.
import {$,put,dec,icon} from './inspector.js';
import {HZ,PREPARE} from './challenge.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const percent=x=>100*clamp(x)+'%';
const newtons=n=>n==null?'—':dec(n)+' N';
const seconds=(tick,d=2)=>dec(tick/HZ,d)+' s';
const mm=value=>value==null?'— mm':dec(value,1)+' mm';

function markers(stage,frame,lane){
 const {ctx}=stage;
 const at=id=>stage.project(frame.xpos.slice(3*id,3*id+3));
 const color=lane===1?'#ffb273':'#62d2ff';
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle=color;ctx.fillStyle=color;
 if(frame.target){
  const a=at(frame.hand),b=stage.project(frame.target);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.beginPath();ctx.arc(b.x,b.y,6,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.x,b.y,2,0,Math.PI*2);ctx.fill();
 }
 if(frame.air){
  const p=at(frame.foot);
  ctx.beginPath();ctx.arc(p.x,p.y,Math.max(10,p.scale*.112),Math.PI*.78,Math.PI*2.22);ctx.stroke();
 }
 ctx.restore();
}

function legs(id,loads){
 const [left,right]=loads;
 put('leg-l-'+id,newtons(left));put('leg-r-'+id,newtons(right));
 const total=left+right,bar=$('bar-'+id);
 bar.parentElement.style.opacity=total>0?'1':'.25';
 bar.style.width=percent(total>0?left/total:.5);
}

export function paintLanes(stages,world,sample,phase){
 const final=phase==='result';
 sample.lanes.forEach((lane,i)=>{
  const stage=stages[i],id=29+i;
  stage.render(lane,{lane:i+1});
  if(stage.w)markers(stage,lane,i+1);
  legs(id,lane.loads);
  let status=sample.tick===0?'Prêt':lane.status,verdict='';
  if(final){
   const ok=world.result.recovered[i];
   status=ok?'Équilibre retrouvé':lane.fallen?'Chute':lane.status==='Autre appui'?'Autre appui':'Équilibre non acquis';
   verdict=ok?'ok':'fail';
  }
  put('condition-'+id,status);
  $('condition-'+id).dataset.verdict=verdict;
  put('force-title-'+id,final?'Au lâcher':'Traction');
  const force=final?world.release.forces[i]:lane.force;
  put('traction-'+id,force>0?dec(force,1)+' N':'0 N');
 });
}

function summary(world,assisted,best,record){
 const {reason,error,points}=world.result;
 const prefix=assisted?'Entraînement · ':record?'Record · ':'';
 const at=mm(world.release.mm),off=mm(Math.abs(error));
 if(reason==='hit')return [prefix+points+' / 100', 'Lâcher à '+at+' · Écart de '+off+
  (best&&!record?' · Record de la visite '+best+' / 100':' · R30 reste debout.')];
 if(reason==='early')return ['Trop tôt','Attendez que le pied de R30 soit en l’air avant de lâcher.'];
 if(reason==='late')return ['Trop tard','Le pied de R30 a déjà touché le sol. Lâchez en plein vol.'];
 if(reason==='miss')return ['Hors cible','Lâcher à '+at+' · Écart de '+off+'. Essayez un peu '+(error<0?'plus tard':'plus tôt')+'.'];
 if(reason==='unstable')return ['Équilibre non retrouvé','Visée réussie à '+at+', mais R30 n’a pas tenu la dernière seconde.'];
 return ['Temps écoulé','Lâcher automatique. Appuyez sur D pendant le vol du pied bleu.'];
}

function cue(world,phase,sample,assisted,best,record,playing,inside){
 const {mission:m,release:r,tick}=world;
 if(phase==='ready')return ['Lâchez à '+m.goal+' mm',
  'Suivez le pied bleu. Lâchez les deux mains quand le curseur atteint la zone verte.'];
 if(phase==='pause')return ['Duel en pause','Vous pouvez continuer à vous entraîner. Le record est suspendu pour cette manche.'];
 if(phase==='result')return summary(world,assisted,best,record);
 if(phase==='review'){
  const delta=sample.tick-r.tick;
  const when=delta===0?'Dernier instant en traction':seconds(Math.abs(delta),3)+(delta<0?' avant':' après')+' le lâcher';
  return [playing?'Relecture ×0,5':'Arrêt sur image',when+' · '+world.result.points+' / 100'];
 }
 if(r)return [r.auto?'Lâcher automatique':'Mains libérées', 'Observez les deux mannequins. Bilan dans '+dec(world.left,1)+' s.'];
 if(tick<=PREPARE)return ['Préparez-vous','La traction commence dans '+seconds(PREPARE-tick,1)+'. Visez '+m.goal+' mm.'];
 const lane=sample.lanes[1];
 if(inside)return ['Lâchez !','Appuyez maintenant sur D ou sur « Lâcher ».'];
 if(lane.air)return lane.mm>m.goal+m.radius?
  ['Cible dépassée','La zone verte est derrière le curseur. Lâchez pendant le vol.']:
  ['Visez '+m.goal+' mm','Le pied de R30 est en l’air. Le temps passe au ralenti.'];
 if(lane.foot)return ['Le pied est reposé','Lâchez pour observer la suite du mouvement.'];
 return ['Attendez le pas','Au décollage du pied bleu, suivez le curseur vers la zone verte.'];
}

export function paintActions(world,phase,sample,{assisted,best,record,playing}){
 const {goal,radius}=world.mission,r=world.release;
 const ready=phase==='ready',live=phase==='run',paused=phase==='pause',post=world.done;
 const lane=sample.lanes[1],measured=phase==='result'||(live&&r)?r.mm:lane.mm;
 const inside=lane.air&&Math.abs(lane.mm-goal)<=radius;
 const accurate=r?.air&&Math.abs(r.mm-goal)<=radius;
 const hit=phase==='result'||(live&&r)?accurate:inside;
 $('duel-room').dataset.phase=phase;
 $('duel-meter').classList.toggle('on-target',!!hit);
 $('duel-meter').style.setProperty('--pos',percent((measured??0)/40));
 $('duel-zone').style.left=percent((goal-radius)/40);
 $('duel-zone').style.width=percent(2*radius/40);
 put('duel-value',mm(measured));put('duel-goal',goal+' ± '+radius+' mm');
 const [title,tip]=cue(world,phase,sample,assisted,best,record,playing,inside);
 put('duel-message',title);put('duel-tip',tip);
 $('duel-message').classList.toggle('success',phase==='result'?world.result.reason==='hit':live&&!r&&inside);
 $('duel-start').hidden=$('duel-setup').hidden=!ready;
 $('duel-start').disabled=!ready;
 $('duel-live').hidden=!(live||paused);
 $('duel-pause').hidden=paused;
 $('duel-drop').hidden=!live;
 $('duel-drop').disabled=!world.ready||!live;
 $('duel-drop').classList.toggle('in-zone',!r&&inside);
 put('duel-drop-title',r?'Lâché':world.ready?'Lâcher · '+dec(world.left,1)+' s':'Lâcher');
 $('duel-resume').hidden=!paused;
 $('duel-again').hidden=$('duel-change').hidden=$('duel-playback').hidden=!post;
 put('duel-clock',seconds(world.tick));
 put('duel-rate',world.rate===1?'×1':'×0,25');
 put('duel-setting',(world.side==='left'?'Main gauche':'Main droite')+' · '+world.cm+' cm'+(assisted?' · Entraînement':''));
 if(post){
  const seek=$('duel-seek'),shown=sample.tick;
  seek.max=String(world.tick);seek.value=String(shown);
  seek.style.setProperty('--fill',percent(shown/world.tick));
  seek.setAttribute('aria-valuetext',seconds(shown,3));
  seek.parentElement.style.setProperty('--cue-frac',r.tick/world.tick);
  put('duel-position',seconds(shown));
  const btn=$('duel-replay'),name=playing?'Pause':phase==='review'&&shown<world.tick?'Lire ×0,5':'Revoir ×0,5';
  if(btn.dataset.label!==name){
   btn.dataset.label=name;btn.innerHTML=icon(playing?'pause':name.startsWith('Lire')?'play':'rewind')+'<span>'+name+'</span>';
   btn.title=btn.ariaLabel=playing?'Pause':name.startsWith('Lire')?'Continuer à demi-vitesse':'Revoir le lâcher à demi-vitesse';
  }
 }
 return !!(live&&inside&&!r);
}
