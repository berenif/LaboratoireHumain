// Sensibilité de la redirection à la marge avant contact. Entrées historiques
// seulement. L’observateur garde la classification de V1 dans les deux bras.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {landingGuard} from '../web/dist/movement-state.js';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {fingerprint,landingTiming,provenance,readReport,sha,summary} from './movement-report.mjs';
import {pairedMetrics} from './compare-movement.mjs';

const extra=.085;

export function boundaryRows(before){
 assert.equal(before.report.series,'all');
 assert(!before.report.adaptiveRecovery);
 return before.rows.filter(r=>!r.assist&&r.movement.turns.some(e=>
  e.estimatedLandingS>landingGuard&&e.estimatedLandingS<=extra));
}

const input=({id,job,assist})=>({id,job,assist});
// L’empreinte de l’exécution sans observateur porte sur la sortie du
// simulateur. L’entrée reste jointe à chaque ligne pour son appariement.
export function guardRecord(trial,observed,plain){
 const {movement,...result}=observed;
 assert.deepEqual(result,plain,'Observation intrusive · '+trial.id);
 return {...input(trial),...result,movement,observerOffSHA256:sha(JSON.stringify(plain))};
}

export function verifyGuardRecord(record,trial){
 assert.deepEqual(input(record),input(trial));
 const {movement,observerOffSHA256,id,job,assist,...result}=record;
 assert.equal(sha(JSON.stringify(result)),observerOffSHA256,'Observation intrusive · '+id);
 assert(movement.complete&&movement.behaviour.force.continuous&&movement.behaviour.force.maxErrorN===0);
}

function analyze(before,after,tests){
 const selected=boundaryRows(before);
 assert.equal(tests.length,selected.length);
 const pairs=selected.map(({id,job},i)=>{
  const a=after.rows.find(t=>!t.assist&&t.id===id);
  const b=tests[i];
  assert.deepEqual(input(a),{id,job,assist:false});
  verifyGuardRecord(b,a);
  const m=b.movement;
  assert.deepEqual(m.behaviour.force,a.movement.behaviour.force);
  const old=a.movement.turns[0],turn=m.turns[0];
  for(const field of ['tick','estimatedLandingS','loadsN','velocityMS','captureErrorM','requestedN'])
   assert.deepEqual(turn[field],old[field],id+' · '+field);
  return {a,b};
 });
 const standard=pairs.map(p=>p.a);
 const outcomes=rows=>({...summary(rows),landing:landingTiming(rows)});
 return {initialTiming:landingTiming(before.rows.filter(t=>!t.assist)),
  standard:outcomes(standard),buffered:outcomes(tests),metrics:pairedMetrics(pairs),
  changed:pairs.filter(({a,b})=>a.trajectorySHA256!==b.trajectorySHA256).map(p=>p.a.id),
  gained:pairs.filter(({a,b})=>!a.ok&&b.ok).map(p=>p.a.id),
  lost:pairs.filter(({a,b})=>a.ok&&!b.ok).map(p=>p.a.id)};
}

export function verifyGuard(before,after,report){
 // Le script d’analyse peut être publié après le contrôleur. Vérifier
 // sa révision séparément et exiger la même construction physique.
 assert.match(report.revision,/^[0-9a-f]{40}$/);
 assert.equal(report.controllerRevision,after.report.revision);
 assert.equal(report.node,after.report.node);
 assert.equal(report.platform,after.report.platform);
 assert.equal(report.arch,after.report.arch);
 assert.equal(report.guardS,landingGuard);
 assert.equal(report.alternativeS,extra);
 assert.equal(report.standardSHA256,after.report.records.sha256);
 assert.equal(report.inputsSHA256,fingerprint(boundaryRows(before).map(input)));
 assert.equal(report.sourcesSHA256,sha(JSON.stringify(report.sources)));
 assert.equal(report.resultsSHA256,fingerprint(report.results));
 assert.deepEqual(report.physics,after.report.physics);
 for(const [path,digest] of Object.entries(after.report.sources))
  if(path!=='scripts/check-movement.mjs')assert.equal(report.sources[path],digest,path);
 assert.deepEqual(analyze(before,after,report.results),report.comparison);
 return report.comparison;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const dir=process.argv[2];
 assert(dir,'Indiquer le répertoire des rapports avant et après');
 const before=readReport(join(dir,'avant')),after=readReport(join(dir,'apres'));
 const file=join(dir,'frontiere.json');
 if(!process.argv.includes('--check')){
  const lab=await balanceLab();
  const jobs=boundaryRows(before).map(input);
  const metadata=provenance(lab,jobs,['scripts/check-landing-guard.mjs']);
  class Buffered extends lab.Controller {
   constructor(p,options){super(p,{...options,recoveryGuardS:extra})}
  }
  const test={...lab,Controller:Buffered};
  const results=jobs.map(trial=>{
   const opts={adaptiveRecovery:true,trajectory:true};
   const observed=measureGesture(test,trial.job,trial.assist,{...opts,diagnostics:true});
   const off=measureGesture(test,trial.job,trial.assist,opts);
   return guardRecord(trial,observed,off);
  });
  const report={...metadata,controllerRevision:after.report.revision,
   guardS:landingGuard,alternativeS:extra,standardSHA256:after.report.records.sha256,
   results,resultsSHA256:fingerprint(results),comparison:analyze(before,after,results)};
  verifyGuard(before,after,report);
  writeFileSync(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 }
 const {standard,buffered,lost,gained}=verifyGuard(before,after,JSON.parse(readFileSync(file)));
 console.log(JSON.stringify({standard:standard.passed,buffered:buffered.passed,lost,gained}));
}
