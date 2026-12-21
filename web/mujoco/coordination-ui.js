import {CoordinationPlayer} from './coordination-player.js';
import {InteractionPair} from './manual-replay.js';
import {exampleTape,lateTurnTape,padFallback} from './command-replay.js';
import {comparisonFile,readComparison} from './coordination-file.js';
import {$,dec,put} from './inspector.js';

const degrees=x=>Number.isFinite(x)?dec(x*180/Math.PI,1)+'°':'—';
const pct=x=>Number.isFinite(x)?dec(100*x,0)+' %':'—';
const asymmetry=x=>Number.isFinite(x)?dec(100*x,2)+' %':'—';
const gaitName={walk:'Marche',run:'Course'};
const padMode={'direct-pad':'Disque sans aide','assisted-pad':'Disque assisté'};
const effort=tape=>tape.changes.find(r=>r.tick===tape.onset);
function padLabel(first){
 return first?.kind==='pad'?padMode[first.assist?'assisted-pad':'direct-pad']+' · ':'';
}
const rms=g=>g.sufficient?degrees(g.rmseRad):'Insuffisant';
const count=(n,label)=>n+' '+label+(n===1?'':'s');
const coverage=(label,g)=>!g.pairedCycles?label+' · aucune foulée appariée':
 label+' · '+count(g.pairedCycles,'foulée')+', '+count(g.subjects,'sujet')+' et '+count(g.humanCycles,'cycle')+' CMU';
const reasons={terrain:'Sol hors référence',recovery:'Rattrapage',getup:'Relevage',turn:'Virage',
 disturbance:'Perturbation',braking:'Freinage',station:'Station',speed:'Vitesse faible',
 direction:'Hors axe',contacts:'Mesure des appuis',solver:'Retour au témoin'};

function rows(id,values){
 const cells=values.flatMap(([label,value])=>{
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=label;dd.textContent=value;
  return [dt,dd];
 });
 $(id).replaceChildren(...cells);
}
const joints={abdomen_z:'Tronc · rotation',abdomen_x:'Tronc · latéral',abdomen_y:'Tronc · flexion',
 shoulder1:'Épaule 1',shoulder2:'Épaule 2',elbow:'Coude',hip_x:'Hanche X',hip_y:'Hanche Y',
 hip_z:'Hanche Z',ankle_x:'Cheville X',ankle_y:'Cheville Y',knee:'Genou'};
function axisName(name){
 const match=/^(left|right)_(.*)$/.exec(name);
 return match?joints[match[2]]+' '+(match[1]==='left'?'G':'D'):joints[name];
}

// Une seule foulée appariée, sans miroir ni décalage. Le tracé CMU
// pondère chaque sujet compatible une fois, comme le calcul de l'écart.
function plotCycle({x,y,humans},axis,onset){
 const svg=$('ab-plot'),width=Math.max(300,svg.clientWidth),height=190;
 const lines=[x.angles[axis],y.angles[axis],x.angles[axis].map((_,i)=>
  humans.reduce((sum,c)=>sum+c.angles[axis][i],0)/humans.length)];
 const data=lines.map(row=>row.map(v=>180*v/Math.PI));
 const all=data.flat();
 const bottom=5*Math.floor(Math.min(...all)/5),top=Math.max(bottom+10,5*Math.ceil(Math.max(...all)/5));
 const px=i=>44+(width-69)*i/100,py=v=>height-28-(height-43)*(v-bottom)/(top-bottom);
 const mark=(kind,props,text)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',kind);
  for(const [key,value] of Object.entries(props))el.setAttribute(key,value);
  if(text)el.textContent=text;
  svg.append(el);
 };
 svg.replaceChildren();
 svg.setAttribute('viewBox','0 0 '+width+' '+height);
 svg.setAttribute('aria-label',axisName(axis)+' en degrés, de la pose du pied à la suivante. A, B et moyenne CMU.');
 for(let i=0;i<=4;i++){
  const v=bottom+(top-bottom)*i/4;
  mark('line',{x1:px(0),x2:px(100),y1:py(v),y2:py(v),stroke:'var(--line)'});
  mark('text',{x:px(0)-7,y:py(v)+4,'text-anchor':'end',fill:'currentColor'},degrees(v*Math.PI/180));
  mark('text',{x:px(i*25),y:height-7,'text-anchor':'middle',fill:'currentColor'},25*i+' %');
 }
 data.forEach((row,i)=>{
  const points=row.map((v,j)=>px(j)+','+py(v)).join(' ');
  mark('polyline',{points,fill:'none',stroke:['var(--ink)','var(--blue)','#087468'][i],
   'stroke-width':2,'stroke-dasharray':i===2?'6 4':'none','stroke-linejoin':'round'});
 });
 const describe=(label,c)=>label+' à '+dec(onset+c.start,2)+' s · '+dec(c.speedMS,2)+' m/s';
 put('ab-cycle-info',describe('A',x)+' et '+describe('B',y)+'. '+humans.length+
  (humans.length===1?' sujet CMU sur cette paire.':' sujets CMU sur cette paire.'));
}

