import assert from 'node:assert/strict';
import {fingerprint} from '../movement-report.mjs';
import {plan} from './plan.mjs';
import {extra} from './second.mjs';
import {checkSteps,feet} from './steps-report.mjs';
import {force} from './world.mjs';
import {count,integer,hashPattern,magnitude,groups,sum,distribution} from './read.mjs';

const {hz,second:spec}=plan;

function window(w,length){
  assert.equal(w.ticks,length);
  integer(w.solved,0,length);
  assert.deepEqual(w.feet.map(f=>f.id),feet);
  for(const key of ['self','other']){
    integer(w[key+'Ticks'],0,length);
    magnitude(w[key+'PeakN']);
    assert.equal(w[key+'Ticks']>0,w[key+'PeakN']>.1);
  }
  for(const f of w.feet){
    integer(f.loaded,0,length);
    for(const k of ['travelMm','slipMm','absErrorNs','peakErrorN'])magnitude(f[k]);
    assert(f.absErrorNs<=f.peakErrorN*w.solved/hz+1e-8);
  }
}
function stats(w){
  if(!w)return {};
  const pair=key=>sum(w.feet.map(f=>f[key]));
  return {ticks:w.ticks,solved:w.solved,travelMm:pair('travelMm'),slipMm:pair('slipMm'),
    absErrorNs:pair('absErrorNs'),meanErrorN:w.solved?pair('absErrorNs')*hz/(2*w.solved):null,
    peakErrorN:Math.max(...w.feet.map(f=>f.peakErrorN)),selfTicks:w.selfTicks,selfPeakN:w.selfPeakN,
    otherTicks:w.otherTicks,otherPeakN:w.otherPeakN};
}
function observe(job,r){
  checkSteps(r,job.ticks);
  assert.equal(r.ticks,job.ticks+spec.restTicks);
  assert.deepEqual(r.applied,force(job.degrees,job.newtons));
  window(r.all,r.ticks);
  for(const tick of [...r.falls,...r.rises])integer(tick,0,r.ticks-1);
  assert(r.rises.length<=r.falls.length);
  for(const launch of r.launches)integer(launch.tick,0,r.ticks-1);
  const gate=r.gate;
  if(gate){
    const t=gate.tick;
    assert.equal(gate.placement.loaded,t);
    assert.deepEqual(gate.placement,r.placements[0]);
    assert.match(gate.prefix,hashPattern);
    assert(gate.loads[feet.indexOf(gate.placement.foot)]>spec.contactN);
    assert.equal(gate.launches,count(r.launches,x=>x.tick<t));
    const max=r.condition==='hold'?0:r.condition===extra.extra?extra.maxNewCommands:Infinity;
    assert(r.launches.length<=gate.launches+max);
    window(r.post,r.ticks-t);
    integer(r.upright.ticks,0,r.post.ticks);
    window(r.upright,r.upright.ticks);
  }else{
    assert.equal(r.placements.length,0);
    assert.equal(r.post,null);
    assert.equal(r.upright,null);
  }
  const placement=r.placements[1],launch=r.launches[gate?.launches];
  const before=stats(r.upright);
  return {id:job.id,degrees:job.degrees,newtons:job.newtons,forceTicks:job.ticks,condition:r.condition,
    gate:gate?.tick??null,prefix:gate?.prefix??null,first:gate?.placement.foot??null,launch:launch?.tick??null,
    command:launch?.phase??null,launches:r.launches.length,placed:r.placements.length,
    secondFoot:placement?.foot??null,lift:placement?.lift??null,touch:placement?.touch??null,
    loaded:placement?.loaded??null,advanceM:placement?.advance??null,
    firstFall:r.falls[0]??null,falls:r.falls.length,rises:r.rises.length,fall:r.fall,other:r.other,stop:r.stop,
    calmS:r.calm,maxDriftMm:r.drift*1000,postDriftMm:r.postDrift*1000,excursionM:r.excursion,
    uprightTicks:before.ticks??null,uprightTravelMm:before.travelMm??null,uprightSlipMm:before.slipMm??null,
    uprightSelfTicks:before.selfTicks??null,...stats(r.post)};
}

