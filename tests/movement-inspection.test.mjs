import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {measureGesture} from '../scripts/check-pad.mjs';
import {gestureJobs,sha} from '../scripts/movement-report.mjs';
import {boundaries,inspectTrial,checkPeriods} from '../scripts/inspect-movement.mjs';

test('Les fenêtres suivent les dates physiques en nombre entier de pas',()=>{
 for(const {job} of gestureJobs('validation')){
  const b=boundaries(job.delay);
  assert(b.every(Number.isInteger));
  assert.equal(b.at(-1)-b[0],Math.round((job.duration+4)*800));
  assert.equal(b[3]-b[1],664);
  assert.equal(b[4]-b[1],2400);
  assert.equal(b.at(-1)-b[4],3200);
 }
});

test('Les cinq fenêtres reconstituent le bilan des deux versions sur le virage connu de 250 ms',async()=>{
 const [{id,job}]=gestureJobs('highlights'),lab=await balanceLab();
 const [a,b]=[false,true].map(adaptiveRecovery=>{
  const {movement,...result}=measureGesture(lab,job,false,{adaptiveRecovery,trajectory:true,diagnostics:true});
  return JSON.parse(JSON.stringify({id,job,...result,movement,observerOffSHA256:sha(JSON.stringify(result))}));
 });
 const item={id,before:inspectTrial(lab,a,false),after:inspectTrial(lab,b,true)};
 checkPeriods(item,a,b);
 assert.notEqual(item.before.trajectorySHA256,item.after.trajectorySHA256);
 assert(item.before.windows[4].nonFootTicks>0);
 assert.equal(item.after.windows[4].nonFootTicks,0);
 assert.equal(item.after.windows[4].armLegCorrelation,null);
 const clone=structuredClone(item);
 clone.after.beforeTurnSHA256='a'.repeat(64);
 assert.throws(()=>checkPeriods(clone,a,b));
 item.before.windows[2].loadedSlipMm++;
 assert.throws(()=>checkPeriods(item,a,b));
});