export function showCoordination(m){
 const c=m?.coordination;
 $('guidance-values').hidden=!c;
 if(!c){$('human-errors').hidden=true;return}
 const guided=m.controller==='GuidedBalance';
 put('guidance-controller',guided?'GuidedBalance':'Balance');
 put('guidance-mode',padMode[c.fallback]?'Témoin · '+padMode[c.fallback]:c.fallback?'Profil inactif':reasons[c.reason]??(gaitName[c.gait]||'En attente'));
 $('guidance-share').hidden=c.leftShare==null;
 if(c.leftShare!=null){
  put('guidance-left','G '+pct(c.leftShare));
  put('guidance-right',pct(1-c.leftShare)+' D');
  $('guidance-share').querySelector('.load-track span').style.width=100*c.leftShare+'%';
 }
 const {human:h}=m;
 const metrics=[
  ['Phase de foulée',pct(c.phase)],
  ['Corrélation bras et jambes',dec(m.quality.armLegCorrelation,2)],
  ['Corrélation épaules et bassin',dec(c.shoulderPelvisCorrelation,2)],
  ['Vitesse sur la foulée',c.speedMS==null?'—':dec(c.speedMS,2)+' m/s'],
 ];
 if(guided)metrics.unshift(['Profil',m.profile??'Indisponible'],['Influence CMU',pct(c.weight)],
  ['Temps guidé',dec(c.activeTicks/800,2)+' s']);
 const errors=[],counts=[];
 if(h.source)for(const gait of ['walk','run']){
  const g=h[gait],label=gaitName[gait];
  metrics.push([label+' · erreur CMU',rms(g)]);
  counts.push(coverage(label,g));
  if(g.sufficient){
   metrics.push([label+' · écart de durée',dec(1000*g.durationErrorS)+' ms'],
    [label+' · écart bras et jambes',dec(g.armLegError,3)],
    [label+' · écart épaules et bassin',dec(g.shoulderPelvisError,3)]);
   for(const [axis,error] of Object.entries(g.jointRmseRad))
    errors.push([label+' · '+axisName(axis),degrees(error)]);
  }
 }
 rows('coordination-metrics',metrics);
 $('human-errors').hidden=!errors.length;
 if($('human-errors').open)rows('human-joints',errors);
 put('human-coverage',h.source?counts.join('. ')+'. Seuil par allure après 1,5 s · 3 sujets, 10 cycles CMU et 10 foulées à ±0,15 m/s.':
  'Références CMU indisponibles pour cet effort.');
}

