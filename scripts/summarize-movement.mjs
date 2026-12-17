// Sorties de consultation. Les journaux JSONL restent la source complète
// des mesures. Ne jamais mélanger ces tableaux à l'export CSV de l’atelier.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compareCampaigns,pairedMetrics,response} from './compare-movement.mjs';
import {gestureJobs,landingTiming,readReport} from './movement-report.mjs';
import {verifyPeriods} from './inspect-movement.mjs';
import {writeArtifact} from './write-movement-file.mjs';

function csv(records){
 const header=Object.keys(records[0]);
 const cell=value=>{
  const s=value==null?'':String(value);
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
 };
 return [header,...records.map(r=>header.map(k=>r[k]))].map(row=>row.map(cell).join(',')+'\n').join('');
}

export function groupSheet(before,after){
 const records=[];
 for(const [arm,trial] of [['initial',before],['adaptive',after]]){
  for(const [mode,results] of Object.entries(trial.report.results)){
   for(const [dimension,batch] of Object.entries({...results.by,combined:results.groups})){
    for(const g of batch)records.push({
     arm,mode,dimension,support:g.support,phase:g.phase,forceN:g.forceN,angleDeg:g.angleDeg,events:g.events,
     passes:g.passes,falls:g.falls,recovered:g.recovered,meanRecoveryS:g.meanRecoveryS,
     meanPeakSlipMm:g.meanPeakSlipMm,meanSaturationFraction:g.meanSaturationFraction,
    });
   }
  }
 }
 return csv(records);
}

// Un appui stable daté avant le lâcher peut n'être confirmé qu'après.
// Utiliser les 40 intervalles de confirmation, 8 pour une pose. Les
// instants de pose sont absolus, celui de l'appui est relatif au virage.
export function timing(t,releaseTick){
 const start=t.stableSupportS==null?null:t.tick+Math.round(t.stableSupportS*800);
 const stableTiming=start==null?'unobserved':start+40<=releaseTick?'during':
  start<releaseTick?'overlap':start===releaseTick?'atRelease':'afterRelease';
 const stepsDuring=t.placements.filter(step=>step&&Math.round(step.time*800)+8<=releaseTick).length;
 return {stableTiming,stepsDuring};
}

function placements(t,releaseTick){
 const values={landingS:t.measuredLandingS,stableSupportS:t.stableSupportS,...timing(t,releaseTick)};
 for(const [i,step] of t.placements.entries()){
  const key='step'+(i+1);
  values[key+'Foot']=step?.foot;
  values[key+'S']=step?(Math.round(step.time*800)-t.tick)/800:null;
  values[key+'X']=step?.positionM[0];
  values[key+'Y']=step?.positionM[1];
 }
 return values;
}

const prefix=(label,values)=>Object.fromEntries(Object.entries(values).map(([k,v])=>[label+'_'+k,v]));
function side(row,label){
 const {behaviour:b,quality:q,physical:p,turns:[t]}=row.movement;
 return prefix(label,{
  passed:row.ok,fall:row.measurement.fall,firstFallS:b.firstFallS==null?null:b.firstFallS-row.job.delay,
  appliedTicks:b.force.appliedTicks,maxForceErrorN:b.force.maxErrorN,
  peakSlipMm:p.peakSlipMm,loadedSlipMm:p.loadedSlipMm.left+p.loadedSlipMm.right,
  saturationFraction:p.saturationFraction,minMarginRad:p.minMarginRad,limitTicks:p.limitTicks,
  nonFootTicks:p.nonFootTicks,selfContactTicks:p.selfContactTicks,
  ...placements(t,b.force.requestedTicks),quietAfterReleaseS:b.quietAfterS,
  armLegCorrelation:q.armLegCorrelation,rmsJerkRadS3:q.rmsJerkRadS3,
  driftM:row.measurement.drift,postDriftM:row.measurement.postDrift,
 });
}

function pairs(before,after){
 const seen=new Set(gestureJobs('all').map(t=>JSON.stringify(t.job)));
 return before.rows.map((a,i)=>{
  const b=after.rows[i];
  assert.equal(a.id,b.id);
  const known=seen.has(JSON.stringify(a.job));
  const status=a.ok?b.ok?'retained':'lost':b.ok?'gained':'failed';
  return {a,b,known,status};
 });
}

