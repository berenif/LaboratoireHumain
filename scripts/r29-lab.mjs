// Suffixes indépendants de six secondes. Aucun état de trajectoire injecté après t0.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Recovery,vec,origin,sole,tilt,syncKinematics} from '../web/mujoco/recovery.js';
import {createAdaptive} from '../web/mujoco/r28.js';
import {nativeState} from './pull-step-restoration.mjs';
import {readGroundReactions} from './pull-native-horizon.mjs';
import {auditEuler} from './reprise-numeric.mjs';
import {verifySources} from './reprise-sources.mjs';
import {reviewPhysical} from './r28-verdict.mjs';
const read=f=>fs.readFileSync(f),sha=b=>createHash('sha256').update(b).digest('hex');
const gz=f=>JSON.parse(gunzipSync(read(f)));
function save(f,data){
 const s=JSON.stringify(data,(_,v)=>{if(typeof v==='number')assert(Number.isFinite(v),f);return v});
 fs.writeFileSync(f+'.partial',f.endsWith('.gz')?gzipSync(s,{level:1}):s+'\n');
 for(let n=0;;n++){
   try{fs.renameSync(f+'.partial',f);return}
   catch(e){
     if(n>=9||!['EPERM','EBUSY'].includes(e.code))throw e;
     Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50);
   }
 }
}
const [out,manifest,path='../essais/prefix']=process.argv.slice(2);
const plan=JSON.parse(read(manifest)),cp=gz(path+'/checkpoint-8000.json.gz');
const prefix=[];
for(let n=800;n<=8000;n+=800)prefix.push(...gz(path+'/trace-'+n+'.json.gz'));
assert.equal(prefix.length,8000);
// Les préfixes recalculés sont acceptés si et seulement si les états et les
// 8 000 intervalles de départ coïncident (hors en-têtes gzip du conteneur).
assert.equal(sha(cp.native),'6426ba1e75c3acd3e86cebc790116a3e282bb4d5f0364d776a10ee5b796a6884');
assert.equal(sha(JSON.stringify(prefix)),'a1cfb4f468d0041d247254802d203e701c1225c8d6efac543995aa5377572c8d');
assert(cp.steps===8000&&!cp.grab&&cp.controller.phase==='Station'&&cp.config.mode==='recovery');
const mj=await load(),hz=800,dt=1/hz,xml=read('web/dist/humanoid.xml').toString();
assert.equal(mj.mj_versionString(),'3.17.0');
verifySources(cp.config.sources);
const files=['scripts/r29-lab.mjs','scripts/reprise-sources.mjs','scripts/r28-verdict.mjs','scripts/reprise-verdict.mjs',
 'scripts/pull-step-restoration.mjs','scripts/pull-native-horizon.mjs','web/mujoco/r28.js',
 'web/dist/vendor/mujoco.js',...Object.keys(cp.config.sources)];
if(plan.cases.some(x=>x.policy.startsWith('r29')))files.push('web/mujoco/r29.js');
const sources=Object.fromEntries(files.map(f=>[f,sha(read(f))]));
for(const [f,h] of Object.entries(cp.config.sources))if(['scripts/reprise-numeric.mjs','web/mujoco/recovery.js','web/dist/engine.js','web/dist/vendor/mujoco.wasm','web/dist/humanoid.xml'].includes(f))assert.equal(sources[f],h,f);
const ledger={plan,sources,prefixSHA:sha(read(path+'/checkpoint-8000.json.gz')),prefixWriter:cp.config.sources['scripts/reprise-run.mjs'],
 engine:mj.mj_versionString(),node:process.version,physical:0,predictions:0,results:[],started:new Date()};
