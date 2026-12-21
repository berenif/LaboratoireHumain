import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Balance} from '../../web/dist/balance.js';
import {GuidedBalance} from '../../web/dist/guided-balance.js';
import {simulate} from '../check-balance.mjs';
import {measureGesture} from '../check-pad.mjs';
import {plan, protocol, sha} from './plan.mjs';

// Même signature que check-pad, y compris les commandes du premier intervalle.
export function trace(hash,d){
  for(const x of [d.qpos,d.qvel,d.ctrl,d.xfrc_applied,d.qfrc_actuator])hash.update(x);
}

const observed=Base=>class extends Base {
  constructor(p,options,record){
    super(p,options);
    this.record=record;
  }
  step(inspect){
    super.step(inspect);
    trace(this.record.hash,this.p.data);
    this.record.ticks++;
    if(this.coordination?.state.weight>0)this.record.active++;
  }
};
const Reference=observed(Balance),Candidate=observed(GuidedBalance);

export function instrument(lab,mode,assistedPad=false){
  const Base=mode==='Balance'?Reference:Candidate;
  const record={ticks:0,active:0,hash:createHash('sha256')};
  function Controller(p,options){
    const c=new Base(p,{...options,guided:mode!=='disabled',assistedPad},record);
    assert.equal(!!c.coordination,mode==='GuidedBalance');
    return c;
  }
  return {lab:{...lab,Controller},end:()=>({
    ticks:record.ticks,active:record.active,trajectory:record.hash.digest('hex')
  })};
}

function verdict(r){
  return {fall:r.fall,falls:r.falls,rises:r.rises,nonfoot:r.nonfoot,getup:r.getup,steady:r.steady,
    walk:r.walking?.continuous??null,stop:r.stop.ok,quietS:r.stop.timeToQuiet,
    drift:r.stop.maxDrift,postDrift:r.stop.postDrift,excursion:r.stop.maxExcursion,lastLift:r.stop.lastLift,
    first:r.steps[0]?.foot??null,steps:r.steps.length,result:sha(JSON.stringify(r))};
}

export function fixed(lab,{job}){
  return plan.coordination.controllers.map(mode=>{
    const run=instrument(lab,mode);
    const [r]=simulate(run.lab,[{...job,sustained:true}],job.yaw,{adaptiveRecovery:protocol.adaptiveRecovery});
    return {...run.end(),...verdict(r)};
  });
}

export function pad(lab,{job,assist}){
  return plan.coordination.controllers.map(mode=>{
    const run=instrument(lab,mode,assist);
    const r=measureGesture(run.lab,job,assist,{adaptiveRecovery:protocol.adaptiveRecovery,trajectory:true});
    const result=run.end();
    assert.equal(result.trajectory,r.trajectorySHA256);
    return {...result,ok:r.ok,falls:r.falls,fall:r.measurement.fall,rises:r.rises,stop:r.measurement.stop,
      applied:r.applied,peak:r.measurement.peak,unavailable:r.solver.unavailable};
  });
}

export function getUp(lab,{degrees}){
  const {newtons,seconds,thenWalk}=protocol.getUp;
  return plan.coordination.controllers.map(mode=>{
    const run=instrument(lab,mode);
    const [fall,walk]=simulate(run.lab,[{degrees,newtons,seconds},thenWalk],0,{adaptiveRecovery:protocol.adaptiveRecovery});
    return {...run.end(),recovery:verdict(fall),...verdict(walk)};
  });
}
