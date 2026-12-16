// Contre-mesure après gel du contrôleur. Exécuter à nouveau chaque paire
// sur la grille entière. Aucune des dates ci-dessous n’entre dans Balance.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {availableParallelism} from 'node:os';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {once} from 'node:events';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {compareCampaigns,response} from './compare-movement.mjs';
import {gestureJobs,mean,provenance,readReport,sha,writeReport} from './movement-report.mjs';
import {MovementObserver} from '../web/dist/movement-observer.js';
import {Coordination} from '../web/dist/motion-reference.js';
import {tilt} from '../web/dist/recovery.js';

const hz=800,ticks=t=>Math.round(t*hz);
export const boundaries=delay=>[-ticks(delay),0,200,664,2400,5600];
const totalSlip=m=>m.feet[0].total+m.feet[1].total;

class Period {
 constructor(m,start){
  this.start=start;
  this.slip=totalSlip(m);
  this.saturation=m.saturated;
  this.limits=m.violations;
  this.other=m.nonFoot;
  this.motors=m.joints.map(j=>j.saturated);
  this.correlation=new Coordination();
  this.gap=this.air=this.longest=this.peakTilt=0;
  this.torque=0;
 }
 sample(p,m,active){
  const loads=p.reactions.normalLoads;
  if((loads[7]??0)<1&&(loads[10]??0)<1){
   this.air++;
   this.longest=Math.max(this.longest,++this.gap);
  }else this.gap=0;
  this.peakTilt=Math.max(this.peakTilt,tilt(p));
  const f=p.data.qfrc_actuator;
  for(const j of p.joints)this.torque=Math.max(this.torque,Math.abs(f[j.v]/j.gear));
  if(active){
   const i=m.indices,q=p.data.qpos;
   this.correlation.add(q[i.right_shoulder2],q[i.left_shoulder2],q[i.right_hip_y],q[i.left_hip_y]);
  }
 }
 close(m,end){
  const motors={};
  for(const [index,j] of m.joints.entries()){
   const n=j.saturated-this.motors[index];
   if(n)motors[j.name]=n;
  }
  assert(this.torque<=1+1e-10);
  return {fromTick:this.start,toTick:end,loadedSlipMm:totalSlip(m)-this.slip,
   saturationTicks:m.saturated-this.saturation,motors,peakTorqueFraction:this.torque,
   limitTicks:m.violations-this.limits,nonFootTicks:m.nonFoot-this.other,
   unloadedTicks:this.air,longestUnloadedTicks:this.longest,peakTiltRad:this.peakTilt,
   uprightActiveTicks:this.correlation.n,armLegCorrelation:this.correlation.value()};
 }
}

// Une deuxième lecture indépendante des fenêtres doit aussi reproduire
// les bilans du premier passage ainsi que la trajectoire à chaque pas.
export function inspectTrial(lab,row,adaptiveRecovery,readSample){
 const {job,id}=row;
 const start=ticks(job.start),turn=ticks(job.delay),cuts=boundaries(job.delay);
 assert.equal(ticks(job.duration)-turn,2400);
 const windows=[],prefix=createHash('sha256');
 let m,part;
 class Instrumented extends lab.Controller {
  step(inspect){
   const p=this.p,at=p.steps-start,relative=at-turn;
   if(at>=0){
    if(at===0)m=new MovementObserver(p);
    part??=new Period(m,relative);
    m.before(p,this);
    readSample?.(p,m,at);
    const before=m.motionTicks;
    super.step(()=>{inspect?.();m.inspect(p)});
    m.after(p,this);
    part.sample(p,m,m.motionTicks>before);
    if(relative+1===cuts[windows.length+1]){
     windows.push(part.close(m,relative+1));
     part=null;
    }
   }else super.step(inspect);
   if(relative<0){
    const d=p.data;
    for(const x of [d.qpos,d.qvel,d.ctrl,d.xfrc_applied,d.qfrc_actuator])prefix.update(x);
   }
  }
 }
 const result=measureGesture({...lab,Controller:Instrumented},job,false,{trajectory:true,adaptiveRecovery});
 assert.equal(sha(JSON.stringify(result)),row.observerOffSHA256,id+' · trajectoire ou verdict divergent');
 const {decisions,...movement}=row.movement;
 assert.deepEqual(JSON.parse(JSON.stringify(m.snapshot())),movement,id+' · observation divergente');
 assert.equal(windows.length,5);
 return {trajectorySHA256:result.trajectorySHA256,beforeTurnSHA256:prefix.digest('hex'),windows};
}

