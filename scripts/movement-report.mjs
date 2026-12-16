// Métadonnées et regroupements communs au banc du disque et aux paires.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {basename} from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Physics} from '../web/dist/engine.js';
import {padCases,padSeries} from './pad-cases.mjs';

export const sha=data=>createHash('sha256').update(data).digest('hex');
export const jsonLines=rows=>rows.map(r=>JSON.stringify(r)+'\n').join('');
export const fingerprint=jobs=>sha(jsonLines(jobs));

export function gestureJobs(series){
 if(series==='all')return padSeries.flatMap(name=>gestureJobs(name));
 if(series==='highlights')return gestureJobs('turns').filter(({job:j})=>j.force===45&&j.from===0&&Math.abs(j.to)===90);
 if(series==='validation'){
  // Grille réservée. Même départ et même maintien de trois secondes que
  // les huit quarts de tour. Conserver et signaler les huit recoupements.
  const jobs=[];
  for(const force of [35,40,45])for(let ms=100;ms<=2500;ms+=25)for(const to of [90,-90]){
   const delay=ms/1000;
   jobs.push({id:'validation/'+jobs.length,job:{start:2,yaw:0,delay,turn:0,duration:delay+3,to,from:0,force}});
  }
  return jobs;
 }
 return padCases(series).map((job,index)=>({id:series+'/'+index,job}));
}