function matrix(id,values,pair){
 $(id).replaceChildren(...values.map(([label,value,failed])=>{
  const tr=document.createElement('tr'),th=document.createElement('th');
  th.textContent=label;th.scope='row';tr.append(th);
  for(const {report} of pair){
   const td=document.createElement('td');
   td.textContent=value(report);
   if(failed?.(report))td.setAttribute('data-failed','');
   tr.append(td);
  }
  return tr;
 }));
}
function table(pair){
 const {profile,human:{walk,run,source},coordination:c}=pair[1].report;
 const label=c.fallback?'B · Témoin':'B · Guidé';
 for(const cell of document.querySelectorAll('[data-ab-controller]'))cell.textContent=label;
 const errors=[],metrics=[];
 for(const [gait,summary] of Object.entries({walk,run})){
  if(!summary.sufficient)continue;
  const label=gaitName[gait]+' · ';
  metrics.push([label+'écart de durée',r=>dec(1000*r.human[gait].durationErrorS)+' ms'],
   [label+'écart bras et jambes',r=>dec(r.human[gait].armLegError,3)],
   [label+'écart épaules et bassin',r=>dec(r.human[gait].shoulderPelvisError,3)]);
  for(const axis of Object.keys(summary.jointRmseRad))
   errors.push([gaitName[gait]+' · '+axisName(axis),r=>degrees(r.human[gait].jointRmseRad[axis])]);
 }
 $('ab-joints').hidden=!errors.length;
 $('ab-joints').open=false;
 matrix('ab-cycle-metrics',metrics,pair);
 matrix('ab-axis-errors',errors,pair);
 matrix('ab-results',[
  ['Marche · erreur CMU',r=>source?rms(r.human.walk):'Indisponible'],
  ['Course · erreur CMU',r=>source?rms(r.human.run):'Indisponible'],
  ['Bras et jambes · corrélation',r=>dec(r.quality.armLegCorrelation,2)],
  ['Épaules et bassin · corrélation',r=>dec(r.coordination.shoulderPelvisCorrelation,2)],
  ['Asymétrie de durée',r=>asymmetry(r.quality.strideTimeAsymmetry)],
  ['Asymétrie de longueur',r=>asymmetry(r.quality.strideLengthAsymmetry)],
  ['À-coup RMS · rad/s³',r=>dec(r.quality.rmsJerkRadS3)],
  ['Pic de glissement · mm',r=>dec(r.physical.peakSlipMm,2)],
  ['Dérive sous charge · mm',r=>r.stop?dec(1000*r.stop.driftM,2):'—',r=>r.stop?.checks.drift===false],
  ['Critères d’arrêt',r=>r.stop?r.stop.passed?'Atteints':'Échec':'Sans effort',r=>r.stop?.passed===false],
  ['Saturation des moteurs',r=>pct(r.physical.saturationFraction)],
  ['Hors limites · intervalles',r=>r.physical.limitTicks],
  ['Chutes',r=>r.behaviour.falls,r=>r.behaviour.falls>0],
  ['Coût observé · ms/intervalle',r=>dec(r.stepMs,3)]
 ],pair);
 const use=padMode[c.fallback]?padMode[c.fallback]+'. Pour préserver l’équilibre, B reprend la commande témoin dès la prise du disque.':
  c.fallback?'Profil incompatible ou absent. Le témoin commande les deux essais.':
  c.activeTicks?'Profil '+profile+' actif pendant '+dec(c.activeTicks/800,2)+' s.':'Aucune influence du profil dans cet effort.';
 const names={upright:'appuis',calm:'retour au calme',drift:'dérive sous charge supérieure à 50 mm',
  postDrift:'dérive après lâcher supérieure à 50 mm',excursion:'déplacement du centre de masse',lastLift:'dernier pas'};
 const issues=pair.flatMap(({report:r},i)=>r.stop&&!r.stop.passed?[
  (i?'B':'A')+' · arrêt refusé pour '+Object.keys(names).filter(k=>!r.stop.checks[k]).map(k=>names[k]).join(', ')+'. ']:[]);
 put('ab-note',issues.join('')+use+' '+(source?coverage('Marche',walk)+'. '+coverage('Course',run)+
  '. Seuil par allure après 1,5 s · 3 sujets, 10 cycles CMU et 10 foulées appariées à ±0,15 m/s.':
  'Références CMU indisponibles. Les indicateurs physiques restent mesurés.'));
}

