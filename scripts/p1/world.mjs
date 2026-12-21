import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Physics} from '../../web/dist/engine.js';
import {tilt,vec} from '../../web/dist/recovery.js';
import {terrainXML} from '../../web/dist/terrain.js';
import {trace} from './measure.mjs';
import {plan} from './plan.mjs';

export const feet=[7,10],hz=plan.hz;
export const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const axis=degrees=>[Math.cos(degrees*Math.PI/180),Math.sin(degrees*Math.PI/180),0];
export const force=(degrees,newtons)=>axis(degrees).map(x=>x*newtons);
export const other=p=>p.reactions.supportedBodies.some(b=>!feet.includes(b));
export const calm=p=>!p.fallen&&!other(p)&&feet.every(b=>p.reactions.normalLoads[b]>30)
  &&tilt(p)<.2&&Math.hypot(...vec(p.data.subtree_linvel,3))<.03;
export const down=p=>p.fallen||p.data.xpos[8]<.9&&(other(p)||p.data.xmat[17]<.5);

// Un seul intégrateur, mêmes contrôles de continuité que check-balance.
// L'observateur reçoit les contacts résolus avant le rafraîchissement,
// puis la pose suivante par retour de step().
export function world(lab,{terrain,yaw=0,Controller=lab.Controller,options={}}={}){
  const {mj,xml,assets}=lab;
  const p=new Physics(mj,terrain?terrainXML(xml,terrain):xml);
  if(terrain)p.terrain=terrain;
  p.setMode('balance');
  const {data:d,model:m}=p;
  if(yaw){
    const half=yaw*Math.PI/360;
    d.qpos.set([Math.cos(half),0,0,Math.sin(half)],3);
    p.forward();
  }
  const c=new Controller(p,{assets,adaptiveRecovery:false,...options});
  const q=new mj.DoubleBuffer(m.nq),hash=createHash('sha256');
  const control=p.control;
  p.control=()=>{
    const velocity=d.qvel.slice();
    control.call(p);
    assert(d.qvel.every((v,k)=>v===velocity[k]),'Commande directe des vitesses');
  };
  assert.deepEqual([...m.opt.gravity],[0,0,-9.81]);
  assert.equal(p.dt,1/hz);
  function step(inspect){
    const t=d.time,n=p.steps;
    const body=p.grab?.body??p.push?.body??null,effort=p.push?.force?.slice();
    q.GetView().set(d.qpos);
    c.step(inspect);
    assert.equal(p.steps,n+1);
    assert.equal(d.time,t+p.dt);
    assert.equal(p.resets,1);
    assert.equal(p.data,d);
    assert(d.ctrl.every(x=>Math.abs(x)<=1));
    assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
    assert(d.qfrc_applied.every(x=>x===0));
    assert(d.xfrc_applied.every((x,j)=>Math.floor(j/6)===body?Number.isFinite(x):x===0));
    if(effort){
      const start=body*6;
      assert(d.xfrc_applied.subarray(start,start+6).every((x,k)=>x===(effort[k]??0)));
    }
    mj.mj_integratePos(m,q,d.qvel,p.dt);
    const expected=q.GetView();
    assert(d.qpos.every((x,i)=>Math.abs(x-expected[i])<1e-12),'Discontinuité de pose');
    trace(hash,d);
  }
  return {p,c,step,signature:()=>hash.copy().digest('hex'),
    dispose(){q.delete();c.dispose();p.dispose()}};
}