assert(plan.hypothese&&plan.criteres&&plan.reserve&&plan.budget>=4800*plan.cases.length&&plan.secondes);
fs.mkdirSync(out);fs.mkdirSync(out+'/sources');
for(const f of files.filter(f=>f.endsWith('.js')||f.endsWith('.mjs')))fs.copyFileSync(f,out+'/sources/'+f.split('/').at(-1));
const start=performance.now(),update=()=>{ledger.elapsed=(performance.now()-start)/1000;save(out+'/registre.json',ledger)};
update();
const smooth=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(6*u-15));
// Comme sur le banc R28, substitution unique vérifiée uniquement pour les ablations
// et la force prescrite. R26 au ressort utilise son fichier immuable directement.
// Deux ablations de la décision, isolées du fichier gelé de H.
// Les remplacements portent sur le compteur et la phase. Jamais sur l'état physique.
const probes=['r29-confirm','r29-cancel','r29-both'];
async function probe(policy){
 const url=new URL('../web/mujoco/r29.js',import.meta.url);
 let code=read(url).toString();
 assert.equal(sha(code),'d4a22584eedf4ce57823b86e328542e40a2cf24f8601451dbcb374b9217d3f77');
 const patch=(anchor,value)=>{
   assert.equal(code.split(anchor).length,2);
   code=code.replace(anchor,value);
 };
 for(const name of ['recovery.js','r28.js'])patch("'./"+name+"'","'"+new URL(name,url).href+"'");
 if(policy!=='r29-cancel')patch('a.risk=diag.critical?(a.risk??0)+1:0;',`
     const feasible=diag.critical&&diag.best.post>0&&diag.release>-.07&&
        !diag.outside&&!diag.ambiguous&&!diag.best.collision;
     a.risk=feasible?(a.previousBest===diag.best.b?(a.risk??0)+1:1):0;
     a.previousBest=diag.best.b;`);
 if(policy!=='r29-confirm'){
   patch("const need=a.risk>=64",`if(!diag.critical)a.rejected=false;
     const need=!a.rejected&&a.risk>=64`);
   patch("if(a.phase==='Flexion'){\n     a.clear=",`
   if(a.phase==='Retour'&&elapsed()===0&&a.takeoff==null&&a.commit&&
      load>30&&other>30&&Math.abs(dot(delta(c,a.center),left))<.025){
     a.support=null;a.commit=false;a.rejected=true;a.risk=0;
     a.event='Transfert annulé sous charge bilatérale';
     enter('Station');
   }
   if(a.phase==='Flexion'){
     a.clear=`);
 }
 return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).Decision;
}
async function controller(policy,force){
 if(probes.includes(policy))return probe(policy);

 if(policy==='balance')return null;
 let Base=Recovery,s=read('web/mujoco/recovery.js').toString();
 function edit(key,val){assert.equal(s.split(key).length,2);s=s.replace(key,val)}
 if(force)edit('f=traction(p);','f=p.imposed??traction(p);');
 if(policy==='station')edit("if(a.phase==='Station'&&p.grab&&","if(false&&a.phase==='Station'&&p.grab&&");
 if(policy==='transfert')edit('a.peak=Math.max(a.peak,f[0]);','a.peak=Math.min(15,Math.max(a.peak,f[0]));');
 if(policy==='retain')edit("a.phase==='Retour' && a.landed>=40 && p.grab ? .09","a.phase==='Retour' ? .09");
 if(s!==read('web/mujoco/recovery.js').toString())Base=(await import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'))).Recovery;
 if(policy.startsWith('r29'))return (await import('../web/mujoco/r29.js')).Decision;
 if(['r26','station','transfert','retain'].includes(policy))return Base;
 assert(['r28','place','hold','transfer'].includes(policy));
 const Adaptive=createAdaptive(Base);
 if(policy!=='place')return Adaptive;
 return class extends Adaptive{
   reference(...args){
     const ref=super.reference(...args);
     if(ref.swing)ref.swing.splice(0,2,...this.memory.takeoff.slice(0,2));
     return ref;
   }
 };
}
class Bench extends Physics{
 apply(body,pt,F){
   if(this.push){assert(body===1&&!this.grab);return super.apply(body,pt,F)}
   assert(body===this.grab.body);super.apply(body,pt,this.imposed??F);
 }
}
function initialise(p,s){
 const {data:d,model:m}=p,b=Buffer.from(cp.native,'base64'),code=cp.config.spec;
 mj.mj_setState(m,d,Array.from(new Float64Array(b.buffer,b.byteOffset,b.byteLength/8)),code);
 assert.equal(Buffer.from(Float64Array.from(nativeState(p,code)).buffer).toString('base64'),cp.native);
 Object.assign(p,structuredClone({steps:8000,previousCom:cp.previousCom,reactions:cp.reactions,fallen:false}));
 // Covariance de l'état initial. La vitesse angulaire libre est dans le repère du corps.
 const a=(s.yaw||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
 if(a||s.dy){
   for(const v of [d.qpos,d.qvel,d.qacc_warmstart]){
     const [x,y]=v;v[0]=co*x-si*y;v[1]=si*x+co*y;
   }
   d.qpos[1]+=s.dy??0;
   const [w,x,y,z]=d.qpos.slice(3,7),c=Math.cos(a/2),k=Math.sin(a/2);
   d.qpos.set([c*w-k*z,c*x-k*y,c*y+k*x,c*z+k*w],3);
 }
 if(s.mu)for(let i=0;i<m.ngeom;i++)m.geom_friction[3*i]=s.mu;
 return a;
}
for(const spec of plan.cases){
 const {id,hand='L',cm,force,deg=0,ramp=.5,release=3.8,policy}=spec;
 assert(/^[a-zA-Z0-9_-]+$/.test(id)&&['L','R'].includes(hand)&&((force!=null)!==(cm!=null)));
 const dir=out+'/'+id;fs.mkdirSync(dir);
 const Ctl=await controller(policy,force);
 const p=new Bench(mj,xml),{data:d,model:m}=p;
 p.setMode('balance');m.opt.tolerance=1e-14;
 const ctl=Ctl?new Ctl(p,{action:['r28','place','r29',...probes].includes(policy)?'auto':policy.replace('r29-','')}):null;
 const angle=initialise(p,spec);
 if(ctl){ctl.memory=structuredClone(cp.controller);ctl.refresh([])}
 else syncKinematics(p);
 assert.equal(p.dt,dt);
 const body=hand==='L'?16:13,releaseAt=Math.round(hz*release);
 const shot=()=>Buffer.from(Float64Array.from(nativeState(p,cp.config.spec)).buffer).toString('base64');
 if(spec.preload){
   assert(Math.abs(spec.preload)===15&&p.steps===8000);
   const preparation=[];
   const prep=new Recovery(p);
   prep.memory=structuredClone(cp.controller);prep.refresh([]);
   ledger.preparation??=0;
   for(let j=0;j<120;j++){
     assert(ledger.preparation<plan.preparationBudget);
     p.push={body:1,remaining:dt,force:[0,spec.preload,0]};
     const pre={time:d.time,qpos:[...d.qpos],qvel:[...d.qvel]};
     prep.step(()=>{
       const check=auditEuler(p,pre);
       assert.equal(d.xfrc_applied[7],spec.preload);
       preparation.push({pre,check,loads:p.reactions.normalLoads,external:[...d.xfrc_applied],ctrl:[...d.ctrl]});
     });
     ledger.preparation++;
   }
   assert(!p.push&&!p.fallen);
   ctl.memory=structuredClone(prep.memory);prep.dispose();ctl.refresh([]);
   save(dir+'/preload.json.gz',preparation);
 }
 const initial=shot();save(dir+'/initial.json',{spec,native:initial,code:cp.config.spec});
 const J=new mj.DoubleBuffer(81),R=new mj.DoubleBuffer(81);
 const project=j=>[0,1,2].map(k=>{let v=0;for(let i=0;i<27;i++)v+=j.GetView()[k*27+i]*d.qvel[i];return v});
 const pose=i=>{
   const side={};
   for(const b of [7,10]){
     mj.mj_jacBody(m,d,J,R,b);
     side[b]={pos:origin(p,b),vel:project(J),w:project(R),yaw:Math.atan2(d.xmat[9*b+3],d.xmat[9*b]),clear:sole(p,b)};
   }
   mj.mj_energyPos(m,d);mj.mj_energyVel(m,d);
   return {i,side,t:d.time,c:vec(d.subtree_com,3),v:vec(d.subtree_linvel,3),H:vec(d.subtree_angmom,3),
     point:origin(p,body),tilt:tilt(p),pelvis:Math.acos(Math.max(-1,Math.min(1,d.xmat[9*4+8]))),
     omega:Math.hypot(...vec(d.qvel,3)),q:[...d.qpos],dq:[...d.qvel],energy:[...d.energy]};
 };
 const held=origin(p,body),theta=angle+deg*Math.PI/180,direction=[Math.cos(theta),Math.sin(theta),0];
 const rows=[],events=[],times=[];
 const run={id,spec,initialSHA:sha(initial),physical:0,complete:false};ledger.results.push(run);
 try{
  for(let i=0;i<4800;i++){
   if(i%800===0){update();assert(ledger.physical+800<=plan.budget&&ledger.elapsed<plan.secondes,'budget')}
   if(!i&&(cm||force))p.beginGrab(body,held);
   if(i===releaseAt){p.release();p.imposed=null}
   if(i<releaseAt&&p.grab){
    const u=smooth(i/(hz*ramp));
    const [amp,t,w,end]=spec.pulse??[0,0,1,0];
    const add=amp*(smooth((i/hz-t)/w)-smooth((i/hz-end)/w));
    if(force)p.imposed=direction.map(x=>x*(force*u+add));
    else p.moveGrab(held.map((x,j)=>x+direction[j]*(cm/100*u+add/100)));
   }
   const r=pose(i);
   let pause=0;
   function inspect(){
     const t=performance.now();
     r.points=readGroundReactions(p,r.t).points;
     r.check=auditEuler(p,{time:r.t,qpos:r.q,qvel:r.dq});
     pause=performance.now()-t;
   }
   const before=performance.now();
   if(ctl)ctl.step(inspect);else{p.step();inspect();syncKinematics(p)}
   times.push(performance.now()-before-pause);
   ledger.physical++;run.physical++;
   assert.equal(p.steps,8001+i+(spec.preload?120:0));
   const a=ctl?.memory,phase=a?.phase??'Équilibre';
   if(phase!==events.at(-1)?.phase)events.push({i,phase});
   const ext=Array.from(d.xfrc_applied.slice(6*body,6*body+6));
   if(force&&i<releaseAt)assert(ext.slice(0,3).every((f,k)=>f===p.imposed[k]&&f===a.force[k]));
   Object.assign(r,{force:ext.slice(0,3),external:ext,unassisted:d.qfrc_applied.every(x=>x===0)&&
     d.xfrc_applied.every((x,j)=>x===0||Math.floor(j/6)===body),loads:p.reactions.normalLoads,
     ctrl:[...d.ctrl],torque:[...d.qfrc_actuator],phase,abort:a?.abort,cop:a?.cop,decision:ctl?.diagnostic});
   rows.push(r);
   if((i+1)%800===0)save(dir+'/trace-'+(i+1)+'.json.gz',rows.slice(-800));
  }
  const terminal=pose(4800);save(dir+'/terminal.json',terminal);
  const summary=judge(prefix,rows,terminal,releaseAt,spec);
  const sum=times.reduce((a,b)=>a+b);times.sort((a,b)=>a-b);
  const timing={ms:sum,rtf:6000/sum,quantilesUs:[.5,.95,.99].map(q=>1000*times[Math.ceil(q*times.length)-1])};
  Object.assign(run,{complete:true,events,...summary,finalSHA:sha(shot()),timing,forceSHA:sha(Buffer.from(Float64Array.from(rows.flatMap(r=>r.force)).buffer))});
  save(dir+'/result.json',run);
  const {verdict,kind,final,extrema:e,step,fall,violations,issues}=run.report;
  console.log(id,verdict,kind,final.stableMs,e.maxSaturationMs,step.advanceMM.toFixed(2),fall.fallenAt,JSON.stringify(violations),issues);
 }catch(e){run.error=String(e);throw e}
 finally{update();J.delete();R.delete();ctl?.dispose();p.dispose()}
}
function judge(prefix,rows,terminal,releaseAt,spec){
 // Côté déterminé exclusivement par la charge des 50 dernières ms de la
 // fenêtre de réponse, comme dans la contre-lecture aveugle R28.
 const first=rows.findIndex(r=>Math.hypot(...r.force)>8&&[r.v,r.c.map((x,k)=>x-rows[0].c[k]+r.v[k]*Math.sqrt(r.c[2]/9.81))].some((v,j)=>
   v[0]*r.force[0]+v[1]*r.force[1]>0&&Math.hypot(v[0],v[1])>(j?.008:.02)));
 const support=rows.slice(Math.max(0,first)+360,Math.max(0,first)+400).reduce((s,r)=>s+(r.loads[7]??0)-(r.loads[10]??0),0)>=0?7:10;
 const align=r=>{
   const f=r.side[support],g=r.side[17-support];
   return Object.assign(r,{foot:f.pos,free:g.pos,fv:f.vel.slice(0,2),yaw:f.yaw,clear:g.clear,
     L:r.loads?.[support]??0,F:r.loads?.[17-support]??0});
 };
 const prior=support===7?prefix:prefix.map(r=>({...r,L:r.F,F:r.L,foot:r.free,free:r.foot}));
 const transformed=!!(spec.dy||spec.yaw||spec.mu||spec.preload);
 const report=reviewPhysical((transformed?[]:prior).concat(rows.map(align)),{support,releaseAt,terminal:align(terminal)});
 return {report,transformed};
}
