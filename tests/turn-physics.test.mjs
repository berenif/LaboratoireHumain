// Les seules entrées dynamiques de ces essais sont les forces du disque
// et une impulsion excessive. Aucune pose intermédiaire n’est restaurée.
import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';
import {measureGesture} from '../scripts/check-pad.mjs';
import {gestureJobs} from '../scripts/movement-report.mjs';
import {Physics} from '../web/dist/engine.js';
import {PadDrive} from '../web/dist/push-pad.js';

const lab=await balanceLab();
const highlights=gestureJobs('highlights');

function observe(enabled){
 const decisions=[];
 class Traced extends lab.Controller {
  constructor(p,options){
   if(enabled===undefined)delete options.adaptiveRecovery;
   super(p,options);
   const control=p.control,d=p.data;
   p.control=()=>{
    const q=d.qpos.slice(),v=d.qvel.slice();
    control();
    assert(d.qpos.every((x,i)=>x===q[i])&&d.qvel.every((x,i)=>x===v[i]));
    const state=this.memory.adaptive;
    if(enabled===false||this.getup||!p.push)assert(!state);
    if(!state)return;
    const {phase,steps,direction,residual,pending}=state;
    assert(steps<=4&&Math.hypot(...residual)<=.30000001);
    assert(Math.abs(Math.hypot(...direction)-1)<1e-10);
    if(pending)assert([7,10].includes(pending.id));
    const s=this.memory.swing;
    decisions.push({phase,steps,pending:pending?.id,foot:s?.id,redirect:s?.redirect?.change});
   };
  }
 }
 return {decisions,lab:{...lab,Controller:Traced}};
}

test('Sans option, Balance suit la trajectoire adaptative. Le banc historique conserve la commande initiale',()=>{
 const {job}=highlights[0],plain=observe(),off=observe(false);
 const automatic=measureGesture(plain.lab,job,false,{trajectory:true});
 const enabled=measureGesture(lab,job,false,{trajectory:true,adaptiveRecovery:true});
 assert.deepEqual(automatic,enabled);
 assert(plain.decisions.length&&automatic.ok);
 const initial=measureGesture(off.lab,job,false,{trajectory:true,adaptiveRecovery:false});
 assert.deepEqual(initial,measureGesture(lab,job,false,{trajectory:true}));
 assert(initial.measurement.fall);
});

test('Réussir les huit quarts de tour sous les 45 N demandés, sans interruption au contact',()=>{
 assert.equal(highlights.length,8);
 const phases=new Set();
 for(const {id,job} of highlights){
  const run=observe(true);
  const result=measureGesture(run.lab,job,false,{adaptiveRecovery:true,diagnostics:true});
  assert(result.ok,id);
  assert(!result.measurement.fall&&result.measurement.stop,id);
  assert.equal(result.applied,Math.round(job.duration*800));
  const {turns:[turn],behaviour:{force}}=result.movement;
  assert.equal(force.maxErrorN,0);
  assert.deepEqual(turn.requestedN,turn.deliveredN);
  assert.equal(force.appliedTicks,force.requestedTicks);
  assert.equal(force.missingTicks,0);
  assert.equal(force.unexpectedTicks,0);
  if(run.decisions.length)phases.add(run.decisions[0].phase);
 }
 assert(phases.has('double')&&phases.has('late'));
});

