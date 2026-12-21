import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {bodyXML,bodies,dimensions,morphology} from '../web/dist/morphology.js';
import {compatibleProfile} from '../web/dist/gait-profile.js';
import {cmuProfile} from '../web/dist/cmu-profile.js';
import {ArmCorrection,CorrectedDrive,approvedArmGain,maxResidual,slew} from '../web/dist/arm-correction.js';
import {chooseIntent,HandIntent,IntentDrive} from '../web/dist/hand-intent.js';
import {HandTrial,intentionalSuccess} from '../web/dist/hand-trial.js';
import {AdaptiveBalance} from '../web/dist/adaptive-balance.js';
import {AdaptationMeter,experimentCSV} from '../web/dist/adaptation-meter.js';
import {simulateTrial} from '../scripts/p2/trial.mjs';
import {readStudy} from '../scripts/p2/verify.mjs';

let lab;
before(async()=>{lab=await balanceLab()});

test('Les sept corps compilent avec la même garde au sol, les mêmes semelles et les mêmes articulations',()=>{
  const {mj,xml}=lab;
  assert.equal(bodyXML(xml,'reference'),xml);
  assert.throws(()=>bodyXML(xml,'unknown'));
  assert.throws(()=>bodyXML('<mujoco/>','heavy'));
  const reference=new Physics(mj,xml);
  try{
    const initial=dimensions(reference);
    assert.equal(bodies.length,7);
    for(const b of bodies){
      const p=new Physics(mj,bodyXML(xml,b.id));
      try{
        const {heightM,clearanceM,massKG}=dimensions(p);
        assert(Math.abs(heightM-b.heightM)<1e-12,b.id);
        assert(Math.abs(massKG-b.massKG)<1e-10);
        assert(Math.abs(clearanceM-initial.clearanceM)<1e-12);
        assert.equal(compatibleProfile(p,cmuProfile),['reference','light','heavy'].includes(b.id));
        assert.deepEqual(p.joints,reference.joints);
        for(const key of ['jnt_range','jnt_axis','actuator_gear','actuator_ctrlrange'])
          assert.deepEqual(p.model[key],reference.model[key]);
        for(const [id,factor] of [[6,b.legs],[9,b.legs],[12,b.arms],[13,b.arms],[15,b.arms],[16,b.arms]])
          for(let k=3*id;k<3*id+3;k++)
            assert(Math.abs(reference.model.body_pos[k]*factor-p.model.body_pos[k])<1e-12);
        for(const [i,id] of p.model.geom_bodyid.entries())if(id===7||id===10)
          for(const key of ['geom_size','geom_pos'])assert.deepEqual(
            p.model[key].slice(3*i,3*i+3),reference.model[key].slice(3*i,3*i+3));
        if(b.id!=='reference')assert.notDeepEqual(p.model.body_inertia,reference.model.body_inertia);
      }finally{p.dispose()}
    }
  }finally{reference.dispose()}
});

function example(){
  const p={dt:1/800,joints:Array.from({length:21},(_,j)=>({j,q:j})),
    data:{qpos:new Float64Array(21).fill(.48)},model:{jnt_range:Array.from({length:42},(_,i)=>i%2?1:-1)},
    reactions:{normalLoads:{7:180,10:300},supportedBodies:[7,10]},
    push:{body:1,held:true,force:[40,0,0]}};
  const ref={walking:true,posture:{arms:[0,0,0,0,0,0]}};
  return {p,ref};
}

test('Retrait immédiat de V4 au lâcher ou hors domaine. Aucun changement de la référence',()=>{
  const policy=new ArmCorrection(approvedArmGain);
  const {p,ref}=example();
  for(let i=1;i<=200;i++){
    const candidate=policy.propose(p,ref);
    assert(candidate&&candidate!==ref);
    for(const x of candidate.posture.arms)assert(Math.abs(x-Math.min(i*slew*p.dt,maxResidual))<1e-12);
  }
  assert.deepEqual(ref.posture.arms,[0,0,0,0,0,0]);
  for(const invalidate of [
    p=>p.push=null,p=>p.push.held=false,p=>p.push.pad=true,p=>p.push.body=13,p=>p.push.force[2]=1,
    p=>p.push.force[0]=34.99,p=>p.push.force[0]=45.01,p=>p.grab={},p=>p.terrain={},
    p=>p.morphology=morphology('heavy'),p=>p.fallen=true,p=>p.dt=.005,
    p=>p.data.qpos[20]=NaN,p=>p.reactions.normalLoads={},p=>p.reactions.supportedBodies.push(4),
    (_,r)=>r.posture.arms[2]=1,(_,r)=>r.posture.arms[3]=NaN,(_,r)=>r.walking=false,(_,r)=>r.gait={}
  ]){
    const sample=example();
    assert(policy.propose(sample.p,sample.ref));
    invalidate(sample.p,sample.ref);
    assert.equal(policy.propose(sample.p,sample.ref),null);
    assert(!policy.active&&policy.delta.every(x=>x===0));
  }
  for(const gain of [-1,0,.56,NaN,Infinity])assert.equal(new ArmCorrection(gain).propose(p,ref),null);
});

