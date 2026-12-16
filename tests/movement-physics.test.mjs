import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {measureGesture} from '../scripts/check-pad.mjs';
import {gestureJobs} from '../scripts/movement-report.mjs';

const lab=await balanceLab(),highlights=gestureJobs('highlights');
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' au lieu de '+y);

for(const [name,assist,job,ok] of [
 ['chute pendant la poussée',false,highlights[0].job,false],
 ['virage et arrêt',false,highlights[1].job,true],
 ['interruption avec aide',true,highlights[0].job,true],
 ['attente initiale avec aide',true,gestureJobs('basic')[0].job,true],
]){
 test('Même intégration, moteurs, effort et bilan à 800 Hz · '+name,()=>{
  const plain=measureGesture(lab,job,assist,{trajectory:true});
  const {movement:m,...observed}=measureGesture(lab,job,assist,{trajectory:true,diagnostics:true});
  assert.deepEqual(observed,plain);
  assert.equal(plain.ok,ok);
  assert.equal(m.ticks,Math.round(job.duration*800)+3200);
  assert.equal(m.behaviour.force.requestedTicks,Math.round(job.duration*800));
  assert.equal(m.behaviour.force.appliedTicks,plain.applied);
  near(m.behaviour.force.deliveredNs,plain.deliveredNs);
  assert.equal(m.behaviour.force.continuous,!assist);
  assert.equal(m.behaviour.falls,plain.falls);
  assert.equal(m.behaviour.stableStop,plain.measurement.calm>=1&&!plain.measurement.fall&&!plain.measurement.other);
  if(!assist){
   near(m.physical.peakSlipMm,plain.measurement.peak);
   near(m.physical.loadedSlipMm.right,plain.measurement.feet[7].total);
   near(m.physical.loadedSlipMm.left,plain.measurement.feet[10].total);
   assert.equal(m.behaviour.force.mismatchTicks,0);
  }
  assert.equal(m.turnCount,job.from===job.to?0:1);
  if(m.turnCount){
   const e=m.turns[0];
   near(e.tick/800,job.delay);
   near(e.angleDeg,job.to-job.from);
   near(Math.hypot(...e.deliveredN),assist?0:job.force);
   assert.equal(e.placements.length,2);
   if(ok&&!assist)assert(e.placements.every(Boolean));
  }
  assert(m.physical.minMarginRad!=null&&m.quality.rmsJerkRadS3>0);
  assert.equal(m.reference.humanAvailable,false);
 });
}
