// Reconstruct M and unconstrained generalized forces for a saved anomaly.
// Reads only a disposable copy. No integration and no new contact solve.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';
import {auditSystem} from './reprise-numeric.mjs';
const bytes=fs.readFileSync(process.argv[2]+'/numeric-fault.json.gz');
const {pre,post,acc,constraint,check}=JSON.parse(gunzipSync(bytes));
const {config}=post;
const sha=b=>createHash('sha256').update(b).digest('hex');
for(const f of ['web/dist/humanoid.xml','web/dist/vendor/mujoco.wasm','scripts/reprise-numeric.mjs'])
  assert.equal(sha(fs.readFileSync(f)),config.sources[f]);
const mj=await load(),m=mj.MjModel.from_xml_string(fs.readFileSync('web/dist/humanoid.xml','utf8')),d=new mj.MjData(m);
assert.equal(mj.mj_versionString(),config.engine);
m.opt.tolerance=config.tolerance;
const buf=Buffer.from(post.native,'base64');
const state=Array.from({length:233},(_,i)=>buf.readDoubleLE(i*8));
// Retain applied inputs from the archived interval, replace only the analysis copy's
// t/q/v by their saved initial values. No state in the original run is changed.
const v=state.slice(29,56);
state.splice(0,56,pre.time,...pre.qpos,...pre.qvel);
mj.mj_setState(m,d,state,config.spec);
mj.mj_fwdPosition(m,d);mj.mj_fwdVelocity(m,d);mj.mj_fwdActuation(m,d);mj.mj_fwdAcceleration(m,d);
const mat=new mj.DoubleBuffer(27*27);
mj.mj_fullM(m,d,mat);
const M=[...mat.GetView()], D=[...m.dof_damping],h=m.opt.timestep,smooth=[...d.qfrc_smooth];
const reconstructed=auditSystem(M,D,h,pre.qvel,v,acc,smooth,constraint,[],[]);
for(const k of ['velocityErrorUpper','velocityRatio','massResidualUpper','implicitResidualUpper','conditionUpper'])
  assert.equal(reconstructed[k],check[k],k);
console.log(JSON.stringify({sourceSHA256:sha(bytes),M,D,h,smooth,constraint,v,v0:pre.qvel,
 time:pre.time,step:post.steps,velocityRatio:check.velocityRatio,stepsRun:0,contactSolves:0}));
mat.delete();d.delete();m.delete();
