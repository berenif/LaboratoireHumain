// node scripts/compare-balance-stops.mjs --series=grid --noise=0 a.jsonl a-slip.jsonl b.jsonl b-slip.jsonl
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {cases} from './balance-cases.mjs';

const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const sorted=a=>a.slice().sort((x,y)=>x-y);
const median=a=>mean(sorted(a).slice((a.length-1)>>1,(a.length>>1)+1));
const key=({degrees,yaw,newtons,seconds})=>[degrees,yaw,newtons,Math.round(seconds*800)].join('/');
const hash=s=>createHash('sha256').update(s).digest('hex');

export function rank(mm){
  assert(mm.length&&mm.every(x=>Number.isFinite(x)&&x>=0));
  const tail=Math.ceil(mm.length/20);
  return {median:median(mm),tail,tailMean:mean(sorted(mm).slice(-tail))};
}

function read(file,jobs,field){
  const raw=readFileSync(file),lines=raw.toString().trimEnd().split(/\r?\n/);
  assert.equal(lines.length,jobs.length,file);
  const rows=lines.map((line,i)=>{
    const {[field]:data,...job}=JSON.parse(line);
    assert.deepEqual(job,jobs[i],file+' #'+i);
    assert(data,file+' #'+i);
    return data;
  });
  return {rows,sha256:hash(raw)};
}

function check(s,r,job){
  const end=Math.round(job.seconds*800)+3200;
  assert.equal(r.degrees,job.degrees);
  assert.equal(s.ticks,end);
  assert([7,10].includes(s.foot)&&s.feet[s.foot].start===s.start);
  assert.equal(s.score,Math.max(s.feet[7].score,s.feet[10].score));
  assert.equal(s.score,s.feet[s.foot].score);
  for(const id of [7,10]){
    const f=s.feet[id];
    assert(Number.isInteger(f.start)&&f.start>=0&&f.start+400<=end);
    assert([f.mm,f.score,f.impulseNs,f.allImpulseNs,f.releaseMM,f.meanMMs,f.peakMMs]
      .every(x=>Number.isFinite(x)&&x>=0));
    assert(f.loadedTicks>0&&f.loadedTicks<=end&&f.allImpulseNs>=f.impulseNs);
    assert(f.mm+1e-7>=Math.max(f.score,Math.hypot(...f.net)));
    assert(Math.abs(f.mm-sum(f.stances,s=>s.earlyMM+s.laterMM))<1e-7);
  }
  const {maxDrift,postDrift,maxExcursion,lastLift}=r.stop,w=r.walking;
  assert([maxDrift,postDrift,maxExcursion,w.release.com].every(Number.isFinite));
  assert.equal(r.stop.ok,r.steady&&!r.fall&&!r.nonfoot&&!r.getup&&r.quietTail>=1&&
    maxDrift<=.05&&postDrift<=.05&&maxExcursion<=.35&&(lastLift===null||lastLift<=1.5));
  assert.equal(w.continuous,!w.interrupted&&w.advancing>=4&&w.alternating&&w.maxGap<=1.5&&
    w.release.com>=.20&&w.release.right>=.10&&w.release.left>=.10);
  return w.continuous&&r.stop.ok&&r.rises===0&&r.falls===0&&s.solver.unavailable===0;
}

function readRun(jobs,file,slipFile){
  const {rows:trials,sha256:physics}=read(file,jobs,'result');
  const {rows:slips,sha256:contact}=read(slipFile,jobs,'slip');
  const refused=[],scores=[];
  const sides={};
  for(const [i,s] of slips.entries()){
    if(!check(s,trials[i],jobs[i]))refused.push(key(jobs[i]));
    scores.push(s.score);
  }
  for(const id of [7,10]){
    const feet=slips.map(s=>s.feet[id]);
    const loaded=feet.flatMap(f=>f.stances.filter(s=>s.contact>0&&s.end-s.loaded>=80));
    sides[id]={
      meanMM:mean(feet.map(f=>f.mm)),meanLoadedS:mean(feet.map(f=>f.loadedTicks/800)),
      meanImpulseNs:mean(feet.map(f=>f.impulseNs)),meanSpeedMMs:mean(feet.map(f=>f.meanMMs)),
      medianPressureSpanMM:median(loaded.map(s=>s.maxX-s.minX)),
      medianApproachMMs:median(loaded.map(s=>s.approachMMs)),
      meanFirst100MM:mean(loaded.map(s=>s.earlyMM)),meanLaterMM:mean(loaded.map(s=>s.laterMM)),
    };
  }
  const stats={
    sha256:{physics,contact},n:trials.length,walks:trials.filter(r=>r.walking.continuous).length,
    stops:trials.filter(r=>r.stop.ok).length,falls:trials.filter(r=>r.fall).length,refused,
    ...rank(scores),sides,meanTotalMM:sides[7].meanMM+sides[10].meanMM,
    meanSteps:mean(trials.map(r=>r.steps.length)),meanAdvanceM:mean(trials.map(r=>r.walking.release.com)),
    meanQuietS:mean(trials.map(r=>r.stop.timeToQuiet).filter(Number.isFinite)),
    maxDriftMM:1000*Math.max(...trials.map(r=>r.stop.maxDrift)),
    maxPostDriftMM:1000*Math.max(...trials.map(r=>r.stop.postDrift)),
    maxExcursionM:Math.max(...trials.map(r=>r.stop.maxExcursion)),
    lastLiftS:Math.max(...trials.map(r=>r.stop.lastLift).filter(Number.isFinite)),
    unavailable:sum(slips,s=>s.solver.unavailable),retries:sum(slips,s=>s.solver.retries),
    saturated:sum(slips,s=>s.solver.saturated),ticks:sum(slips,s=>s.ticks),
  };
  return {stats,scores};
}

export function compare(jobs,files,noise){
  assert.equal(files.length,4,'Résultats et mesures de la référence, puis du candidat');
  assert(Number.isFinite(noise)&&noise>=0,'--noise requis en mm');
  const a=readRun(jobs,files[0],files[1]),b=readRun(jobs,files[2],files[3]);
  const change=k=>{
    const ref=a.stats[k],mm=ref-b.stats[k];
    return {mm,percent:ref?100*mm/ref:null};
  };
  const median=change('median'),tail=change('tailMean');
  const pairs=jobs.map((j,i)=>({id:key(j),before:a.scores[i],after:b.scores[i],extra:b.scores[i]-a.scores[i]}));
  const worse=pairs.filter(p=>p.extra>noise).sort((a,b)=>b.extra-a.extra);
  return {reference:a.stats,candidate:b.stats,noise,median,tail,
    regressed:worse.length,worst:worse.slice(0,10),
    passed:!b.stats.refused.length&&median.mm>noise&&tail.mm>noise};
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    series:{type:'string'},round:{type:'string',default:'0'},noise:{type:'string'},
  }});
  const result=compare(cases(values.series,Number(values.round)),positionals,Number(values.noise));
  console.log(JSON.stringify(result,null,2));
  if(!result.passed)process.exitCode=1;
}