export function checkHistory(row){
  const {free,hold,control,only,marks,onlyMarks}=row.result;
  assert.equal(free.trajectory,control);
  assert.deepEqual([free.condition,hold.condition,only.condition],[...spec.variants,extra.extra]);
  assert.deepEqual(free.gate,hold.gate);
  assert.deepEqual(free.gate,only.gate);
  assert.deepEqual(marks,onlyMarks);
  if(marks.launch){
    assert.equal(marks.launch.tick,free.launches[free.gate.launches].tick);
    assert.deepEqual(only.launches,free.launches.slice(0,free.gate.launches+1));
    assert.match(marks.launch.prefix,hashPattern);
    if(marks.end){
      integer(marks.end.tick,marks.launch.tick+1,free.ticks);
      assert.match(marks.end.prefix,hashPattern);
    }
  }else assert.equal(free.trajectory,only.trajectory);
  if(free.gate)assert.deepEqual(hold.launches,free.launches.slice(0,free.gate.launches));
  else assert.equal(free.trajectory,hold.trajectory);
}

function totals(rows){
  const summary={n:rows.length,placed:count(rows,r=>r.placed>=2),calm:count(rows,r=>r.calmS>=1),
    fell:count(rows,r=>r.fall),stopped:count(rows,r=>r.stop),rises:sum(rows.map(r=>r.rises)),
    repeatFalls:sum(rows.map(r=>Math.max(0,r.falls-1))),
    selfContact:count(rows,r=>r.selfTicks>0),nonfoot:count(rows,r=>r.otherTicks>0),
    selfTicks:sum(rows.map(r=>r.selfTicks)),otherTicks:sum(rows.map(r=>r.otherTicks)),
    prematureLift:count(rows,r=>r.lift!=null&&r.lift<r.gate)};
  for(const key of ['travelMm','slipMm','uprightTravelMm','uprightSlipMm','maxDriftMm','meanErrorN','peakErrorN','calmS']){
    summary[key]=distribution(rows.map(r=>r[key]));
  }
  return summary;
}
function paired(rows,key,base){
  const ids=f=>rows.filter(r=>f(r.result[key],r.result[base])).map(r=>r.id);
  return {gains:ids((a,b)=>a.stop&&!b.stop),losses:ids((a,b)=>b.stop&&!a.stop),
    fallsAvoided:ids((a,b)=>!a.fall&&b.fall),newFalls:ids((a,b)=>a.fall&&!b.fall),
    noSecondContrast:ids((a,b)=>(a.placements.length>=2)===(b.placements.length>=2))};
}

export function secondResults(rows){
  const original=rows.map(({result:{free,hold,control},...job})=>({...job,result:{free,hold,control}}));
  const primarySHA256=fingerprint(original);
  assert.equal(primarySHA256,extra.primaryRecordsSHA256,'La reprise des 64 paires initiales a divergé');
  assert.equal(rows.length,extra.primaryCount);
  const table=rows.flatMap(row=>{
    checkHistory(row);
    return ['free','hold','only'].map(key=>observe(row,row.result[key]));
  });
  const primary=table.filter(t=>t.condition==='unmodified');
  const comparisons={free:paired(rows,'free','hold'),only:paired(rows,'only','hold'),later:paired(rows,'free','only')};
  const overview={primarySHA256,inputs:rows.length,noGate:primary.filter(r=>r.gate==null).map(r=>r.id),
    arms:groups(table,r=>r.condition,totals),comparisons,
    byPulse:groups(table,r=>r.newtons+'-'+r.forceTicks,part=>groups(part,r=>r.condition,totals)),
    byCommand:groups(primary,r=>r.command??'none',totals),
    witness:table.filter(r=>r.degrees===180&&r.newtons===100&&r.forceTicks===160)};
  return {overview,table};
}
