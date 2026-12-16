import {$,dec,put} from './inspector.js';
import {parseWalkId,walkId} from './walk-trial.js';

const headings=['Avant','Avant gauche','Gauche','Arrière gauche','Arrière','Arrière droite','Droite','Avant droite'];
const decimal=n=>String(n).replace('.',',');

export function setupWalk({open,start,release,report,review}){
 const form=$('walk-form'),field=$('walk-angle'),compass=$('compass');
 const time=$('walk-time'),yaw=$('walk-yaw'),id=$('walk-id'),extra=$('walk-extra');
 const read=()=>({degrees:field.valueAsNumber,newtons:+form.elements.newtons.value,
  seconds:time.valueAsNumber,yaw:+yaw.value});
 const fill=job=>{
  field.value=job.degrees;
  form.elements.newtons.value=String(job.newtons);
  time.value=job.seconds;
  yaw.value=job.yaw;
 };
 const update=event=>{
  if(event?.target.name==='seconds')time.value=event.target.value;
  const typing=event?.target===id;
  const job=typing?parseWalkId(id.value):null;
  if(job)fill(job);
  id.setCustomValidity(typing&&!job?'Vérifiez les quatre nombres de l’identifiant.':'');
  const settings=read(),{degrees,seconds}=settings;
  if(!typing)id.value=field.validity.valid&&time.validity.valid?walkId(settings):'';
  if(field.validity.valid){
   $('bearing').setAttribute('transform','rotate('+(-degrees)+' 80 80)');
   put('heading',headings[Math.round(degrees/45)%8]);
  }
  const custom=$('walk-custom');
  custom.hidden=!time.validity.valid||seconds===5||seconds===20;
  custom.querySelector('input').value=custom.hidden?'':seconds;
  custom.querySelector('span').textContent=custom.hidden?'':decimal(seconds)+' s';
  for(const input of form.elements.seconds)input.checked=+input.value===seconds;
  put('walk-exact','Départ '+settings.yaw+'°');
  put('walk-duration',time.validity.valid?'Durée totale de '+decimal(Math.round((seconds+6)*800)/800)+
   ' s, dont 4 s pour observer l’arrêt.':'Choisissez une durée entre 0,00125 et 30 s, par pas de 0,00125 s.');
 };
 form.oninput=update;
 form.addEventListener('invalid',e=>{if(extra.contains(e.target))extra.open=true},true);
 const point=e=>{
  const b=compass.getBoundingClientRect();
  const x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
  if(Math.hypot(x,y)<8)return;
  field.value=(Math.round(Math.atan2(-x,-y)*180/Math.PI)+360)%360;
  update();
 };
 compass.onpointerdown=e=>{
  if(e.isPrimary&&e.button===0){
   e.preventDefault();
   compass.setPointerCapture(e.pointerId);
   point(e);
  }
 };
 compass.onpointermove=e=>{if(compass.hasPointerCapture(e.pointerId))point(e)};
 const configure=job=>{
  const restart=open();
  if(job)fill(job);
  extra.open=!!job||!time.validity.valid;
  put('walk-start-text',restart?'Réinitialiser et lancer':'Lancer l’essai');
  update();
  $('walk-setup').showModal();
  $('walk-setup').scrollTop=0;
 };
 $('walk').onclick=()=>configure();
 $('repeat-walk').onclick=()=>{
  const job=parseWalkId($('repeat-walk').dataset.id);
  $('balance-report').close();
  configure(job);
 };
 form.onsubmit=e=>{
  e.preventDefault();
  $('walk-setup').close();
  start(read());
 };
 $('release-walk').onclick=release;
 $('balance-result').onclick=report;
 for(const [id,key] of [['review-release','release'],['review-slide','peakTime']]){
  $(id).onclick=()=>{$('balance-report').close();review(key)};
 }
 for(const [id,foot] of [['review-left',10],['review-right',7]]){
  $(id).onclick=()=>{$('balance-report').close();review('peakTime',foot)};
 }
}

function headline(m){
 if(m.fall)return 'Chute';
 if(m.other)return 'Appui hors pieds';
 if(m.waiting)return 'Reprise d’appui';
 if(m.release==null)return 'Effort en cours';
 if(m.complete&&m.walk===false)return 'Marche incomplète';
 if(m.complete)return m.stop?'Arrêt stable':'Arrêt hors limites';
 return m.calm>=1?'Au calme':'Freinage';
}

const footName=id=>id===7?'droit':'gauche';

