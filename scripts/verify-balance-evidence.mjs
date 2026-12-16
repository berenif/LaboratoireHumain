// Relire les journaux sans charger MuJoCo ni modifier l'observateur épinglé.
// node scripts/verify-balance-evidence.mjs --data=../mesures --reference=../avant
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {cases,seed} from './balance-cases.mjs';
import {compare} from './compare-balance-stops.mjs';

const hz=800;
const sets=['development','grid','reserve','long'];
const count={anchors:12,development:24,grid:1440,reserve:360,long:360};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const id=job=>[job.degrees,job.yaw,job.newtons,Math.round(job.seconds*hz)].join('/');
const lines=path=>read(path,'utf8').trimEnd().split(/\r?\n/).map(line=>JSON.parse(line));
const near=(x,y)=>assert(Number.isFinite(x)&&Math.abs(x-y)<1e-7,x+' ≠ '+y);
const nonnegative=(...values)=>assert(values.every(x=>Number.isFinite(x)&&x>=0),'Mesure non finie ou négative');
const ticks=(end,...values)=>assert(values.every(n=>Number.isInteger(n)&&n>=0&&n<=end),'Intervalle invalide');

// Inclure aussi les dépendances indirectes du banc, par exemple le solveur QP.
const files=[
  'package-lock.json',
  ...['balance-cases','balance-slip','check-balance-stops','check-balance','compare-balance-stops',
    'r30-observer','reprise-numeric'].map(f=>'scripts/'+f+'.mjs'),
  ...['balance-dynamics','balance-getup','balance','engine','recovery','r28','r28-inverse','r29',
    'local-getup/continuation','local-getup/cycle','local-getup/slow'].map(f=>'web/dist/'+f+'.js'),
  ...['humanoid.xml','getup-assets/getup-v1.json','getup-assets/reference.json','getup-assets/student.bin',
    'getup-assets/weak-final.json','vendor/mujoco.js','vendor/mujoco.wasm'].map(f=>'web/dist/'+f),
];

export function fingerprints(root){
  // Les constructions antérieures à la course ne chargent pas ce module
  // du contrôleur. Vérifier le manifeste propre à chaque construction.
  const balance=read(join(root,'web/dist/balance.js'),'utf8');
  const sources=[...files];
  for(const name of ['pull-gait','movement-state','turn-recovery'])
    if(balance.includes('./'+name+'.js'))sources.push('web/dist/'+name+'.js');
  return Object.fromEntries(sources.map(f=>[f,sha(read(join(root,f)))]));
}

function pinned(root,build){
  const hashes=fingerprints(build);
  const record=read(join(root,'sources.sha256'),'utf8').trimEnd().split(/\r?\n/);
  const entries=record.map(line=>{
    const [,digest,file]=line.match(/^([0-9a-f]{64})  (.+)$/)??[];
    assert(digest&&file,'Ligne SHA-256 illisible');
    return [file,digest];
  });
  assert.equal(entries.length,Object.keys(hashes).length);
  assert.deepEqual(hashes,Object.fromEntries(entries),'Construction différente du relevé de '+root);
  return hashes;
}

function inputs(data,name,round){
  const jobs=cases(name,['long','reserve'].includes(name)?round:0);
  const path=join(data,name+'.cases');
  assert.equal(jobs.length,count[name]);
  assert.equal(new Set(jobs.map(id)).size,jobs.length,'Doublon dans '+name);
  assert.deepEqual(lines(path),jobs,path);
  return jobs;
}

