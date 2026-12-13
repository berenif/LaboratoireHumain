// Banc non interactif. Les variantes instrumentées partent du fichier R26
// d'origine. Le paquet distribué ne charge ni ces sondes ni un checkpoint.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,cross,sub} from '../web/dist/engine.js';
import {vec,origin,sole,tilt} from '../web/mujoco/recovery.js';
import {nativeState} from './pull-step-restoration.mjs';
import {readGroundReactions} from './pull-native-horizon.mjs';
import {auditEuler} from './reprise-numeric.mjs';
import {verifySources} from './reprise-evidence.mjs';
import {reviewPhysical} from './r28-verdict.mjs';
import {solveInverse} from '../web/mujoco/r28-inverse.js';
const read=f=>fs.readFileSync(f), sha=b=>createHash('sha256').update(b).digest('hex');
const unpack=f=>JSON.parse(gunzipSync(read(f)));
const save=(f,o)=>{
 const data=JSON.stringify(o,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v);
 fs.writeFileSync(f+'.partial',f.endsWith('.gz')?gzipSync(data,{level:1}):data+'\n');
 fs.renameSync(f+'.partial',f);
};
const [out,manifest,path='../preuves/prefix']=process.argv.slice(2);
const plan=JSON.parse(read(manifest)),root='web/mujoco/',file='checkpoint-8000.json.gz';
const cp=unpack(path+'/'+file),xml=read('web/dist/humanoid.xml').toString();
assert(cp.steps===8000&&cp.grab===null&&cp.controller.phase==='Station');
verifySources(cp.config.sources);
const mj=await load(),hz=800,dt=1/hz;
assert.equal(mj.mj_versionString(),'3.17.0');
const prefix=[];
for(let n=800;n<=8000;n+=800)prefix.push(...unpack(path+'/trace-'+n+'.json.gz'));
assert.equal(prefix.length,8000);
const prefixByFoot={7:prefix,10:prefix.map(r=>({...r,L:r.F,F:r.L,foot:r.free,free:r.foot}))};
const sources=['scripts/r28-lab.mjs','scripts/r28-verdict.mjs','scripts/reprise-numeric.mjs',
 'scripts/pull-native-horizon.mjs',root+'recovery.js',root+'r28-inverse.js',root+'r28.js','web/dist/engine.js',
 'web/dist/humanoid.xml','web/dist/vendor/mujoco.wasm','web/dist/vendor/mujoco.js'].filter(f=>fs.existsSync(f));
const ledger={plan,sourceSHA:{},prefixSHA:sha(read(path+'/'+file)),engine:mj.mj_versionString(),
 node:process.version,physical:0,predictions:0,results:[],started:new Date()};