test('Un échec de résolution rend la commande initiale dans le même intervalle',()=>{
  const {p,ref}=example(),calls=[],options={};
  const policy=new ArmCorrection(approvedArmGain);
  const drive={solve(r){calls.push(r);return r===ref}};
  const safe=new CorrectedDrive(drive,p,policy,options);
  assert(safe.solve(ref));
  assert.equal(calls.length,2);
  assert.notEqual(calls[0],ref);
  assert.equal(calls[1],ref);
  assert.equal(policy.reason,'solver');
  options.adaptiveRecovery=false;
  assert(safe.solve(ref));
  assert.equal(calls[2],ref);
  const intent=new HandIntent('resist');
  intent.action='resist';intent.level=1;
  const wrapped=new IntentDrive({tasks:{},intent},drive);
  Object.assign(ref,{target:[0,0],cop:[0,0],beta:[.05,0],posture:{lean:0}});
  assert(wrapped.solve(ref));
  assert.notEqual(calls[3],ref);
  assert.equal(calls[4],ref);
  assert.equal(intent.action,'recover');
  assert.equal(intent.level,0);
  assert.equal(wrapped.ref,null);
});

test('Choix V5 causal. L’équilibre est prioritaire et chaque objectif exige aussi un arrêt strict',()=>{
  const pick=(x,z=0,age=.5,unstable=false)=>chooseIntent({force:[x,0,z],age,unstable});
  assert.equal(pick(25),'resist');
  assert.equal(pick(8,0,.05),'reach');
  assert.equal(pick(8),'follow');
  assert.equal(pick(2,-7),'crouch');
  assert.equal(pick(2,-7,.5,true),'recover');
  assert.throws(()=>new HandIntent('constructor'));
  assert.throws(()=>new HandTrial({dt:1/800},{intent:'follow',body:1,newtons:10}));
  const m={steps:0,radiusM:.05,reachM:.1,dropM:.04,walk:true,stop:true};
  for(const action of ['resist','reach','crouch','recover','follow','auto']){
    assert(intentionalSuccess(action,m));
    assert(!intentionalSuccess(action,{...m,stop:false}));
  }
  assert(!intentionalSuccess('resist',{...m,steps:1}));
  assert(!intentionalSuccess('resist',{...m,radiusM:.0501}));
  assert(!intentionalSuccess('reach',{...m,reachM:.099}));
  assert(!intentionalSuccess('crouch',{...m,dropM:.039}));
  assert(!intentionalSuccess('follow',{...m,walk:false}));
});

test('Sans prise éligible les réponses restent inactives. Hystérésis et priorité au danger',()=>{
  const p=new Physics(lab.mj,lab.xml);
  try{
    const intent=new HandIntent('auto');
    p.data.time=1;
    p.reactions.normalLoads={7:200,10:200};
    p.beginGrab(1,p.worldPoint(1,[0,0,0]));
    assert.equal(intent.prepare(p),null);
    p.beginGrab(13,p.worldPoint(13,[0,0,0]));
    const pull=(x,z)=>p.moveGrab(p.grab.previous.map((v,k)=>v+([x,0,z][k])/120));
    pull(4,0);intent.prepare(p);
    assert.equal(intent.action,'reach');
    pull(1,-8);
    for(let i=0;i<60;i++)intent.prepare(p);
    assert.equal(intent.action,'reach');
    for(let i=0;i<24;i++)intent.prepare(p);
    assert.equal(intent.action,'crouch');
    pull(60,0);intent.prepare(p);
    assert.equal(intent.action,'recover');
    p.release();
    for(let i=0;i<210;i++)intent.prepare(p);
    assert.equal(intent.action,null);
  }finally{p.dispose()}
});

test('Le compteur P2 ne dépend pas du nombre d’images et conserve le CSV ordinaire',()=>{
  const meter=new AdaptationMeter();
  const ctrl=new Float64Array(21).fill(.5);
  for(let i=0;i<5;i++)meter.observe({data:{ctrl}},{intent:{action:'reach'}});
  assert.deepEqual(meter.snapshot(),{ticks:5,activeTicks:0,armEffort:1.5,actions:{reach:5}});
  const rec={csv:()=>'\ufefftemps_s\r\n0,2\r\n',frames:[{}]};
  assert.equal(experimentCSV(rec),rec.csv());
  rec.frames[0].adaptation={body:'light',learned:false,intent:'auto',action:'reach',correcting:false};
  const [head,row]=experimentCSV(rec).split('\r\n');
  assert.equal(row.split(';').length,head.split(';').length);
  assert.match(row,/light;.*;auto;reach;/);
});

test('La campagne se rejoue sur un cas inédit de V4 et une prise V5 des deux mains',()=>{
  const data=readStudy();
  const cases=[data.validation.candidate[0],...data['hands-validation'].filter((r,i)=>[2,7].includes(i))];
  for(const {settings,...expected} of cases){
    const intent=settings.intent;
    const env={...lab,Controller:AdaptiveBalance,options:intent?{intent}:{armGain:approvedArmGain}};
    const actual=simulateTrial(env,settings,intent?(p,s)=>new HandTrial(p,s):null);
    assert.deepEqual(actual,expected);
  }
});
