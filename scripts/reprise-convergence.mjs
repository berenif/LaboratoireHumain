// Local one-interval sensitivity analysis. Each clone is initialized once from
// all 233 integration fields. No pose is supplied during any integration.
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,add,sub,mul,cross} from '../web/dist/engine.js';
import {Recovery,vec,syncKinematics} from '../web/mujoco/recovery.js';
import {readGroundReactions} from './pull-native-horizon.mjs';
import {sha,nativeState} from './pull-step-restoration.mjs';
import {auditEuler} from './reprise-numeric.mjs';
import {verifySources} from './reprise-evidence.mjs';

const read=f=>fs.readFileSync(join(process.argv[2],f));
const unzip=f=>JSON.parse(gunzipSync(read(f)));
const cp=unzip('checkpoint-8240.json.gz'),fault=unzip('numeric-fault.json.gz');
const {config:{amp,spec}}=cp;
verifySources(cp.config.sources);
assert(cp.steps===8240&&amp===1.8&&cp.grab.body===16&&fault.post.steps===8504);
assert.deepEqual(cp.config,fault.post.config);
const mj=await load(),xml=fs.readFileSync('web/dist/humanoid.xml','utf8');
const p=new Physics(mj,xml),m=p.model,d=p.data;
p.setMode('balance');
const ctl=new Recovery(p);
const bytes=Buffer.from(cp.native,'base64');
mj.mj_setState(m,d,Array.from({length:233},(_,i)=>bytes.readDoubleLE(8*i)),spec);
Object.assign(p,{steps:cp.steps,grab:cp.grab,previousCom:cp.previousCom,reactions:cp.reactions,fallen:cp.fallen});
ctl.memory=cp.controller;
ctl.refresh([]);
let physical=0;
while(p.steps<8503){
  const u=Math.min((p.steps-8000)/400,1);
  p.moveGrab([cp.ref.point[0]+amp*(u*u*u*(10+u*(6*u-15))),...cp.ref.point.slice(1)]);
  ctl.step();
  physical++;
}
const state=nativeState(p,spec);
assert.equal(d.time,fault.pre.time);
assert.deepEqual([...d.qpos],fault.pre.qpos);
assert.deepEqual([...d.qvel],fault.pre.qvel);
ctl.step();
physical++;
const encode=x=>Buffer.from(Float64Array.from(x).buffer).toString('base64');
assert.equal(encode(nativeState(p,spec)),fault.post.native,'Reference replay mismatch');
const controls=[...d.ctrl],wrench=[...d.xfrc_applied],h=p.dt;
assert(controls.every(x=>Math.abs(x)<=1)&&wrench.every((x,i)=>x===0||(i>=96&&i<99)));
const body=p.names[9],iterations=m.opt.iterations,solver=m.opt.solver.value??m.opt.solver;
ctl.dispose();
p.dispose();

const zeros=()=>[0,0,0];
const norm=v=>Math.hypot(...v);
function trial(n,tolerance=1e-14,limit=iterations){
  const a=new Physics(mj,xml),m=a.model,d=a.data,dt=h/n;
  try {
    m.opt.timestep=dt;
    m.opt.iterations=limit;
    m.opt.tolerance=tolerance;
    mj.mj_setState(m,d,state,spec);
    assert.deepEqual(nativeState(a,spec),state);
    d.ctrl.set(controls);
    d.xfrc_applied.set(wrench);
    const mass=mj.mj_getTotalmass(m),weight=mul([...m.opt.gravity],mass);
    const momentum=()=>{
      syncKinematics(a);
      const c=vec(d.subtree_com,3),P=mul(vec(d.subtree_linvel,3),mass);
      return {c,P,L:add(vec(d.subtree_angmom,3),cross(c,P))};
    };
    const before=momentum();
    let ground=zeros(),external=zeros(),moment=zeros(),peak=0,ratio=null;
    const iters=[],loads=[];
    for(let i=0;i<n;i++){
      const time=d.time;
      mj.mj_step(m,d);
      physical++;
      if(n===1)ratio=auditEuler(a,fault.pre).velocityRatio;
      iters.push(Math.max(...d.solver_niter));
      const {points}=readGroundReactions(a,time);
      const force=points.reduce((s,x)=>add(s,x.forceWorld),zeros());
      const contacts=points.reduce((s,x)=>add(s,cross(x.position,x.forceWorld)),zeros());
      const hand=vec(wrench,96);
      const rest=add(cross(vec(d.subtree_com,3),weight),cross(vec(d.xipos,48),hand));
      moment=add(moment,mul(add(rest,contacts),dt));
      external=add(external,mul(add(weight,hand),dt));
      ground=add(ground,mul(force,dt));
      peak=Math.max(peak,force[2]);
      loads.push(points.map(x=>[x.body,x.load]));
    }
    const after=momentum(),impulse=add(external,ground);
    const deficitP=sub(sub(after.P,before.P),impulse),deficitL=sub(sub(after.L,before.L),moment);
    const same=encode(nativeState(a,spec))===fault.post.native;
    return {n,dt,tolerance,limit,iters,loads,ground,impulse,moment,peak,ratio,same,
      deficitP,deficitL,normP:norm(deficitP),normL:norm(deficitL)};
  }finally{a.dispose()}
}
const ref=trial(1);
assert(ref.same&&ref.ratio===fault.check.velocityRatio);
const time=[ref,trial(2),trial(4),trial(8)];
const tolerance=[trial(1,1e-8),trial(1,1e-12),trial(1,1e-16),trial(1,1e-14,1)];
const delta=(a,b)=>Math.abs(a.ground[2]-b.ground[2]);
const differences=time.slice(1).map((x,i)=>delta(x,time[i]));
const sensitivityH=delta(ref,time.at(-1)),sensitivityTolerance=delta(ref,tolerance[2]);
assert(physical<=300);
console.log(JSON.stringify({checkpointSHA:sha(read('checkpoint-8240.json.gz')),faultSHA:sha(read('numeric-fault.json.gz')),
  node:process.version,engine:mj.mj_versionString(),body,solver,physical,predictions:0,
  time,tolerance,differences,sensitivityH,sensitivityTolerance,
  hypothesis:sensitivityH>sensitivityTolerance},null,2));