// Donner le pied commandé une fois par incrément du compteur correctif.
// Plusieurs lignes de décision peuvent se rapporter au même pas. Un pas
// compté ici peut se terminer sans reprise de charge détectable.
export function correctiveSequence(row){
 const log=row.movement.decisions??[];
 return log.filter((d,i)=>d.active&&d.steps>(log[i-1]?.steps??0)).map(d=>({
  tick:d.tick,foot:d.swingFoot,loadN:d.loadsN[d.swingFoot]??null,
  residualMm:1000*Math.hypot(...d.residualM),
 }));
}

export function trialSheet(before,after){
 return csv(pairs(before,after).map(({a,b,known,status})=>{
  const {job,id}=a,[e]=a.movement.turns;
  const commands=correctiveSequence(b);
  return {id,known,forceN:job.force,delayMs:Math.round(job.delay*1000),angleDeg:job.to,
   requestedTicks:a.movement.behaviour.force.requestedTicks,support:e.support,swingFoot:e.swingFoot,
   phase:e.phase,swingProgress:e.swingProgress,estimatedLandingS:e.estimatedLandingS,
   leftN:e.loadsN.left,rightN:e.loadsN.right,vxMS:e.velocityMS[0],vyMS:e.velocityMS[1],
   captureErrorXM:e.captureErrorM[0],captureErrorYM:e.captureErrorM[1],
   response:response({a,b}),status,onStance:b.movement.decisions.some(d=>d.onStance),
   correctionFeet:commands.map(d=>d.foot??'?').join('/'),
   correctionMs:commands.map(d=>(d.tick-e.tick)*1.25).join('/'),
   ...side(a,'initial'),...side(b,'adaptive')};
 }));
}

// Même découpage temporel pour les deux versions. Les compteurs par
// axe se recouvrent. Une période sans coordination n'a pas de valeur.
export function periodSheet(before,after,periods){
 const axes=Object.keys(before.rows[0].movement.physical.joints);
 const fields=(label,window)=>{
  const {fromTick,toTick,motors,...metrics}=window;
  const perMotor=Object.fromEntries(axes.map(k=>[k,motors[k]??0]));
  return prefix(label,{...metrics,saturationFraction:window.saturationTicks/(toTick-fromTick),
   ...prefix('saturationTicks',perMotor)});
 };
 return csv(pairs(before,after).flatMap(({a,b,known,status},i)=>{
  const pair=periods.rows[i],[event]=a.movement.turns;
  assert.equal(pair.id,a.id);
  return pair.before.windows.map((w,j)=>{
   const v=pair.after.windows[j];
   assert.equal(w.fromTick,v.fromTick);assert.equal(w.toTick,v.toTick);
   return {id:a.id,known,status,changed:a.trajectorySHA256!==b.trajectorySHA256,
    forceN:a.job.force,angleDeg:a.job.to,delayMs:Math.round(a.job.delay*1000),
    support:event.support,phase:event.phase,period:j,
    fromMs:w.fromTick*1.25,toMs:w.toTick*1.25,ticks:w.toTick-w.fromTick,
    ...fields('initial',w),...fields('adaptive',v)};
  });
 }));
}

// Tous les changements de cap directs du disque historique, même ceux
// d'un geste à plusieurs virages. Les appuis au deuxième virage peuvent
// déjà différer entre les deux versions. Le verdict concerne le geste entier.
export function turnSheet(before,after){
 const event=(row,label,i)=>{
  const {turns,behaviour:b}=row.movement,t=turns[i];
  assert(b.force.continuous&&!row.assist);
  assert.equal(b.force.requestedTicks,Math.round(800*b.releaseS));
  return prefix(label,{
   passed:row.ok,fall:row.measurement.fall,support:t.support,swingFoot:t.swingFoot,phase:t.phase,
   swingProgress:t.swingProgress,estimatedLandingS:t.estimatedLandingS,
   leftN:t.loadsN.left,rightN:t.loadsN.right,vxMS:t.velocityMS[0],vyMS:t.velocityMS[1],
   captureErrorXM:t.captureErrorM[0],captureErrorYM:t.captureErrorM[1],
   deliveredXN:t.deliveredN[0],deliveredYN:t.deliveredN[1],...placements(t,b.force.requestedTicks),
  });
 };
 return csv(pairs(before,after).filter(({a})=>!a.assist).flatMap(({a,b,status})=>
  a.movement.turns.map((t,i)=>({
   id:a.id,event:i,tick:t.tick,status,angleDeg:t.angleDeg,
   requestedXN:t.requestedN[0],requestedYN:t.requestedN[1],forceN:Math.hypot(...t.requestedN),
   releaseAfterTurnS:(a.movement.behaviour.force.requestedTicks-t.tick)/800,
   ...event(a,'initial',i),...event(b,'adaptive',i),
  }))));
}

