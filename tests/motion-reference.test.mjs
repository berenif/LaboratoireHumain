import test from 'node:test';
import assert from 'node:assert/strict';
import {MotionReference,skeleton,compareMotion,normalizeCycles} from '../web/dist/motion-reference.js';

const near=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' au lieu de '+y);
function fixture(duration=1,phase=.5){
 const metadata={id:'cycle synthétique',source:'simulation',skeleton,timeUnit:'s',angleUnit:'rad'};
 const contacts=[{time:1,foot:'right'},{time:1+duration*phase,foot:'left'},{time:1+duration,foot:'right'}];
 const samples=[0,.18,.50,.91,1].map(x=>({time:1+x*duration,
  angles:{right_shoulder2:x,left_shoulder2:0,right_hip_y:x,left_hip_y:0}}));
 return {metadata,contacts,samples};
}

test('Contact du même pied, interpolation non uniforme, durée et phase du pied opposé',()=>{
 const measured=fixture(2,.6),ref=fixture();
 ref.metadata.angleUnit='deg';
 for(const s of ref.samples)for(const k of Object.keys(s.angles))s.angles[k]*=180/Math.PI;
 const r=new MotionReference(ref);
 const {right,left}=normalizeCycles(measured,r.names);
 assert.equal(right.length,1);
 assert.equal(left.length,0);
 assert.equal(right[0].angles.right_hip_y.length,101);
 near(right[0].angles.right_hip_y[29],.29);
 const result=compareMotion(measured,r);
 assert(result.available&&!result.humanAvailable);
 near(result.rmseRad,0);
 near(result.meanAbsDurationDeltaS,1);
 near(result.meanAbsOppositeTimeDeltaS,.7);
 near(result.meanAbsOppositePhaseDelta,.1);
 near(result.meanAbsCoordinationDelta,0);
 near(result.pairs[0].coordination,1);
});

test('Les erreurs de signe, les articulations absentes et les appuis manquants restent visibles',()=>{
 const input=fixture(),ref=fixture();
 for(const s of input.samples){
  s.angles.right_shoulder2*=-1;
  s.angles.left_hip_y=.1;
 }
 ref.contacts.splice(1,1);
 const result=compareMotion(input,new MotionReference(ref));
 assert.equal(result.meanAbsOppositeTimeDeltaS,null);
 assert.equal(result.meanAbsOppositePhaseDelta,null);
 near(result.jointRmseRad.left_hip_y,.1);
 near(result.meanAbsCoordinationDelta,2);
 for(const s of input.samples)delete s.angles.right_hip_y;
 const partial=compareMotion(input,new MotionReference(ref));
 assert(!Object.hasOwn(partial.jointRmseRad,'right_hip_y'));
 assert.equal(partial.pairs[0].coordination,null);
 assert.equal(partial.meanAbsCoordinationDelta,null);
});

test('Référence absente, incompatible ou sans cycle comparable',()=>{
 const input=fixture();
 assert.equal(compareMotion(input,null).humanAvailable,false);
 for(const [why,change] of [
  ['incompatible-skeleton',r=>r.metadata.skeleton='autre'],
  ['no-matching-cycle',r=>r.contacts.pop()],
  ['no-common-joints',r=>r.samples.forEach(s=>s.angles={genou:0})],
 ]){
  const r=fixture();
  r.metadata.source='human';
  change(r);
  const c=compareMotion(input,new MotionReference(r));
  assert.equal(c.available,false);
  assert.equal(c.humanAvailable,false);
  assert.equal(c.reason,why);
 }
});

test('Refuser les unités indéfinies, les contacts hors trace et les poses non finies',()=>{
 for(const change of [
  r=>delete r.metadata.id,r=>r.metadata.timeUnit='ms',r=>r.metadata.angleUnit='?',
  r=>r.contacts[0].time=.9,r=>r.contacts[0].foot='toe',r=>r.contacts.reverse(),
  r=>r.samples[1].time=1,r=>r.samples[0].angles.right_hip_y=NaN,
  r=>delete r.samples[1].angles.right_shoulder2,
 ]){
  const r=fixture();change(r);assert.throws(()=>new MotionReference(r));
 }
});