// En plus du comparateur, vérifier les intervalles en charge, les votes de
// marche et la cohérence des temps. Un champ absent ou null ne vaut pas zéro.
export function checkTrial(job,r,s){
  const w=r.walking,end=Math.round(job.seconds*hz)+4*hz;
  assert.equal(r.degrees,job.degrees);
  assert.equal(s.ticks,end);
  ticks(end,s.solver.saturated,s.solver.retries,s.solver.unavailable);
  for(const foot of [7,10]){
    const f=s.feet[foot];
    ticks(end,f.loadedTicks);
    assert(f.loadedTicks>0&&f.stances.length);
    assert.equal(f.net.length,2);
    assert(f.net.every(Number.isFinite));
    nonnegative(f.mm,f.releaseMM,f.meanMMs,f.peakMMs,f.score,f.impulseNs,f.allImpulseNs);
    near(f.meanMMs,f.mm*hz/f.loadedTicks);
    assert(f.releaseMM<=f.mm+1e-7&&f.meanMMs<=f.peakMMs+1e-7&&f.impulseNs>30*f.loadedTicks/hz);
    let previous=-1,span=0;
    for(const a of f.stances){
      ticks(end,a.contact,a.loaded,a.end);
      assert(previous<a.contact&&a.contact<=a.loaded&&a.loaded<a.end);
      if(a.contact)nonnegative(a.approachMMs);
      else assert.equal(a.approachMMs,null);
      nonnegative(a.earlyMM,a.laterMM,a.postMM);
      assert(a.postMM<=a.earlyMM+a.laterMM+1e-7);
      assert([a.firstX,a.lastX,a.minX,a.maxX].every(Number.isFinite));
      assert([a.firstX,a.lastX].every(x=>x>=a.minX&&x<=a.maxX));
      span+=a.end-a.loaded;
      previous=a.end;
    }
    assert(f.loadedTicks<=span);
  }
  for(const b of [r.steady,r.fall,r.nonfoot,r.getup,r.stop.ok,r.headingStep,
    w.stopped,w.continuous,w.interrupted,w.alternating])
    assert.equal(typeof b,'boolean');
  assert.equal(w.stopped,r.stop.ok);
  nonnegative(r.stop.maxExcursion,r.stop.maxDrift,r.stop.postDrift,r.quietTail,r.elapsed,r.peakXi,r.peakCOM);
  ticks(Math.round(r.elapsed*hz),r.rises,r.falls,r.reportedSteps);
  assert(r.quietTail<=r.elapsed-job.seconds+1e-8);
  for(const a of [w.release,w.final])assert([a.com,a.right,a.left].every(Number.isFinite));
  near(w.peakN,job.newtons);
  near(w.meanN,job.newtons);
  assert(r.elapsed+1e-8>=job.seconds+4);
  if(!r.getup)near(r.elapsed,job.seconds+4);
  assert.equal(r.steady,r.quietTail>=1);
  if(r.steady)near(r.stop.timeToQuiet,r.elapsed-job.seconds-r.quietTail);
  else assert.equal(r.stop.timeToQuiet,null);
  if(r.steps.length)near(r.stop.lastLift,r.steps.at(-1).lift-job.seconds);
  else assert.equal(r.stop.lastLift,null);
  let last=0;
  for(const t of r.steps){
    nonnegative(t.lift,t.touch,t.loaded,t.travel,t.peak);
    assert(t.loaded>last);
    last=t.loaded;
    assert(t.lift<t.touch&&t.touch<t.loaded&&t.loaded<=r.elapsed);
    assert([7,10].includes(t.foot)&&Number.isFinite(t.advance));
    assert(t.travel>=.03&&t.peak>=.008&&Math.abs(t.advance)<=t.travel+1e-8);
  }
  assert.equal(r.headingStep,r.steps.some(t=>t.advance>=.02&&t.advance/t.travel>=Math.SQRT1_2));
  const active=r.steps.filter(t=>t.lift<job.seconds);
  const advancing=active.filter(t=>t.advance>=.02);
  const times=[0,...advancing.map(t=>t.lift),job.seconds];
  assert.equal(w.alternating,active.length>=2&&active.every((t,i)=>!i||t.foot!==active[i-1].foot));
  assert.equal(w.advancing,advancing.length);
  near(w.maxGap,Math.max(...times.slice(1).map((t,i)=>t-times[i])));
}

// Le banc signe uniquement le résultat physique de chaque essai du groupe.
export function groups(trials){
  const totals=new Map();
  for(const {group,result:r} of trials){
    if(!totals.has(group))totals.set(group,{group,trials:0,walks:0,stops:0,falls:0,hash:createHash('sha256')});
    const row=totals.get(group);
    row.trials++;
    row.walks+=+r.walking.continuous;
    row.stops+=+r.stop.ok;
    row.falls+=+r.fall;
    row.hash.update(JSON.stringify(r)+'\n');
  }
  return [...totals.values()].map(({hash,...counts})=>({...counts,sha256:hash.digest('hex')}));
}

function run(root,name,jobs){
  const prefix=join(root,name);
  const trials=lines(prefix+'.out'),slips=lines(prefix+'.slip');
  assert.equal(trials.length,jobs.length,prefix);
  assert.equal(slips.length,jobs.length,prefix);
  const summary=groups(trials);
  assert.deepEqual(lines(prefix+'.summary'),summary,prefix);
  const rows=new Map();
  jobs.forEach((job,i)=>{
    const {result,...a}=trials[i],{slip,...b}=slips[i];
    const key=id(job);
    assert.deepEqual(a,job,prefix+' '+key);
    assert.deepEqual(b,job,prefix+' '+key);
    try{checkTrial(job,result,slip)}
    catch(error){throw new Error(prefix+' '+key,{cause:error})}
    rows.set(key,{result,slip});
  });
  return {rows,summary,paths:[prefix+'.out',prefix+'.slip']};
}

function repeats(dir,jobs,anchors,dev){
  const file=ext=>join(dir,ext);
  assert.equal(sha(read(file('plain.out'))),sha(read(file('dev1.out'))),'Observation intrusive');
  assert.deepEqual(lines(file('plain.summary')),dev.summary);
  const set=lines(file('anchors.out'));
  assert.deepEqual(set,anchors.map(j=>({...j,result:dev.rows.get(id(j)).result})));
  assert.deepEqual(lines(file('anchors.summary')),groups(set));
  const repeated=['dev2','dev3'].map(name=>run(dir,name,jobs));
  let noise=0;
  for(const [key,{result,slip}] of dev.rows){
    for(const r of repeated)assert.deepEqual(r.rows.get(key).result,result,key);
    const mm=[slip.score,...repeated.map(r=>r.rows.get(key).slip.score)];
    noise=Math.max(noise,Math.max(...mm)-Math.min(...mm));
  }
  const names=['anchors.out','anchors.summary','plain.out','plain.summary',
    ...['dev1','dev2','dev3'].flatMap(n=>[n+'.out',n+'.slip',n+'.summary'])];
  return {noise,sha256:Object.fromEntries(names.map(n=>[n,sha(read(file(n)))]))};
}

