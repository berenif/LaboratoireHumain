import test from 'node:test';
import assert from 'node:assert/strict';
import {checkTrial,groups} from '../scripts/verify-balance-evidence.mjs';

// Une ligne cohérente au format du journal. Les contrôles portent sur
// l'intégrité de la lecture, les essais physiques utilisent le banc MuJoCo.
function row(){
  const foot=()=>({
    start:0,score:1,mm:2,net:[1,0],loadedTicks:3200,impulseNs:450,allImpulseNs:451,
    meanMMs:.5,peakMMs:8,releaseMM:1,
    stances:[{contact:0,approachMMs:null,loaded:0,earlyMM:0,laterMM:2,postMM:0,
      firstX:-.05,lastX:.08,minX:-.05,maxX:.08,end:3200}],
  });
  const slip={ticks:6400,start:0,foot:7,score:1,feet:{7:foot(),10:foot()},
    solver:{unavailable:0,retries:0,saturated:10}};
  const steps=[7,10,7,10].map((foot,i)=>({foot,lift:i+.1,touch:i+.3,loaded:i+.35,
    travel:.1,peak:.02,advance:.1}));
  const result={degrees:12,steps,steady:true,elapsed:8,quietTail:2,fall:false,nonfoot:false,getup:false,
    rises:0,falls:0,headingStep:true,reportedSteps:4,peakXi:.28,peakCOM:.25,
    stop:{ok:true,maxDrift:.01,postDrift:.01,maxExcursion:.05,timeToQuiet:2,lastLift:3.1-4},
    walking:{stopped:true,continuous:true,interrupted:false,alternating:true,advancing:4,
      maxGap:1,peakN:35,meanN:35,release:{com:.2,right:.2,left:.2},final:{com:.25,right:.2,left:.2}}};
  return {group:'test',degrees:12,seconds:4,yaw:0,newtons:35,result,slip};
}

test('La relecture refuse une trace incomplète et les contradictions entre mesures',()=>{
  const check=r=>checkTrial(r,r.result,r.slip);
  check(row());
  for(const damage of [
    r=>r.slip.ticks--,
    r=>delete r.slip.solver.unavailable,
    r=>r.slip.solver.saturated=-1,
    r=>r.slip.feet[10].net[0]=null,
    r=>r.slip.feet[7].meanMMs=null,
    r=>r.slip.feet[7].stances[0].end=3199,
    r=>r.slip.feet[7].stances[0].firstX=4,
    r=>r.result.stop.timeToQuiet=null,
    r=>r.result.stop.lastLift=1,
    r=>r.result.falls=null,
    r=>r.result.headingStep=false,
    r=>r.result.steps[1].travel=.03,
    r=>r.result.walking.advancing--,
    r=>r.result.walking.meanN=34,
    r=>r.result.walking.release.left=null,
    r=>r.result.steps[1].foot=7,
  ]){
    const r=row();
    damage(r);
    assert.throws(()=>check(r),String(damage));
  }
});

test('Le bilan de groupe signe la physique seule et garde les arrêts refusés',()=>{
  const a=row(),b=row();
  const before=groups([a,b]);
  b.slip.score=99;
  assert.deepEqual(groups([a,b]),before);
  b.result.stop.ok=false;
  const [after]=groups([a,b]);
  assert.equal(after.trials,2);
  assert.equal(after.walks,2);
  assert.equal(after.stops,1);
  assert.notEqual(after.sha256,before[0].sha256);
  assert.notEqual(after.sha256,groups([b,a])[0].sha256);
});
