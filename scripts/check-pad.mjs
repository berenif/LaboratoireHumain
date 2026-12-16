// Gestes du disque à 800 Hz, après npm run build. Aucune sélection de cas
// selon le verdict. --direct conserve le geste brut, y compris les chutes.
// Les deux modes peuvent appliquer des forces différentes. Ce banc ne mesure
// pas le gain du contrôleur sur les séries de marche à effort fixé.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {balanceLab} from './check-balance.mjs';
import {SlipMeter} from './balance-slip.mjs';
import {Physics} from '../web/dist/engine.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {PadDrive,pushVector} from '../web/dist/push-pad.js';

const {values}=parseArgs({options:{direct:{type:'boolean'},series:{type:'string',default:'basic'}}});
const assist=!values.direct;
const cardinal=[0,90,180,270];
const basic=[
 ...cardinal.flatMap(from=>[35,45].map(force=>({start:0,yaw:.94,from,force}))),
 ...[45,-45,90,-90,180].map(to=>({from:0,to,force:45,delay:.105})),
 ...[90,-90,180,-180].map(to=>({from:0,to,force:45,delay:1,turn:1.2,duration:4})),
 ...[90,-90,180,-180].map(to=>({from:0,to,force:35,delay:1,turn:.3,duration:3.5})),
 ...cardinal.map(from=>({from,force:15,duration:.15})),
];
const turns=[
 ...[.25,.6,1.05,2.3].flatMap(delay=>[25,-25,90,-90,180].map(to=>({from:0,to,force:45,delay,duration:delay+3}))),
 ...[.105,.65].flatMap(delay=>[25,-25,90,-90,180].map(a=>({from:90,to:90+a,force:35,delay,duration:delay+3}))),
 ...[90,180,270].flatMap(from=>[30,-30,180].map(a=>({from,to:from+a,force:45,delay:1,duration:4}))),
];
const gestures={basic,turns};
assert(Object.hasOwn(gestures,values.series),'--series=basic|turns');
const lab=await balanceLab();
const tick=t=>Math.round(t*800);

function run({start,force,from,to,delay,turn,duration,yaw}){
 const p=new Physics(lab.mj,lab.xml);
 p.setMode('balance');
 const c=new lab.Controller(p,{assets:lab.assets}),q=new p.mj.DoubleBuffer(p.model.nq);
 const drive=new PadDrive(),d=p.data;
 const end=tick(duration),targetAt=tick(delay)+tick(turn);
 const radius=.13+.69*force/45;
 let live,slip,applied=0,onTarget=0,first=null;
 const changes=[];
 try{
  for(let i=0;i<tick(start);i++){drive.step(p);c.step()}
  for(let i=0;i<end+3200;i++){
   const fraction=i<tick(delay)?0:turn?Math.min(1,(i-tick(delay))/tick(turn)):1;
   const a=(from+(to-from)*fraction)*Math.PI/180;
   const target=i<end?pushVector(radius*Math.cos(a),radius*Math.sin(a),yaw):null;
   drive.set(target,assist);
   const previous=p.push;
   p.push=drive.step(p);
   if(!!previous!==!!p.push)changes.push({tick:i,on:!!p.push});
   if(p.push){
    assert(target,'Poussée après lâcher');
    if(!live){
     first=i;
     live=new BalanceMeter(p,null,assist);
     slip=new SlipMeter(end-i);
    }
    applied++;
    const gap=Math.hypot(...p.push.force.map((x,k)=>x-target[k]));
    assert(assist||gap===0);
    assert(Math.abs(Math.hypot(...p.push.force)-force)<1e-10);
    if(i>=targetAt&&gap<1e-10)onTarget++;
   }
   const expected=p.push?.force??[0,0,0],n=p.steps,t=d.time;
   q.GetView().set(d.qpos);
   live?.before(p,!!drive.source);
   slip?.before(p);
   c.step(live?()=>{live.inspect(p);slip.inspect()}:null);
   live?.after(p,c);
   slip?.after(p,c);
   assert.equal(p.steps,n+1);
   assert.equal(d.time,t+1/800);
   assert.equal(p.resets,1);
   assert(d.qfrc_applied.every(x=>x===0)&&d.ctrl.every(x=>Math.abs(x)<=1));
   assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
   assert(d.xfrc_applied.every((x,j)=>x===(expected[j-6]??0)));
   p.mj.mj_integratePos(p.model,q,d.qvel,p.dt);
   assert(d.qpos.every((x,j)=>Math.abs(x-q.GetView()[j])<1e-12));
  }
  assert(live?.complete,'Geste sans mesure complète');
  const m=live.snapshot(),s=slip.result();
  assert(Math.abs(m.peak-s.score)<1e-9);
  assert.equal(m.waitingTime,(end-first-applied)/800);
  assert(Math.abs(m.release-(start+duration))<1e-8);
  // Exiger la direction finale pendant au moins 100 ms. Rester immobile
  // sans jamais répondre au geste ne constitue pas un succès.
  const ok=m.stop&&onTarget>=tick(.1)&&!c.falls&&!c.rises&&!s.solver.unavailable;
  return {ok,applied,onTarget,changes,measurement:m,solver:s.solver,falls:c.falls,rises:c.rises};
 }finally{q.delete();c.dispose();p.dispose()}
}

const trials=gestures[values.series];
let passed=0,falls=0;
for(const sample of trials){
 const job={start:2,yaw:0,delay:0,turn:0,duration:3,to:sample.from,...sample};
 const result=run(job);
 if(result.ok)passed++;
 if(result.measurement.fall)falls++;
 console.log(JSON.stringify({assist,job,...result}));
}
console.error(JSON.stringify({assist,series:values.series,trials:trials.length,passed,falls}));
if(passed!==trials.length)process.exitCode=1;
