import assert from 'node:assert/strict';
import {surfaces,makeTerrain} from '../../web/dist/terrain.js';
import {plan} from './plan.mjs';
import {hashPattern,groups,count,integer,flag,magnitude,sum,distribution,unique} from './read.mjs';

const {terrain:spec,hz}=plan;
const present=t=>t!=null;
const optional=(t,lo,hi)=>{if(present(t))integer(t,lo,hi)};
const vector=v=>assert(Array.isArray(v)&&v.length===3&&v.every(Number.isFinite));
const driver=job=>job.driver.forceN?'pad35':job.driver.body===16?'left24':'right50';
function distances(d,n){
  magnitude(d.totalMm);
  if(n<hz/2){
    assert.equal(d.peakMm,null);
    assert.equal(d.startTick,null);
  }else{
    magnitude(d.peakMm);
    integer(d.startTick,0,n-hz/2);
    assert(d.peakMm<=d.totalMm+1e-8);
  }
}

export function terrainRow(job){
  const {id,kind,value,surface,degrees,holdS,boundary,result:r}=job;
  const {blocks}=makeTerrain(kind,value,surface);
  assert.match(r.trajectory,hashPattern);
  assert.equal(r.friction,surfaces[surface].friction);
  const preparation=spec.settleS*hz,hold=holdS*hz,end=hold+spec.restS*hz;
  optional(r.fallTick,-preparation,end-1);
  const setup=present(r.fallTick)&&r.fallTick<0,fall=present(r.fallTick)&&!setup;
  const n=setup?0:fall?r.fallTick+1:end;
  assert.equal(r.ticks,preparation+(present(r.fallTick)?r.fallTick+1:end));
  integer(r.appliedTicks,0,Math.min(n,hold));
  assert.equal(r.releaseM!=null,n>=hold);
  if(r.releaseM)vector(r.releaseM);
  vector(r.finalM);
  optional(r.pre.exitTick,-preparation,-1);
  integer(r.pre.impactTicks,0,preparation);
  magnitude(r.pre.peakImpactN);
  for(const key of ['targetTick','exitTick'])optional(r[key],0,n-1);
  const exit=present(r.exitTick),impact=r.impactTicks>0;
  if(exit&&present(r.targetTick))assert(r.targetTick<r.exitTick);
  for(const key of ['impacts','impactTicks','nonFootTicks','unavailable'])integer(r[key],0,n);
  integer(r.quietTicks,0,Math.max(0,n-hold));
  integer(r.guided,0,r.ticks);
  for(const key of ['peakForceN','peakTilt','peakImpactN'])magnitude(r[key]);
  assert.equal(impact,r.peakImpactN>=spec.impactN);
  assert.equal(impact,r.impacts>0);
  assert(r.impacts<=r.impactTicks);
  assert.equal(r.touched.length,blocks.length);
  for(const b of r.touched)flag(b);
  assert.equal(impact,r.touched.some(Boolean));
  if(r.peakImpact){
    integer(r.peakImpact.tick,0,n-1);
    integer(r.peakImpact.geom,1,blocks.length);
    integer(r.peakImpact.body,1,16);
  }else assert.equal(r.peakImpactN,0);
  assert.deepEqual(r.feet.map(f=>f.id),[7,10]);
  const top={};
  for(const f of r.feet){
    if(n)vector(f.position);
    else assert.equal(f.position,null);
    integer(f.loadedTicks,0,n);
    magnitude(f.peakN);
    for(const k of ['horizontal','tangent'])distances(f[k],n);
    assert.equal(f.topTicks.length,blocks.length);
    assert.equal(f.crossed.length,blocks.length);
    for(const ticks of f.topTicks)integer(ticks,0,f.loadedTicks);
    for(const tick of f.crossed)optional(tick,0,n-1);
    if(f.slope){
      assert.equal(kind,'slope');
      assert.equal(f.slope.ticks,f.topTicks[0]);
      integer(f.slope.ticks,1,f.loadedTicks);
      for(const k of ['horizontal','tangent'])distances(f.slope[k],n);
    }else if(kind==='slope')assert.equal(f.topTicks[0],0);
    const side=f.id===7?'right':'left';
    top[side+'LoadedTicks']=f.loadedTicks;
    for(const [name,q] of [['',f],['Slope',f.slope]])for(const key of ['horizontal','tangent']){
      const prefix=side+name+(key==='horizontal'?'Horizontal':'Tangent');
      top[prefix+'Mm']=q?.[key].totalMm??null;
      top[prefix+'PeakMm']=q?.[key].peakMm??null;
      top[prefix+'StartTick']=q?.[key].startTick??null;
    }
    top[side+'SlopeTicks']=f.slope?.ticks??null;
  }
  const last=kind==='stairs'?5:kind==='stones'?4:0;
  integer(r.levels,0,last);
  if(present(r.targetTick)){
    if(last)assert.equal(r.levels,last);
    if(kind==='hurdles'){
      const passed=r.feet.flatMap(f=>f.crossed);
      assert(passed.every(present));
      assert.equal(Math.max(...passed),r.targetTick);
    }else if(kind==='stones'){
      for(const j of [4,5,6,7])assert(r.feet.some(f=>f.topTicks[j]>0));
    }else assert(r.feet.every(f=>f.topTicks.at(-1)>0));
  }
  const target=present(r.targetTick)&&!present(r.pre.exitTick);
  const stopped=!present(r.fallTick)&&r.quietTicks>=hz;
  const clean=target&&stopped&&!exit&&!impact&&!r.nonFootTicks;
  const limit=boundary?r.boundaryImpactN>10&&(fall&&r.fallTick<hold||r.boundaryM<.45):null;
  return {id,kind,value,surface,friction:r.friction,degrees,driver:driver(job),holdS,boundary,setup,
    preExitTick:r.pre.exitTick,preImpactTicks:r.pre.impactTicks,prePeakN:r.pre.peakImpactN,
    requestedTicks:Math.min(n,hold),appliedTicks:r.appliedTicks,peakForceN:r.peakForceN,peakTilt:r.peakTilt,
    target,targetTick:r.targetTick,levels:r.levels,impact,impacts:r.impacts,impactTicks:r.impactTicks,
    peakImpactN:r.peakImpactN,peakTick:r.peakImpact?.tick??null,peakBody:r.peakImpact?.body??null,
    peakGeom:r.peakImpact?.geom??null,exit,exitTick:r.exitTick,fall,fallTick:r.fallTick,nonFootTicks:r.nonFootTicks,
    stopped,quietTicks:r.quietTicks,clean,guided:r.guided,unavailable:r.unavailable,releaseX:r.releaseM?.[0]??null,
    finalX:r.finalM[0],finalY:r.finalM[1],limit,boundaryImpactN:r.boundaryImpactN,boundaryM:r.boundaryM,...top};
}