test('En début de vol, réorienter le pied libre et observer deux poses sous la poussée',()=>{
 const {job}=gestureJobs('basic')[10];
 const run=observe(true);
 const result=measureGesture(run.lab,job,false,{adaptiveRecovery:true,diagnostics:true});
 assert(result.ok);
 const {turns:[turn],behaviour:{force}}=result.movement;
 assert(force.continuous&&force.maxErrorN===0);
 assert.equal(turn.phase,'early');
 assert.equal(turn.swingFoot,'left');
 const action=run.decisions.find(r=>r.phase==='early'&&r.foot===10&&r.redirect);
 assert(action&&action.pending);
 const shift=Math.hypot(...action.redirect);
 assert(shift>.01&&shift<=.1650001);
 const [first,second]=turn.placements;
 assert(first&&second&&first.time<second.time);
 assert(first.time>=job.delay&&second.time<job.duration);
 assert(Number.isFinite(turn.stableSupportS));
 const log=result.movement.decisions;
 assert.equal(log[0].tick,turn.tick);
 assert.deepEqual(log[0].loadsN,turn.loadsN);
 assert(log.some(d=>d.active&&d.swingFoot==='left'&&d.redirectM));
 assert(!log.at(-1).active);
});

test('Observateur facultatif et assistance du disque indépendants du rattrapage',()=>{
 const {job}=highlights[0];
 for(const assist of [false,true]){
  const opts={adaptiveRecovery:true,trajectory:true};
  const plain=measureGesture(lab,job,assist,opts);
  const {movement,...observed}=measureGesture(lab,job,assist,{...opts,diagnostics:true});
  assert.deepEqual(plain,observed);
  if(assist){
   assert(plain.ok&&plain.applied<movement.behaviour.force.requestedTicks);
   assert.deepEqual(plain,measureGesture(lab,job,true,{trajectory:true}));
  }else assert(movement.behaviour.force.continuous);
 }
});

test('Une forte impulsion reste une chute physique suivie du même relevage',()=>{
 const input=[{degrees:0,newtons:350,seconds:.2}];
 const before=simulate(lab,input);
 const run=observe(true);
 const after=simulate(run.lab,input,0,{adaptiveRecovery:true});
 assert.deepEqual(after,before);
 assert(after[0].fall&&after[0].getup&&after[0].rises>0);
 assert.equal(run.decisions.length,0);
});

test('Une remise à zéro pendant la correction ne relance ni pas ni transfert',()=>{
 const p=new Physics(lab.mj,lab.xml),drive=new PadDrive();
 p.setMode('balance');
 const c=new lab.Controller(p,{adaptiveRecovery:true,assets:lab.assets});
 try{
  for(let i=0;i<1600;i++)c.step();
  for(let i=0;i<=200;i++){
   drive.set(i<200?[45,0,0]:[0,45,0],false);
   p.push=drive.step(p);
   c.step();
  }
  assert(c.memory.adaptive&&c.memory.swing);
  p.reset();
  c.step();
  assert(!c.memory.adaptive&&!c.memory.swing&&!c.memory.motion);
  assert(!p.push&&!p.fallen);
 }finally{c.dispose();p.dispose()}
});

test('Trois virages sur le même pas, puis lâcher avant la pose',()=>{
 const p=new Physics(lab.mj,lab.xml),drive=new PadDrive();
 p.setMode('balance');
 const c=new lab.Controller(p,{adaptiveRecovery:true,assets:lab.assets});
 try{
  for(let i=0;i<1600;i++)c.step();
  let previous,landing;
  for(let i=0;i<=154;i++){
   const requested=i<84?[45,0,0]:i<110?[0,45,0]:i<146?[-45,0,0]:i<154?[0,-45,0]:null;
   drive.set(requested,false);
   p.push=drive.step(p);
   c.step();
   assert.deepEqual(Array.from(p.data.xfrc_applied.slice(6,9)),requested??[0,0,0]);
   const {adaptive:r,swing:s}=c.memory;
   if(i===84||i===110){
    assert.equal(r.phase,'early');
    assert(s.redirect&&s.redirect!==previous);
    previous=s.redirect;
    landing=s.correction.slice();
   }else if(i===146){
    assert.equal(r.phase,'late');
    assert.equal(s.redirect,previous);
    assert.deepEqual(s.correction,landing);
   }
  }
  assert(!c.memory.adaptive&&!c.memory.swing?.redirect);
 }finally{c.dispose();p.dispose()}
});
