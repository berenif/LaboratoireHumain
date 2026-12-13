// Vérification du chemin navigateur sans aucun chargement d'état.
// Associe un préfixe et un suffixe déjà audités au même parcours depuis zéro.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {AdaptiveRecovery} from '../web/dist/r28.js';
import {nativeState} from './pull-step-restoration.mjs';
import {auditEuler} from './reprise-numeric.mjs';
const [out,proofs='../preuves']=process.argv.slice(2);
const read=f=>fs.readFileSync(f),sha=b=>createHash('sha256').update(b).digest('hex');
const rows=f=>JSON.parse(gunzipSync(read(f)));
const save=(f,o)=>fs.writeFileSync(out+'/'+f,f.endsWith('.gz')?gzipSync(JSON.stringify(o)):JSON.stringify(o,null,2));
const cases=['F/HLauto','F/HRauto','GL/ILauto','GR/IRauto'];
const ledger={hypothesis:'Le code du paquet doit retrouver les quatre trajectoires sans restauration.',
 criteria:'Identité de tous les q, dq, couples, charges et des états natifs, audits indépendants sans défaut.',
 reserved:'Contrôle de répétabilité uniquement. Aucun ajustement du décideur gelé.',cases,
 physical:0,predictions:0,maxLive:12800*cases.length,results:[],sources:{}};
fs.mkdirSync(out);
for(const f of ['scripts/r28-reset.mjs','web/dist/r28.js','web/dist/engine.js','web/dist/recovery.js','web/dist/humanoid.xml','web/dist/vendor/mujoco.wasm'])
 ledger.sources[f]=sha(read(f));
save('registre.json',ledger);
const mj=await load(),xml=read('web/dist/humanoid.xml').toString();
for(const name of cases){
 const dir=proofs+'/'+name+'/',result=JSON.parse(read(dir+'result.json'));
 const spec=result.spec,{cm,ramp=.5,hand,release=3.8}=spec;
 assert(spec.policy==='adaptive'&&spec.options.action==='auto'&&cm&&!spec.deg&&result.pass);
 const p=new Physics(mj,xml);p.setMode('balance');
 const ctl=new AdaptiveRecovery(p),d=p.data,b=hand==='R'?13:16;
 const run={name,physical:0,failed:[],checkpoints:[],maxRatio:0,complete:false};ledger.results.push(run);
 const id=name.replace('/','-');
 let held,trace;
 const smooth=u=>u>=1?1:u*u*u*(10+u*(6*u-15));
 const shot=()=>Buffer.from(Float64Array.from(nativeState(p,16383)).buffer).toString('base64');
 const same=(xs,ys)=>xs.length===ys.length&&ys.every((v,k)=>v===xs[k]);
 const outRows=[];
 try{
  for(let n=0;n<12800;n++){
   const k=n-8000;
   const source=k<0?proofs+'/prefix/':dir, end=(k<0?n:k)+800-n%800;
   if(n%800===0)trace=rows(source+'trace-'+end+'.json.gz');
   const r=trace[n%800],before={time:d.time,qpos:[...d.qpos],qvel:[...d.qvel]};
   assert(same(before.qpos,r.q)&&same(before.qvel,r.dq)&&r.t===d.time,'état '+n);
   if(k===0){held=p.worldPoint(b,[0,0,0]);p.beginGrab(b,held)}
   if(k>=0&&k<Math.round(release*800))p.moveGrab([held[0]+cm/100*smooth(k/(ramp*800)),held[1],held[2]]);
   if(k===Math.round(release*800))p.release();
   ctl.step(()=>{
     const check=auditEuler(p,before);
     if(!check.passed)run.failed.push(n);
     run.maxRatio=Math.max(run.maxRatio,check.velocityRatio);
     const loads=p.reactions.normalLoads;
     assert((loads[7]??0)===(k<0?r.L:r.loads[7]??0)&&(loads[10]??0)===(k<0?r.F:r.loads[10]??0),'normales '+n);
     assert(same(d.ctrl,r.ctrl)&&same(d.qfrc_actuator,r.torque),'couples '+n);
     outRows.push({n,...before,check,ctrl:[...d.ctrl],loads});
   });
   if(p.steps%800===0){
     const native=shot();
     assert.equal(native,rows(source+'checkpoint-'+end+'.json.gz').native);
     run.checkpoints.push(sha(native));
     save(id+'-'+p.steps+'.json.gz',{native,memory:ctl.memory,grab:p.grab,rows:outRows});
     outRows.length=0;
   }
  }
  run.finalSHA=sha(shot());assert.equal(run.finalSHA,result.finalSHA);
  run.complete=run.failed.length===0;console.log(name,run.complete,run.finalSHA);
 }catch(e){run.error=String(e);save(id+'-stop.json.gz',{native:shot(),rows:outRows});throw e}
 finally{
  run.physical=p.steps;ledger.physical+=p.steps;save('registre.json',ledger);
  ctl.dispose();p.dispose();
 }
}
assert(ledger.results.every(r=>r.complete)&&ledger.physical===ledger.maxLive);