export function setupComparison({pause,environment,recorded,adaptive,save}){
 const dialog=$('coordination-ab'),player=new CoordinationPlayer(),progress=$('ab-progress');
 let pair,tape,token=0,terrain,matches=[],file=null;
 const input=$('ab-input'),source=$('ab-file');
 const cycle=$('ab-cycle'),axis=$('ab-axis');
 function chart(){
  const row=matches[cycle.selectedIndex];
  if(row&&$('ab-joints').open)plotCycle(row,axis.value,tape.onset/800);
 }
 function curves(data){
  matches=data;
  if(!matches.length)return;
  cycle.replaceChildren(...matches.map(({x},i)=>new Option(
   gaitName[x.gait]+' · '+(x.foot==='left'?'Gauche':'Droite')+' · '+dec(tape.onset/800+x.start,2)+' s',i)));
  const gait=matches[0].x.gait;
  const names=Object.keys(pair[0].report.human[gait].jointRmseRad);
  axis.replaceChildren(...names.map(name=>new Option(axisName(name),name)));
  axis.value=matches[0].x.foot+'_knee';
 }
 cycle.onchange=axis.onchange=$('ab-joints').ontoggle=chart;
 $('ab-jump').onclick=()=>{
  const row=matches[cycle.selectedIndex];
  if(!row)return;
  player.seek(tape.onset/800+row.x.start);
  player.cursor.focus();
 };
 const hint=()=>{
  player.clear();pair=null;matches=[];$('ab-viewer').hidden=true;
  $('ab-file-row').hidden=input.value!=='file';
  $('ab-start').disabled=input.value==='file'&&!file;
  if(input.value==='file'&&file){
   const first=effort(file.tape);
   const detail=padLabel(first)+'Rattrapage adaptatif '+(first.adaptive?'actif':'inactif')+
    ' au début de l’effort. Les commandes sont relues et les deux bilans recalculés.';
   put('ab-status',(file.terrain?.label??'Sol plat')+' · '+dec(file.tape.end/800,2)+' s. '+detail);
   return;
  }
  put('ab-status',{
   file:'Choisissez un fichier local. Une paire A/B conserve ses réglages. Un fichier .geste.json utilise le sol plat et le disque sans aide.',
   recorded:'Le départ et les commandes enregistrées sont identiques. Chaque contrôleur répond aux contacts et à la traction dans son propre monde.',
   example:'Traction de la main gauche sur sol plat. Après la marche et la course, le mannequin ralentit puis freine au lâcher.',
   turn:'Disque sans aide, puis quart de tour à 7,62 s. Les deux essais utilisent le témoin dès le départ. Ce geste vérifie le retour à la commande initiale.'
  }[$('ab-input').value]);
 };
 $('compare-coordination').onclick=()=>{
  pause();
  input.options[0].disabled=!recorded();
  input.value=input.options[0].disabled?'example':'recorded';
  hint();dialog.showModal();
 };
 input.onchange=()=>{token++;if(!file)source.value='';hint()};
 source.onchange=async()=>{
  const selected=source.files[0],own=++token;
  file=null;
  hint();
  if(!selected)return;
  if(selected.size>16*1024*1024){put('ab-status','Le fichier dépasse la limite de 16 Mio.');return}
  put('ab-status','Lecture des commandes…');
  try{
   const text=await selected.text();
   if(own!==token||!dialog.open)return;
   file=readComparison(text,adaptive());
   hint();
  }catch(error){
   if(own===token)put('ab-status',error.message);
  }
 };
 function busy(value){
  input.disabled=source.disabled=value;
  $('ab-start').disabled=value||input.value==='file'&&!file;
  $('ab-controls').hidden=value;
  progress.hidden=!value;
 }
 dialog.addEventListener('close',()=>{
  token++;player.clear();source.value='';pair=tape=file=null;matches=[];busy(false);
 });
 $('ab-start').onclick=async()=>{
  hint();busy(true);
  const own=++token,choice=input.value;
  tape=choice==='turn'?lateTurnTape():choice==='file'?file.tape:choice==='example'?exampleTape(adaptive()):recorded();
  progress.value=0;progress.max=tape.end;
  put('ab-status','Préparation des deux mondes MuJoCo…');
  let session;
  try{
   // Afficher le début de la progression avant la compilation des modèles.
   await new Promise(resolve=>requestAnimationFrame(resolve));
   if(own!==token||!dialog.open)return;
   const lab=await environment(choice==='recorded'?undefined:choice==='file'?file.terrain:null);
   if(own!==token||!dialog.open)return;
   terrain=lab.terrain;
   session=new InteractionPair(lab,tape);
   const first=effort(tape);
   const reserved=first?.kind==='pad'&&padFallback(first.assist);
   put('ab-label-b',session.worlds[1].controller.fallback?'B · Profil indisponible':
    reserved?'B · Témoin du disque':'B · Profil CMU');
   $('ab-after').setAttribute('aria-label','Relecture · '+$('ab-label-b').textContent);
   // Limiter les dessins intermédiaires même lorsque le rendu logiciel
   // d'une paire prend plus de temps que le lot de calcul suivant.
   const stride=Math.ceil((tape.end-tape.onset)/20);
   let last=-Infinity,nextDraw=tape.onset+1;
   while(session.tick<tape.end){
    const start=performance.now();
    while(session.advance()&&performance.now()-start<24){}
    if(start-last>250){
     progress.value=session.tick;
     put('ab-status','Simulation à 800 Hz · '+pct(session.tick/tape.end)+' · Fermez pour interrompre.');
     if(session.tick>=nextDraw){
      $('ab-viewer').hidden=false;
      player.show(session.worlds.map(w=>w.rec.frames.at(-1)));
      nextDraw=session.tick+stride;
     }
     last=performance.now();
    }
    // Rendre la main au clavier et au pointeur sans lier l'intégration
    // des deux mondes à la cadence de rafraîchissement du moniteur.
    if(document.hidden)await new Promise(resolve=>requestAnimationFrame(resolve));
    else await new Promise(resolve=>setTimeout(resolve,0));
    if(own!==token||!dialog.open)return;
   }
   pair=session.results();table(pair);curves(session.matches);
   const from=tape.onset/800,to=tape.end/800;
   $('ab-viewer').hidden=false;
   put('ab-status','Même départ · '+(terrain?.label??'Sol plat')+' · '+padLabel(first)+'Lâcher à '+dec(to-4,2)+' s. Les deux vues partagent la même horloge.');
   $('ab-controls').hidden=false;
   const at=choice==='turn'?tape.changes[2].tick/800:from+Math.min(2.4,(to-4-from)*.5);
   player.load(from,to,at,t=>pair.map(p=>p.rec.at(t)));
   player.play.focus({preventScroll:true});
  }catch(error){
   if(own===token){hint();put('ab-status','Comparaison indisponible. '+error.message)}
  }finally{session?.dispose();if(own===token)busy(false)}
 };
 window.addEventListener('resize',chart);
 $('ab-export').onclick=()=>{
  const text=comparisonFile(tape,terrain,pair);
  save(new Blob([text],{type:'application/json'}),'coordination-ab.json');
 };
}
