import {drawPlot} from './plot.js';
import {paintMap,layers} from './overlay.js';
export const $=id=>document.getElementById(id);
export const all=selector=>[...document.querySelectorAll(selector)];
export function dec(n,d=0){
 if(!Number.isFinite(n))return '—';
 const digits=n.toFixed(d);
 // Un déplacement vers l’arrière peut être inférieur à la résolution de l’écran.
 return (digits[0]==='-'&&Number(digits)===0?digits.slice(1):digits).replace('.',',');
}
export function put(id,s){if($(id).textContent!==s)$(id).textContent=s}
export const icon=n=>'<svg aria-hidden="true" class="icon"><use href="icons.svg#'+n+'"/></svg>';
export const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
export const mobile=()=>matchMedia('(max-width:960px)').matches;
let timeout;
export function toast(text){put('toast',text);$('toast').hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').hidden=true,3300)}
export function setup(redraw){
 for(const i of all('[data-i]'))i.outerHTML=icon(i.dataset.i);
 for(const dialog of all('dialog')){
  dialog.setAttribute('aria-label',dialog.querySelector('h1').textContent);
  const close=document.createElement('button');close.className='close';close.setAttribute('aria-label','Fermer');close.innerHTML=icon('x');
  close.onclick=()=>dialog.close();
  (dialog.querySelector('.guide-head')??dialog).prepend(close);
  dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
 }
 for(const button of all('[data-open]')){
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls',button.dataset.open);
  button.addEventListener('click',()=>$(button.dataset.open).showModal());
 }
 const options={};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let expressions=true,autoCom=true;
 function change(key,value,manual=true){
  if(manual&&key==='expressive')expressions=value;
  if(manual&&key==='com')autoCom=false;
  options[key]=value;
  for(const box of all('[data-layer="'+key+'"]'))box.checked=value;
  if(key==='raw')pressed($('raw'),value);
  redraw();
 }
 layers.forEach(([key,name,color,shape,on=false],i)=>{
  if(key==='expressive'&&reduced.matches)on=false;
  options[key]=on;
  for(const panel of i<3?['all-layers','quick-layers']:['all-layers']){
   const label=document.createElement('label');
   label.className='layer';label.style.setProperty('--c',color);label.dataset.shape=shape;
   label.innerHTML='<i></i><span>'+name+'</span><input type="checkbox" role="switch" data-layer="'+key+'">';
   const input=label.lastElementChild;input.checked=on;input.onchange=()=>change(key,input.checked);
   $(panel).append(label);
  }
 });
 reduced.addEventListener('change',()=>change('expressive',expressions&&!reduced.matches,false));
 $('clear').onclick=()=>Object.keys(options).forEach(key=>change(key,false));
 $('raw').onclick=()=>change('raw',!options.raw);
 // On the companion the projected mass falls over the smile. Keep
 // the lab default for every other body and honour explicit overrides.
 const fur=$('fur').parentElement;
 return {layers:options,showing(compact){
  if(fur.hidden===compact)fur.hidden=!compact;
  const show=options.raw||!compact;
  if(autoCom&&show!==options.com)change('com',show,false);
 }};
}
let returnTo;
export function showInspector(visible){
 document.body.classList.toggle('immersive',!visible);
 const button=$('expand');
 button.innerHTML=icon(visible?'maximize':'minimize');
 button.title=visible?'Masquer l’inspecteur (F)':'Afficher l’inspecteur (F)';
 button.setAttribute('aria-label',button.title);
 button.setAttribute('aria-expanded',String(visible));
}
export function closePanel(){
 if(document.body.classList.contains('panel')){
  document.body.classList.remove('panel');
  $('inspector').removeAttribute('role');
  $('inspector').removeAttribute('aria-modal');
  for(const id of ['scene','transport','mobile-nav'])$(id).inert=false;
  document.querySelector('header').inert=false;
  returnTo?.focus({preventScroll:true});
  if(returnTo===document.body||document.activeElement!==returnTo)$('simulation').focus({preventScroll:true});
  returnTo=null;
 }
}
export function tab(name,trigger=document.activeElement){
 const panel=$('inspector');
 showInspector(true);
 if(mobile()&&!document.body.classList.contains('panel')){
  returnTo=trigger;document.body.classList.add('panel');
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  for(const id of ['scene','transport','mobile-nav'])$(id).inert=true;
  document.querySelector('header').inert=true;
  $('close-panel').focus();
 }
 const current=document.activeElement.closest('#setup,#analysis');
 for(const btn of all('[data-tab]')){
  const show=btn.dataset.tab===name;
  pressed(btn,show);$(btn.dataset.tab).hidden=!show;
  if(show&&current&&current.id!==name)btn.focus({preventScroll:true});
 }
 panel.querySelector('.scroll').scrollTop=0;
}
document.addEventListener('click',e=>{if(e.target===document.body)closePanel()});
$('close-panel').onclick=closePanel;
matchMedia('(max-width:960px)').addEventListener('change',()=>{closePanel();showInspector(true)});

function kv(dt,dd){
 const key=document.createElement('dt'),value=document.createElement('dd');
 key.textContent=dt;value.textContent=dd;return [key,value];
}
const vector=(v,k=1)=>v?Array.from(v,x=>dec(x*k,k===1?2:0)).join(' / '):'—';
const fmt=(x,k=1,d=1)=>x==null?'—':dec(x*k,d);
const tilt=f=>dec(f.tilt*180/Math.PI,1);
const footLabel={left:'Gauche',right:'Droit',double:'Deux pieds',flight:'En vol'};
function showMovement(m){
 const val=(x,k=1,unit='',digits=1)=>x==null?'—':dec(x*k,digits)+unit;
 const ms=x=>val(x,1000,' ms',0);
 const pct=x=>val(x,100,' %');
 const rows=(id,pairs)=>$(id).replaceChildren(...pairs.flatMap(pair=>kv(...pair)));
 const e=m?.turns.at(-1),r=m?.reference;
 $('movement-details').hidden=!m;
 $('movement-change').hidden=!e;
 put('movement-status',m?(m.complete?'Bilan':'En cours')+' · '+m.ticks+' intervalles à 800 Hz':
  'Lancez un effort en Équilibre 360° pour mesurer le mouvement à 800 Hz.');
 const reasons={'no-reference':'Aucune trajectoire fournie.','in-progress':'Calcul à la fin de l’effort.',
  'no-motion':'Aucun mouvement enregistré.','incompatible-skeleton':'Squelette incompatible.',
  'no-common-joints':'Axe commun absent.','no-matching-cycle':'Aucun cycle complet compatible.'};
 put('motion-status',(r?.humanAvailable?'Référence humaine · ':m?.human?.source?'Fichier personnel · ':'Référence humaine indisponible pour la comparaison personnelle. ')+
  (r?.available?(r.humanAvailable?'':'Référence simulée · ')+r.metadata.id+' · '+r.pairs.length+' cycle(s)':reasons[r?.reason]??''));
 rows('motion-errors',r?.available?[
  ['Erreur angulaire RMS',val(r.rmseRad,180/Math.PI,'°')],['Écart de durée',ms(r.meanAbsDurationDeltaS)],
  ['Écart du contact opposé',ms(r.meanAbsOppositeTimeDeltaS)],['Écart de corrélation',val(r.meanAbsCoordinationDelta,1,'',2)]
 ]:[]);
 if(!m){rows('movement-values',[]);return}
 const {quality:q,physical:p,behaviour:b}=m,f=b.force;
 rows('movement-values',[
  ['Rattrapage adaptatif',m.adaptiveRecovery?'Activé':'Désactivé'],
  ['Durée moyenne du pas',ms(q.meanStepS)],['Double appui moyen',ms(q.meanDoubleSupportS)],
  ['Asymétrie des foulées · temps',pct(q.strideTimeAsymmetry)],['Asymétrie · distance',pct(q.strideLengthAsymmetry)],
  ['Glissement max. sur 0,5 s',val(p.peakSlipMm,1,' mm')],['Temps en saturation',pct(p.saturationFraction)],
  ['Poussée conforme',f.continuous==null?'—':f.continuous?'Oui':f.mismatchTicks+(f.mismatchTicks===1?' écart':' écarts')],
  ['Chutes',b.falls],['Retour au calme',ms(b.quietAfterS)]
 ]);
 if($('movement-details').open)rows('movement-physical',[
  ['Marge articulaire min.',val(p.minMarginRad,180/Math.PI,'°')],['Axe limitant',p.limitingJoint??'—'],
  ['Glissement droit cumulé',val(p.loadedSlipMm.right,1,' mm')],['Glissement gauche cumulé',val(p.loadedSlipMm.left,1,' mm')],
  ['Écart de force max.',f.requestedTicks?val(f.maxErrorN,1,' N',2):'—'],
  ['Sol hors pieds',ms(p.nonFootTicks/800)],['Contacts entre segments',ms(p.selfContactTicks/800)],
  ['Rotation du tronc',val(q.torsoYawRangeRad,180/Math.PI,'°')],
  ['Corrélation bras et jambes',val(q.armLegCorrelation,1,'',2)],
  ['À-coup RMS',val(q.rmsJerkRadS3,1,' rad/s³',0)]
 ]);
 if(e&&$('movement-change').open)rows('movement-turn',[
  ['Changement de cap',val(e.angleDeg,1,'°',0)],['Appui',footLabel[e.support]],['Pied du pas',footLabel[e.swingFoot]??'—'],
  ['En vol mesuré',e.inFlight.map(side=>footLabel[side]).join(' / ')||'Aucun'],
  ['Avancement du pas',pct(e.swingProgress)],['Contact prévu',ms(e.estimatedLandingS)],['Contact observé',ms(e.measuredLandingS)],
  ['Écart à la prévision',ms(e.landingErrorS)],
  ['Erreur de capture XY · mm',vector(e.captureErrorM,1000)],['Vitesse XYZ · m/s',vector(e.velocityMS)],
  ['Demande XYZ · N',vector(e.requestedN)],['Poussée XYZ · N',vector(e.deliveredN)],
  ...e.placements.map((step,i)=>['Pose '+(i+1)+' · XY en mm',step?footLabel[step.foot]+' '+vector(step.positionM.slice(0,2),1000):'—']),
  ['Appui stable retrouvé',ms(e.stableSupportS)]
 ]);
}
let plot=null,over=null,windowed=false,lastRefresh=0,lastEvents;
export function events(onSeek,redraw){
 const el=$('plot');
 const time=e=>plot?.timeAt(e.clientX-el.getBoundingClientRect().left);
 el.onpointermove=e=>{over=time(e);if(el.hasPointerCapture(e.pointerId))onSeek(over);redraw()};
 el.onpointerleave=()=>{over=null;redraw()};
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);onSeek(time(e));redraw()};
 el.onpointerup=()=>{over=null;redraw()};
 $('window').onclick=()=>{windowed=!windowed;pressed($('window'),windowed);redraw()};
 $('field').onchange=redraw;
 $('events').onclick=e=>{if(e.target.closest('button'))onSeek(+e.target.closest('button').value)};
 for(const btn of all('[data-tab],[data-mobile]'))btn.onclick=()=>{tab(btn.dataset.tab||btn.dataset.mobile,btn);redraw()};
 for(const el of all('details'))el.addEventListener('toggle',redraw);
}
export function analyze(frame,rec,reference,previous,joints,force=false,coordination){
 const now=performance.now();
 if($('analysis').hidden||(!force&&now-lastRefresh<90)||!$('analysis').getClientRects().length)return;
 lastRefresh=now;
 showMovement(frame.movement);
 coordination?.(frame.movement);
 const {frames,markers}=rec,t=frame.t,field=$('field').value,end=frames.at(-1).t;
 if(windowed&&t<end-6){windowed=false;pressed($('window'),false)}
 plot=drawPlot($('plot'),{frames,reference:reference?.frames??null,field,t,hover:over,
   range:windowed&&end>frames[0].t+6?[end-6,end]:undefined});
 const note=field==='margin'?'DCM à hauteur constante et prévision R29 à +100 ms sous traction. ':
  field==='pressure'?'Centre de pression du pied au-dessus de 30 N. La valeur augmente vers la pointe. ':
  field==='slip'?'Distance des contacts chargés sur les 0,5 s précédentes. ':'';
 put('plot-note',note+
 (frames.length<2?'Démarrez pour tracer les mesures.':'Sélectionnez un instant pour le revoir.')+
 (previous?'':' Pour comparer, réinitialisez après une première prise et démarrez la suivante.')+
 (rec.truncated?' Début sorti de la fenêtre.':''));
 $('reference').hidden=!reference;
 if(reference){
  const valid=t>=reference.frames[0].t&&t<=reference.frames.at(-1).t+1e-9;
  const r=reference.at(t);
  const ground=reference.frames[0].terrain?.label??'Sol plat';
  put('reference','Référence en rose · '+reference.title+' · '+ground+'\n'+(valid?'À '+dec(r.t,3)+' s · '+r.phase+'\nG '+dec(r.left)+' N / D '+dec(r.right)+' N · '+tilt(r)+'°':'Hors durée enregistrée'));
 }
 const span=$('compare').querySelector('span');
 span.textContent=reference?'Masquer la référence':previous?'Comparer à l’essai précédent':'Comparer deux essais';
 paintMap($('map'),frame);
 const f=frame;
 $('values').replaceChildren(...[
  ['Appui mesuré',f.support],['G / D · N',dec(f.left)+' / '+dec(f.right)],['Contacts totaux',f.contacts],
  ['Garde G / D · mm',fmt(f.leftClear,1000,2)+' / '+fmt(f.rightClear,1000,2)],
  ['CdM · mm',vector(f.com,1000)],['Vitesse · m/s',vector(f.velocity)],['Force XYZ · N',vector(f.forceVector)],
  ['Moment · kg·m²/s',vector(f.momentum)],['Tronc',tilt(f)+'°'],
  ['Force ext. · N',dec(f.force,1)],['Marge DCM · mm',fmt(f.margin,1000)],
  ['Phase commandée',f.phase],['Décision',f.decision||'—'],['Porteur visé',f.targetFoot===7?'Droit':f.targetFoot===10?'Gauche':'—'],
  ['Prévision à 100 ms',f.forecast==null?'—':fmt(f.forecast,1000)+' mm'],['Réserve estimée',f.reserve==null?'—':dec(f.reserve,1)+' N·m'],
  ['Moteurs en butée de commande',f.saturated+' / 21']
 ].flatMap(pair=>kv(...pair)));
 if($('torques').parentElement.open){
  $('torques').replaceChildren();
  const cell=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;$('torques').append(e)};
  cell('span','Axe moteur');cell('b','Demandé');cell('b','Appliqué');
  joints.forEach(({name},i)=>{cell('span',name);cell('b',dec(f.requested[i],1));cell('b',dec(f.torques[i],1))});
 }
 const key=[markers.length,markers.at(-1)?.t,markers.at(-1)?.label].join();
 if(lastEvents!==key){
  lastEvents=key;const nodes=markers.slice(-100).map(m=>{
   const b=document.createElement('button');b.value=m.t;b.textContent=m.label+' · '+dec(m.t,3)+' s';return b;
  });$('events').replaceChildren(...(nodes.length?nodes:['Aucun événement observé.']));
 }
}
let trackKey;
export function timeline(f,rec,planned,replay,clip){
 const el=$('scrub'),start=clip?.start??rec.frames[0].t,end=rec.frames.at(-1).t;
 const max=clip?.end??Math.max(end,planned||Math.max(10,Math.ceil(end/5)*5));
 const cursor=clip?replay:f.t;
 $('interval').hidden=!clip;
 const key=[clip?.start,clip?.end,Math.floor(start*10),Math.floor(max*10),rec.markers.length,rec.markers.at(-1)?.t,el.clientWidth].join();
 if(key!==trackKey){
  trackKey=key;
  const count=el.clientWidth>390?5:el.clientWidth>220?3:el.clientWidth>154?2:1;
  const labels=Array.from({length:count+1},(_,i)=>{
   const node=document.createElement('span'),x=start+(max-start)*i/count;
   node.textContent=dec(x,Math.abs(Math.round(x)-x)<.001?0:Math.abs(x*10-Math.round(x*10))<.001?1:2)+' s';return node;
  });
  $('ruler').replaceChildren(...labels);
  $('ticks').replaceChildren(...rec.markers.filter(m=>m.t>=start&&m.t<=max).map(m=>{
   const i=document.createElement('i');i.style.left=(m.t-start)/(max-start)*100+'%';return i;
  }));
 }
 el.disabled=end===start;el.min=start;el.max=max;
 if(document.activeElement!==el||!el.matches(':active'))el.value=cursor;
 el.style.setProperty('--fill',100*(cursor-start)/(max-start)+'%');
 el.setAttribute('aria-label',clip?.gesture?'Relire le geste du disque':clip?'Relire le passage au ralenti':'Relire la trajectoire');
 el.setAttribute('aria-valuetext',dec(f.t,3)+' secondes');
 $('live').disabled=replay===null;put('live',replay===null?'Direct':'Au direct');
 put('time',dec(f.t,3));
}
