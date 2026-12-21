import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {distribution} from '../../web/dist/mobile-performance.js';

const sum=(a,key)=>a.reduce((s,x)=>s+x[key],0);

// Même contrôle pour les exports archivés et pour le parcours Playwright.
export function checkMobile(r,type,dpr,offline){
  assert(['walk','rise'].includes(type));
  const walk=type==='walk',seconds=walk?11:14.25;
  assert.equal(r.format,'laboratoire-humain/performance-v1');
  assert.equal(r.embedded,offline);
  assert.equal(r.offline,offline);
  assert.equal(r.benchmark.type,type);
  assert.equal(r.benchmark.end.offline,offline);
  assert.deepEqual(r.benchmark.issues,[]);
  assert.equal(r.viewport.dpr,dpr);
  assert(r.complete&&!r.failed&&!r.interrupted);
  assert.equal(r.omittedFrames+r.omittedInputs,0);
  assert(r.wallS>0&&r.frames.length>10&&r.device.includes('émulation'));
  assert.equal(sum(r.frames,'steps'),walk?8800:10200);
  assert(Math.abs(sum(r.frames,'simS')-seconds)<1e-8);
  assert.equal(r.simS,sum(r.frames,'simS'));
  assert.equal(r.wallS,sum(r.frames,'intervalMS')/1000);
  assert.equal(r.fps,r.frames.length/r.wallS);
  assert.equal(r.realTime,r.simS/r.wallS);
  for(const key of ['intervalMS','loopMS','physicsMS','renderMS'])
    assert.deepEqual(r[key],distribution(r.frames.map(f=>f[key])));
  for(const f of r.frames){
    assert(Math.abs(f.physicsMS+f.renderMS-f.loopMS)<1e-6);
    assert([0,1,2].includes(f.tier)&&f.speed===1);
  }
  assert.equal(r.inputs.length,12);
  assert(r.inputs.every(e=>e.pointer==='touch'));
  for(const [i,e] of r.inputs.entries()){
    assert.equal(e.type,i%2?'pointerup':'pointerdown');
    assert(e.submissionMS>=e.dispatchMS&&e.frame>0&&e.frame<=r.frames.length);
  }
  assert.deepEqual(r.inputSubmissionMS,distribution(r.inputs.map(e=>e.submissionMS)));
  assert.deepEqual(r.inputDispatchMS,distribution(r.inputs.map(e=>e.dispatchMS)));
  if(walk){
    assert.equal(r.measurement.trialId,'152/0/45/4000');
    assert(r.measurement.walk&&r.measurement.stop&&!r.measurement.fall);
  }else{
    assert.equal(r.getup.ticks,10200);
    assert(r.getup.done&&r.getup.observedHold);
  }
}

export function checkPairs(runs){
  assert.deepEqual(runs.map(r=>r.id),['old1','after1','after2','old2','old3','after3']);
  for(const {id,summary:s,frames,latencies} of runs){
    const wall=frames.reduce((n,f)=>n+f.interval,0)/1000;
    assert.equal(s.wallS,wall);
    assert.equal(s.fps,frames.length/wall);
    assert(Math.abs(s.realTime*wall-11)<1e-8);
    assert.equal(s.count,frames.length);
    assert.equal(s.steps,8800);
    assert.equal(s.peakMM,runs[0].summary.peakMM);
    assert.deepEqual([s.engine,s.version,s.renderer,s.width,s.height,s.dpr],
      ['chromium','156.0.8078.79','WebGL2',390,844,3]);
    assert.equal(latencies.length,12);
    assert.deepEqual(s.latency,distribution(latencies));
    assert.deepEqual(s.loop,distribution(frames.map(f=>f.cost)));
    assert.deepEqual(s.interval,distribution(frames.map(f=>f.interval)));
    assert(frames.every(f=>f.between>=0&&f.between<=f.cost));
    assert.equal(frames.some(f=>f.between>0),id.startsWith('after'));
  }
}

export function mobileEvidence(directory){
  const archive=name=>JSON.parse(readFileSync(directory+'/mobile/'+name+'.json'));
  const samples=[];
  for(const name of ['chromium','webkit'])for(const type of ['walk','rise']){
    const r=archive(name+'-'+type);
    checkMobile(r,type,3,true);
    assert(r.device.includes(name));
    assert.deepEqual(r.viewport,{width:390,height:844,dpr:3});
    assert.equal(r.renderer,'WebGL2');
    samples.push(r);
  }
  const pairs=archive('comparaison');
  checkPairs(pairs);
  return {samples,pairs:pairs.map(({id,summary})=>({id,...summary}))};
}
