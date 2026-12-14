// Lancer après npm run build. A = développement. B = série réservée.
// Chaque simulation repart du modèle, sans état intermédiaire importé.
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
import {sourcesForRun} from './reprise-sources.mjs';

const series={
 A:[
  [15,1.4,0,[2.20,2.60,2.80,3,3.8]],
  [27,1,0,[1.80,2.20,2.40,2.80,3,3.8]],
  [33,.5,0,[1.60,1.76,2,2.10,2.20,2.40,2.60,3,3.8]],
  [33,.5,0,[2.20,3.80],10]
 ],
 B:[
  [18,1.25,0,[1.97,2.48,3.08,3.66]],
  [24,.85,-3,[1.84,2.35,2.88,3.52]],
  [30,.65,3,[1.77,2.16,2.74,3.46]],
  [34,.55,0,[1.91,2.29,2.86,3.64]]
 ]
};
const sha=data=>createHash('sha256').update(data).digest('hex');
const fingerprint=state=>sha(Float64Array.from([...state.qpos,...state.qvel]));
const ticks=t=>Math.round(t*800);
const csvHeader='i,gauche_N,droite_N,garde_G_m,garde_D_m,Gx_m,Gy_m,Gz_m,Dx_m,Dy_m,Dz_m,traction_N,inclinaison_rad,vitesse_m_s,saturation_intervalles,pression_x_m,pression_y_m,consigne_x_m,consigne_y_m,Hx,Hy,Hz,autre_corps,chute,phase';
const encode=data=>JSON.stringify(data,(k,v)=>{
 if(typeof v==='number')assert(Number.isFinite(v),'Résultat non fini '+k);
 return v;
});

async function execute(mj,xml,job,dir){
 const {id,cm,ramp,angle,hold,prep,hand,policy}=job;
 const p=new Physics(mj,xml);
 p.setMode('balance');
 const c=policy==='R29'?new Decision(p,{action:'step'}):new AdaptedStep(p);
 const theta=(hand===16?angle:-angle)*Math.PI/180;
 const axis=[Math.cos(theta),Math.sin(theta),0];
 const obs=new ReleaseObserver(axis,ticks(hold));
 const csv=[csvHeader],trajectory=createHash('sha256'),forces=createHash('sha256');
 const total=ticks(prep+hold+3);
 let grip,start,release;
 try{
  for(let n=0;n<total;n++){
   const k=n-ticks(prep);
   if(k===0){
    start=fingerprint(p.data);
    grip=p.worldPoint(hand,[0,0,0]);
    p.beginGrab(hand,grip);
   }
   if(k>=0&&k<obs.release){
    const u=Math.min(1,k/ticks(ramp));
    p.moveGrab(add(grip,mul(axis,(cm/100)*(u*u*u*(10+u*(6*u-15))))));
   }
   if(k===obs.release){release=fingerprint(p.data);p.release()}
   const before=poseBefore(p);
   c.step(()=>checkStep(p,before,obs.numeric));
   assert.equal(p.steps,n+1);
   assert.equal(p.resets,1);
   assert(p.data.qfrc_applied.every(x=>x===0));
   assert(p.data.xfrc_applied.every((x,j)=>x===0||(k>=0&&k<obs.release&&Math.floor(j/6)===hand)));
   assert(p.data.ctrl.every(x=>Math.abs(x)<=1));
   trajectory.update(p.data.qpos).update(p.data.qvel).update(p.data.ctrl);
   if(k>=0){
    forces.update(p.data.xfrc_applied.subarray(6*hand,6*hand+6));
    csv.push(obs.update(p,c,before).join(','));
   }
  }
  assert.equal(obs.numeric.checked,total);
  assert.equal(obs.count,obs.release+2400);
  assert(!p.grab);
  const bytes=gzipSync(csv.join('\n')+'\n',{level:3});
  const name=id+'-'+policy;
  const result={job,...obs.summary(),start,release,final:fingerprint(p.data),
    trajectory:trajectory.digest('hex'),forces:forces.digest('hex'),trace:sha(bytes)};
  writeFileSync(join(dir,name+'.csv.gz'),bytes,{flag:'wx'});
  writeFileSync(join(dir,name+'.json'),encode(result)+'\n',{flag:'wx'});
  return result;
 }finally{c.dispose();p.dispose()}
}

