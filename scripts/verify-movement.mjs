// Relire une campagne sans lancer d’intégration.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {balanceCriteria} from '../web/dist/balance-meter.js';
import {fingerprint,gestureJobs,readReport,sha,summarizeGestures,summary} from './movement-report.mjs';

const ticks=x=>Math.round(x*800);

export function verifyCampaign({report,rows}){
 const {series,directOnly,physics,observerPairs}=report;
 assert.equal(physics.hz,800);
 assert.equal(physics.version,'3.17.0');
 assert.equal(sha(JSON.stringify(report.sources)),report.sourcesSHA256);
 const jobs=gestureJobs(series);
 const trials=(directOnly?[false]:[false,true]).flatMap(assist=>jobs.map(t=>({...t,assist})));
 assert.equal(report.inputsSHA256,fingerprint(trials));
 assert.equal(rows.length,trials.length);
 assert(observerPairs===0||observerPairs===rows.length);
 for(const [i,r] of rows.entries()){
  const {id,job,assist,movement:m,observerOffSHA256,...result}=r;
  const b=r.measurement;
  assert.deepEqual({id,job,assist},trials[i],'Entrée inattendue à la ligne '+(i+1));
  if(observerPairs)assert.equal(sha(JSON.stringify(result)),observerOffSHA256,'Divergence avec observateur · '+id);
  assert.match(r.trajectorySHA256,/^[a-f0-9]{64}$/);
  const end=ticks(job.duration),force=m.behaviour.force;
  assert(m.complete&&b.complete&&m.hz===800&&m.ticks===end+3200);
  assert.equal(force.requestedTicks,end);
  assert.equal(force.appliedTicks,r.applied);
  assert.equal(force.missingTicks,end-r.applied);
  assert.equal(force.unexpectedTicks,0);
  if(!assist)assert(force.continuous&&force.mismatchTicks===0&&force.maxErrorN===0&&r.applied===end);
  assert.equal(b.stop,Object.values(balanceCriteria(b).stop).every(Boolean));
  const mid=ticks(job.delay)+ticks(job.turn)===end;
  const reached=mid?r.applied===end&&r.angleError<.1:r.onTarget>=80;
  assert.equal(r.ok,b.stop&&reached&&!r.falls&&!r.rises&&!r.solver.unavailable);
  assert.equal(m.turnCount,m.turns.length);
  if(report.adaptiveRecovery){
   const events=m.decisions;
   assert.deepEqual(events.filter(d=>d.turn).map(d=>d.tick),m.turns.map(e=>e.tick));
   let previous=-1;
   for(const d of events){
    assert(d.tick>previous&&d.tick<=end);
    previous=d.tick;
    if(!d.active){assert(!d.pending&&!d.relay);continue}
    assert(d.tick<end&&d.steps>=0&&d.steps<=4);
    assert(Math.abs(Math.hypot(...d.direction)-1)<1e-10&&Math.hypot(...d.residualM)<=.30000001);
    if(d.redirectM)assert(Math.hypot(...d.redirectM)<=.16500001);
   }
   assert(!events.at(-1)?.active);
  }
  for(const e of m.turns){
   assert(e.tick>0&&e.tick<end&&e.placements.length===2);
   if(!assist)assert.deepEqual(e.requestedN,e.deliveredN);
   for(const p of e.placements)if(p)assert(p.time>=e.tick/800);
  }
 }
 assert.deepEqual(summarizeGestures(rows),report.results,'Bilan divergent');
 return summary(rows);
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const paths=process.argv.slice(2);
 assert(paths.length,'Indiquer le préfixe du journal');
 for(const path of paths)console.log(JSON.stringify({path,...verifyCampaign(readReport(path))}));
}