const root=new URL('../',import.meta.url);
const read=file=>readFileSync(new URL(file,root));
export function revision(cwd=fileURLToPath(root)){
 try{return execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
 catch{return null}
}

export function provenance(lab,rows,extraFiles=[]){
 const files=['package-lock.json','scripts/check-balance.mjs','scripts/check-pad.mjs','scripts/balance-slip.mjs',
  'scripts/pad-cases.mjs','scripts/movement-report.mjs','scripts/r30-observer.mjs','scripts/reprise-numeric.mjs',
  ...['balance','balance-dynamics','balance-getup','pull-gait','turn-recovery','engine','recovery','r28','r29','r28-inverse','push-pad',
   'balance-meter','plantar-motion','motion-reference','movement-observer','movement-state','local-getup/slow']
   .map(f=>'web/dist/'+f+'.js'),
  ...['vendor/mujoco.js','vendor/mujoco.wasm','humanoid.xml','getup-assets/student.bin','getup-assets/reference.json',
   'getup-assets/getup-v1.json'].map(f=>'web/dist/'+f),...extraFiles];
 const sources=Object.fromEntries(files.map(file=>[file,sha(read(file))]));
 return {revision:revision(),node:process.version,platform:process.platform,arch:process.arch,
  inputsSHA256:fingerprint(rows),sourcesSHA256:sha(JSON.stringify(sources)),sources,physics:physicsConfig(lab)};
}

export function physicsConfig(lab){
 const p=new Physics(lab.mj,lab.xml);
 p.setMode('balance');
 const c=new lab.Controller(p,{assets:lab.assets});
 try{
  const {gravity,timestep,tolerance,iterations,integrator,solver}=p.model.opt;
  return {engine:'MuJoCo WASM',version:lab.mj.mj_versionString(),hz:1/timestep,timestep,
   gravity:Array.from(gravity),tolerance,iterations,integrator:integrator.value??integrator,solver:solver.value??solver};
 }finally{c.dispose();p.dispose()}
}

export function mean(values){
 const a=values.filter(Number.isFinite);
 return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
}

export function groupTurns(trials,fields=['support','phase','forceN','angleDeg']){
 const groups=new Map();
 for(const {ok,movement} of trials)for(const e of movement.turns){
  const all={support:e.support,phase:e.phase,forceN:Math.round(Math.hypot(...e.requestedN)*100)/100,
   angleDeg:Math.round(e.angleDeg*100)/100};
  const key=Object.fromEntries(fields.map(field=>[field,all[field]]));
  const id=JSON.stringify(key);
  if(!groups.has(id))groups.set(id,{...key,events:0,passes:0,falls:0,recovery:[],slip:[],saturation:[]});
  const g=groups.get(id);
  g.events++;
  g.passes+=Number(ok);
  g.falls+=Number(movement.behaviour.falls>0);
  g.recovery.push(e.stableSupportS);
  g.slip.push(movement.physical.peakSlipMm);
  g.saturation.push(movement.physical.saturationFraction);
 }
 return Array.from(groups.values(),({recovery,slip,saturation,...key})=>({...key,
  recovered:recovery.filter(Number.isFinite).length,meanRecoveryS:mean(recovery),
  meanPeakSlipMm:mean(slip),meanSaturationFraction:mean(saturation)}));
}

export function summary(rows){
 const result={
  trials:rows.length,passed:rows.filter(r=>r.ok).length,falls:rows.filter(r=>r.measurement.fall).length,
  requestedTicks:0,appliedTicks:0,missingTicks:0,mismatchTicks:0,maxErrorN:0,
 };
 for(const {movement:{behaviour:{force:f}}} of rows){
  for(const field of ['requestedTicks','appliedTicks','missingTicks','mismatchTicks'])result[field]+=f[field];
  result.maxErrorN=Math.max(result.maxErrorN,f.maxErrorN);
 }
 return result;
}

// Reconstituer la ligne historique sans aucun champ de diagnostic.
export function legacyRow({id,movement,trajectorySHA256,observerOffSHA256,...result}){return result}

export function summarizeGestures(rows){
 const archive=JSON.parse(read('docs/evidence/gestes-disque.json'));
 const groups={};
 for(const assist of [false,true]){
  const batch=rows.filter(r=>r.assist===assist);
  if(!batch.length)continue;
  const series={};
  for(const name of new Set(batch.map(r=>r.id.split('/')[0]))){
   const trials=batch.filter(r=>r.id.startsWith(name+'/'));
   const inputs=fingerprint(trials.map(t=>t.job));
   const measurements=fingerprint(trials.map(legacyRow));
   const a=archive[assist?'aide':'direct'].series[name];
   series[name]={...summary(trials),inputs,measurements,
    matchesArchive:a?.inputs===inputs?measurements===a.measurements:null};
  }
  const by=Object.fromEntries(['support','phase','forceN','angleDeg'].map(k=>[k,groupTurns(batch,[k])]));
  groups[assist?'assisted':'direct']={...summary(batch),series,by,groups:groupTurns(batch),landing:landingTiming(batch)};
 }
 return groups;
}

// Empreinte sur le JSONL décompressé, avec LF final. L’ordre ne dépend pas
// du nombre de travailleurs. Ne jamais écraser une campagne antérieure.
export function writeReport(path,report,rows){
 const text=jsonLines(rows),file=path+'.jsonl.gz';
 writeFileSync(file,gzipSync(text,{level:9}),{flag:'wx'});
 const manifest={...report,records:{file:basename(file),count:rows.length,sha256:sha(text)}};
 writeFileSync(path+'.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
}

export function readReport(path){
 const report=JSON.parse(readFileSync(path+'.json'));
 const text=gunzipSync(readFileSync(path+'.jsonl.gz')).toString('utf8');
 assert.equal(sha(text),report.records.sha256,'Journal modifié');
 const rows=text.trimEnd().split('\n').map(line=>JSON.parse(line));
 assert.equal(rows.length,report.records.count);
 return {report,rows};
}

export function landingTiming(trials){
 const measured=trials.flatMap(r=>r.movement.turns).filter(e=>e.estimatedLandingS!=null);
 const paired=measured.filter(e=>e.measuredLandingS!=null);
 const errors=paired.map(e=>e.landingErrorS);
 return {planned:measured.length,matched:paired.length,meanErrorS:mean(errors),meanAbsErrorS:mean(errors.map(Math.abs)),
  thresholds:[.045,.055,.065,.075,.085].map(guardS=>({
   guardS,early:paired.filter(e=>e.estimatedLandingS>guardS).length,
   earlyButWithin65ms:paired.filter(e=>e.estimatedLandingS>guardS&&e.measuredLandingS<=.065).length,
   lateButBeyond65ms:paired.filter(e=>e.estimatedLandingS<=guardS&&e.measuredLandingS>.065).length,
  }))};
}