if(!isMainThread){
 const mj=await load(),xml=readFileSync('web/dist/humanoid.xml','utf8');
 assert.equal(mj.mj_versionString(),'3.17.0');
 parentPort.on('message',async job=>parentPort.postMessage(await execute(mj,xml,job,workerData.dir)));
}else{
 const [set='A',dir='.sites-runtime/r30-'+set+'-'+Date.now(),workers='2']=process.argv.slice(2);
 assert(Object.hasOwn(series,set)&&Number.isInteger(+workers)&&+workers>0&&+workers<=8,'Série A ou B, dossier neuf, 1 à 8 processus');
 const sources=sourcesForRun();
 for(const f of ['web/dist/r28.js','web/dist/r29.js','web/dist/r30.js','scripts/r30-observer.mjs','scripts/r30-experiment.mjs']){
  const bytes=readFileSync(f);sources[f]=sha(bytes);
  if(f.startsWith('web/dist/'))assert(bytes.equals(readFileSync(f.replace('dist/','mujoco/'))),'Reconstruire '+f);
 }
 const jobs=[];
 let index=0;
 for(const [cm,ramp,angle,times,prep=2] of series[set])for(const hold of times)for(const hand of [16,13]){
  const id=set+String(++index).padStart(2,'0');
  for(const policy of ['R29','R30'])jobs.push({id,cm,ramp,angle,hold,prep,hand,policy});
 }
 mkdirSync(dirname(dir),{recursive:true});
 mkdirSync(dir);
 writeFileSync(join(dir,'plan.json'),encode({set,node:process.version,sources,jobs})+'\n');
 const results=[];
 let next=0;
 const run=()=>new Promise((resolve,reject)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{dir}});
  let complete=false;
  const send=()=>{
   if(next<jobs.length)w.postMessage(jobs[next++]);
   else{complete=true;w.terminate().then(resolve,reject)}
  };
  w.once('error',reject);
  w.once('exit',code=>{if(!complete)reject(Error('Arrêt inattendu du calcul '+code))});
  w.on('message',r=>{
   results.push(r);
   console.log(r.job.id,r.job.policy,r.recovered?'calme':'échec',r.quietMS,r.numeric.rejected);
   send();
  });
  send();
 });
 await Promise.all(Array.from({length:+workers},run));
 results.sort((a,b)=>(a.job.id+a.job.policy).localeCompare(b.job.id+b.job.policy));
 assert.deepEqual(results.map(r=>r.job),jobs);
 const stats={pairs:index,integrations:0,refused:0,R29:0,R30:0,gains:[],losses:[],inconclusive:[]};
 const rows=['id,cm,ramp_s,angle_deg,hold_s,prep_s,hand,policy,recovered,quiet_ms,fall_i,cut_i,other_i,num_rejected,ground_N,force_N,norm_Ns,saturation_ms,overrun_deg,drift_mm,pressure_MAE_mm,flights,first8mm_i,advance_mm,contact_i,both_i'];
 for(let i=0;i<results.length;i+=2){
  const [a,b]=results.slice(i,i+2),id=a.job.id;
  assert.equal(a.start,b.start);
  if(!a.conclusive||!b.conclusive)stats.inconclusive.push(id);
  else if(a.recovered!==b.recovered)stats[b.recovered?'gains':'losses'].push(id);
  for(const r of [a,b]){
   const j=r.job;
   stats.integrations+=r.numeric.checked;stats.refused+=r.numeric.rejected;
   if(r.recovered)stats[j.policy]++;
   const flight=r.flights.find(f=>f.peakMM>=8);
   rows.push([id,j.cm,j.ramp,j.angle,j.hold,j.prep,j.hand===16?'G':'D',j.policy,+r.recovered,
    r.quietMS,r.fall,r.cut?.i,r.other?.i,r.numeric.rejected,r.peakGroundN,r.peakForceN,
    r.integralNormNS,r.saturationMS,r.overrunDeg,r.driftMM,r.pressureMAEMM,r.flights.length,
    flight?.start,flight?.advanceMM,flight?.end,flight?.bothAt].join(','));
  }
 }
 writeFileSync(join(dir,'summary.csv'),rows.join('\n')+'\n');
 writeFileSync(join(dir,'results.json'),encode({sources,stats,results})+'\n');
 console.log(JSON.stringify(stats));
}
