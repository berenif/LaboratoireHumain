import {$,dec,put} from './inspector.js';

const hz=800,settle=2*hz;
const headings=['Avant','Avant gauche','Gauche','Arrière gauche','Arrière','Arrière droite','Droite','Avant droite'];

// Le calendrier appartient à l'interface. La commande physique ne reçoit
// que la force courante, exactement comme lors d'une poussée au disque.
export class WalkTrial {
 constructor(p,{degrees,newtons,seconds}){
  const angle=degrees*Math.PI/180;
  this.axis=[Math.cos(angle),Math.sin(angle),0];
  this.force=this.axis.map(x=>x*newtons);
  this.start=p.steps;
  this.cut=settle+seconds*hz;
  this.title='Marche · '+String(degrees).replace('.',',')+'° · '+newtons+' N';
 }
 get end(){return this.cut+4*hz}
 get schedule(){
  return [[0,'Mise en charge','Départ de face, sans effort'],[2,'Poussée',this.title],
   [this.cut/hz,'Lâcher','Mesure du freinage pendant 4 s'],[this.end/hz,'Bilan','Fin de l’observation']];
 }
 prepare(p){
  const n=p.steps-this.start;
  if(n===settle)p.push={body:1,held:true,remaining:Infinity,force:this.force};
  if(n===this.cut)p.push=null;
  return n+1===this.end;
 }
 release(p){
  if(!p.push)return;
  p.push=null;
  this.cut=p.steps-this.start;
 }
}

export function setupWalk({open,start,release,report,review}){
 const form=$('walk-form'),field=$('walk-angle'),compass=$('compass');
 const read=()=>({degrees:field.valueAsNumber,newtons:+form.elements.newtons.value,seconds:+form.elements.seconds.value});
 const update=()=>{
  const {degrees,seconds}=read();
  if(field.validity.valid){
   $('bearing').setAttribute('transform','rotate('+(-degrees)+' 80 80)');
   put('heading',headings[Math.round(degrees/45)%8]);
  }
  put('walk-duration','Durée totale de '+(seconds+6)+' s, dont 4 s pour observer l’arrêt.');
 };
 form.oninput=update;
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
 $('walk').onclick=()=>{
  const restart=open();
  put('walk-start-text',restart?'Réinitialiser et lancer':'Lancer l’essai');
  update();
  $('walk-setup').showModal();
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
 put('balance-state',title);
 put('balance-score',m.steps+' pas'+(m.peak==null?'':' · pic '+dec(m.peak,1)+' mm'));
 button.setAttribute('aria-label','Bilan de l’effort. '+title+'. '+m.steps+' pas'+
  (m.peak==null?'':'. Pic de glissement de '+dec(m.peak,2)+' mm'));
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
 $('review-release').disabled=m.release==null||m.release<firstTime-1e-8;
 $('review-slide').disabled=m.peakTime==null||m.peakTime<firstTime-1e-8;
 $('balance-report').showModal();
}
