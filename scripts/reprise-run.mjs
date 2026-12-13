// Local, single-use, closed-loop physical trajectories. No trajectory optimizer.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import * as ctl from '../web/mujoco/recovery.js';
import {nativeState} from './pull-step-restoration.mjs';
import {readGroundReactions} from './pull-native-horizon.mjs';
import {romMargins} from './pull-horizon-contract.mjs';
import {auditEuler} from './reprise-numeric.mjs';
import {sourcesForRun} from './reprise-sources.mjs';

const [out,mode='balance',amount='.25',side='L',prep='10',duration='6',input]=process.argv.slice(2);
const resume=input==='-'?null:input;
const start=800*Number(prep), end=start+800*Number(duration), amp=Number(amount);
const support=side==='L'?7:10, free=17-support, hand=side==='L'?16:13, s=support===7?-1:1;
const short=start<8000;
assert(out && ['balance','recovery'].includes(mode) && ['L','R'].includes(side));
assert(Number.isInteger(end)&&Number.isInteger(start)&&start>=1600&&end>start&&end<=(short?6400:12800));
assert(amp>=0&&amp<=2);
const releaseAt=process.argv[9]===undefined?3040:Math.round(Number(process.argv[9])*800);
assert(Number.isInteger(releaseAt)&&releaseAt>=400&&releaseAt<=3040);
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources=sourcesForRun();
const xml=fs.readFileSync('web/dist/humanoid.xml','utf8'), mj=await load(), p=new Physics(mj,xml);
const {data:d,model:m}=p, spec=mj.mjtState.mjSTATE_INTEGRATION.value;
assert.equal(p.dt,.00125);assert.equal(mj.mj_stateSize(m,spec),233);assert.equal(mj.mj_versionString(),'3.17.0');
if(process.env.R26_TIGHT==='1')m.opt.tolerance=1e-14;
const config={tolerance:m.opt.tolerance,mode,amp,side,start,end,spec,engine:mj.mj_versionString(),node:process.version,sources};
const encode=a=>Buffer.from(Float64Array.from(a).buffer).toString('base64');
const decode=t=>{const b=Buffer.from(t,'base64');return Array.from(new Float64Array(b.buffer,b.byteOffset,b.length/8))};
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v);
const save=(name,obj)=>{
 const file=out+'/'+name, bytes=name.endsWith('.gz')?gzipSync(json(obj),{level:2}):json(obj)+'\n';
 fs.writeFileSync(file+'.partial',bytes);fs.renameSync(file+'.partial',file);
 if(name!=='ledger.json')ledger.files[name]=sha(bytes);
};
const ledger={config,resume:resume||null,live:0,predictions:0,cap:end,deadlineSeconds:90,complete:false,files:{}};
let ref=null,controller=null;
p.setMode('balance');
if(mode==='recovery')controller=new ctl.Recovery(p);
config.tolerance=m.opt.tolerance;
if(releaseAt!==3040)config.releaseAt=releaseAt;
const shot=()=>({config,steps:p.steps,native:encode(nativeState(p,spec)),grab:p.grab,ref,previousCom:p.previousCom,
 reactions:p.reactions,fallen:p.fallen,controller:controller?.memory});