// Analyse descriptive après validation. Ces sous-groupes ont été repérés
// en lisant les écarts. Ils ne font partie ni de la commande ni des critères
// historiques, et ne constituent pas une nouvelle validation indépendante.
export function investigate(before,after){
 const held=pairs(before,after).filter(t=>!t.known);
 const changed=held.filter(t=>t.status==='retained'&&t.a.trajectorySHA256!==t.b.trajectorySHA256);
 const double45=({a})=>a.job.force===45&&a.job.to===90&&a.movement.turns[0].phase==='double';
 const summarize=batch=>({ids:batch.map(t=>t.a.id),metrics:pairedMetrics(batch)});
 const readings=rows=>{
  const counts={during:0,overlap:0,atRelease:0,afterRelease:0,unobserved:0};
  let bothStepsDuring=0;
  for(const {movement:m} of rows){
   const t=timing(m.turns[0],m.behaviour.force.requestedTicks);
   counts[t.stableTiming]++;
   if(t.stepsDuring===2)bothStepsDuring++;
  }
  return {trials:rows.length,stableTiming:counts,bothStepsDuring};
 };
 const byOutcome={};
 for(const group of ['all','gained','lost','retained','failed']){
  const batch=held.filter(t=>group==='all'||t.status===group);
  byOutcome[group]={before:readings(batch.map(t=>t.a)),after:readings(batch.map(t=>t.b))};
 }
 const repeatedFoot=[],guardTies=[];
 for(const {a,b,status} of held){
  const [e]=b.movement.turns;
  const commands=correctiveSequence(b);
  const item={id:b.id,status,phase:e.phase,estimatedLandingS:e.estimatedLandingS,
   measuredLandingS:e.measuredLandingS,beforeFall:a.measurement.fall,afterFall:b.measurement.fall};
  if(e.estimatedLandingS!=null&&Math.abs(e.estimatedLandingS-.065)<1e-12)guardTies.push(item);
  if(e.swingFoot&&commands.length===4&&commands.every(t=>t.foot===e.swingFoot)){
   const fall=b.movement.behaviour.firstFallS;
   repeatedFoot.push({...item,turnTick:e.tick,swingFoot:e.swingFoot,commands,
    onStance:b.movement.decisions.some(t=>t.onStance),fallAfterTurnS:fall==null?null:(Math.round(fall*800)-e.tick)/800});
  }
 }
 return {analysis:'post-validation',revision:after.report.revision,inputsSHA256:after.report.inputsSHA256,
  beforeSHA256:before.report.records.sha256,afterSHA256:after.report.records.sha256,
  byOutcome,landingBefore:landingTiming(held.map(t=>t.a)),landingAfter:landingTiming(held.map(t=>t.b)),
  guardTies,repeatedFoot,changedBothPassed:{
   doubleSupport45NPlus90:summarize(changed.filter(double45)),
   remaining:summarize(changed.filter(t=>!double45(t))),
  }};
}

