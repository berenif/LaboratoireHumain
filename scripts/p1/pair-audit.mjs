// Contre-calcul des paires publiées, indépendant de gait-analysis.js.
// Refaire la sélection par sujet et les corrélations sur signaux centrés.
import assert from 'node:assert/strict';
import {protocol} from './plan.mjs';

const {excludeStartS,speedToleranceMS}=protocol.similarity;
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const square=x=>x*x;
const difference=(a,b)=>a==null||b==null?null:Math.abs(a-b);

export function checkPairs(bank,a,b,gait,observed){
  const humans=Map.groupBy(bank.cycles.filter(c=>c.gait===gait),c=>c.subject);
  const target=Map.groupBy(b,c=>c.foot);
  const next={left:0,right:0};
  const remaining=new Map(observed.map(pair=>[pair.foot+'/'+pair.index,pair]));
  assert.equal(remaining.size,observed.length,'Paire dupliquée');
  for(const x of a){
    const index=next[x.foot]++;
    const y=target.get(x.foot)?.[index];
    if(!y||![x,y].every(c=>c.start>=excludeStartS&&c.gait===gait&&Number.isFinite(c.phase)))continue;
    const midpoint=(x.speedMS+y.speedMS)/2;
    const distance=c=>Math.abs(c.speedMS-midpoint);
    const chosen=[];
    for(const cycles of humans.values()){
      const candidates=cycles.filter(c=>c.foot===x.foot&&
        Math.abs(c.speedMS-x.speedMS)<=speedToleranceMS&&Math.abs(c.speedMS-y.speedMS)<=speedToleranceMS);
      if(candidates.length)chosen.push(candidates.sort((u,v)=>distance(u)-distance(v))[0]);
    }
    if(!chosen.length)continue;
    const key=x.foot+'/'+index,actual=remaining.get(key);
    assert(actual&&actual.x===x&&actual.y===y,'Paire absente ou décalée · '+key);
    assert.equal(actual.humans.length,chosen.length);
    assert(chosen.every(c=>actual.humans.includes(c)),'Sujet ou vitesse de référence · '+key);
    remaining.delete(key);
  }
  assert.equal(remaining.size,0,'Paire excédentaire');
}

function correlation(x,y){
  const mx=mean(x),my=mean(y);
  let u=0,v=0,w=0;
  for(let i=0;i<x.length;i++){
    const dx=x[i]-mx,dy=y[i]-my;
    u+=dx*dx;v+=dy*dy;w+=dx*dy;
  }
  return u>1e-12&&v>1e-12?w/Math.sqrt(u*v):null;
}
function describe({angles:a}){
  const arms=a.right_shoulder2.map((v,i)=>v+a.left_shoulder2[i]);
  const hips=a.right_hip_y.map((v,i)=>v-a.left_hip_y[i]);
  return {arms:correlation(arms,hips),yaw:correlation(a.shoulderYaw,a.pelvisYaw)};
}

export function pairErrors(axes,x,y,human){
  const reference=describe(human),record={};
  for(const [suffix,cycle] of [['A',x],['B',y]]){
    const actual=describe(cycle);
    let sum=0;
    for(const axis of axes){
      const samples=cycle.angles[axis],target=human.angles[axis];
      assert.equal(samples.length,101);
      assert.equal(target.length,101);
      for(let i=0;i<101;i++)sum+=square(samples[i]-target[i]);
    }
    record['rmseRad'+suffix]=Math.sqrt(sum/(axes.length*101));
    record['durationErrorS'+suffix]=Math.abs(cycle.duration-human.duration);
    record['armLegError'+suffix]=difference(actual.arms,reference.arms);
    record['shoulderPelvisError'+suffix]=difference(actual.yaw,reference.yaw);
  }
  return record;
}

export function checkMeans(links,a,b){
  for(const [suffix,aggregate] of [['A',a],['B',b]]){
    assert.equal(aggregate.pairs,links.length);
    for(const key of ['rmseRad','durationErrorS','armLegError','shoulderPelvisError']){
      const values=links.map(row=>row[key+suffix]).filter(x=>x!=null);
      if(!values.length)assert.equal(aggregate[key],null);
      else{
        const expected=key==='rmseRad'?Math.sqrt(mean(values.map(square))):mean(values);
        assert(Number.isFinite(aggregate[key])&&Math.abs(expected-aggregate[key])<1e-10,key+' · '+suffix);
      }
    }
  }
}

// Une référence retenue après réunion doit déjà être la plus proche
// dans sa propre banque. Ne pas dupliquer une ligne dans le CSV.
export function cohorts(primary,extra,pooled){
  const key=r=>JSON.stringify([r.id,r.foot,r.index,r.subject,r.record,r.start]);
  const keys=new Set(pooled.map(key));
  assert.equal(keys.size,pooled.length);
  const marked=(sample,links)=>links.map(r=>({sample,inPooled:r.gait==='run'?keys.delete(key(r)):null,...r}));
  const all=[...marked('primary',primary),...marked('supplement',extra)];
  assert.equal(keys.size,0,'Référence du regroupement absente des groupes séparés');
  return all;
}