function details({result,slip:s}){
  const a=s.feet[7],b=s.feet[10];
  return {foot:s.foot,start:s.start,peak:s.score,total:a.mm+b.mm,loadedS:(a.loadedTicks+b.loadedTicks)/hz,
    impulseNs:a.impulseNs+b.impulseNs,steps:result.steps.length,advanceM:result.walking.release.com,
    quietS:result.stop.timeToQuiet};
}

function paired(a,b,noise){
  const pairs=[...a.rows].map(([id,ref])=>{
    const before=details(ref),after=details(b.rows.get(id));
    const extra=after.peak-before.peak;
    return {id,before,after,extra,percent:before.peak?100*extra/before.peak:null};
  });
  const better=pairs.filter(p=>p.extra < -noise);
  const longer=better.filter(p=>p.after.total>p.before.total);
  const added=p=>p.after.total-p.before.total;
  return {
    improved:better.length,
    improvedWithHigherTotal:longer.length,
    improvedWithShorterLoad:better.filter(p=>p.after.loadedS<p.before.loadedS).length,
    improvedWithOtherPeakFoot:better.filter(p=>p.after.foot!==p.before.foot).length,
    mostAddedTravel:longer.sort((x,y)=>added(y)-added(x)).slice(0,3),
    worst:pairs.filter(p=>p.extra>noise).sort((x,y)=>y.extra-x.extra).slice(0,10),
  };
}

export function audit({data,reference,candidate,round,through}){
  assert(sets.includes(through));
  const dirs=['ref','candidate'].map(d=>join(data,d));
  const sources={reference:pinned(dirs[0],reference),candidate:pinned(dirs[1],candidate)};
  for(const f of files){
    if(!['web/dist/balance.js','web/dist/balance-dynamics.js'].includes(f))
      assert.equal(sources.reference[f],sources.candidate[f],f);
  }
  const anchors=inputs(data,'anchors',0),seen=new Set();
  const report={round,seed,hz,sources,anchorsSHA256:sha(read(join(data,'anchors.cases'))),repeats:{},series:{}};
  let development;
  for(const name of sets){
    const jobs=inputs(data,name,round);
    const runs=dirs.map(dir=>run(dir,name==='development'?'dev1':name,jobs));
    if(name==='development'){
      development=runs;
      const [reference,candidate]=dirs.map((dir,i)=>repeats(dir,jobs,anchors,runs[i]));
      report.repeats={reference,candidate};
      report.noise=reference.noise;
    }else{
      for(const job of jobs){
        const key=id(job);
        assert(!seen.has(key),key);
        seen.add(key);
      }
      if(name==='grid')runs.forEach((run,i)=>{
        for(const [key,row] of development[i].rows)assert.deepEqual(run.rows.get(key),row,key);
      });
    }
    const result=compare(jobs,runs.flatMap(r=>r.paths),report.noise);
    assert.equal(result.candidate.tail,Math.ceil(count[name]/20));
    const pairs=paired(...runs,report.noise);
    assert.deepEqual(pairs.worst.map(r=>r.id),result.worst.map(r=>r.id));
    report.series[name]={casesSHA256:sha(read(join(data,name+'.cases'))),...result,...pairs,
      groups:{reference:runs[0].summary,candidate:runs[1].summary}};
    if(name===through)break;
  }
  report.complete=through==='long'&&seen.size===2160;
  report.passed=report.complete&&report.repeats.candidate.noise<=report.noise
    &&Object.values(report.series).every(s=>s.passed);
  return report;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  const {values}=parseArgs({options:{
    data:{type:'string'},reference:{type:'string'},candidate:{type:'string',default:'.'},
    through:{type:'string',default:'long'},round:{type:'string',default:'0'},check:{type:'string'},
    fingerprint:{type:'string'},
  }});
  if(values.fingerprint){
    for(const [f,digest] of Object.entries(fingerprints(values.fingerprint)))console.log(digest+'  '+f);
  }else{
    assert(values.data&&values.reference,'Indiquer --data et --reference');
    const report=audit({...values,round:Number(values.round)});
    if(values.check){
      assert.deepEqual(report,JSON.parse(read(values.check)));
      console.log('Rapport vérifié sur les deux constructions.');
    }else console.log(JSON.stringify(report,null,2));
    if((!report.passed&&report.complete)||Object.values(report.series).some(s=>!s.passed))process.exitCode=1;
  }
}