export function matrix(before,after){
 const rows=pairs(before,after);
 const legend=[
  ['retained','#d4e5ea','Réussites conservées'],['gained','#007365','Gains'],
  ['lost','#bd431b','Pertes'],['failed','#415c72','Deux échecs'],
 ];
 const colors=Object.fromEntries(legend.map(([key,color])=>[key,color]));
 const shapes=[
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 448" width="1140" height="448" role="img" aria-labelledby="title desc">',
  '<title id="title">Résultat des 582 virages selon le délai</title>',
  '<desc id="desc">Six séries de 97 quarts de tour. Les huit points noirs signalent les répétitions. La colonne de droite donne les réussites initiales puis adaptatives.</desc>',
  '<rect x=".5" y=".5" width="1139" height="447" rx="18" fill="white" stroke="#cedee8"/>',
  '<g font-family="DejaVu Sans,Arial,sans-serif" font-size="14" fill="#17304a">',
 ];
 const text=(x,y,t,extra='')=>shapes.push('<text x="'+x+'" y="'+y+'" '+extra+'>'+t+'</text>');
 const rect=(x,y,w,h,fill,inner='')=>shapes.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'">'+inner+'</rect>');
 const bold='font-weight="bold"',mid='text-anchor="middle"',end='text-anchor="end"';
 text(25,39,'Virages sous effort continu',bold+' font-size="25"');
 text(25,67,'Résultat du geste complet à force égale, par délai avant le quart de tour. Une case représente 25 ms.');
 text(25,103,'Force',bold);text(79,103,'Cap',bold);
 text(1115,103,'Réussites',bold+' '+end);
 const left=132,step=9;
 for(let i=0;i<97;i+=8){
  const x=left+step*i+4;
  text(x,103,100+25*i,mid+' font-size="12"');
  rect(x,110,1,222,'#d8e3eb');
 }
 let line=0;
 for(const force of [35,40,45])for(const to of [90,-90]){
  const y=119+line*35+Math.floor(line/2)*8;
  const group=rows.filter(({a})=>a.job.to===to&&a.job.force===force);
  assert.equal(group.length,97);
  text(25,y+19,force+' N',bold);
  text(79,y+19,(to>0?'+':'−')+'90°');
  text(1115,y+19,group.filter(r=>r.a.ok).length+' → '+group.filter(r=>r.b.ok).length,end+' '+bold);
  for(const [i,{a,known,status}] of group.entries()){
   const x=left+i*step,ms=100+25*i;
   assert.equal(Math.round(a.job.delay*1000),ms);
   const label=legend.find(t=>t[0]===status)[2];
   rect(x,y,8,28,colors[status],'<title>'+a.id+' · '+ms+' ms · '+label+'</title>');
   if(known)shapes.push('<circle cx="'+(x+4)+'" cy="'+(y+21)+'" r="3.1" stroke="white" fill="#07152b"/>');
  }
  line++;
 }
 const positions=[25,345,518,690];
 for(const [i,[key,color,label]] of legend.entries()){
  const x=positions[i];
  rect(x,365,15,15,color);
  text(x+24,378,label+' · '+rows.filter(r=>r.status===key).length);
 }
 text(25,416,'Délai en ms. Les points noirs indiquent les huit gestes déjà connus. Réussites par ligne sur 97, du contrôle initial à l’adaptatif.','font-size="13" fill="#465c73"');
 shapes.push('</g>','</svg>');
 return shapes.join('\n')+'\n';
}

export function artifacts(before,after,initial,adaptive,periods){
 return {'groupes.csv':groupSheet(before,after),'reprises.csv':turnSheet(before,after),
  'validation.csv':trialSheet(initial,adaptive),'delais.svg':matrix(initial,adaptive),
  ...(periods?{'periodes.csv':periodSheet(initial,adaptive,periods)}:{}),
  'ecarts.json':JSON.stringify(investigate(initial,adaptive),null,2)+'\n'};
}

export function verifyArtifacts(dir,files){
 for(const [name,contents] of Object.entries(files))
  assert(readFileSync(join(dir,name),'utf8')===contents,'Sortie de consultation divergente · '+name);
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const dir=process.argv[2];
 assert(dir,'Indiquer le répertoire des mesures');
 const [a,b,c,d]=['avant','apres','validation-avant','validation-apres'].map(name=>readReport(join(dir,name)));
 assert.equal(compareCampaigns(a,b).series,'all');
 assert.equal(compareCampaigns(c,d).series,'validation');
 const periods=existsSync(join(dir,'periodes.json'))?readReport(join(dir,'periodes')):null;
 if(periods)verifyPeriods(c,d,periods);
 const files=artifacts(a,b,c,d,periods);
 if(!process.argv.includes('--check'))
  for(const [name,contents] of Object.entries(files))writeArtifact(join(dir,name),contents);
 verifyArtifacts(dir,files);
}