if(resume){
 const cp=JSON.parse(gunzipSync(fs.readFileSync(resume)));
 // V01–V06 saved all integration values but the first reader refreshed
 // FK alone. Recognize only that exact writer and pin every dynamics input.
 const writer=cp.config.sources['scripts/reprise-run.mjs'];
 if(writer==='270bf3fb3330ee1201f57051fe4825e6e85fae7d8f54cb393a9834fba7471111'){
   ledger.legacyWriter=writer;
   for(const f of ['scripts/reprise-numeric.mjs','web/mujoco/recovery.js','web/dist/engine.js',
       'web/dist/vendor/mujoco.wasm','web/dist/humanoid.xml'])assert.equal(cp.config.sources[f],sources[f]);
   cp.config.sources=sources;
 }
 assert(Number.isInteger(cp.steps)&&cp.steps>0&&cp.steps<end,'Invalid resume time');
 assert.deepEqual(cp.config,config);
 ledger.resumeSHA=sha(fs.readFileSync(resume));
 mj.mj_setState(m,d,decode(cp.native),spec);
 Object.assign(p,{steps:cp.steps,grab:cp.grab,previousCom:cp.previousCom,reactions:cp.reactions,fallen:cp.fallen});
 ref=cp.ref;if(controller)controller.memory=cp.controller;
 if(controller)controller.refresh([]);else ctl.syncKinematics(p);
 assert.equal(shot().native,cp.native);
}
fs.mkdirSync(out);save('ledger.json',ledger);
fs.copyFileSync('web/mujoco/recovery.js',out+'/controller.js');
ledger.files['controller.js']=sha(fs.readFileSync(out+'/controller.js'));
const t0=performance.now();
const J=new mj.DoubleBuffer(81), R=new mj.DoubleBuffer(81);
const summaries=[], traces=[], flux=[], audits={}, failures={}, events=[];
let previousPhase='', lost=0, saturation=0, stable=0, unload=0, clear=0, receive=0;
let trigger=null, launching=null, flight=null, travel=0, reaction, pre, check, beforeFoot;
let maxTilt=0,maxDrift=0,minROM=Infinity,minJoint,peakForce=0,maxLoad=0,maxClear=-1,minLoad=Infinity;
const fail=(key,i=p.steps)=>{failures[key]??=i-start};
const smooth=x=>x>=1?1:x*x*x*(10+x*(6*x-15));
const pose=()=>{
 mj.mj_jacBody(m,d,J,R,support);
 const jac=J.GetView();let vy=0,vx=0;
 for(let j=0;j<27;j++){vy+=jac[j+27]*d.qvel[j];vx+=jac[j]*d.qvel[j]}
 return {i:p.steps-start,c:ctl.vec(d.subtree_com,3),v:ctl.vec(d.subtree_linvel,3),foot:ctl.origin(p,support),
 free:ctl.origin(p,free),fv:[vx,vy],yaw:Math.atan2(d.xmat[support*9+3],d.xmat[support*9]),
 tilt:ctl.tilt(p),omega:Math.hypot(...ctl.vec(d.qvel,3)),clear:ctl.sole(p,free)};
};
function inspect(){
 reaction=readGroundReactions(p,pre.time);
 assert.deepEqual(reaction.normalLoads,p.reactions.normalLoads);
 if(!short){
  check=auditEuler(p,pre);
  for(const [k,v] of Object.entries(check))if(typeof v==='number')audits[k]=Math.max(audits[k]??0,v);
  if(!check.passed){
   if(failures.numeric===undefined)save('numeric-fault.json.gz',{check,pre,post:shot(),acc:[...d.qacc],constraint:[...d.qfrc_constraint],reaction});
   fail('numeric');
  }
 }
}
function windowReport(i){
 const a=flux[i],b=flux[i+400];if(!a||!b||!flux[i-40])return;
 const y=(x,z)=>s*(-Math.sin(a.yaw)*x+Math.cos(a.yaw)*z);
 const relative=o=>y(o.c[0]-o.foot[0],o.c[1]-o.foot[1]);
 const lateral=o=>y(o.v[0]-o.fv[0],o.v[1]-o.fv[1]);
 const mean=(k,j)=>flux.slice(k-40,k).reduce((sum,r)=>sum+r[j],0)/40;
 const g={i,mm:1e3*s*(b.c[1]-a.c[1]),relMM:1e3*(relative(b)-relative(a)),v:s*b.v[1],relV:lateral(b),
  deg0:a.tilt*180/Math.PI,deg:b.tilt*180/Math.PI,omega:b.omega,N0:mean(i,'L'),N:mean(i+400,'L'),freeN:mean(i+400,'F')};
 g.terminal=g.mm>=5&&g.relMM>=5&&g.v>=0&&g.relV>=0&&g.deg<=g.deg0&&g.omega<=.2&&g.N>g.N0&&g.N>g.freeN;
 g.passed=g.terminal&&Object.values(failures).every(t=>t>i+400);
 return g;
}
function flush(){
 if(traces.length){save('trace-'+p.steps+'.json.gz',traces);traces.length=0}
 save('checkpoint-'+p.steps+'.json.gz',shot());save('ledger.json',ledger);
}
try{
 let x=pose();const offset=p.steps;
 while(p.steps<end){
  const n=p.steps-start;
  if(n===0){
   const point=ctl.origin(p,hand);
   ref={point,foot:x.foot,com:x.c};
   if(amp)p.beginGrab(hand,point);
  }
  if(n>=0 && n<releaseAt && amp)p.moveGrab([ref.point[0]+amp*smooth(n/400),...ref.point.slice(1)]);
  if(n===releaseAt)p.release();
  pre={time:d.time,qpos:[...d.qpos],qvel:[...d.qvel]};
  beforeFoot=x;
  if(controller)controller.step(inspect);else {p.step();inspect();ctl.syncKinematics(p)}
  ledger.live=p.steps-offset;
  const L=reaction.normalLoads[support]??0,F=reaction.normalLoads[free]??0;
  const force=ctl.vec(d.xfrc_applied,6*hand);
  const phase=controller?.memory?.phase??mode;
  if(phase!==previousPhase){events.push({n,phase});previousPhase=phase}
  const a=beforeFoot;Object.assign(a,{L,F,force,phase});
  if(n>=-40)flux[n]=a;
  x=pose();flux[n+1]=x;
  if(!resume && n>=0 && trigger===null && force[0]>8 && force[0]>Math.abs(force[1]) &&
    (a.v[0]>.02||a.c[0]-ref.com[0]+a.v[0]*Math.sqrt(a.c[2]/9.81)>.008))trigger=n;
  let rom=Infinity,joint;
  for(const j of p.joints){
   const q=d.qpos[j.q],lo=m.jnt_range[2*j.j],hi=m.jnt_range[2*j.j+1],margin=Math.min(q-lo,hi-q);
   if(margin<rom){rom=margin;joint=j.name}
   assert(Math.abs(d.ctrl[j.a])<=1 && Math.abs(d.qfrc_actuator[j.v]-d.ctrl[j.a]*j.gear)<=128*Number.EPSILON*j.gear);
  }
  assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0)&&d.qfrc_applied.every(x=>x===0));
  assert(!p.grab||p.grab.body===hand);
  assert(d.xfrc_applied.every((v,k)=>v===0||(Math.floor(k/6)===p.grab?.body&&k%6<3)));
  assert(p.lastForce<=180+128*Number.EPSILON*180);
  if(p.steps>800){
   if(rom<minROM){minROM=rom;minJoint=joint}
   if(rom<0)for(const j of p.joints){
    const z=romMargins(d.qpos[j.q],d.qvel[j.v],...m.jnt_range.slice(2*j.j,2*j.j+2));
    if(Math.min(z.lower,z.upper)<0)fail('ROM-'+j.name);
   }
   if(reaction.supportedBodies.some(b=>b!==7&&b!==10))fail('nonfoot');
   maxTilt=Math.max(maxTilt,x.tilt*180/Math.PI);
   if(maxTilt>=20)fail('tilt');
   if(p.fallen)fail('fall');
   lost=L<1?lost+1:0;if(lost>=20)fail('support');
   saturation=d.ctrl.some(v=>Math.abs(v)>=1)?saturation+1:0;if(saturation>=200)fail('saturation');
   if(n<0&&(L<=1||F<=1))fail('stance');
  }
  if(n>=0){
   maxDrift=Math.max(maxDrift,Math.hypot(x.foot[0]-ref.foot[0],x.foot[1]-ref.foot[1])*1000);
   if(maxDrift>=25)fail('drift');
   peakForce=Math.max(peakForce,p.lastForce);
   maxLoad=Math.max(maxLoad,L);minLoad=Math.min(minLoad,F);maxClear=Math.max(maxClear,a.clear);
   unload=F<15&&L>100?unload+1:0;
   if(unload===60&&!launching)launching=n;
   clear=a.clear>=.008&&F<1?clear+1:0;
   if(clear===40&&!flight&&launching!==null)flight=n;
   if(!ledger.touchdown&&F<1&&a.clear>0){
    if(!ledger.takeoff)ledger.takeoff={n,x:a.free[0]};
    travel=Math.max(travel,a.free[0]-ledger.takeoff.x);
   }else if(!flight){delete ledger.takeoff;travel=0}
   receive=flight&&F>30?receive+1:0;
   if(receive===40)ledger.touchdown??={n,travel};
   stable=n>=releaseAt && L>30&&F>30&&a.tilt<.2&&Math.hypot(...a.v)<.03?stable+1:0;
  }
  const row={...a,t:pre.time,unassisted:true,external:Array.from(d.xfrc_applied.slice(6*hand,6*hand+6)),
   nextROM:rom,joint,q:pre.qpos,dq:pre.qvel,ctrl:[...d.ctrl],torque:[...d.qfrc_actuator],points:reaction.points,
   grab:p.grab?{target:p.grab.target,point:p.grab.previous,local:p.grab.local}:null,check};
  if(!short||n%8===0)traces.push(row);
  if(n%80===0&&n>=-80)summaries.push([n,phase,...[a.c[0]*1000,a.c[1]*1000,a.v[1]*1000,L,F,a.tilt*57.296,a.omega,rom*57.296,a.clear*1000,force[0],a.free[0]*1000].map(v=>+v.toFixed(2)),joint]);
  if(p.steps%800===0||p.steps===start+240){
   flush();if(performance.now()-t0>90000)throw Error('Wall budget');
  }
 }
 flush();
 const transfer=trigger!==null?windowReport(trigger):null;
 const result={partial:!!resume,live:ledger.live,predictions:0,mode,amp,side,trigger,events,failures,transfer,fixed:windowReport(240),
  maxTilt,maxDrift,minROMdeg:minROM*180/Math.PI,minJoint,peakForce,maxLoad,minLoad,maxClearMM:maxClear*1000,
  launching,flight,advanceMM:travel*1000,landing:ledger.touchdown,stable,finalSpeed:Math.hypot(...x.v),fallen:p.fallen,
  // Only the offline reviewer can qualify a complete, intact trajectory.
  qualified:false,requiresReview:true,elapsed:(performance.now()-t0)/1000,audits,
  finalPose:x,finalSHA:sha(shot().native)};
 save('summary.json',result);save('samples.json',summaries);
 console.log(json(result));
 ledger.complete=true;
} catch(error){
 ledger.live=p.steps-(resume?JSON.parse(gunzipSync(fs.readFileSync(resume))).steps:0);
 ledger.error=String(error);save('abort.json.gz',{pre,post:shot(),reaction,check,failures});throw error;
} finally {
 save('ledger.json',ledger);controller?.dispose();J.delete();R.delete();p.dispose();
}
