// Contre-épreuve C sur dix cas connus de A. Ne lit aucun résultat de B.
// Une source au ressort fournit trois composantes par intervalle, appliquées
// au même point matériel pour les six commandes. Voir r30-efforts.md.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {gzipSync} from 'node:zlib';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,add,mul} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import {AdaptedStep} from '../web/dist/r30.js';
import {poseBefore,checkStep,ReleaseObserver} from './r30-observer.mjs';

const plans=[[3,15,1.4,2.6],[15,27,1,2.4],[31,33,.5,2.2],[37,33,.5,3],[39,33,.5,3.8]];
const commands=['hold','transfer','step','auto','R30','place'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const fingerprint=d=>sha(Float64Array.from([...d.qpos,...d.qvel]));
const write=(dir,name,bytes)=>writeFileSync(join(dir,name),bytes,{flag:'wx'});
const originals=JSON.parse(readFileSync('docs/evidence/r30-A.json')).measures;
const prep=1600,tail=2400;
const columns='i,gauche_N,droite_N,garde_G_m,garde_D_m,Gx_m,Gy_m,Gz_m,Dx_m,Dy_m,Dz_m,traction_N,inclinaison_rad,vitesse_m_s,saturation_intervalles,pression_x_m,pression_y_m,consigne_x_m,consigne_y_m,Hx,Hy,Hz,autre_corps,chute,phase';

class Replay extends Physics{
 apply(body,point,spring){
  assert(this.grab&&body===this.grab.body);
  const force=this.imposed??spring;
  this.lastForce=Math.hypot(...force);
  super.apply(body,point,force);
 }
}

class Place extends AdaptedStep{
 changed=0;
 reference(...args){
  const ref=super.reference(...args);
  if(!ref.swing||this.p.grab)return ref;
  const {frame:f,takeoff:t}=this.memory;
  const dist=(ref.swing[0]-t[0])*f[0]+(ref.swing[1]-t[1])*f[1];
  if(Math.abs(dist)>1e-12)this.changed++;
  ref.swing[0]-=dist*f[0];ref.swing[1]-=dist*f[1];
  return ref;
 }
}

function trial(mj,xml,job,dir,policy,tape){
 const {id,hand,cm,ramp,hold,source}=job,cut=Math.round(hold*800);
 const name=id+'-'+source+'-'+(tape?policy:'source');
 const p=new Replay(mj,xml),d=p.data;
 p.setMode('balance');
 const c=policy==='R30'?new AdaptedStep(p):policy==='place'?new Place(p):new Decision(p,{action:policy});
 const obs=new ReleaseObserver([1,0,0],cut),track=createHash('sha256');
 const force=new Float64Array(3*cut),rows=[columns];
 let anchor,start,release;
 try{
  for(let n=0;n<prep+cut+tail;n++){
   const k=n-prep;
   if(k===0){
    start=fingerprint(d);
    anchor=p.worldPoint(hand,[0,0,0]);
    p.beginGrab(hand,anchor);
    assert(p.grab.local.every(x=>x===0));
   }
   if(k>=0&&k<cut){
    if(tape)p.imposed=Array.from(tape.subarray(3*k,3*k+3));
    else{
     const u=Math.min(1,k/Math.round(ramp*800));
     p.moveGrab(add(anchor,mul([1,0,0],(cm/100)*(u*u*u*(10+u*(6*u-15))))));
    }
   }
   if(k===cut){release=fingerprint(d);p.release();p.imposed=null}
   const before=poseBefore(p);
   c.step(()=>checkStep(p,before,obs.numeric));
   assert(p.steps===n+1&&p.resets===1);
   assert(d.qfrc_applied.every(x=>x===0)&&d.ctrl.every(x=>Math.abs(x)<=1));
   assert(d.xfrc_applied.every((x,j)=>x===0||(k>=0&&k<cut&&Math.floor(j/6)===hand)));
   if(k>=0&&k<cut){
    const vector=d.xfrc_applied.subarray(6*hand,6*hand+3);
    force.set(vector,3*k);
    if(tape)for(let a=0;a<3;a++){
     assert.equal(vector[a],tape[3*k+a]);
     assert.equal(vector[a],c.memory.force[a]);
    }
   }
   track.update(d.qpos).update(d.qvel).update(d.ctrl);
   if(k>=0)rows.push(obs.update(p,c,before).join(','));
  }
  const bytes=gzipSync(rows.join('\n')+'\n',{level:3});
  const result={job:{...job,policy,prep:2},...obs.summary(),start,release,final:fingerprint(d),
    trajectory:track.digest('hex'),force:sha(force),trace:sha(bytes),changed:c.changed??null};
  if(!tape){
   const ref=originals.find(r=>r.id===id+'-'+source);
   assert.equal(result.trajectory,ref.trajectory,'source de A');
   assert.equal(result.final,ref.final);
   assert.equal(sha(rows.join('\n')+'\n'),ref.raw);
   write(dir,id+'-'+source+'-forces.f64le.gz',gzipSync(force));
  }
  write(dir,name+'.csv.gz',bytes);
  write(dir,name+'.json',JSON.stringify(result)+'\n');
  return {result,force};
 }finally{c.dispose();p.dispose()}
}

if(!isMainThread){
 const {dir,spec}=workerData;
 const mj=await load(),xml=readFileSync('web/dist/humanoid.xml','utf8');
 assert.equal(mj.mj_versionString(),'3.17.0');
 const [first,cm,ramp,hold]=spec;
 for(const hand of [16,13])for(const source of ['R29','R30']){
  const id='A'+String(first+(hand===13?1:0)).padStart(2,'0');
  const job={id,hand,cm,ramp,hold,source};
  const donor=source==='R29'?'step':'R30';
  const {result:original,force}=trial(mj,xml,job,dir,donor,null);
  const runs=commands.map(policy=>trial(mj,xml,job,dir,policy,force).result);
  for(const r of runs){
   assert.equal(r.start,original.start);assert.equal(r.force,original.force);
  }
  const replay=runs.find(r=>r.job.policy===donor);
  for(const key of ['release','final','trajectory','trace'])assert.equal(replay[key],original[key]);
  assert.equal(runs[4].release,runs[5].release);
  parentPort.postMessage({job,original,runs});
 }
}else{
 const dir=process.argv[2]||'.sites-runtime/r30-C-'+Date.now();
 mkdirSync(dirname(dir),{recursive:true});mkdirSync(dir);
 const sources=Object.fromEntries(['web/dist/engine.js','web/dist/vendor/mujoco.wasm','web/dist/humanoid.xml',
  'web/dist/recovery.js','web/dist/r28.js','web/dist/r29.js','web/dist/r30.js','scripts/r30-observer.mjs',
  'scripts/reprise-numeric.mjs','scripts/r30-forces.mjs','docs/evidence/r30-A.json'].map(f=>[f,sha(readFileSync(f))]));
 write(dir,'plan.json',JSON.stringify({plans,commands,sources,node:process.version})+'\n');
 const records=[];
 await Promise.all(plans.map(spec=>new Promise((resolve,reject)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{spec,dir}});
  w.on('message',entry=>{
   records.push(entry);
   console.log(entry.job.id,entry.job.source,entry.runs.map(r=>!r.conclusive?'?':r.recovered?'+':'-').join(''));
  });
  w.once('error',reject);w.once('exit',code=>code===0?resolve():reject(Error('Arrêt '+code)));
 })));
 assert.equal(records.length,20);
 records.sort((a,b)=>(a.job.id+a.job.source).localeCompare(b.job.id+b.job.source));
 const rows=['id,source,command,ok,refused,quiet_ms,fall_i,cut_i,other_i,saturation_ms,overrun_deg,drift_mm,peak_N,main_flight_mm,advance_mm,placement_changes'];
 let total=0;
 for(const {job,original,runs} of records){
  total+=original.numeric.checked;
  for(const r of runs){
   total+=r.numeric.checked;
   const f=r.flights.find(x=>x.peakMM>=8);
   rows.push([job.id,job.source,r.job.policy,+r.recovered,r.numeric.rejected,r.quietMS,r.fall,
    r.cut?.i,r.other?.i,r.saturationMS,r.overrunDeg,r.driftMM,r.peakGroundN,
    f?.peakMM,f?.advanceMM,r.changed].join(','));
  }
 }
 assert.equal(total,873600);
 write(dir,'results.json',JSON.stringify({total,sources,records})+'\n');
 write(dir,'summary.csv',rows.join('\n')+'\n');
 console.log('Intervalles',total);
}
