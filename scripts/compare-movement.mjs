// Apparier les gestes par entrée complète, à effort et moteur identiques.
// Les statistiques sur les deux réussites évitent de mélanger course et chute.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {balanceCriteria} from '../web/dist/balance-meter.js';
import {gestureJobs,mean,readReport,summary} from './movement-report.mjs';
import {verifyCampaign} from './verify-movement.mjs';

const metrics={
 peakSlipMm:r=>r.movement.physical.peakSlipMm,
 loadedSlipMm:r=>Object.values(r.movement.physical.loadedSlipMm).reduce((a,b)=>a+b,0),
 saturationFraction:r=>r.movement.physical.saturationFraction,
 minMarginRad:r=>r.movement.physical.minMarginRad,
 limitTicks:r=>r.movement.physical.limitTicks,
 armLegCorrelation:r=>r.movement.quality.armLegCorrelation,
 rmsJerkRadS3:r=>r.movement.quality.rmsJerkRadS3,
 quietAfterS:r=>r.movement.behaviour.quietAfterS,
};
const finite=Number.isFinite;
const changed=({a,b})=>a.trajectorySHA256!==b.trajectorySHA256;
const pairedPass=({a,b})=>a.ok&&b.ok;
const fell=r=>r.measurement.fall;
const id=({a})=>a.id;
const turns=({a})=>/^(turns|mirrors)\//.test(a.id);

function pairedValues(values){
 const pairs=values.filter(p=>finite(p.before)&&finite(p.after)).map(p=>({...p,delta:p.after-p.before}));
 const sorted=pairs.slice().sort((x,y)=>x.delta-y.delta);
 const more=pairs.filter(p=>p.delta>1e-10),less=pairs.filter(p=>p.delta< -1e-10);
 return {availableBefore:values.filter(p=>finite(p.before)).length,availableAfter:values.filter(p=>finite(p.after)).length,
  pairs:pairs.length,meanBefore:mean(pairs.map(p=>p.before)),meanAfter:mean(pairs.map(p=>p.after)),
  meanDelta:mean(pairs.map(p=>p.delta)),medianDelta:mean(sorted.slice(Math.floor((pairs.length-1)/2),Math.floor(pairs.length/2)+1).map(p=>p.delta)),
  increased:more.length,decreased:less.length,largestIncrease:more.length?sorted.at(-1):null,largestDecrease:less.length?sorted[0]:null};
}

export function pairedMetrics(pairs){
 const measurements=Object.fromEntries(Object.entries(metrics).map(([field,get])=>[field,
  pairedValues(pairs.map(({a,b})=>({id:a.id,before:get(a),after:get(b)})))]));
 const events=pairs.flatMap(({a,b})=>{
  assert.equal(a.movement.turnCount,b.movement.turnCount);
  return a.movement.turns.map((e,i)=>{
   const after=b.movement.turns[i];
   assert.equal(e.tick,after.tick);
   assert.deepEqual(e.requestedN,after.requestedN);
   return {id:a.id,tick:e.tick,before:e.stableSupportS,after:after.stableSupportS};
  });
 });
 return {trials:pairs.length,...measurements,stableSupportS:pairedValues(events)};
}

const counts=pairs=>({
 before:summary(pairs.map(p=>p.a)),after:summary(pairs.map(p=>p.b)),
 differentTrajectories:pairs.filter(changed).length,
 gained:pairs.filter(({a,b})=>!a.ok&&b.ok).map(id),lost:pairs.filter(({a,b})=>a.ok&&!b.ok).map(id),
 avoidedFalls:pairs.filter(({a,b})=>fell(a)&&!fell(b)).map(id),
 newFalls:pairs.filter(({a,b})=>!fell(a)&&fell(b)).map(id),
});

function outcomes(pairs){
 const passing=pairs.filter(pairedPass);
 return {...counts(pairs),all:pairedMetrics(pairs),bothPassed:pairedMetrics(passing),
  changedBothPassed:pairedMetrics(passing.filter(changed))};
}

function by(pairs,field,summarize=counts){
 const split=new Map();
 for(const pair of pairs){
  const key=field(pair);
  if(!split.has(key))split.set(key,[]);
  split.get(key).push(pair);
 }
 return Object.fromEntries([...split].map(([key,batch])=>[key,summarize(batch)]));
}

// Décrire ce qui a effectivement été commandé, sans déduire une cause
// de la seule association entre le type de correction et le résultat.
export function response(pair){
 if(!changed(pair))return 'unchanged';
 const log=pair.b.movement.decisions;
 if(log.some(d=>d.lateral&&d.steps))return 'lateral';
 if(log.some(d=>d.steps))return 'correctiveStep';
 if(log.some(d=>d.redirectM))return 'redirect';
 if(log.some(d=>d.active))return 'transfer';
 return 'ordinaryWalk';
}

function lostCase(pair){
 const {a,b}=pair,{measurement:m,movement:motion}=b;
 const e=a.movement.turns[0],r=motion.turns[0];
 const failed=Object.entries(balanceCriteria(m).stop).filter(([,ok])=>!ok).map(([name])=>name);
 if(b.solver.unavailable)failed.push('solver');
 if(b.falls||b.rises)failed.push('fallOrRise');
 if(!failed.length)failed.push('direction');
 return {id:a.id,forceN:a.job.force,delayS:a.job.delay,angleDeg:e?.angleDeg,
  phase:e?.phase,support:e?.support,swingFoot:e?.swingFoot,response:response(pair),
  estimatedLandingS:e?.estimatedLandingS,beforeLandingS:e?.measuredLandingS,afterLandingS:r?.measuredLandingS,
  fall:m.fall,failed,firstFallS:motion.behaviour.firstFallS,afterDriftM:m.drift,afterPostDriftM:m.postDrift,
  peakSlipMm:[metrics.peakSlipMm(a),metrics.peakSlipMm(b)],
  saturationFraction:[metrics.saturationFraction(a),metrics.saturationFraction(b)],
  armLegCorrelation:[metrics.armLegCorrelation(a),metrics.armLegCorrelation(b)],
  stableSupportS:[e?.stableSupportS,r?.stableSupportS]};
}

