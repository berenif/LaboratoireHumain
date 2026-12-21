import assert from 'node:assert/strict';
import {Physics} from '../../web/dist/engine.js';
import {balanceLab} from '../check-balance.mjs';
import {readReport} from '../movement-report.mjs';
import {plan,sha} from './plan.mjs';
import {force} from './world.mjs';
import {checkSteps,feet} from './steps-report.mjs';
import {reflect,quaternion} from './symmetry.mjs';
import {groups,unique,integer,count,distribution,sum} from './read.mjs';

const {symmetry:spec,hz}=plan;
const error=(a,b)=>{
  assert.equal(a.length,b.length);
  return Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
};
const close=(a,b)=>assert(error(a,b)<1e-12,'État initial ou effort différent');

function checkMirror(a,b,joints,yaw){
  close(b.loads,a.loads.slice().reverse());
  close(b.q.slice(0,3),reflect(a.q.slice(0,3),yaw));
  close(b.q.slice(3,7),quaternion(a.q.slice(3,7),yaw));
  close(b.frame,reflect(a.frame,yaw));
  for(const key of ['v','warm']){
    close(b[key].slice(0,3),reflect(a[key].slice(0,3),yaw));
    close(b[key].slice(3,6),[-a[key][3],a[key][4],-a[key][5]]);
  }
  for(const j of joints){
    const partner=j.name.startsWith('right_')?'left_'+j.name.slice(6):
      j.name.startsWith('left_')?'right_'+j.name.slice(5):j.name;
    const k=joints.find(other=>other.name===partner);
    const sign=['abdomen_x','abdomen_z'].includes(j.name)||/_(shoulder1|shoulder2|ankle_x)$/.test(j.name)?-1:1;
    for(const [key,addr] of [['v','v'],['warm','v'],['q','q'],['ctrl','a']]){
      assert(Math.abs(b[key][j[addr]]-sign*a[key][k[addr]])<1e-12);
    }
  }
  for(const [k,v] of Object.entries(a.body)){
    const expected=['ease','pace'].includes(k)?v:-v;
    assert(Math.abs(b.body[k]-expected)<1e-12);
  }
}

function initial(pair,joints){
  const [base,opposite,mirror,translated,preference]=pair.result;
  const {yaw,degrees,newtons,seconds}=pair.original;
  const a=base.start.after;
  assert.equal(unique(pair.result.map(r=>r.start.before)).length,1);
  assert.equal(sha(JSON.stringify(a)),base.start.before);
  assert.deepEqual(pair.result.map(r=>r.condition),spec.conditions);
  assert.deepEqual(a,opposite.start.after);
  assert.deepEqual(mirror.start,preference.start);
  const moved=structuredClone(a);
  for(const [i,d] of spec.translationM.entries())moved.q[i]+=d;
  assert.deepEqual(translated.start.after,moved);
  checkMirror(a,mirror.start.after,joints,yaw);
  close(base.applied,force(yaw+degrees,newtons));
  close(base.applied,translated.applied);
  for(const r of [opposite,mirror,preference])close(r.applied,reflect(base.applied,yaw));
  for(const r of pair.result){
    assert(r.start.errorM<1e-12&&r.start.errorMS<1e-12);
    checkSteps(r,Math.round(seconds*hz));
    if(r.launch){
      integer(r.launch.tick,0,r.ticks-1);
      const {lateral,load,ease}=r.launch;
      const expected=Math.abs(lateral)>spec.tieLateral?'lateral':ease>.20&&Math.abs(load)>.06?'light':'tie';
      assert.equal(r.launch.rule,expected);
    }
  }
}

// Le lecteur de l'archive utilise une implémentation indépendante des
// poses et du glissement. Les trois dates stockées y sont en secondes.
export function checkArchived(r,{before:b,slip}){
  assert.equal(r.ticks,slip.ticks);
  assert.equal(r.placements.length,b.steps.length);
  for(const [i,p] of r.placements.entries()){
    const s=b.steps[i];
    assert.equal(p.foot,s.foot);
    for(const k of ['lift','touch','loaded'])assert.equal(p[k],Math.round(s[k]*hz));
    close([p.advance,p.travel],[s.advance,s.travel]);
  }
  assert(Math.abs(r.peak-slip.score)<1e-9);
  assert.equal(r.walk,b.walking.continuous);
  assert.equal(r.stop,b.stop.ok);
  assert.equal(r.fall,b.fall||b.getup);
}

function prediction({condition,launch}){
  if(!launch)return null;
  if(launch.rule==='lateral')return launch.lateral>0?10:7;
  if(launch.rule==='light')return launch.load>0?7:10;
  return condition==='mirrorTie'?7:10;
}

// BalanceMeter donne l'heure du début de la fenêtre dans le monde, qui
// inclut deux secondes de station. Revenir aux dates entières du geste.
function peakStart(r){
  const index=Math.round((r.peakTime-2)*hz);
  integer(index,0,r.ticks-hz/2);
  assert(Math.abs(2+index/hz-r.peakTime)<1e-10);
  return index;
}

export function placements(rows){
  return rows.flatMap(({id,result})=>result.flatMap(({condition,placements})=>
    placements.map(({foot,lift,touch,loaded,advance,travel},i)=>({
      id,condition,rank:i+1,foot,lift,touch,loaded,advanceM:advance,travelM:travel
    }))));
}