function checkSide(side,row){
 const {physical:p,quality:q}=row.movement;
 const cuts=boundaries(row.job.delay),w=side.windows;
 assert.equal(side.trajectorySHA256,row.trajectorySHA256);
 assert.match(side.beforeTurnSHA256,/^[a-f0-9]{64}$/);
 assert.equal(w.length,cuts.length-1);
 for(const [i,s] of w.entries()){
  assert.equal(s.fromTick,cuts[i]);assert.equal(s.toTick,cuts[i+1]);
  for(const n of [s.limitTicks,s.saturationTicks,s.nonFootTicks,s.unloadedTicks,s.uprightActiveTicks])
   assert(Number.isInteger(n)&&n>=0&&n<=s.toTick-s.fromTick);
  assert(s.longestUnloadedTicks>=0&&s.longestUnloadedTicks<=s.unloadedTicks);
  assert(s.loadedSlipMm>=0&&Number.isFinite(s.loadedSlipMm));
  assert(s.peakTorqueFraction>=0&&s.peakTorqueFraction<=1+1e-10);
  assert(s.peakTiltRad>=0&&s.peakTiltRad<=Math.PI);
  assert(s.armLegCorrelation===null||Math.abs(s.armLegCorrelation)<=1);
  for(const [joint,n] of Object.entries(s.motors))assert(p.joints[joint]&&Number.isInteger(n)&&n>0&&n<=s.saturationTicks);
 }
 const sum=key=>w.reduce((a,d)=>a+d[key],0);
 assert(Math.abs(sum('loadedSlipMm')-p.loadedSlipMm.left-p.loadedSlipMm.right)<1e-7);
 for(const key of ['saturationTicks','limitTicks','nonFootTicks'])assert.equal(sum(key),p[key]);
 assert.equal(sum('uprightActiveTicks'),q.uprightActiveTicks);
 for(const [name,joint] of Object.entries(p.joints))
  assert.equal(w.reduce((a,d)=>a+(d.motors[name]??0),0),joint.saturationTicks);
}

export function checkPeriods(item,a,b){
 assert.equal(item.id,a.id);assert.equal(item.id,b.id);
 checkSide(item.before,a);checkSide(item.after,b);
 assert.equal(item.before.beforeTurnSHA256,item.after.beforeTurnSHA256,item.id+' · divergence avant le virage');
 assert.deepEqual(item.before.windows[0],item.after.windows[0]);
}

function pairedPeriod(rows,index){
 const data=rows.map(r=>[r.before.windows[index],r.after.windows[index]]);
 const get=(d,key)=>key==='saturationFraction'?d.saturationTicks/(d.toTick-d.fromTick):d[key];
 const axisTotals=side=>{
  const total={};
  for(const pair of data)for(const [name,n] of Object.entries(pair[side].motors))total[name]=(total[name]??0)+n;
  return Object.fromEntries(Object.entries(total).sort((a,b)=>b[1]-a[1]));
 };
 const axes={before:axisTotals(0),after:axisTotals(1)};
 const values={};
 for(const key of ['loadedSlipMm','saturationFraction','limitTicks','nonFootTicks','unloadedTicks',
   'longestUnloadedTicks','peakTiltRad','armLegCorrelation']){
  const ok=data.map(pair=>pair.map(d=>get(d,key))).filter(pair=>pair.every(Number.isFinite));
  values[key]={pairs:ok.length,before:mean(ok.map(d=>d[0])),after:mean(ok.map(d=>d[1])),
   delta:mean(ok.map(([a,b])=>b-a)),higher:ok.filter(([a,b])=>b-a>1e-10).length,lower:ok.filter(([a,b])=>a-b>1e-10).length};
 }
 return {fromTick:index?boundaries(0)[index]:null,toTick:boundaries(0)[index+1],axes,...values};
}