function totals(rows){
  const result={n:rows.length};
  for(const key of ['setup','target','impact','exit','fall','stopped','clean'])result[key]=count(rows,r=>r[key]);
  return {...result,started:rows.length-result.setup,preExit:count(rows,r=>present(r.preExitTick)),
    preImpact:count(rows,r=>r.preImpactTicks>0),targetAndStop:count(rows,r=>r.target&&r.stopped),
    targetThenExit:count(rows,r=>r.target&&r.exit),targetThenFall:count(rows,r=>r.target&&r.fall),
    guided:count(rows,r=>r.guided>0),interrupted:count(rows,r=>r.appliedTicks<r.requestedTicks),
    impactTicks:sum(rows.map(r=>r.impactTicks)),maxImpactN:Math.max(...rows.map(r=>r.peakImpactN))};
}

function slope(rows){
  const pairs=[];
  for(const r of rows)for(const side of ['right','left']){
    const pre=side+'Slope',ticks=r[pre+'Ticks'];
    if(ticks==null)continue;
    const horizontal=r[pre+'HorizontalMm'],tangent=r[pre+'TangentMm'];
    const h=r[pre+'HorizontalPeakMm'],t=r[pre+'TangentPeakMm'];
    pairs.push({id:r.id,side,ticks,horizontal,tangent,delta:tangent-horizontal,
      peakDelta:h==null?null:t-h});
  }
  const aggregate=k=>sum(pairs.map(p=>p[k]));
  const horizontalMm=aggregate('horizontal'),tangentMm=aggregate('tangent');
  return {trials:unique(pairs.map(p=>p.id)).length,feet:pairs.length,loadedTicks:aggregate('ticks'),
    horizontalMm,tangentMm,ratio:horizontalMm?tangentMm/horizontalMm:null,
    deltaMm:distribution(pairs.map(p=>p.delta)),peakDeltaMm:distribution(pairs.map(p=>p.peakDelta)),
    largest:pairs.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0]??null};
}

export function terrainResults(rows){
  const table=rows.map(terrainRow),primary=table.filter(t=>!t.boundary);
  const controls=table.filter(r=>r.boundary).map(({id,driver,boundaryImpactN,boundaryM,fallTick,limit})=>
    ({id,driver,boundaryImpactN,boundaryM,fallTick,limit}));
  const angles=primary.filter(t=>t.kind==='slope');
  const setups=rows.filter(t=>present(t.result.fallTick)&&t.result.fallTick<0);
  const starts=groups(setups,r=>[r.kind,r.value,r.surface].join('/'),g=>{
    assert.equal(unique(g.map(r=>r.result.trajectory)).length,1);
    return {n:g.length,fallTick:g[0].result.fallTick,trajectory:g[0].result.trajectory};
  });
  const overview={total:totals(primary),byKind:groups(primary,r=>r.kind,totals),
    bySetting:groups(primary,r=>r.kind+'/'+r.value,totals),bySurface:groups(primary,r=>r.surface,totals),
    byHeading:groups(primary,r=>r.degrees,totals),byDriver:groups(primary,r=>r.driver,totals),
    slope:slope(angles),bySlope:groups(angles,r=>r.value,slope),starts,controls};
  return {overview,table};
}
