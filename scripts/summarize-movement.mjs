// Sorties de consultation. Les journaux JSONL restent la source complète
// des mesures. Ne jamais mélanger ces tableaux à l'export CSV de l’atelier.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compareCampaigns,response} from './compare-movement.mjs';
import {gestureJobs,readReport} from './movement-report.mjs';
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

function side(row,label){
 const {behaviour:b,quality:q,physical:p,turns:[t]}=row.movement;
 const values={
  passed:row.ok,fall:row.measurement.fall,firstFallS:b.firstFallS==null?null:b.firstFallS-row.job.delay,
  appliedTicks:b.force.appliedTicks,maxForceErrorN:b.force.maxErrorN,
  peakSlipMm:p.peakSlipMm,loadedSlipMm:p.loadedSlipMm.left+p.loadedSlipMm.right,
  saturationFraction:p.saturationFraction,minMarginRad:p.minMarginRad,limitTicks:p.limitTicks,
  nonFootTicks:p.nonFootTicks,selfContactTicks:p.selfContactTicks,
  landingS:t.measuredLandingS,stableSupportS:t.stableSupportS,quietAfterReleaseS:b.quietAfterS,
  armLegCorrelation:q.armLegCorrelation,rmsJerkRadS3:q.rmsJerkRadS3,
  driftM:row.measurement.drift,postDriftM:row.measurement.postDrift,
 };
 for(const [i,step] of t.placements.entries()){
  const key='step'+(i+1);
  values[key+'Foot']=step?.foot;
  values[key+'S']=step?step.time-row.job.delay:null;
  values[key+'X']=step?.positionM[0];
  values[key+'Y']=step?.positionM[1];
 }
 return Object.fromEntries(Object.entries(values).map(([k,v])=>[label+'_'+k,v]));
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

export function trialSheet(before,after){
 return csv(pairs(before,after).map(({a,b,known,status})=>{
  const {job,id}=a,[e]=a.movement.turns;
  return {id,known,forceN:job.force,delayMs:Math.round(job.delay*1000),angleDeg:job.to,
   requestedTicks:a.movement.behaviour.force.requestedTicks,support:e.support,swingFoot:e.swingFoot,
   phase:e.phase,swingProgress:e.swingProgress,estimatedLandingS:e.estimatedLandingS,
   leftN:e.loadsN.left,rightN:e.loadsN.right,vxMS:e.velocityMS[0],vyMS:e.velocityMS[1],
   captureErrorXM:e.captureErrorM[0],captureErrorYM:e.captureErrorM[1],
   response:response({a,b}),status,...side(a,'initial'),...side(b,'adaptive')};
 }));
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

export function artifacts(before,after,initial,adaptive){
 return {'groupes.csv':groupSheet(before,after),'validation.csv':trialSheet(initial,adaptive),'delais.svg':matrix(initial,adaptive)};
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
 const files=artifacts(a,b,c,d);
 if(!process.argv.includes('--check'))
  for(const [name,contents] of Object.entries(files))writeArtifact(join(dir,name),contents);
 verifyArtifacts(dir,files);
}
