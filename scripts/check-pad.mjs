// Gestes du disque à 800 Hz, après npm run build. Aucune sélection de cas
// selon le verdict. --direct conserve le geste brut, y compris les chutes.
// Les deux modes peuvent appliquer des forces différentes. Ce banc ne mesure
// pas le gain du contrôleur sur les séries de marche à effort fixé.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {balanceLab} from './check-balance.mjs';
import {SlipMeter} from './balance-slip.mjs';
import {Physics} from '../web/dist/engine.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {MovementObserver} from '../web/dist/movement-observer.js';
import {footName} from '../web/dist/movement-state.js';
import {MotionReference} from '../web/dist/motion-reference.js';
import {PadDrive,pushVector} from '../web/dist/push-pad.js';
import {gestureJobs,groupTurns,landingTiming,provenance,sha} from './movement-report.mjs';

const tick=t=>Math.round(t*800);

// Journal des décisions pour l’enquête sur les régressions. Garder les
// consignes distinctes des poses mesurées par MovementObserver. Les charges
// sont celles disponibles avant la commande, même si le contact vient de changer.
class TurnTrace {
 rows=[];
 record(tick,a,change,loads,previousNext){
  const r=a.adaptive,s=a.swing;
  if(!r&&!this.state&&!change)return;
  const key=r?[r.steps,s?.begin,r.pending?.id,r.relay?.id,s?.redirect?.start].join('/'):'';
  if(!change&&r===this.state&&this.key===key)return;
  this.key=key;
  this.state=r;
  const target=s?s.start.slice(0,2).map((x,k)=>x+s.delta[k]+(s.correction?.[k]??0)):null;
  this.rows.push({
   tick,turn:!!change,active:!!r,phase:r?.phase??null,steps:r?.steps??0,
   lateral:r?.lateral??false,onStance:r?.onStance??false,
   direction:r?.direction.slice()??null,residualM:r?.residual.slice()??null,
   loadsN:{right:loads[7]??0,left:loads[10]??0},
   previousNext:footName(previousNext),next:footName(a.motion?.next),pending:footName(r?.pending?.id),
   swingFoot:footName(s?.id),targetM:target,redirectM:s?.redirect?.change.slice()??null,
   relay:footName(r?.relay?.id),
  });
 }
}

