'use strict';
const byId=id=>document.getElementById(id);
const study=JSON.parse(byId('data').textContent);
const root=byId('results');
const f=(n,d=2)=>{
  if(!Number.isFinite(n))return '—';
  const text=n.toFixed(d);
  return (Number(text)===0?Number(0).toFixed(d):text).replace('.',',');
};
const pct=(x,d=1)=>f(100*x,d)+' %';
const label=id=>study.bodies.find(b=>b.id===id).label;
const deviceRuns=[];
let csvRows=[],fileName;

function add(parent,name,text,style){
  const el=document.createElement(name);
  if(text!=null)el.textContent=text;
  if(style)el.className=style;
  parent.append(el);
  return el;
}
function heading(eyebrow,title,description){
  add(root,'p',eyebrow,'over');
  add(root,'h2',title);
  add(root,'p',description);
}
function metrics(rows){
  const dl=add(root,'dl',null,'metrics');
  for(const [name,value] of rows){
    const block=add(dl,'div');
    add(block,'dt',name);
    add(block,'dd',value);
  }
}
function section(title,parent=root){
  const el=add(parent,'section');
  add(el,'h3',title);
  return el;
}
const note=(s,text)=>add(s,'p',text,'note');
function menu(parent,id,name,items){
  const label=add(parent,'label',name);
  const el=add(label,'select');
  el.id=id;
  for(const [key,value] of items)el.add(new Option(value,key));
  return el;
}
// Garder le mode de lecture de chaque tableau pendant les changements de filtre.
const fiches=new Set();
function table(container,caption,headings,rows){
  const mode=add(container,'div',null,'mode');
  add(mode,'span',headings.length+' colonnes');
  const toggle=add(mode,'button');
  const div=add(container,'div',null,'scroller');
  div.tabIndex=0;
  div.setAttribute('role','region');
  div.setAttribute('aria-label',caption);
  function display(){
    const compact=fiches.has(caption);
    div.classList.toggle('cards',compact);
    toggle.textContent=compact?'Comparer en tableau':'Lire en fiches';
    toggle.setAttribute('aria-label',toggle.textContent+' · '+caption);
  }
  toggle.onclick=()=>{
    if(fiches.has(caption))fiches.delete(caption);
    else fiches.add(caption);
    div.scrollTo(0,0);
    display();
  };
  display();
  const table=add(div,'table');
  table.setAttribute('aria-label',caption);
  const top=table.createTHead().insertRow();
  for(const title of headings)add(top,'th',title).scope='col';
  const body=table.createTBody();
  for(const cells of rows){
    const row=body.insertRow();
    cells.forEach((value,i)=>{
      const cell=add(row,i?'td':'th');
      if(!i)cell.scope='row';
      else cell.dataset.label=headings[i];
      if(typeof value==='function')value(cell);
      else cell.textContent=value;
    });
  }
  return body;
}
const tag=(pass,yes='Oui',no='Non')=>cell=>add(cell,'span',pass?yes:no,pass?'tag':'tag warn');
function output(name,rows){
  fileName=name;
  csvRows=rows;
  byId('save').disabled=!rows.length;
}
byId('save').onclick=()=>{
  if(!csvRows.length)return;
  const encode=value=>{
    if(value==null)return '';
    if(typeof value==='number')return String(value);
    const text=String(value);
    const safe=/^[\s]*[=+@-]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const names=Object.keys(csvRows[0]);
  const content=[names.join(','),...csvRows.map(row=>names.map(k=>encode(row[k])).join(','))].join('\r\n')+'\r\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}));
  a.download='Laboratoire-Humain-P2-'+fileName+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};

const criteria={uninterrupted:'Chute ou appui hors pieds',advancing:'Nombre de pas progressifs',
  alternating:'Alternance',gap:'Interruption',progress:'Progression',left:'Avance gauche',
  right:'Avance droite',upright:'Chute ou appui hors pieds',calm:'Calme final',drift:'Dérive sous charge',
  postDrift:'Dérive après lâcher',excursion:'Excursion',lastLift:'Dernier lever'};
const details=r=>[...new Set(r.failed.map(k=>criteria[k]))].join(' · ')||'—';
const walkId=r=>[r.settings.degrees,r.settings.yaw,r.settings.newtons,Math.round(r.settings.seconds*800)].join('/');

function morphology(){
  const {summary,comparisons}=study;
  const n=key=>summary.reduce((s,r)=>s+r[key],0);
  heading('01 · Sept corps simulés','Que change la morphologie ?',
    'Chaque corps reçoit les mêmes douze poussées. La taille, la masse ou les proportions varient. Les pieds, les limites des articulations et les moteurs restent identiques.');
  metrics([['Marche et arrêt',n('successes')+' / '+n('total')],['Chutes',n('falls')],['Autres échecs',n('total')-n('successes')-n('falls')]]);
  const s=section('Réponses aux douze poussées');
  const body=table(s,'Morphologies',['Corps','Marche et arrêt','Chutes','Taille (cm)','Masse (kg)','Marche','Arrêt','Pic moyen (mm)'],
    summary.map(({id,walking,stops,successes,total,falls,meanSlip},i)=>{
      const b=study.bodies[i];
      const bars=cell=>{
        const rail=add(cell,'button',null,'rail');
        rail.setAttribute('aria-label',b.label+' · '+successes+' sur '+total+' réussites. Examiner les douze poussées');
        rail.onclick=()=>{
          choice.value=id;
          only.checked=false;
          update();
          choice.focus();
          detail.scrollIntoView({block:'start'});
        };
        for(const r of comparisons[id]){
          const pass=r.walk&&r.stop;
          const bar=add(rail,'i',null,pass?'':'miss');
          bar.title=f(r.settings.degrees,4)+'° · '+(pass?'Réussi':details(r));
        }
        add(rail,'b',successes+' / '+total);
      };
      return [b.label,bars,falls,f(b.heightM*100,1),f(b.massKG),walking,stops,f(meanSlip)];
    }));
  note(s,'Choisissez une série de barres pour examiner ses douze poussées. Une barre courte indique un échec. La hauteur de tête exigée à l’arrêt reste fixée à 1,40 m, y compris pour le petit modèle. Les pics sur 0,5 s incluent les échecs.');
  const detail=section('Examiner les poussées');
  const tools=add(detail,'div',null,'tools');
  const choice=menu(tools,'body','Corps',[['','Tous'],...summary.map(s=>[s.id,label(s.id)])]);
  const filter=add(tools,'label');
  const only=add(filter,'input');only.type='checkbox';only.id='failures';filter.append('Échecs seuls');
  const count=note(detail,'');count.setAttribute('role','status');
  const results=add(detail,'div');
  function update(){
    const rows=summary.flatMap(({id})=>comparisons[id].map(r=>({id,...r})))
      .filter(r=>(!choice.value||choice.value===r.id)&&(!only.checked||r.failed.length));
    Array.from(body.rows).forEach((row,i)=>row.dataset.focus=summary[i].id===choice.value);
    results.replaceChildren();
    count.textContent=rows.length?
      rows.length+(rows.length===1?' essai affiché':' essais affichés')+' · L’identifiant indique l’angle relatif, l’orientation de départ, la force en N et la durée en intervalles à 800 Hz.':
      'Toutes les poussées de ce corps sont réussies. Décochez « Échecs seuls » pour les voir.';
    if(rows.length)table(results,'Marches',['Corps','Angle relatif','Identifiant','Pas','Avance (m)','Pic (mm)','Marche','Arrêt','Écarts'],
      rows.map(r=>[label(r.id),f(r.settings.degrees,4)+'°',walkId(r),r.steps,f(r.progressM),f(r.peakMM),tag(r.walk),tag(r.stop),details(r)]));
    output('corps',rows.map(r=>({body:r.id,...r.settings,walk:r.walk,stop:r.stop,fall:r.fall,steps:r.steps,
      progressM:r.progressM,peakMM:r.peakMM,driftM:r.driftM,quietS:r.quietS,failed:r.failed.join(' '),trace:r.trace})));
  }
  choice.onchange=only.onchange=update;
  update();
}

function v4(){
  const {base:a,validation:b,pairs,reduction,gain,worseSlip}=study;
  const n=pairs.base.length;
  heading('02 · V4 · Apprentissage hors ligne','Une correction bornée des bras',
    'Après 12 marches de référence réussies, cinq gains ont été comparés sur 12 nouvelles marches. Le gain retenu a ensuite été figé pour 24 autres poussées, chacune rejouée avec et sans correction.');
  metrics([['Gain retenu',f(gain)],['Baisse du coût',pct(reduction,2)],['Marche et arrêt',b.successes+' / '+n]]);
  const panels=add(root,'div',null,'panel');
  const s=section('Validation à force égale',panels);
  table(s,'Validation',['Indicateur','Témoin','V4'],[
    ['Coût des bras',f(a.effort,5),f(b.effort,5)],['Saturation',pct(a.saturation,2),pct(b.saturation,2)],
    ['Pic moyen (mm)',f(a.meanSlip,3),f(b.meanSlip,3)],['Pire pic (mm)',f(a.worstSlip,3),f(b.worstSlip,3)]]);
  note(s,'Le coût est la somme des carrés des six commandes normalisées des bras, moyennée pendant la poussée. Il ne mesure pas l’énergie musculaire.');
  const d=section('Choix sur le développement',panels);
  table(d,'Apprentissage',['Gain','Coût','Réussites','Sélection'],study.development.map(r=>
    [f(r.gain),f(r.effort,5),r.successes,r.gain===gain?tag(true,'Retenu'):r.gain===0?'Témoin':r.passed?'Admissible':'Écarté']));
  note(d,'Correction limitée à 0,05 rad et croissance limitée à 0,5 rad/s. Le solveur garde les contraintes de contact et de couple.');
  const t=section('Les 24 paires de validation');
  note(t,worseSlip+' pics de glissement sur '+n+' augmentent. Une valeur négative indique une baisse par rapport au témoin. Les seuils portent sur la moyenne et le pire pic.');
  const tools=add(t,'div',null,'tools');
  const select=menu(tools,'delta','Glissement',[['all','Toutes les paires'],['worse','Pic en hausse'],['better','Pic en baisse ou égal']]);
  const group=add(t,'div');
  select.onchange=()=>{
    group.replaceChildren();
    const rows=pairs.base.map((r,i)=>{
      const v=pairs.candidate[i];
      return {...r.settings,effortBase:r.armEffort,effortV4:v.armEffort,deltaEffort:v.armEffort/r.armEffort-1,
        peakBaseMM:r.peakMM,peakV4MM:v.peakMM,deltaMM:v.peakMM-r.peakMM,activeS:v.activeTicks/800,
        walk:v.walk,stop:v.stop,maxRad:v.maxArmRad,maxSlewRadS:v.maxSlewRadS,forceHash:r.forceHash};
    }).filter(r=>select.value==='all'||(select.value==='worse')===(r.deltaMM>0));
    table(group,'Comparaisons V4',['Angle relatif','Force','Témoin','V4','Δ coût','Pic témoin','Pic V4','Δ pic','Actif (s)'],
      rows.map(r=>[f(r.degrees,4)+'°',r.newtons+' N',f(r.effortBase,4),f(r.effortV4,4),
        pct(r.deltaEffort,2),f(r.peakBaseMM)+' mm',f(r.peakV4MM)+' mm',
        tag(r.deltaMM<=0,f(r.deltaMM,3)+' mm','+'+f(r.deltaMM,3)+' mm'),f(r.activeS,3)]));
    output('v4',rows);
  };
  select.onchange();
}

function v5(){
  heading('03 · V5 · Tractions de la main','Six réponses à la même traction',
    'Sur le corps de référence, chaque main reçoit quatre tractions de validation. Un ressort applique la force mesurée. Pour comparer les morphologies à 8 ou 12 N, choisissez la série Atelier.');
  const valid=study.hands.validation,other=Object.values(study.transfer).flat();
  metrics([['Validation sur la référence',valid.filter(r=>r.passed).length+' / '+valid.length],
    ['Objectif sur les variantes',other.filter(r=>r.passed).length+' / '+other.length],
    ['Arrêt sur les variantes',other.filter(r=>r.stop).length+' / '+other.length]]);
  const s=section('Comparer les réponses');
  const tools=add(s,'div',null,'tools');
  const split=menu(tools,'split','Série',[['validation','Validation'],['development','Atelier · sept corps']]);
  const hand=menu(tools,'hand','Main',[[13,'Droite'],[16,'Gauche']]);
  const load=menu(tools,'pull','Traction',[]);
  const model=menu(tools,'variant','Détail du corps',study.bodies.map(b=>[b.id,b.label]));
  const group=add(s,'div');
  const show=()=>{
    group.replaceChildren();
    const variants=split.value==='development';
    const series={reference:study.hands[split.value],...(variants?study.transfer:{})};
    const selection=Object.entries(series).map(([id,trials])=>[id,trials.filter(r=>
      r.settings.body===+hand.value&&r.settings.newtons===+load.value)]);
    const rows=selection.find(([id])=>id===model.value)[1];
    const duration=rows[0].settings.ticks/800;
    note(group,'2 s sans effort, puis '+f(duration,2)+' s de traction dont 0,4 s de montée en force et 4 s d’observation après le lâcher.');
    if(variants){
      note(group,'Comparaison exploratoire. Les 24 tractions de développement sur la référence sont réutilisées face aux 144 tractions supplémentaires. Un objectif manqué est signalé même si le mannequin reste debout.');
      const result=(r,value)=>tag(r.passed,value,value+' · manqué');
      table(group,'Même main et même force sur les sept corps',
        ['Corps','Résister · excursion','Suivre · pas et avance','Atteindre · gain','S’accroupir · descente','Reprendre appui · arrêt','Auto · pas'],
        selection.map(([id,trials])=>{
          const {resist,follow,reach,crouch,recover,auto}=Object.fromEntries(trials.map(r=>[r.settings.intent,r]));
          return [label(id),result(resist,f(resist.radiusM*100)+' cm'),
            result(follow,follow.steps+' pas · '+f(follow.progressM*100)+' cm'),
            result(reach,f(reach.reachM*100)+' cm'),result(crouch,f(crouch.dropM*100)+' cm'),
            tag(recover.stop),result(auto,auto.steps)];
        }));
      note(group,'Le CSV contient les 42 essais pour cette main et cette force. Choisissez un corps pour en consulter les six réponses ci-dessous.');
      add(group,'h3',label(model.value));
    }
    table(group,'Intentions V5',['Intention','Objectif','Arrêt','Pas','Excursion (cm)','Avance (cm)','Gain de portée (cm)','Descente (cm)'],
      rows.map(r=>[study.intentions[r.settings.intent],tag(r.passed,'Atteint','Manqué'),tag(r.stop),
        r.steps,f(r.radiusM*100,1),f(r.progressM*100,1),f(r.reachM*100,1),f(r.dropM*100,1)]));
    const actions=rows.find(r=>r.settings.intent==='auto').actions;
    add(group,'h3','Temps par réponse en choix automatique');
    note(group,Object.entries(actions).map(([id,ticks])=>study.intentions[id]+' '+f(ticks/800,3)+' s').join(' · '));
    output('v5',selection.flatMap(([id,trials])=>trials.map(r=>({
      series:id==='reference'?split.value:'transfer',morphology:id,...r.settings,
      stop:r.stop,passed:r.passed,steps:r.steps,fall:r.fall,other:r.other,radiusM:r.radiusM,
      progressM:r.progressM,reachM:r.reachM,dropM:r.dropM,maxErrorN:r.maxError,
      actions:JSON.stringify(r.actions),trace:r.trace}))));
  };
  split.onchange=()=>{
    model.disabled=split.value==='validation';
    if(model.disabled)model.value='reference';
    load.replaceChildren();
    for(const {settings:r} of study.hands[split.value].filter(r=>r.settings.body===13&&r.settings.intent==='auto'))
      load.add(new Option(r.newtons+' N · '+r.degrees+'°',r.newtons));
    show();
  };
  hand.onchange=load.onchange=model.onchange=show;
  split.onchange();
  const t=section('Lire les objectifs');
  note(t,'Résister exige zéro pas et une excursion horizontale du centre de masse de 5 cm au plus. Suivre exige une marche continue, dont au moins 20 cm d’avance du centre de masse. Atteindre demande au moins 10 cm de portée de plus par rapport à l’épaule. S’accroupir demande une descente du centre de masse d’au moins 4 cm.');
  note(t,'Les six réponses exigent un arrêt stable. Pour reprendre appui et le choix automatique, seul cet arrêt est jugé. Le choix automatique suit des règles de force, de durée et d’équilibre.');
}

function readRun(report,index){
  const {format,frames,inputs}=report;
  const valid=x=>Number.isFinite(x)&&x>=0;
  if(format!=='laboratoire-humain/performance-v1'||!Array.isArray(frames)||!frames.length||
     frames.length>4096||!Array.isArray(inputs)||inputs.length>2048||
     ![report.omittedFrames,report.omittedInputs].every(n=>Number.isSafeInteger(n)&&n>=0))
    throw Error('Format de relevé invalide.');
  const fields=['intervalMS','loopMS','physicsMS','renderMS','steps','simS'];
  for(const frame of frames){
    if(!fields.every(key=>valid(frame[key]))||!Number.isInteger(frame.steps)||
       ![0,1,2].includes(frame.tier)||!valid(frame.speed)||
       Math.abs(frame.loopMS-frame.physicsMS-frame.renderMS)>1e-5)
      throw Error('Mesure d’image invalide.');
  }
  for(const e of inputs)if(!valid(e.submissionMS)||!valid(e.dispatchMS)||e.dispatchMS>e.submissionMS||
    !Number.isSafeInteger(e.frame)||e.frame<=report.omittedFrames||
    e.frame>report.omittedFrames+frames.length)
    throw Error('Mesure de saisie invalide.');
  const total=key=>frames.reduce((n,r)=>n+r[key],0);
  const wallS=total('intervalMS')/1000,simS=total('simS'),steps=total('steps');
  if(!wallS||!Number.isFinite(wallS+simS)||!Number.isSafeInteger(steps))throw Error('Durée invalide.');
  const text=(x,initial)=>typeof x==='string'&&x.trim()?x.trim().slice(0,120):initial;
  const name=text(report.device,'Appareil '+index),view=report.viewport;
  const viewport=view&&[view.width,view.height,view.dpr].every(valid)?
    view.width+' × '+view.height+' · densité '+f(view.dpr,2):null;
  const {benchmark}=report;
  const walk=benchmark?.type==='walk',rise=benchmark?.type==='rise';
  const durationOK=walk?steps===8800&&Math.abs(simS-11)<1e-8:
    rise?steps===10200&&Math.abs(simS-14.25)<1e-8:false;
  const changed=frames.some(f=>f.speed!==1)||benchmark?.issues?.length||
    JSON.stringify(benchmark?.start)!==JSON.stringify(benchmark?.end);
  const stats=(key,values=frames)=>distribution(values.map(r=>r[key]));
  const issue=report.failed?'Erreur':report.interrupted?'Interrompu':
    !report.complete?'En cours':report.omittedFrames||report.omittedInputs?'Extrait':
    changed?'Modifié':benchmark&&!durationOK?'Durée à vérifier':
    report.getup?report.getup.observedHold?'Maintien':'Non confirmé':
    report.measurement?.stop&&(!walk||report.measurement.walk)?'Arrêt stable':'À vérifier';
  // Ne rapprocher que des parcours identifiés sur le même appareil, dans
  // les mêmes conditions. Ne jamais agréger les pauses ou les extraits.
  const conditions=durationOK&&!changed&&benchmark?.end&&viewport&&text(report.device,'')&&
    (issue==='Maintien'||issue==='Arrêt stable')?JSON.stringify([name,report.browser,
      report.version,report.controller,report.adaptiveRecovery,benchmark.type,benchmark.start,
      report.embedded,inputs.map(e=>[e.type,e.pointer])]):null;
  return {name,scenario:text(report.scenario,'Prise libre'),issue,wallS,simS,conditions,inputs,
    viewport,hz:steps/wallS,controller:text(report.controller,''),
    readyMS:valid(report.readyMS)?report.readyMS:null,
    prepareMS:valid(benchmark?.prepareMS)?benchmark.prepareMS:null,
    fps:frames.length/wallS,realTime:simS/wallS,offline:report.offline===true,embedded:report.embedded===true,
    renderer:text(report.renderer,'Inconnu'),frames,stats:{
      'Entre images':stats('intervalMS'),'Boucle entière':stats('loopMS'),
      'Simulation':stats('physicsMS'),'Rendu et interface':stats('renderMS'),
      'Entrée → écoute':stats('dispatchMS',inputs),'Entrée → image':stats('submissionMS',inputs)
    }};
}

// Une deuxième copie du même passage n'est pas une nouvelle observation.
// Comparer les échantillons, indépendamment du nom du fichier et de l'ordre des clés.
function markDuplicates(runs){
  const same=(a,b,fields)=>a.length===b.length&&a.every((sample,i)=>
    fields.every(key=>sample[key]===b[i][key]));
  for(const [i,run] of runs.entries()){
    if(!run.conditions)continue;
    const first=runs.findIndex((previous,j)=>j<i&&previous.conditions===run.conditions&&
      same(previous.frames,run.frames,['intervalMS','physicsMS','renderMS','betweenMS','steps','simS','tier','speed'])&&
      same(previous.inputs,run.inputs,['frame','type','pointer','dispatchMS','submissionMS']));
    if(first>=0){
      run.issue='Doublon du relevé '+(first+1);
      run.conditions=null;
    }
  }
}

function trace(container,{frames}){
  const series=frames.map(r=>r.intervalMS);
  const ceiling=Math.max(40,distribution(series).p99);
  const canvas=add(container,'canvas',null,'trend');
  canvas.setAttribute('aria-label','Durée entre deux images. Valeurs numériques dans le tableau suivant.');
  canvas.width=1800;canvas.height=260;
  const ctx=canvas.getContext('2d');
  const y=n=>259-258*Math.min(1,n/ceiling);
  ctx.fillStyle='#bad8d0';
  ctx.fillRect(0,y(1000/30),1800,3);
  ctx.fillStyle='#087364';
  const size=canvas.width/series.length;
  series.forEach((value,i)=>{
    ctx.fillStyle=value>ceiling?'#b54816':'#147567';
    const height=y(value);
    ctx.fillRect(i*size,height,Math.max(size,1),260-height);
  });
  note(container,'De la première à la dernière image. Ligne horizontale à 33,3 ms (30 images/s). Échelle plafonnée à '+f(ceiling,1)+' ms. Les dépassements en orange restent dans le calcul.');
}

function mobile(){
  heading('04 · Lecture locale','Comparer des relevés sur téléphone',
    'Dans Simulation → Adaptabilité → Mesure mobile, lancez la marche ou GetUp. Touchez six fois le fond sans glisser, puis enregistrez le JSON. Ouvrez ici un ou plusieurs relevés. Ils restent dans cette page.');
  const panel=section('Relevés de l’atelier');
  const tools=add(panel,'div',null,'tools');
  const file=add(tools,'label','Ouvrir des JSON','file');
  const input=add(file,'input');
  input.type='file';input.multiple=true;input.accept='.json,application/json';input.id='files';
  const clear=add(tools,'button','Effacer les relevés');clear.id='clear';
  const message=add(panel,'p');message.id='problem';message.setAttribute('role','alert');
  const comparison=add(panel,'div'),detail=add(root,'div');
  note(panel,'Comparez les mêmes parcours et les mêmes vitesses. Le temps réel vaut 1× si une seconde simulée dure une seconde. Entrée → image s’arrête à la soumission du rendu. Le délai d’affichage de la dalle reste inconnu.');
  const examples=section('Mesures en émulation tactile');
  note(examples,'Aucun téléphone physique testé. Trois marches par version dans Chromium sous Linux avec rendu logiciel, à 390 × 844 et densité 3. Chaque marche termine les 8 800 intégrations avec le même pic de glissement et un arrêt stable.');
  const median=(runs,key)=>{
    const values=runs.map(key).sort((a,b)=>a-b),mid=Math.floor(values.length/2);
    return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
  };
  const groups=['old','after'].map(key=>study.mobile.pairs.filter(r=>r.id.startsWith(key)));
  table(examples,'Médianes des trois passages',['Version','Images/s','Temps réel','Intervalle p95','Boucle p95','Entrée p95'],
    groups.map((runs,i)=>[i?'P2':'a646e68',f(median(runs,r=>r.fps)),f(median(runs,r=>r.realTime))+' ×',
      ...['interval','loop','latency'].map(key=>f(median(runs,r=>r[key].p95),1)+' ms')]));
  note(examples,'La simulation reste sous le temps réel. Les médianes ci-dessus utilisent une sonde extérieure. Les quatre exemples suivants proviennent du relevé intégré à l’atelier hors ligne, avec une marche et un GetUp par moteur.');
  const load=add(examples,'button','Voir les quatre relevés hors ligne');
  load.id='examples';
  const enableTools=()=>{
    clear.disabled=!deviceRuns.length;
    load.disabled=!!deviceRuns.length;
  };
  const draw=()=>{
    comparison.replaceChildren();detail.replaceChildren();
    enableTools();
    const rows=deviceRuns.flatMap((r,i)=>Object.entries(r.stats).map(([measure,s])=>({
      run:i+1,device:r.name,scenario:r.scenario,status:r.issue,renderer:r.renderer,embedded:r.embedded,offline:r.offline,
      viewport:r.viewport,controller:r.controller,physicsHz:r.hz,readyMS:r.readyMS,prepareMS:r.prepareMS,
      simS:r.simS,wallS:r.wallS,fps:r.fps,realTime:r.realTime,measure,n:s.n,p50MS:s.p50,p95MS:s.p95,p99MS:s.p99,maxMS:s.max
    })));
    output('mobile',rows);
    if(!deviceRuns.length)return;
    table(comparison,'Appareils',['Appareil','Scénario','Images/s','Temps réel','Boucle p95','Entrée p95','État'],
      deviceRuns.map((r,i)=>[(i+1)+' · '+r.name,r.scenario,f(r.fps,1),f(r.realTime)+' ×',f(r.stats['Boucle entière'].p95,1)+' ms',
        r.stats['Entrée → image'].n?f(r.stats['Entrée → image'].p95,1)+' ms':'—',r.issue]));
    const sets=new Map();
    for(const [i,r] of deviceRuns.entries()){
      if(!r.conditions)continue;
      if(!sets.has(r.conditions))sets.set(r.conditions,[]);
      sets.get(r.conditions).push({...r,index:i+1});
    }
    const repeated=[...sets.values()].filter(runs=>runs.length>=3);
    if(repeated.length){
      add(comparison,'h3','Médianes des passages comparables');
      table(comparison,'Médianes',['Relevés','Appareil','Scénario','Images/s','Temps réel','Boucle p95','Entrée p95'],
        repeated.map(runs=>[runs.map(r=>r.index).join(', '),runs[0].name,runs[0].scenario,
          f(median(runs,r=>r.fps),1),f(median(runs,r=>r.realTime))+' ×',
          f(median(runs,r=>r.stats['Boucle entière'].p95),1)+' ms',
          runs[0].stats['Entrée → image'].n?f(median(runs,r=>r.stats['Entrée → image'].p95),1)+' ms':'—']));
      note(comparison,'Au moins trois passages distincts, complets et réussis avec la même étiquette, la même configuration et la même suite de saisies. Le CSV conserve aussi les passages exclus.');
    }
    const s=section('Détail du relevé',detail);
    const choice=menu(add(s,'div',null,'tools'),'run','Relevé',
      deviceRuns.map((r,i)=>[i,(i+1)+' · '+r.name+' · '+r.scenario]));
    const focus=add(s,'div');
    choice.onchange=()=>{
      const r=deviceRuns[choice.value];
      focus.replaceChildren();
      note(focus,[r.renderer,r.embedded?'HTML autonome':'Site',r.offline?'Hors ligne':'En ligne',
        f(r.simS)+' s simulées en '+f(r.wallS)+' s'].join(' · '));
      note(focus,[r.viewport,r.controller,f(r.hz,1)+' Hz',
        r.readyMS!==null?'Ouverture '+f(r.readyMS,1)+' ms':'',
        r.prepareMS!==null?'Préparation '+f(r.prepareMS,1)+' ms':''].filter(Boolean).join(' · '));
      trace(focus,r);
      table(focus,'Temps en millisecondes',['Mesure (ms)','Nombre','p50','p95','p99','Maximum'],
        Object.entries(r.stats).map(([name,s])=>[name,s.n,...[s.p50,s.p95,s.p99,s.max].map(n=>f(n,1))]));
      note(focus,'Un p95 de 20 ms signifie que 95 % des durées observées sont inférieures ou égales à 20 ms. Les percentiles sont recalculés à partir des événements et des images du fichier.');
    };
    choice.value=String(deviceRuns.length-1);
    choice.onchange();
  };
  input.onchange=async()=>{
    message.textContent='';
    const files=[...input.files];
    input.disabled=clear.disabled=load.disabled=true;
    try{
      if(files.length+deviceRuns.length>20)throw Error('Ouvrez au plus vingt relevés à la fois.');
      const batch=[];
      for(const file of files){
        if(file.size>5*1024*1024)throw Error('Limite de 5 Mo par fichier.');
        batch.push(readRun(JSON.parse(await file.text()),1+batch.length+deviceRuns.length));
      }
      markDuplicates([...deviceRuns,...batch]);
      deviceRuns.push(...batch);
    }catch(error){message.textContent='Import refusé. '+(error instanceof SyntaxError||error instanceof TypeError?'Vérifiez le fichier JSON.':error.message)}
    finally{
      input.value='';input.disabled=false;
      if(panel.isConnected){
        if(message.textContent){
          // Conserver la sélection et la position de lecture après un refus.
          enableTools();
          input.focus({preventScroll:true});
        }else draw();
      }
    }
  };
  load.onclick=()=>{
    message.textContent='';
    deviceRuns.push(...study.mobile.samples.map((r,i)=>readRun(r,i+1)));
    draw();
    byId('run').focus();
  };
  clear.onclick=()=>{deviceRuns.length=0;message.textContent='';draw();input.focus()};
  draw();
}

function render(){
  const views={corps:morphology,v4,v5,mobile};
  const hash=location.hash.slice(1);
  const current=Object.hasOwn(views,hash)?hash:'corps';
  if(hash==='results'&&root.querySelector('h2')){root.focus();return}
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+current){
      a.setAttribute('aria-current','page');
      document.title=a.textContent+' · Adaptabilité P2 · Laboratoire Humain';
    }
    else a.removeAttribute('aria-current');
  }
  root.replaceChildren();
  byId('conditions').textContent=current==='mobile'?'Cadences mesurées pendant les essais':
    'Sol plat · Balance avec rattrapage V2 · Sans guidage CMU · 800 Hz';
  views[current]();
}
window.addEventListener('hashchange',render);
render();
