import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {Physics,add,mul} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import {AdaptedStep} from '../web/dist/r30.js';
import load from '../web/dist/vendor/mujoco.js';

const mj=await load(),xml=read('web/dist/humanoid.xml','utf8');
const hash=b=>createHash('sha256').update(b).digest('hex');
const evidence=s=>JSON.parse(read('docs/evidence/r30-'+s+'.json'));

test('moteur et commandes gelés, bilans et témoins traçables',()=>{
 assert.equal(mj.mj_versionString(),'3.17.0');
 for(const [file,digest] of Object.entries(evidence('sources').source)){
  if(file.startsWith('web/dist/'))assert.equal(hash(read(file)),digest,file);
 }
 for(const [name,sha] of Object.entries({
  engine:'8e6f0383161a0506f510b236b1d1e262be8efef327710d3d6ea441aea02d7d40',
  recovery:'a5d5b9f55d69f01203b27206558343baee51536825afac9c8ad7d8477865ada2',
  r29:'d4a22584eedf4ce57823b86e328542e40a2cf24f8601451dbcb374b9217d3f77',
  r30:'840ab88e83c0e5c3911cdba28b1d374b8646a7e87e5facf615bf6439f625ffe7'
 }))for(const dir of ['mujoco','dist'])assert.equal(hash(read('web/'+dir+'/'+name+'.js')),sha);
 for(const set of ['A','B','C'])assert.equal(evidence(set).summary,hash(read('docs/experiments/r30-'+set+'.csv')));
 const b=evidence('B').totals,c=evidence('C');
 assert.deepEqual([b.R29,b.R30,b.gains.length,b.losses.length,b.inconclusive],[12,32,19,0,['B17']]);
 assert.equal(c.integrations,873600);
 assert.deepEqual(c.stats.hold,{recovered:20,falls:0,separated:0,inconclusive:0});
 assert.deepEqual(c.stats.auto,c.stats.hold);
 assert.equal(c.traces.length,20);
 for(const row of c.traces){
  const donor=row.results[row.id.endsWith('R29')?2:4];
  assert.equal(donor.trajectory,evidence('A').measures.find(r=>r.id===row.id).trajectory);
 }
});

// Rejouer le ressort et le témoin de maintien directement dans deux mondes
// successifs. Les empreintes couvrent la pose, la vitesse et les 21 commandes.
class Replay extends Physics {
 apply(body,point,spring){
  const force=this.imposed??spring;
  this.lastForce=Math.hypot(...force);
  super.apply(body,point,force);
 }
}

function simulate(hand,policy,tape){
 const p=new Replay(mj,xml),d=p.data;
 p.setMode('balance');
 const c=policy==='R30'?new AdaptedStep(p):new Decision(p,{action:policy});
 const path=createHash('sha256'),forces=[];
 let start;
 try{
  for(let n=0;n<1600+1760+2400;n++){
   const k=n-1600;
   if(k===0){
    start=p.worldPoint(hand,[0,0,0]);
    p.beginGrab(hand,start);
   }
   if(k>=0&&k<1760){
    if(tape)p.imposed=tape[k];
    else{
     const u=Math.min(1,k/400);
     p.moveGrab(add(start,mul([1,0,0],.33*(u*u*u*(10+u*(6*u-15))))));
    }
   }
   if(k===1760){p.release();p.imposed=null}
   c.step();
   assert.equal(p.steps,n+1);
   assert.equal(p.resets,1);
   assert(d.qfrc_applied.every(x=>x===0));
   assert(d.xfrc_applied.every((x,j)=>x===0||(k>=0&&k<1760&&Math.floor(j/6)===hand)));
   if(k>=0&&k<1760)forces.push(d.xfrc_applied.slice(6*hand,6*hand+3));
   path.update(d.qpos).update(d.qvel).update(d.ctrl);
  }
  return {trajectory:path.digest('hex'),forces,final:hash(Float64Array.from([...d.qpos,...d.qvel]))};
 }finally{c.dispose();p.dispose()}
}

for(const [hand,id] of [[16,'A31'],[13,'A32']])for(const policy of ['R29','R30']){
 const name=id+'-'+policy;
 test(name+' et maintien sous les mêmes forces',()=>{
  const ref=evidence('A').measures.find(r=>r.id===name);
  const control=evidence('C').traces.find(r=>r.id===name).results[0];
  const spring=simulate(hand,policy==='R29'?'step':policy);
  assert.equal(spring.trajectory,ref.trajectory);
  assert.equal(spring.final,ref.final);
  const hold=simulate(hand,'hold',spring.forces);
  assert.deepEqual(hold.forces,spring.forces);
  assert.equal(hold.trajectory,control.trajectory);
 });
}
