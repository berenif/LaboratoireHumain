// Le calendrier et l'observateur vivent hors de la commande. Aucun pas
// n'est sauté après une chute et aucune pose n'est restaurée au lâcher.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Physics} from '../../web/dist/engine.js';
import {Balance} from '../../web/dist/balance.js';
import {BalanceMeter,balanceCriteria} from '../../web/dist/balance-meter.js';
import {orientStart,WalkTrial} from '../../web/dist/walk-trial.js';

export const directory='docs/evidence/p2';
export const plan=JSON.parse(readFileSync(directory+'/protocol.json'));
export const sha=data=>createHash('sha256').update(data).digest('hex');
const {hz,settleTicks,afterTicks}=plan;

export function walks(split){
  const {forcesN,yaw}=plan.walk;
  const {n,first,step,tickOffset}=plan.walk[split];
  return Array.from({length:n},(_,i)=>({
    degrees:first+step*i,yaw:yaw[i%yaw.length],newtons:forcesN[i%forcesN.length],
    seconds:(3200+(137*i+tickOffset)%800)/hz
  }));
}

export function pulls(split){
  return plan.v5[split].flatMap(([newtons,degrees,ticks])=>
    plan.v5.hands.flatMap(body=>plan.v5.intentions.map(intent=>
      ({newtons,degrees,ticks,body,intent}))));
}

function checkedStep(p,controller,q,expected,body,meter){
  const {data:d,steps,dt}=p,time=d.time;
  q.GetView().set(d.qpos);
  meter?.before(p);
  controller.step(meter?()=>meter.inspect(p):null);
  meter?.after(p,controller);
  assert.equal(p.data,d);
  assert.equal(p.steps,steps+1);
  assert.equal(p.resets,1);
  assert.equal(d.time,time+dt);
  assert(d.ctrl.every(x=>Math.abs(x)<=1));
  assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
  assert(d.qfrc_applied.every(x=>x===0));
  const applied=d.xfrc_applied;
  // Les deux sollicitations sont centrées sur le centre d'inertie
  // de leur segment. Aucun autre torseur extérieur n'est admissible.
  let error=0;
  for(let k=0;k<applied.length;k++){
    const i=k-6*body;
    const target=expected&&i>=0&&i<3?expected[i]:0;
    error=Math.max(error,Math.abs(applied[k]-target));
  }
  assert(error<=(p.grab?plan.v5.maxForceErrorN:0),'Effort extérieur différent');
  p.mj.mj_integratePos(p.model,q,d.qvel,dt);
  const position=q.GetView();
  assert(d.qpos.every((x,i)=>Math.abs(x-position[i])<1e-12),'Discontinuité de pose');
  return error;
}

export function simulateTrial({mj,xml,Controller=Balance,options={},body},settings,makeProgram){
  const p=new Physics(mj,xml);
  if(body)p.morphology=body;
  p.setMode('balance');
  orientStart(p,settings.yaw??0);
  const c=new Controller(p,{adaptiveRecovery:true,...options});
  const q=new mj.DoubleBuffer(p.model.nq);
  try{
    assert.equal(p.dt,1/hz);
    const program=makeProgram?makeProgram(p,settings):new WalkTrial(p,settings);
    const control=p.control;
    p.control=()=>{
      const v=p.data.qvel.slice();
      control();
      assert(p.data.qvel.every((x,i)=>x===v[i]),'Commande directe des vitesses');
    };
    for(let i=0;i<settleTicks;i++)checkedStep(p,c,q,null,0);
    const {data:d}=p;
    const ready=[7,10].every(id=>p.reactions.normalLoads[id]>30)&&!p.fallen;
    const start=sha(Buffer.concat([d.qpos,d.qvel].map(t=>Buffer.from(t.slice().buffer))));
    const meter=new BalanceMeter(p,program.axis);
    const trace=createHash('sha256'),forces=createHash('sha256');
    const duration=program.cut-settleTicks;
    let effort=0,saturated=0,maxError=0,activeTicks=0,rejected=0;
    const actions={},prior=new Float64Array(6);
    let maxArmRad=0,maxSlewRadS=0;
    for(let i=0;i<duration+afterTicks;i++){
      const active=i<duration;
      const done=program.prepare(p);
      const error=checkedStep(p,c,q,active?program.force:null,program.body??1,meter);
      maxError=Math.max(maxError,error);
      assert.equal(done,i+1===duration+afterTicks);
      if(c.correction?.active){
        assert(active,'Correction après la coupure');
        c.correction.delta.forEach((value,k)=>{
          maxArmRad=Math.max(maxArmRad,Math.abs(value));
          maxSlewRadS=Math.max(maxSlewRadS,hz*Math.abs(value-prior[k]));
          prior[k]=value;
        });
        assert(maxArmRad<=plan.v4.maxRad&&maxSlewRadS<=plan.v4.slewRadS+1e-12);
      }else prior.fill(0);
      if(active){
        for(let j=15;j<21;j++)effort+=d.ctrl[j]**2;
        if(p.balance?.saturated.length)saturated++;
        if(c.correction?.active)activeTicks++;
        if(c.correction?.reason==='solver')rejected++;
        const action=c.intent?.action;
        if(action)actions[action]=(actions[action]??0)+1;
      }
      trace.update(d.qpos).update(d.qvel).update(d.ctrl);
      forces.update(d.xfrc_applied);
      program.observe?.(p);
    }
    const m=meter.snapshot();
    assert(m.complete&&meter.released===duration);
    const {walk,stop}=balanceCriteria(m);
    return {
      ready,start,forceHash:forces.digest('hex'),maxError,trace:trace.digest('hex'),
      walk:m.walk,stop:m.stop,failed:Object.entries({...walk,...stop}).filter(([,v])=>!v).map(([k])=>k),
      steps:m.steps,progressM:m.progress,driftM:m.drift,peakMM:m.peak,
      quietS:m.calm,fall:m.fall,other:m.other,unavailable:m.solver.unavailable,
      saturation:saturated/duration,armEffort:effort/duration,
      activeTicks,rejected,maxArmRad,maxSlewRadS,
      walking:m.walking,postDriftM:m.postDrift,excursionM:m.excursion,lastLiftS:m.lastLift,
      ...(makeProgram?{actions,...program.measures}:{}),
    };
  }finally{q.delete();c.dispose();p.dispose()}
}