assert(plan.hypothesis&&plan.reserved&&plan.criteria&&plan.maxLive>=4800*plan.cases.length&&plan.deadlineSec>0);
fs.mkdirSync(out);fs.mkdirSync(out+'/sources');
for(const f of sources){
 ledger.sourceSHA[f]=sha(read(f));
 if(/r28-.*mjs|mujoco\/.*js/.test(f))fs.copyFileSync(f,out+'/sources/'+f.split('/').at(-1));
}
const started=performance.now();
const update=()=>{ledger.elapsed=(performance.now()-started)/1e3;save(out+'/registre.json',ledger)};
update();
const smooth=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(6*u-15));
const r26=read(root+'recovery.js').toString();
const inject=(s,key,val)=>{assert.equal(s.split(key).length,2,key);return s.replace(key,val)};
async function controller(spec,dir){
 let src=r26;
 if(spec.policy==='station')src=inject(src,"if(a.phase==='Station'&&p.grab&&","if(false&&a.phase==='Station'&&p.grab&&");
 if(spec.policy==='transfert')src=inject(src,'a.peak=Math.max(a.peak,f[0]);','a.peak=Math.min(15,Math.max(a.peak,f[0]));');
 if(spec.force)src=inject(src,'f=traction(p);','f=p.imposed??traction(p);');
 if(spec.retreat)src=inject(src,'    return ref;',`
    // Ablation C. Demander un recul du CDM en fonction du bras de levier
    // horizontal équivalent de la traction, borné à 36 mm.
    if(a.support&&p.grab) {
      const pt=p.worldPoint(p.grab.body,p.grab.local);
      const moment=pt[2]*f[0]-(pt[0]-c[0])*f[2];
      ref.x-=smooth(dt/.35)*clamp(moment/(p.model.body_subtreemass[1]*9.81)-${spec.retreat},0,.036);
    }
    return ref;`);
 if(spec.inverse)src=inject(src,'const acc=t.solve();',`
      const q=this.inverse=this.solveInverse(p,t,f,a,ref);
      a.cop=q.cop;
      p.balance={com:c,velocity:v,support:feet[+(a.support===10)],tilt:tilt(p),saturated:q.active};
      return;`);
 fs.writeFileSync(dir+'/kernel.js',src);
 const {Recovery}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 if(spec.policy==='adaptive'){
   const Adaptive=(await import('../web/mujoco/r28.js')).createAdaptive(Recovery);
   if(!spec.lessBack)return Adaptive;
   // Sensibilité exploratoire après le gel. Ne change que la référence
   // sagittale lorsque le poids est porté par une seule jambe.
   return class extends Adaptive{
     reference(...args){
       const r=super.reference(...args);
       r.x+=spec.lessBack*r.full;
       return r;
     }
   };
 }
 return Recovery;
}
// Le banc remplace uniquement la force externe de la saisie par une série
// prédéclarée. Un seul Physics.apply au point matériel, aucun terme de ressort
// ajouté à cette série. La commande connaît la même force que le solveur.
class ForceBench extends Physics {
 apply(body,pt){
   assert(this.imposed&&body===this.grab.body&&!this.push);
   super.apply(body,pt,this.imposed);
   this.lastForce=Math.hypot(...this.imposed);
 }
}
for(const spec of plan.cases){
 const {id,hand='L',cm,force,deg=0,ramp=.5,release=3.8}=spec;
 assert(/^[a-zA-Z0-9_-]+$/.test(id)&&['L','R'].includes(hand)&&!!force!==!!cm);
 const dir=out+'/'+id;fs.mkdirSync(dir);
 const Ctl=await controller(spec,dir);
 const p=new (force?ForceBench:Physics)(mj,xml),{data:d,model:m}=p;
 p.setMode('balance');
 const ctl=new Ctl(p,spec.options);ctl.solveInverse=solveInverse;
 const code=cp.config.spec,body=hand==='L'?16:13,releaseAt=Math.round(hz*release);
 const shot=()=>({spec,code,steps:p.steps,native:Buffer.from(Float64Array.from(nativeState(p,code)).buffer).toString('base64'),
   previousCom:p.previousCom,reactions:p.reactions,fallen:p.fallen,grab:p.grab,controller:ctl.memory});
 const buf=Buffer.from(cp.native,'base64');
 mj.mj_setState(m,d,Array.from(new Float64Array(buf.buffer,buf.byteOffset,buf.byteLength/8)),code);
 Object.assign(p,structuredClone({steps:8000,previousCom:cp.previousCom,reactions:cp.reactions,fallen:cp.fallen}));
 ctl.memory=structuredClone(cp.controller);ctl.refresh([]);
 assert.equal(shot().native,cp.native);
 assert.equal(p.dt,dt);
 const J=new mj.DoubleBuffer(81),R=new mj.DoubleBuffer(81);
 const project=j=>[0,1,2].map(k=>{let v=0;for(let i=0;i<27;i++)v+=j.GetView()[k*27+i]*d.qvel[i];return v});
 const pose=i=>{
   const side={};
   for(const b of [7,10]){
     mj.mj_jacBody(m,d,J,R,b);
     side[b]={pos:origin(p,b),vel:project(J),w:project(R),rot:[...d.xmat.slice(9*b,9*b+9)],
       yaw:Math.atan2(d.xmat[9*b+3],d.xmat[9*b]),clear:sole(p,b)};
   }
   return {i,side,t:d.time,c:vec(d.subtree_com,3),v:vec(d.subtree_linvel,3),H:vec(d.subtree_angmom,3),
     point:origin(p,body),tilt:tilt(p),omega:Math.hypot(...vec(d.qvel,3)),q:[...d.qpos],dq:[...d.qvel]};
 };
 const prescribed=[];
 if(spec.history){
   const source=out+'/../'+spec.history;
   const original=JSON.parse(read(source+'/result.json'));
   assert.equal(original.spec.release??3.8,release);
   for(let end=800;end<=4800;end+=800){
     const rows=unpack(source+'/trace-'+end+'.json.gz');
     for(const r of rows)prescribed.push(r.force.map((x,j)=>j===1&&hand!==(original.spec.hand??'L')?-x:x));
   }
   assert.equal(prescribed.length,4800);
   assert.equal(sha(Buffer.from(Float64Array.from(prescribed.flat()).buffer)),spec.historySHA);
   save(dir+'/input.json.gz',prescribed);
 }
 const held=origin(p,body),angle=deg/(180/Math.PI),direction=[Math.cos(angle),Math.sin(angle),0];
 const rows=[],events=[];
 let support=null,firstQPfailure=null,firstStop=null,post;
 const run={id,physical:0,complete:false};ledger.results.push(run);
 try{
  for(let i=0;i<4800;i++){
   if(i%800===0){
    update();assert(ledger.physical+800<=plan.maxLive&&ledger.elapsed<plan.deadlineSec,'budget');
    save(dir+'/checkpoint-'+i+'.json.gz',shot());
   }
   if(!i)p.beginGrab(body,held);
   if(i===releaseAt){p.release();p.imposed=null}
   if(i<releaseAt){
    const u=smooth(i/(hz*ramp));
    if(force){
      const inc=spec.pulse;
      const scale=force*u+(inc?inc[0]*(smooth((i/hz-inc[1])/inc[2])-smooth((i/hz-inc[3])/inc[2])):0);
      p.imposed=prescribed[i]??direction.map(x=>x*scale);assert(Math.hypot(...p.imposed)<=180);
    }else p.moveGrab(held.map((x,j)=>x+direction[j]*(cm/100*u)));
   }
   const r=pose(i);
   ctl.inverse=null;
   ctl.step(()=>{
     r.points=readGroundReactions(p,r.t).points;
     const contacts=d.contact;
     try{
       let j=0;
       for(let k=0;k<d.ncon;k++){
         const pt=contacts.get(k);
         try{
           if(m.geom_bodyid[pt.geom1]*m.geom_bodyid[pt.geom2]!==0)continue;
           mj.mj_contactForce(m,d,k,p.contactBuffer);
           if(p.contactBuffer.GetView()[0]>0)r.points[j++].frame=Array.from(pt.frame);
         }finally{pt.delete()}
       }
       assert.equal(j,r.points.length);
     }finally{contacts.delete()}
     r.check=auditEuler(p,{time:r.t,qpos:r.q,qvel:r.dq});
     if(!r.check.passed)save(dir+'/fault-'+i+'.json.gz',{post:shot(),check:r.check,acc:[...d.qacc],constraint:[...d.qfrc_constraint]});
   });
   ledger.physical++;run.physical++;
   const a=ctl.memory;
   support??=a.support;
   if(a.phase!==events.at(-1)?.phase)events.push({i,phase:a.phase});
   if(!p.command.length)firstStop??={i,reason:a.abort||a.phase};
   const ext=Array.from(d.xfrc_applied.slice(6*body,6*body+6));
   if(force&&i<releaseAt)assert(ext.slice(0,3).every((f,k)=>f===p.imposed[k]));
   Object.assign(r,{force:ext.slice(0,3),external:ext,unassisted:d.qfrc_applied.every(x=>x===0)&&
     d.xfrc_applied.every((x,j)=>x===0||Math.floor(j/6)===body),target:p.grab&&!force?p.grab.target:null,
     loads:p.reactions.normalLoads,ctrl:[...d.ctrl],torque:[...d.qfrc_actuator],requested:p.command.map(x=>x.requested),
     cop:p.command.length?a.cop:null,phase:a.phase,abort:a.abort,fallen:p.fallen,decision:ctl.assessment});
   if(ctl.inverse){
    const {ok,iterations,residual,normalLoads,forces}=ctl.inverse;
    r.qp={ok,iterations,residual,normalLoads,forces};
    if(!ok)firstQPfailure??=i;
   }
   rows.push(r);
   if((i+1)%800===0)save(dir+'/trace-'+(i+1)+'.json.gz',rows.slice(-800));
  }
  support??=hand==='L'?7:10;
  const align=r=>{
    const f=r.side[support],g=r.side[17-support];
    return Object.assign(r,{foot:f.pos,free:g.pos,fv:f.vel.slice(0,2),yaw:f.yaw,clear:g.clear,
     L:r.loads?.[support]??0,F:r.loads?.[17-support]??0});
  };
  post=align(pose(4800));rows.forEach(align);
  const end=shot();save(dir+'/checkpoint-4800.json.gz',end);save(dir+'/terminal.json',post);
  const report=reviewPhysical(prefixByFoot[support].concat(rows),{support,releaseAt,terminal:post});
  const impulse=[0,0,0],angular=[0,0,0],aboutCOM=[0,0,0],history=createHash('sha256');
  let work=0,moment=0,peakBeforeStop=0;
  for(const [i,r] of rows.entries()){
   const handVelocity=sub((rows[i+1]??post).point,r.point).map(x=>x*hz);
   const tau=cross(r.point,r.force),comTau=cross(sub(r.point,r.c),r.force);
   history.update(Buffer.from(Float64Array.from(r.force).buffer));
   moment=Math.max(moment,Math.hypot(...tau));
   if(i<(firstStop?.i??4800))peakBeforeStop=Math.max(peakBeforeStop,Math.hypot(...r.force));
   for(let j=0;j<3;j++){
    impulse[j]+=r.force[j]*dt;angular[j]+=tau[j]*dt;aboutCOM[j]+=comTau[j]*dt;
    work+=r.force[j]*handVelocity[j]*dt;
   }
  }
  const metrics={forceSHA:history.digest('hex'),impulse,angular,aboutCOM,work,moment,peakBeforeStop};
  const pass=report.passed&&firstQPfailure===null;
  Object.assign(run,{spec,complete:true,pass,report,firstQPfailure,firstStop,events,metrics,finalSHA:sha(end.native)});
  save(dir+'/result.json',run);
  const e=report.extrema;
  console.log(id,pass?'OK':report.verdict,report.kind,report.final.stableMs,e.maxSaturationMs,
    e.minROMdeg.toFixed(2),e.maxDrift.toFixed(2),JSON.stringify(report.violations),firstQPfailure,report.issues);
 }catch(e){
   ledger.physical+=p.steps-8000-run.physical;run.physical=p.steps-8000;
   run.error=String(e);save(dir+'/abort.json.gz',{shot:shot(),rows});throw e;
 }finally{update();J.delete();R.delete();ctl.dispose();p.dispose()}
}
