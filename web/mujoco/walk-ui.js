import {$,dec,put} from './inspector.js';
import {parseWalkId,walkId} from './walk-trial.js';
import {setupGestures} from './gesture-ui.js';
import {balanceCriteria} from './balance-meter.js';
import {intentions} from './hand-intent.js';
import {morphology} from './morphology.js';

const headings=['Avant','Avant gauche','Gauche','Arrière gauche','Arrière','Arrière droite','Droite','Avant droite'];
const decimal=n=>String(n).replace('.',',');

export function setupWalk({open,start,release,report,review,retry,lastGesture}){
 const offerGesture=setupGestures(start);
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
  $('walk-mirror').disabled=!field.validity.valid||!id.validity.valid||degrees===0||degrees===180;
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
 $('walk-mirror').onclick=()=>{
  field.value=Number((360-field.valueAsNumber).toFixed(4));
  update();
 };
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
 const edit=()=>offerGesture(lastGesture(),configure);
 $('change-start').onclick=()=>{$('balance-report').close();edit()};
 for(const [id,assisted] of [['try-assisted',true],['try-direct',false]]){
  $(id).onclick=()=>{$('balance-report').close();retry(assisted)};
 }
 for(const [id,key] of [['review-release','release'],['review-slide','peakTime'],['review-gesture','start']]){
  $(id).onclick=()=>{$('balance-report').close();review(key)};
 }
 for(const [id,foot] of [['review-left',10],['review-right',7]]){
  $(id).onclick=()=>{$('balance-report').close();review('peakTime',foot)};
 }
 // Un lien peut préremplir le formulaire. Seule sa validation par
 // l'utilisateur réinitialise la simulation et applique l'effort.
 function fromLink(params){
  const value=params.get('marche');
  const job=value&&parseWalkId(value);
  if(job)configure(job);
  else offerGesture(params.get('geste'),configure);
 }
 return {fromLink,edit};
}

function headline(m,replay=false){
 if(m.fall)return 'Chute';
 if(m.other)return 'Appui hors pieds';
 if(m.solver.unavailable)return 'Appui indisponible';
 if(m.waiting)return 'Reprise d’appui';
 if(m.release==null)return replay?'Effort enregistré':'Effort en cours';
 if(m.complete&&m.hand){
  if(m.hand.interrupted)return 'Essai interrompu';
  return m.hand.passed?'Objectif atteint':'Objectif manqué';
 }
 if(m.complete&&m.walk===false)return 'Marche incomplète';
 if(m.complete&&m.pull&&m.calm>=1&&m.excursion>.35&&m.drift<=.05&&m.postDrift<=.05)
  return 'Freinage long';
 if(m.complete)return m.stop?'Arrêt stable':'Arrêt hors limites';
 return m.calm>=1?'Au calme':'Freinage';
}

const footName=id=>id===7?'droit':'gauche';

export function showResult(current,clip,replay,unapplied=false){
 const m=clip?.measurement??current;
 const button=$('balance-result');
 button.hidden=!m&&!unapplied;
 if(unapplied){
  const note='Geste terminé avant la mise en appui. Aucune poussée reçue. Appuyez sur B pour changer le départ.';
  put('balance-announcement',note);
  put('balance-state','Aucune poussée');
  put('balance-score','Changer le départ');
  button.title='Changer le départ du geste (B)';
  button.setAttribute('aria-label',note);
  button.dataset.state='pending';
  return;
 }
 if(m)button.title='Voir le bilan de l’effort (B)';
 // Annoncer le verdict une fois, sans lire à voix haute chaque pas ni
 // modifier le focus pendant une manipulation ou une relecture.
 put('balance-announcement',m?.complete&&replay===null?
  headline(m)+'. '+m.steps+' pas. Pic de glissement de '+dec(m.peak,2)+' mm. Appuyez sur B pour le bilan.':'');
 if(!m)return;
 const title=clip?.gesture?'Geste du disque':clip?clip.foot?'Pic · pied '+footName(clip.foot):'Lâcher au ralenti':headline(m,replay!==null);
 const peak=clip?.foot?m.feet[clip.foot].peak:m.peak;
 put('balance-state',title);
 if(clip?.foot){
  const total=current?.start===m.start?current.feet[clip.foot].total:0;
  // Les poses sont espacées. À la borne finale, le bilan connaît déjà
  // la distance exacte des 400 intervalles, même entre deux images.
  const partial=replay>=clip.end ? peak : Math.max(0,Math.min(peak,total-m.feet[clip.foot].peakBase));
  put('balance-score',dec(partial,1)+' / '+dec(peak,1)+' mm');
 }else if(clip?.gesture){
  const frame=current?.start===m.start?current:null;
  put('balance-score',!frame?'Début de la poussée':frame.intent?'Demande · '+dec(Math.hypot(...frame.intent),0)+' N':'Lâché · '+frame.steps+' pas');
 }else put('balance-score',m.steps+' pas'+(peak==null?'':' · pic '+dec(peak,1)+' mm'));
 button.setAttribute('aria-label','Bilan de l’effort. '+title+'. '+m.steps+' pas'+
  (peak==null?'':'. Pic de glissement de '+dec(peak,2)+' mm'));
 button.dataset.state=m.fall||m.other||m.solver.unavailable||m.walk===false||m.stop===false||m.hand?.passed===false?'warn':m.complete?'ok':'pending';
}