export function showResult(m,clip){
 const button=$('balance-result');
 button.hidden=!m;
 if(!m)return;
 const title=clip?clip.foot?'Pic · pied '+footName(clip.foot):'Lâcher au ralenti':headline(m);
 const peak=clip?.foot?m.feet[clip.foot].peak:m.peak;
 put('balance-state',title);
 put('balance-score',m.steps+' pas'+(peak==null?'':' · pic '+dec(peak,1)+' mm'));
 button.setAttribute('aria-label','Bilan de l’effort. '+title+'. '+m.steps+' pas'+
  (peak==null?'':'. Pic de glissement de '+dec(peak,2)+' mm'));
 button.dataset.state=m.fall||m.other||m.walk===false||m.stop===false?'warn':m.complete?'ok':'pending';
}

export function showReport(m,firstTime){
 if(!m)return;
 put('verdict-title',headline(m));
 const reason=m.fall?'Un relevage ne valide pas l’arrêt.':m.other?'Un autre segment a touché le sol.':
  !m.complete?'Les mesures sont en cours à cet instant.':
  m.walk===false&&m.stop?'Arrêt stable. La marche n’a pas atteint tous les critères de continuité.':
  m.walk===false?'Marche et arrêt hors limites.':
  m.calm<1?'Moins d’une seconde de calme à la fin.':
  m.drift>.05||m.postDrift>.05?'Dérive du pied au-delà de 50 mm.':
  m.excursion>.35?'Déplacement du centre de masse au-delà de 35 cm.':
  m.lastLift>1.5?'Dernier pas engagé après 1,5 s.':
  m.walk?'Marche continue et arrêt dans les limites.':'Une seconde de calme confirmée sur deux pieds.';
 put('verdict-note',reason);
 $('verdict').dataset.state=$('balance-result').dataset.state;
 const body=$('measures');
 body.replaceChildren();
 const row=(name,value)=>{
  const label=document.createElement('dt'),data=document.createElement('dd');
  label.textContent=name;data.textContent=value;
  body.append(label,data);
 };
 if(m.assist!=null)row('Disque',m.assist?'Avec assistance':'Direct');
 if(m.release!=null)row('Durée de l’effort',dec(m.release-m.start-m.waitingTime,2)+' s');
 if(m.waitingTime>0)row('Pause entre poussées',dec(m.waitingTime,2)+' s');
 row('Pas confirmés',m.steps);
 if(m.progress!=null)row('Progression au lâcher',dec(m.progress,2)+' m');
 row('Pic de glissement',m.peak==null?'—':dec(m.peak,2)+' mm · '+footName(m.peakFoot));
 row('Dérive sous charge',dec(1000*m.drift,2)+' mm');
 if(m.release!=null){
  row('Dérive après lâcher',dec(1000*m.postDrift,2)+' mm');
  row('Excursion du centre de masse',dec(m.excursion*100,1)+' cm');
  row('Dernier pas après lâcher',m.lastLift==null||m.lastLift<0?'Aucun':dec(m.lastLift,3)+' s');
  row('Retour au calme',m.quiet==null?'—':dec(m.quiet,2)+' s');
  row('Calme continu',dec(m.calm,2)+' s');
 }
 $('feet-report').open=false;
 const table=$('foot-measures');
 table.replaceChildren();
 for(const [name,key,digits] of [
  ['Pic sur 0,5 s (mm)','peak',2],['Cumul (mm)','total',2],['Déplacement net (mm)','net',2],
  ['Durée (s)','loaded',2],['Vitesse moyenne (mm/s)','speed',2],['Impulsion (N·s)','impulse',1]
 ]){
  const tr=document.createElement('tr'),th=document.createElement('th');
  th.scope='row';
  th.textContent=name;
  tr.append(th);
  for(const id of [10,7]){
   const cell=document.createElement('td');
   cell.textContent=dec(m.feet[id][key],digits);
   tr.append(cell);
  }
  table.append(tr);
 }
 for(const [id,foot] of [['review-left',10],['review-right',7]]){
  const t=m.feet[foot].peakTime;
  $(id).disabled=t==null||t<firstTime-1e-8;
 }
 $('review-release').disabled=m.release==null||m.release<firstTime-1e-8;
 $('review-slide').disabled=m.peakTime==null||m.peakTime<firstTime-1e-8;
 $('repeat-walk').hidden=!m.trialId;
 if(m.trialId){
  $('repeat-walk').dataset.id=m.trialId;
  put('repeat-id',m.trialId);
 }
 $('balance-report').showModal();
}