export function measureGesture(lab,job,assist,{diagnostics=false,reference=null,trajectory=false,adaptiveRecovery=false}={}){
 const {start,force,from,to,delay,turn,duration,yaw,initial=force,rate}=job;
 const p=new Physics(lab.mj,lab.xml);
 p.setMode('balance');
 const c=new lab.Controller(p,{assets:lab.assets,adaptiveRecovery}),q=new p.mj.DoubleBuffer(p.model.nq);
 const drive=new PadDrive(),d=p.data;
 const end=tick(duration),targetAt=tick(delay)+tick(turn);
 const midTurn=targetAt===end;
 let live,slip,applied=0,onTarget=0,first=null;
 let limited=0,requestedNs=0,deliveredNs=0,angleError=0;
 const changes=[];
 const hash=trajectory?createHash('sha256'):null;
 function trace(){
  for(const a of [d.qpos,d.qvel,d.ctrl,d.xfrc_applied,d.qfrc_actuator])hash.update(a);
 }
 try{
  for(let i=0;i<tick(start);i++){drive.step(p);c.step();if(hash)trace()}
  const movement=diagnostics||reference?new MovementObserver(p,{reference}):null;
  const decisions=adaptiveRecovery&&movement?new TurnTrace():null;
  for(let i=0;i<end+3200;i++){
   // Ne livrer à la physique que la dernière position connue du geste.
   const at=rate?Math.round(Math.floor(i*rate/800)*800/rate):i;
   const fraction=at<tick(delay)?0:turn?Math.min(1,(at-tick(delay))/tick(turn)):1;
   const ask=initial+(force-initial)*fraction;
   const radius=.13+.69*ask/45;
   const a=(from+(to-from)*fraction)*Math.PI/180;
   const target=i<end?pushVector(radius*Math.cos(a),radius*Math.sin(a),yaw):null;
   if(target)requestedNs+=ask*p.dt;
   drive.set(target,assist);
   const previous=p.push;
   p.push=drive.step(p);
   if(!assist)assert.equal(!!p.push,!!target,'Discontinuité de la poussée directe');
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
    const [x,y]=p.push.force,n=Math.hypot(x,y);
    assert(n<=ask+1e-10,'Intensité supérieure à la demande');
    if(initial===force||!assist)assert(Math.abs(n-ask)<1e-10);
    if(ask-n>1e-8)limited++;
    deliveredNs+=n*p.dt;
    angleError=Math.abs(Math.atan2(x*target[1]-y*target[0],x*target[0]+y*target[1]));
    if(i>=targetAt&&gap<1e-10)onTarget++;
   }
   const expected=p.push?.force??[0,0,0],n=p.steps,t=d.time;
   q.GetView().set(d.qpos);
   live?.before(p,!!drive.source);
   slip?.before(p);
   movement?.before(p,c,target);
   const loads=p.reactions.normalLoads,next=c.memory.motion?.next;
   c.step(live||movement?()=>{live?.inspect(p);slip?.inspect();movement?.inspect(p)}:null);
   decisions?.record(i,c.memory,movement.change,loads,next);
   live?.after(p,c);
   slip?.after(p,c);
   movement?.after(p,c);
   if(hash)trace();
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
  // Quand le lâcher intervient en plein virage, exiger la poussée sans
  // interruption et moins de 0,1 rad d’écart sur la dernière direction.
  const reached=midTurn?applied===end&&angleError<.1:onTarget>=tick(.1);
  const ok=m.stop&&reached&&!c.falls&&!c.rises&&!s.solver.unavailable;
  const result={ok,applied,onTarget,limited,requestedNs,deliveredNs,angleError,changes,measurement:m,
   solver:s.solver,falls:c.falls,rises:c.rises};
  if(movement){
   assert(movement.complete);
   result.movement=movement.snapshot();
   if(decisions)result.movement.decisions=decisions.rows;
   if(!assist)assert(result.movement.behaviour.force.continuous);
  }
  if(hash)result.trajectorySHA256=hash.digest('hex');
  return result;
 }finally{q.delete();c.dispose();p.dispose()}
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const {values}=parseArgs({options:{
  direct:{type:'boolean'},series:{type:'string',default:'basic'},list:{type:'boolean'},
  diagnostics:{type:'boolean'},reference:{type:'string'},trajectory:{type:'boolean'},out:{type:'string'},
  adaptive:{type:'boolean'}
 }});
 const assist=!values.direct,trials=gestureJobs(values.series);
 if(values.list){
  for(const {job} of trials)console.log(JSON.stringify(job));
 }else{
  const lab=await balanceLab();
  const bytes=values.reference?readFileSync(values.reference):null;
  const reference=bytes?new MotionReference(JSON.parse(bytes)):null;
  const diagnostics=!!(values.diagnostics||reference||values.out),adaptiveRecovery=!!values.adaptive;
  const rows=[];
  let passed=0,falls=0;
  for(const {job,id} of trials){
   const result=measureGesture(lab,job,assist,{diagnostics,reference,trajectory:values.trajectory,adaptiveRecovery});
   if(result.ok)passed++;
   if(result.measurement.fall)falls++;
   if(values.out)rows.push({id,assist,job,...result});
   else console.log(JSON.stringify({assist,job,...result}));
  }
  const summary={assist,series:values.series,trials:trials.length,passed,falls};
  if(values.out){
   const report={...provenance(lab,trials.map(t=>t.job)),referenceSHA256:bytes?sha(bytes):null,
    adaptiveRecovery,summary,groups:groupTurns(rows),landing:landingTiming(rows),results:rows};
   writeFileSync(values.out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }
  console.error(JSON.stringify(summary));
  if(passed!==trials.length)process.exitCode=1;
 }
}