function showCriteria(m){
 const panel=$('criteria'),list=$('criteria-list');
 panel.hidden=!m.complete;
 panel.open=false;
 if(!m.complete)return;
 list.replaceChildren();
 const {walk,stop}=balanceCriteria(m);
 let missed=0;
 const group=(name,rows)=>{
  const title=document.createElement('h2'),ul=document.createElement('ul');
  title.textContent=name;
  list.append(title,ul);
  for(const [ok,label,value] of rows){
   if(!ok)missed++;
   const li=document.createElement('li'),icon=document.createElement('b'),result=document.createElement('strong');
   li.toggleAttribute('data-failed',!ok);
   icon.textContent=ok?'✓':'×';
   icon.setAttribute('role','img');
   icon.setAttribute('aria-label',ok?'Validé':'Non validé');
   result.textContent=value;
   li.append(icon,label,result);
   ul.append(li);
  }
 };
 const yes=b=>b?'Oui':'Non',cm=v=>dec(v*100,2)+' cm',mm=v=>dec(v*1000,2)+' mm';
 const w=m.walking;
 if(m.hand){
  const {intent,interrupted,radiusM,reachM,dropM}=m.hand;
  const rows=[[!interrupted,'Traction complète',yes(!interrupted)]];
  if(intent==='resist')rows.push([m.steps===0,'Aucun pas',m.steps],[radiusM<=.05,'Excursion ≤ 5 cm',cm(radiusM)]);
  if(intent==='reach')rows.push([reachM>=.1,'Gain de portée ≥ 10 cm',cm(reachM)]);
  if(intent==='crouch')rows.push([dropM>=.04,'Descente ≥ 4 cm',cm(dropM)]);
  group(intentions[intent],rows);
 }
 if(walk)group(m.hand?'Marche sous traction':'Marche sous poussée',[
  [walk.uninterrupted,'Sans chute ni appui hors pieds',yes(walk.uninterrupted)],
  [walk.advancing,'Au moins 4 pas avançant de 2 cm',w.advancing],
  [walk.alternating,'Alternance des pieds',yes(walk.alternating)],
  [walk.gap,'Au plus 1,5 s sans progression',dec(w.maxGap,3)+' s'],
  [walk.progress,'Avance du centre de masse ≥ 20 cm',cm(m.progress)],
  [walk.left,'Avance du pied gauche ≥ 10 cm',cm(w.left)],
  [walk.right,'Avance du pied droit ≥ 10 cm',cm(w.right)],
 ]);
 group('Arrêt',[
  [stop.upright,'Essai sans chute ni appui hors pieds',yes(stop.upright)],
  [stop.calm,'Au moins 1 s de calme final',dec(m.calm,3)+' s'],
  [stop.drift,'Dérive sous charge ≤ 50 mm',mm(m.drift)],
  [stop.postDrift,'Dérive après lâcher ≤ 50 mm',mm(m.postDrift)],
  [stop.excursion,'Excursion du centre de masse ≤ 35 cm',cm(m.excursion)],
  [stop.lastLift,'Dernier lever après lâcher ≤ 1,5 s',m.lastLift==null||m.lastLift<0?'Aucun':dec(m.lastLift,3)+' s'],
 ]);
 const note=$('criteria-summary');
 note.toggleAttribute('data-failed',missed>0);
 note.textContent=missed?missed+(missed===1?' écart':' écarts'):'Tous validés';
 const {unavailable,retries,saturated}=m.solver;
 put('solver-note','Sur les intervalles à 800 Hz, '+saturated+' avec saturation moteur, '+retries+
  ' avec nouvel essai de calcul et '+unavailable+' avec refus du solveur. Les critères sont évalués avant arrondi.');
}

function tableRows(body,columns,rows){
 body.replaceChildren();
 for(const [label,read] of rows){
  const tr=document.createElement('tr'),th=document.createElement('th');
  th.scope='row';
  th.textContent=label;
  tr.append(th);
  for(const col of columns){
   const td=document.createElement('td');
   td.textContent=read(col);
   tr.append(td);
  }
  body.append(tr);
 }
}

