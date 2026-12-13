import test from 'node:test';
import assert from 'node:assert/strict';
import {meetsContract,checkBrowser} from '../scripts/reprise-acceptance.mjs';
import {rotationContinuous} from '../scripts/reprise-verdict.mjs';
import {analyze} from '../scripts/reprise-observe.mjs';
import {originalWriter,sourcesForRun} from '../scripts/reprise-sources.mjs';
import {verifySources} from '../scripts/reprise-evidence.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';

const fall={mode:'recovery',live:12800,predictions:0,amp:1.8,side:'L',verdict:'FALL_OBSERVED',
  passed:false,objectiveMet:true,issues:[],limits:[],numeric:{passed:true,failed:0},
  release:{passed:true,at:3040,peakN:0},fall:{observed:true}};

test('a fall and zero numerical faults alone cannot qualify F06',()=>{
  assert(meetsContract('F06',fall));
  for(const delta of [
    {verdict:'INCONCLUSIVE'},{passed:true},{objectiveMet:false},{issues:['external wrench']},
    {limits:['Missing per-sample external wrench assertion']},{limits:null},{numeric:{passed:false,failed:0}},
    {numeric:{passed:true,failed:1}},{release:{passed:false,at:3040,peakN:0}},
    {release:{passed:true,at:3040,peakN:1e-10}},{fall:{observed:false}},{mode:'balance'},
    {predictions:1},{side:'R'},{amp:.25},{live:12799}
  ])assert(!meetsContract('F06',{...fall,...delta}),JSON.stringify(delta));
});
test('a step cannot be accepted for the wrong side, release time or mode',()=>{
  const step={...fall,amp:.25,side:'R',verdict:'PASS',passed:true,fall:{observed:false},final:{passed:true}};
  assert(meetsContract('F05',step));
  for(const id of ['F04','F06','F07','F08','F09'])assert(!meetsContract(id,step));
  assert(!meetsContract('F05',{...step,mode:'balance'}));
  assert(!meetsContract('F05',{...step,release:{...fall.release,at:1760}}));
  assert(!meetsContract('F05',{...step,final:{passed:false}}));
});
test('the historical runner does not authorize an arbitrary or incomplete source list',()=>{
  assert.throws(()=>verifySources({'scripts/reprise-run.mjs':originalWriter}));
  assert.throws(()=>verifySources({'scripts/reprise-run.mjs':originalWriter,'../other':originalWriter}));
});
test('only known auxiliary text line endings can differ after a checkout',()=>{
  const set=sourcesForRun(),file='scripts/pull-step-restoration.mjs';
  const lf=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
  const hash=s=>createHash('sha256').update(s).digest('hex');
  for(const text of [lf,lf.replaceAll('\n','\r\n')])assert.equal(verifySources({...set,[file]:hash(text)}),false);
  assert.throws(()=>verifySources({...set,[file]:hash(lf+' ')}));
  assert.throws(()=>verifySources({...set,'web/mujoco/recovery.js':hash(lf)}));
});
test('a unit but discontinuous quaternion is rejected',()=>{
  const q=[0,0,0,1,0,0,0],v=Array(27).fill(0);
  assert(rotationContinuous(q,v,q));
  assert(!rotationContinuous(q,v,[0,0,0,0,0,0,1]));
  v[5]=.25;
  const a=v[5]/1600;
  assert(rotationContinuous(q,v,[0,0,0,Math.cos(a),0,0,Math.sin(a)]));
});
test('disjoint clearance, zero-clearance unloading and double support are separate',()=>{
  const rows=Array.from({length:60},(_,i)=>({x:i/1000,y:0,load:i===25?200:0,
    z:i===25?-.0001:i<45?.001:0,slip:.01}));
  const observed=analyze(rows,rows.map(()=>'Double appui'));
  const blind=analyze(rows,rows.map(()=>'Pose'));
  assert.deepEqual(observed.air.map(r=>[r.start,r.end]),[[0,25],[26,45]]);
  assert.deepEqual(observed.low.map(r=>r.durationMs),[31.25,42.5]);
  assert.equal(observed.conflicts.length,2);
  assert.equal(blind.conflicts.length,0);
  assert.deepEqual(observed.air.map(r=>r.durationMs),blind.air.map(r=>r.durationMs));
  assert.equal(observed.loadedSlipMm,.0125);
});
test('the browser PASS flag cannot hide missing, reordered or mismatched runs',()=>{
  const native=Buffer.alloc(233*8);
  const a={kind:'calibre',live:12800,fallen:false,phases:['Avancée'],peakSampledN:20,finalSpeed:0,
    finalQ:Array(28).fill(0),finalV:Array(27).fill(0)};
  const b={...a,kind:'souris'};
  const doc={passed:true,predictions:0,errors:[],runs:[a,b]};
  checkBrowser(doc,native);
  for(const runs of [[a],[b,a],[a,{...b,fallen:true}],[a,{...b,phases:[]}]])
    assert.throws(()=>checkBrowser({...doc,runs},native));
  native.writeDoubleLE(.5,8*55);
  assert.throws(()=>checkBrowser(doc,native));
});