export function pairedPlacements(a,b,swap=true){
  const actual=a.placements,other=b.placements;
  const n=Math.min(actual.length,other.length),same=(i,j)=>swap?i+j===17:i===j;
  const times=[];
  for(let i=0;i<n;i++){
    const x=actual[i],y=other[i];
    const dt=k=>Math.abs(x[k]-y[k]);
    times.push({side:same(x.foot,y.foot),touch:dt('touch'),loaded:dt('loaded'),lift:dt('lift')});
  }
  const peak=Math.abs(a.peak-b.peak);
  const summary={firstMatches:n>0&&times[0].side,matched:n,missing:Math.abs(actual.length-other.length),
    sideMismatch:count(times,t=>!t.side),peakDeltaMm:peak};
  for(const key of ['lift','touch','loaded']){
    const deltas=times.map(s=>s[key]);
    const title=key[0].toUpperCase()+key.slice(1);
    summary['equal'+title]=count(deltas,d=>d===0);
    summary['first'+title]=deltas[0]??null;
    summary['max'+title]=n?Math.max(...deltas):null;
  }
  return {summary,times};
}

function totals(rows){
  const times=rows.flatMap(r=>r.times);
  const difference=key=>distribution(times.map(t=>t[key]));
  return {n:rows.length,firstMatches:count(rows,r=>r.firstMatches),
    mismatches:rows.filter(r=>!r.firstMatches).map(r=>r.id),
    predicted:count(rows,r=>r.predicted===r.commanded),strict:count(rows,r=>r.stop&&r.walk),falls:count(rows,r=>r.fall),
    paired:times.length,sideMismatch:count(times,t=>!t.side),missing:sum(rows.map(r=>r.missing)),
    equalTouch:count(times,t=>t.touch===0),equalLoaded:count(times,t=>t.loaded===0),
    allTimes:count(rows,r=>!r.missing&&r.maxTouch===0&&r.maxLoaded===0&&r.maxLift===0),
    touchTicks:difference('touch'),loadedTicks:difference('loaded'),liftTicks:difference('lift'),
    firstTouchTicks:distribution(rows.map(r=>r.firstTouch)),peakDeltaMm:distribution(rows.map(r=>r.peakDeltaMm)),
    largestDelta:rows.reduce((a,b)=>a.peakDeltaMm>=b.peakDeltaMm?a:b).id};
}

export async function symmetryResults(rows,prior=readReport('docs/evidence/mouvement/marches').rows){
  const {mj,xml}=await balanceLab(),p=new Physics(mj,xml);
  const joints=p.joints.map(({name,q,v,a})=>({name,q,v,a}));
  p.dispose();
  const old=prior.filter(t=>t.job.group==='long');
  const records=[];
  for(const [i,row] of rows.entries()){
    initial(row,joints);
    for(const [j,key] of ['original','opposite'].entries()){
      const ref=old[2*i+j];
      assert.deepEqual(row[key],ref.job);
      checkArchived(row.result[j],ref);
    }
    const [a,...conditions]=row.result;
    for(const b of conditions){
      const {condition}=b;
      const {summary,times}=pairedPlacements(a,b,condition!=='translated');
      records.push({id:row.id,...row.original,condition,originalFirst:a.placements[0]?.foot??null,
        first:b.placements[0]?.foot??null,originalRule:a.launch?.rule??null,rule:b.launch?.rule??null,
        commanded:b.launch?.foot??null,predicted:prediction(b),lateral:b.launch?.lateral??null,
        load:b.launch?.load??null,ease:b.launch?.ease??null,
        originalLateral:a.launch?.lateral??null,originalLoad:a.launch?.load??null,originalEase:a.launch?.ease??null,
        originalRightN:a.start.after.loads[0],originalLeftN:a.start.after.loads[1],
        initialRightN:b.start.after.loads[0],initialLeftN:b.start.after.loads[1],
        originalPeakFoot:a.peakFoot,peakFoot:b.peakFoot,originalPeakTick:peakStart(a),peakTick:peakStart(b),
        originalPeakMm:a.peak,peakMm:b.peak,originalWalk:a.walk,originalStop:a.stop,
        walk:b.walk,stop:b.stop,fall:b.fall,...summary,times});
    }
  }
  const samples=rows.flatMap(r=>r.result);
  const events=placements(rows);
  const overview={n:rows.length,archived:2*rows.length,placements:events.length,
    initialErrorM:Math.max(...samples.map(r=>r.start.errorM)),initialErrorMS:Math.max(...samples.map(r=>r.start.errorMS)),
    forceErrorN:Math.max(...rows.map(r=>error(reflect(r.result[0].applied,r.original.yaw),r.result[2].applied))),
    rules:groups(rows,r=>r.result[0].launch?.rule??'none',g=>g.length),
    byCondition:groups(records,r=>r.condition,totals),
    byRule:groups(records,r=>r.condition+'/'+r.originalRule,totals),
    initialMisses:records.filter(r=>r.predicted!==r.commanded).map(r=>r.id+'/'+r.condition)};
  return {overview,table:records.map(({times,...r})=>r),placements:events};
}