function showPair(name,columns,current,extra=[]){
 const panel=$(name+'-report');
 panel.open=false;
 panel.hidden=columns.some(r=>!r);
 if(panel.hidden)return false;
 const result=({measurement:f})=>f.fall?'Chute':f.other?'Contact':f.solver.unavailable?'À vérifier':f.stop?'Stable':'Hors limites';
 const body=$(name+'-measures');
 tableRows(body,columns,[
  ['Arrêt',result],
  ['Poussée reçue (N·s)',r=>dec(r.impulse,name==='recovery'?2:1)],
  ['Attente (s)',r=>dec(r.waiting,2)],
  ['Pas confirmés',r=>r.measurement.steps],
  ['Pic sur 0,5 s (mm)',r=>dec(r.measurement.peak,2)],
  ['Cumul des pieds (mm)',({measurement:f})=>dec(f.feet[7].total+f.feet[10].total,1)],
  ['Excursion (cm)',r=>dec(r.measurement.excursion*100,1)],
  ['Retour au calme (s)',r=>dec(r.measurement.quiet,2)],
  ...extra,
 ]);
 columns.forEach(({measurement:f},i)=>{
  const th=panel.querySelector('thead tr').cells[i+1];
  th.classList.toggle('current',i===current);
  th.setAttribute('aria-current',String(i===current));
  body.rows[0].cells[i+1].toggleAttribute('data-failed',!f.stop||f.solver.unavailable>0);
 });
 return true;
}

function showGestures(m,gesture){
 const {runs,controller,controllers}=m.complete&&gesture||{};
 const mode=m.assist?'assisted':'direct';
 const active=controller==='adaptive';
 if(showPair('gesture',[runs?.assisted,runs?.direct],m.assist?0:1)){
  put('gesture-note',gesture.locomotion+' · Rattrapage '+(active?'adaptatif':'initial')+'. Même départ à '+decimal(gesture.startTick/800)+' s. Demande de '+dec(gesture.requested,1)+' N·s. Les intensités s’additionnent même quand la direction change. L’attente inclut le départ et les pauses de la poussée.');
 }
 if(showPair('recovery',[controllers?.original?.[mode],controllers?.adaptive?.[mode]],active?1:0,[
  ['Intervalles poussés',r=>r.movement?.behaviour.force.appliedTicks??'—'],
  ['Écart maximal (N)',r=>dec(r.movement?.behaviour.force.maxErrorN,2)],
  ['Appui stable (s)',r=>dec(r.movement?.turns.at(-1)?.stableSupportS,3)],
  ['Saturation (%)',r=>dec(100*r.movement?.physical.saturationFraction,1)],
  ['Bras et jambes (r)',r=>dec(r.movement?.quality.armLegCorrelation,2)],
 ])){
  const n=controllers.original[mode].movement?.behaviour.force.requestedTicks;
  const demand=n?' Demande sur '+n+' intervalles à 800 Hz. L’écart maximal compare les vecteurs demandé et reçu.':'';
  put('recovery-note',gesture.locomotion+' · '+(m.assist?'Avec aide':'Sans aide')+' dans les deux essais.'+demand+
   ' Le délai d’appui part du dernier virage brusque. La saturation compte les intervalles où un moteur au moins atteint sa limite. La corrélation s’arrête à la chute ou au lâcher. Le tiret indique une mesure indisponible.');
 }
}

function missedHandGoal(m){
 if(!m.stop||m.hand?.passed!==false)return null;
 switch(m.hand.intent){
  case 'crouch':return 'Arrêt stable. Le centre de masse est descendu de moins de 4 cm.';
  case 'reach':return 'Arrêt stable. La main a gagné moins de 10 cm par rapport à l’épaule.';
  case 'resist':return m.steps?'Arrêt stable. Le mannequin a dû faire un pas.':
   'Arrêt stable. Le centre de masse s’est écarté de plus de 5 cm.';
  case 'follow':return m.progress<.20?'Arrêt stable. Le centre de masse a avancé de moins de 20 cm.':
   'Arrêt stable. La marche sous traction a perdu sa continuité.';
 }
 return null;
}