const metadata=r=>({revision:r.revision,sourcesSHA256:r.sourcesSHA256,records:r.records,observerPairs:r.observerPairs,
 adaptiveRecovery:r.adaptiveRecovery??false});

export function compareCampaigns(before,after){
 verifyCampaign(before);
 verifyCampaign(after);
 const x=before.report,y=after.report;
 assert(!x.adaptiveRecovery&&y.adaptiveRecovery===true,'Ordre attendu · original puis adaptatif');
 assert.equal(x.series,y.series);
 assert.equal(x.inputsSHA256,y.inputsSHA256);
 assert.deepEqual(x.physics,y.physics);
 for(const key of ['node','platform','arch'])assert.equal(x[key],y[key],key);
 for(const [path,digest] of Object.entries(x.sources)){
  // Les consignes, les pondérations posturales et les options du banc
  // évoluent entre V1 et V2. Vérifier notamment le moteur, le MJCF,
  // la poussée, les observateurs et GetUp à l’octet près.
  if(['web/dist/balance.js','web/dist/balance-dynamics.js'].includes(path)||
     /^scripts\/(check-balance|check-pad|check-movement|movement-report)\.mjs$/.test(path))continue;
  assert.equal(y.sources[path],digest,path);
 }
 const pairs=before.rows.map((a,i)=>{
  const b=after.rows[i];
  assert.equal(a.requestedNs,b.requestedNs,a.id);
  if(!a.assist)assert.equal(a.deliveredNs,b.deliveredNs,a.id);
  const first=a.movement.turns[0],other=b.movement.turns[0];
  if(first)for(const field of ['support','swingFoot','loadsN','swingProgress','velocityMS','captureErrorM','requestedN'])
   assert.deepEqual(first[field],other[field],a.id+' · '+field+' avant le premier virage');
  return {a,b};
 });
 const direct=pairs.filter(p=>!p.a.assist),assisted=pairs.filter(p=>p.a.assist);
 const comparison={series:x.series,inputsSHA256:x.inputsSHA256,physics:x.physics,
  before:metadata(x),after:metadata(y),direct:outcomes(direct)};
 if(assisted.length)comparison.assisted=outcomes(assisted);
 const events=direct.filter(p=>p.a.movement.turnCount);
 comparison.byForce=by(events,({a})=>a.job.force);
 comparison.byPhase=by(events,({a})=>a.movement.turns[0].phase);
 comparison.bySupport=by(events,({a})=>a.movement.turns[0].support);
 comparison.byDirection=by(events,({a})=>Math.round(a.movement.turns[0].angleDeg));
 comparison.byResponse=by(events,response,batch=>({...counts(batch),bothPassed:pairedMetrics(batch.filter(pairedPass))}));
 comparison.lostCases=direct.filter(({a,b})=>a.ok&&!b.ok).map(lostCase);
 if(x.series==='all'){
  comparison.turnsAndMirrors=outcomes(direct.filter(turns));
  const d=comparison.direct,s=comparison.assisted;
  comparison.criteria={
   archive:Object.values(x.results).every(m=>Object.values(m.series).every(g=>g.matchesArchive===true)),
   assistedPreserved:s?.after.passed===280&&s.lost.length===0,
   directImproved:d.after.passed>d.before.passed&&d.lost.length===0,
   turnsAndMirrors:comparison.turnsAndMirrors.after.falls<=46,
   directForce:d.after.mismatchTicks===0&&d.after.requestedTicks===d.after.appliedTicks,
   observerPairs:x.observerPairs===pairs.length&&y.observerPairs===pairs.length,
  };
 }else if(x.series==='validation'){
  const seen=new Set(gestureJobs('all').map(t=>JSON.stringify(t.job)));
  const known=p=>seen.has(JSON.stringify(p.a.job));
  comparison.overlap=counts(direct.filter(known));
  comparison.unseen=outcomes(direct.filter(p=>!known(p)));
  comparison.bySwing=by(direct.filter(p=>!known(p)),({a})=>{
   const [e]=a.movement.turns;
   if(!e.swingFoot)return e.support==='double'?'double':'unplanned';
   // Dans cette grille uniquement, l’axe initial est +X et +Y est la gauche.
   const toward=e.requestedN[1]>0?'left':'right';
   return e.phase+(toward===e.swingFoot?'TowardSwing':'TowardStance');
  });
  assert.equal(comparison.overlap.before.trials,8);
  assert.equal(comparison.unseen.before.trials,574);
 }
 return comparison;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const {values:v}=parseArgs({options:Object.fromEntries(['before','after','out','check'].map(k=>[k,{type:'string'}]))});
 assert(v.before&&v.after&&!(v.out&&v.check),'Préciser --before et --after, puis --out ou --check');
 const report=compareCampaigns(readReport(v.before),readReport(v.after));
 if(v.out)writeFileSync(v.out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 if(v.check)assert.deepEqual(report,JSON.parse(readFileSync(v.check)),'Comparaison divergente');
 const {before,after,lost}=report.direct;
 console.log(JSON.stringify({before,after,lost,criteria:report.criteria}));
 if(report.criteria&&!Object.values(report.criteria).every(Boolean))process.exitCode=1;
}