function results(before,after,rows){
 assert.equal(rows.length,before.rows.length);
 const seen=new Set(gestureJobs('all').map(t=>JSON.stringify(t.job)));
 const buckets={unseen:[],bothPassed:[],changedBothPassed:[],gained:[],lost:[],neither:[]};
 const losses=[];
 let repeats=0;
 for(const [i,item] of rows.entries()){
  const a=before.rows[i],b=after.rows[i];
  checkPeriods(item,a,b);
  if(seen.has(JSON.stringify(a.job))){repeats++;continue}
  buckets.unseen.push(item);
  const group=a.ok?b.ok?'bothPassed':'lost':b.ok?'gained':'neither';
  buckets[group].push(item);
  if(group==='bothPassed'&&a.trajectorySHA256!==b.trajectorySHA256)buckets.changedBothPassed.push(item);
  if(group==='lost'){
   const e=a.movement.turns[0],fall=b.movement.behaviour.firstFallS;
   losses.push({id:a.id,phase:e.phase,support:e.support,response:response({a,b}),
    firstFallTick:fall==null?null:ticks(fall)-e.tick,slipDeltaMm:item.after.windows.map((w,i)=>w.loadedSlipMm-item.before.windows[i].loadedSlipMm),
    saturationDeltaTicks:item.after.windows.map((w,i)=>w.saturationTicks-item.before.windows[i].saturationTicks)});
  }
 }
 assert.equal(repeats,8);
 assert.equal(buckets.unseen.length,574);
 const byOutcome=Object.fromEntries(Object.entries(buckets).map(([group,batch])=>[group,{
  trials:batch.length,windows:Array.from({length:5},(_,i)=>pairedPeriod(batch,i)),
 }]));
 return {repeats,byOutcome,losses};
}

export function verifyPeriods(before,after,{report,rows}){
 const reference=after.report;
 assert.equal(reference.series,'validation');
 assert.equal(report.controllerRevision,reference.revision);
 assert.match(report.revision,/^[0-9a-f]{40}$/);
 for(const key of ['node','arch','platform','physics','inputsSHA256'])assert.deepEqual(report[key],reference[key]);
 assert.equal(report.beforeSHA256,before.report.records.sha256);
 assert.equal(report.afterSHA256,reference.records.sha256);
 assert.equal(report.sourcesSHA256,sha(JSON.stringify(report.sources)));
 for(const [file,hash] of Object.entries(reference.sources))
  if(file!=='scripts/check-movement.mjs')assert.equal(report.sources[file],hash,file);
 assert.deepEqual(results(before,after,rows),report.results);
 return report.results.byOutcome.unseen.trials;
}

if(!isMainThread&&workerData?.periods){
 const lab=await balanceLab();
 for(const {a,b,index} of workerData.periods){
  const item={id:a.id,before:inspectTrial(lab,a,false),after:inspectTrial(lab,b,true)};
  checkPeriods(item,a,b);
  parentPort.postMessage({index,item});
 }
}else if(fileURLToPath(import.meta.url)===process.argv[1]){
 const [dir,n='4']=process.argv.slice(2);
 assert(dir,'Indiquer le dossier des journaux de validation');
 const before=readReport(join(dir,'validation-avant')),after=readReport(join(dir,'validation-apres'));
 const target=join(dir,'periodes');
 compareCampaigns(before,after);
 if(n!=='--check'){
  assert(!existsSync(target+'.json')&&!existsSync(target+'.jsonl.gz'));
  const count=Math.min(availableParallelism(),Number(n),before.rows.length);
  assert(Number.isSafeInteger(count)&&count>0);
  const trials=before.rows.map(({id,job,assist})=>({id,job,assist}));
  const metadata=provenance(await balanceLab(),trials,['scripts/inspect-movement.mjs']);
  const queue=Array.from({length:count},()=>[]),workers=[],rows=[];
  before.rows.forEach((a,index)=>queue[index%count].push({index,a,b:after.rows[index]}));
  let done=0;
  try{
   await Promise.all(queue.map(async periods=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{periods}});
    workers.push(worker);
    worker.on('message',({index,item})=>{
     assert(!rows[index]&&item.id===before.rows[index].id);
     rows[index]=item;
     if(++done%20===0)console.error(done+'/'+trials.length);
    });
    const [code]=await once(worker,'exit');
    assert.equal(code,0);
   }));
  }finally{await Promise.all(workers.map(w=>w.terminate()))}
  assert.equal(done,trials.length);
  const report={...metadata,controllerRevision:after.report.revision,
   beforeSHA256:before.report.records.sha256,afterSHA256:after.report.records.sha256,
   results:results(before,after,rows)};
  verifyPeriods(before,after,{report,rows});
  writeReport(target,report,rows);
 }
 const unseen=verifyPeriods(before,after,readReport(target));
 console.log(unseen,'paires inédites vérifiées, 2 × 5 fenêtres par paire');
}