export function showReport(m,firstTime,gesture=null){
 if(!m)return;
 put('verdict-title',headline(m));
 const reason=m.fall?'Un relevage ne valide pas l’arrêt.':m.other?'Un autre segment a touché le sol.':
  m.solver.unavailable?'Le solveur n’a pas trouvé de commande réalisable. Essai à vérifier.':
  !m.complete?'Les mesures sont en cours à cet instant.':
  m.walk===false&&m.stop&&m.walking.advancing<4?'Arrêt stable. Moins de quatre pas ont avancé d’au moins 2 cm sous la poussée.':
  m.walk===false&&m.stop?'Arrêt stable. La marche n’a pas atteint tous les critères de continuité.':
  m.walk===false?'Marche et arrêt hors limites.':
  m.calm<1?'Moins d’une seconde de calme à la fin.':
  m.drift>.05||m.postDrift>.05?'Dérive du pied au-delà de 50 mm.':
  m.pull&&m.excursion>.35?'Retour au calme sur deux pieds. Le freinage a dépassé la limite de 35 cm après le lâcher.':
  m.excursion>.35?'Déplacement du centre de masse au-delà de 35 cm.':
  m.lastLift>1.5?'Dernier pas engagé après 1,5 s.':
  m.walk?'Marche continue et arrêt dans les limites.':'Une seconde de calme confirmée sur deux pieds.';
 put('verdict-note',m.hand?.interrupted?'Lâcher anticipé. Cet essai ne fait pas partie de la comparaison.':
  !m.solver.unavailable&&missedHandGoal(m)||reason);
 $('verdict').dataset.state=$('balance-result').dataset.state;
 const body=$('measures');
 body.replaceChildren();
 const row=(name,value)=>{
  const label=document.createElement('dt'),data=document.createElement('dd');
  label.textContent=name;data.textContent=value;
  body.append(label,data);
 };
 if(m.assist!=null)row('Disque',m.assist?'Avec assistance':'Direct');
 if(m.experiment){
  const {body,ticks,activeTicks,actions,armEffort,learned}=m.experiment;
  row('Morphologie',morphology(body).label);
  if(!m.hand&&ticks){
   row('Coût moyen des bras (Σ u²)',dec(armEffort,4));
   row('Correction V4 active',learned?dec(activeTicks/800,3)+' s':'Désactivée');
  }
  if(Object.keys(actions).length)row('Réponses observées',Object.entries(actions)
   .map(([action,n])=>intentions[action]+' · '+dec(n/800,2)+' s').join(' / '));
 }
 if(m.hand){
  const {intent,body,newtons,radiusM,reachM,dropM}=m.hand;
  row('Intention',intentions[intent]);
  row('Traction',newtons+' N · main '+(body===13?'droite':'gauche'));
  row('Excursion pendant la traction',dec(100*radiusM,2)+' cm');
  row('Gain de portée de la main',dec(100*reachM,2)+' cm');
  row('Descente du centre de masse',dec(100*dropM,2)+' cm');
 }
 if(m.release!=null)row('Durée de l’effort',dec(m.release-m.start-m.waitingTime,2)+' s');
 if(m.waitingTime>0)row('Pause entre poussées',dec(m.waitingTime,2)+' s');
 row('Pas confirmés',m.steps);
 if(m.pull){
  row('Vitesse horizontale maximale',dec(m.pull.peakSpeed,2)+' m/s');
  row('Suspensions de 20 ms ou plus',m.pull.flights);
 }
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
 showCriteria(m);
 showGestures(m,gesture);
 $('feet-report').open=false;
 tableRows($('foot-measures'),[m.feet[10],m.feet[7]],[
  ['Pic sur 0,5 s (mm)','peak',2],['Cumul (mm)','total',2],['Déplacement net (mm)','net',2],
  ['Durée (s)','loaded',2],['Vitesse moyenne (mm/s)','speed',2],['Impulsion (N·s)','impulse',1]
 ].map(([name,key,digits])=>[name,f=>dec(f[key],digits)]));
 for(const [id,foot] of [['review-left',10],['review-right',7]]){
  const t=m.feet[foot].peakTime;
  $(id).disabled=t==null||t<firstTime-1e-8;
 }
 $('review-release').disabled=m.release==null||m.release<firstTime-1e-8;
 $('review-gesture').hidden=m.assist==null||m.release==null;
 $('review-gesture').disabled=m.start<firstTime-1e-8;
 $('retry-gesture').hidden=!gesture;
 $('retry-gesture').open=false;
 if(gesture){
  put('gesture-time',decimal(gesture.ticks/800)+' s');
  const when=gesture.startTick?'après '+decimal(gesture.startTick/800)+' s':'dès le départ';
  put('retry-timing','Le mannequin repart de face. Le geste commence '+when+'. Essayez les deux réglages au même instant pour comparer leurs bilans.');
 }
 $('review-slide').disabled=m.peakTime==null||m.peakTime<firstTime-1e-8;
 $('repeat-walk').hidden=!m.trialId;
 if(m.trialId){
  $('repeat-walk').dataset.id=m.trialId;
  put('repeat-id',m.trialId);
 }
 $('balance-report').showModal();
}
