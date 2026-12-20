import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {PullDrive} from '../web/dist/pull-gait.js';
import {PadDrive} from '../web/dist/push-pad.js';
import {PadGesture,GestureTrial,orientStart} from '../web/dist/walk-trial.js';
import {CommandTape,ReplayPair,exampleTape,lateTurnTape,assistedGuidance,selectPadMode} from '../web/dist/command-replay.js';
import {comparisonFile,readComparison} from '../web/dist/coordination-file.js';
import {makeTerrain} from '../web/dist/terrain.js';
import {cmuProfile} from '../web/dist/cmu-profile.js';

const lab=await balanceLab();
const old=name=>readFileSync('web/mujoco/'+name+'.geste.json','utf8');
const hash=()=>createHash('sha256');
function trace(h,{data:d}){
 for(const a of [d.qpos,d.qvel,d.ctrl,d.xfrc_applied,d.qfrc_actuator])h.update(a);
}

test('Virage tardif à 31 N sans aide · trajectoires du témoin et zéro intervalle guidé',()=>{
 const prefix='docs/evidence/coordination/late-turn';
 const detail=JSON.parse(readFileSync(prefix+'-diagnostic.json'));
 const gesture=PadGesture.parse(readFileSync(prefix+'.geste.json','utf8'));
 const tape=lateTurnTape(),session=new ReplayPair(lab,tape);
 assert.equal(tape.onset,gesture.startTick);
 assert.equal(tape.end,tape.onset+gesture.ticks+3200);
 assert.deepEqual(tape.changes.slice(1,-1).map(e=>({tick:e.tick-tape.onset,force:e.vector})),gesture.changes);
 const traces=[hash(),hash()];
 try{
  for(let i=0;i<tape.end;i++){
   session.advance();
   session.worlds.forEach((world,j)=>trace(traces[j],world.p));
  }
  const pair=session.results();
  assert.equal(detail.baseline.trajectorySHA256,detail.guided.trajectorySHA256);
  assert.equal(pair[1].report.coordination.fallback,'direct-pad');
  for(const [j,key] of ['baseline','guided'].entries()){
   assert.equal(traces[j].digest('hex'),detail[key].trajectorySHA256);
   const {report:{stop,behaviour,coordination}}=pair[j];
   assert.equal(coordination.activeTicks,0);
   assert.equal(behaviour.falls,0);
   assert.equal(stop.passed,detail[key].measurement.stop);
   assert.equal(stop.driftM,detail[key].measurement.drift);
   assert.deepEqual(Object.keys(stop.checks).filter(k=>!stop.checks[k]),[]);
  }
 }finally{session.dispose()}
});

test('Quart de tour à 35 N sans aide · trajectoires du témoin et zéro intervalle guidé',()=>{
 const gesture=readFileSync('docs/evidence/coordination/steering-fall.geste.json','utf8');
 const {tape}=readComparison(gesture,true);
 const session=new ReplayPair(lab,tape);
 const checks=[hash(),hash()];
 try{
  while(session.tick<tape.end){
   session.advance();
   session.worlds.forEach((world,i)=>trace(checks[i],world.p));
  }
  for(const h of checks)assert.equal(h.digest('hex'),'7174fe99100ecb899ff2851dd5de9c5d1ac4295a2a4ecdefaa5a41ea32bbda44');
  const pair=session.results();
  assert.equal(pair[1].report.coordination.fallback,'direct-pad');
  for(const {report:r} of pair){
   assert.equal(r.coordination.activeTicks,0);
   assert.equal(r.behaviour.falls,0);
   assert(r.stop.passed);
  }
 }finally{session.dispose()}
});

test('Le réglage du pilote ne peut pas déborder sur le geste suivant',()=>{
 const c={coordination:{},options:{}},d=new PadDrive();
 assert.equal(selectPadMode(c,d),null);
 d.set([30,0,0],true);
 assert.equal(selectPadMode(c,d),assistedGuidance?null:'assisted-pad');
 assert.equal(c.options.assistedPad,assistedGuidance);
 d.set(null);
 d.set([30,0,0],false);
 assert.equal(selectPadMode(c,d),'direct-pad');
 assert.equal(c.options.assistedPad,false);
 d.set(null);
 assert.equal(selectPadMode(c,d),null);
 assert.equal(c.options.assistedPad,false);
 assert.equal(selectPadMode({options:{}},d),null);
});

test('Les fichiers du disque gardent leurs octets et leur propre calendrier',()=>{
 for(const name of ['quart-de-tour','virage-45','courbe']){
  const file=old(name),gesture=PadGesture.parse(file);
  assert.equal(gesture.serialize(),file);
  const timed=gesture.withStart(550);
  assert(PadGesture.parse(timed.serialize()).matches(timed));
  assert.equal(gesture.serialize(),file);
 }
});

test('Relire la paire par ses seules commandes et reconstruire le terrain de l’atelier',()=>{
 const terrain=makeTerrain('slope',-5,'slick');
 for(const tape of [exampleTape(false),lateTurnTape()]){
  const json=JSON.parse(comparisonFile(tape,terrain,[{report:{}},{report:{}}]));
  assert.equal(json.format,'laboratoire-humain/coordination-v1');
  json.results=[{qpos:[99],control:[99]},{passed:true}];
  json.terrain.label='relief étranger';
  json.terrain.blocks=[{length:-100}];
  json.tape.changes[1].ctrl=[9];
  const expected={tape,terrain,gesture:false};
  assert.deepEqual(readComparison(JSON.stringify(json)),expected);
  delete json.format;
  assert.deepEqual(readComparison(JSON.stringify(json)),expected);
 }
});

test('En A/B, un geste hérité conserve sa date de départ, ses forces et son lâcher',()=>{
 const turn=readFileSync('docs/evidence/coordination/late-turn.geste.json','utf8');
 assert.deepEqual(readComparison(turn),{tape:lateTurnTape(),gesture:true,terrain:null});
 for(const tick of [0,550,1600]){
  const gesture=PadGesture.parse(old('courbe')).withStart(tick);
  const {tape,terrain}=readComparison(gesture.serialize(),false);
  assert.equal(tape.onset,tick);
  assert.equal(tape.end,tick+gesture.ticks+3200);
  assert.equal(terrain,null);
  assert(tape.changes.every(r=>!r.adaptive&&!r.assist));
  assert.deepEqual(tape.changes.filter(r=>r.kind==='pad')
   .map(r=>({tick:r.tick-tick,force:r.vector})),gesture.changes);
  assert.deepEqual(readComparison(comparisonFile(tape,null,[])).tape,tape);
 }
});

test('Refuser les commandes incohérentes, réglages inconnus et calendriers tronqués',()=>{
 const source=()=>JSON.parse(comparisonFile(exampleTape(true),null,[]));
 for(const change of [
  x=>x.format='inconnu',x=>x.tape.hz=400,x=>x.tape.yaw=360,x=>x.tape.onset++,
  x=>x.tape.end--,x=>x.tape.changes.reverse(),x=>x.tape.changes.splice(-1),
  x=>x.tape.changes[1].vector=[1,2,null],x=>x.tape.changes[2].kind='push',
  x=>x.tape.changes[1].local=[0,3,0],x=>x.tape.changes[1].body=17,
  x=>x.tape.changes[2].start=true,x=>x.tape.changes[2].tick=1600,
  x=>x.tape.changes[0].adaptive=1,x=>x.terrain={id:'slope',value:999,surface:'normal'},
  x=>x.terrain={id:'beam',value:36,surface:'inconnue'}
 ]){
  const x=source();
  change(x);
  assert.throws(()=>readComparison(JSON.stringify(x)),String(change));
 }
 for(const input of ['','[','null','{}','{"hz":800}'])assert.throws(()=>readComparison(input));
 const pad=lateTurnTape();
 pad.changes[1].vector[0]=46;
 assert.throws(()=>readComparison(comparisonFile(pad,null,[])));
});

test('Un changement de contrôleur ou de profil sépare les comparaisons du disque',()=>{
 const file=old('quart-de-tour');
 function replay(gesture,assist,controller,profile){
  const recording=PadGesture.parse(file);
  const trial=new GestureTrial({steps:0},gesture,assist);
  trial.finish(recording,{assist,complete:true},{adaptiveRecovery:true,controller,profile});
  assert.equal(recording.serialize(),file);
  return recording;
 }
 const initial=replay(PadGesture.parse(file),false,'Balance',null);
 const first=replay(initial,true,'GuidedBalance',cmuProfile.id);
 assert(!first.runs.direct&&first.runs.assisted);
 const second=replay(first,false,'GuidedBalance',cmuProfile.id);
 assert(second.runs.direct&&second.runs.assisted);
 const fallback=replay(second,true,'GuidedBalance',null);
 assert(!fallback.runs.direct&&fallback.runs.assisted);
 assert.equal(fallback.profile,null);
 const back=replay(fallback,false,'Balance',null);
 assert(back.runs.direct&&!back.runs.assisted);
});

test('Journal des intentions avant assistance, sans échantillonnage graphique',()=>{
 const tape=new CommandTape(37),pad=new PadDrive(),p={};
 assert.equal(tape.finish(),null);
 const f=[12,13,0];
 pad.set(f,true);
 for(let i=0;i<800;i++)tape.record(p,pad,null,true);
 f[0]=18;
 tape.record(p,pad,null,true);
 pad.set(null);
 tape.record(p,pad,null,true);
 const data=tape.finish();
 assert.equal(data.yaw,37);
 assert.equal(data.end,801+3200);
 assert.deepEqual(data.changes.map(c=>[c.tick,c.vector]),[[0,[12,13,0]],[800,[18,13,0]],[801,null]]);
 assert(data.changes[0].assist);
});

test('Le freinage conserve les réglages de rattrapage et ne peut pas masquer un nouvel effort',()=>{
 const log=new CommandTape(),drive=new PadDrive(),p={};
 drive.set([30,0,0],false);
 log.record(p,drive,null,true);
 const early=log.finish();
 assert.equal(early.changes.at(-1).kind,'idle');
 assert.equal(early.changes.at(-1).adaptive,true);
 drive.set(null);
 log.record(p,drive,null,false);
 for(let i=2;i<3201;i++)log.record(p,drive,null,i>=802);
 log.record(p,drive,null,false);
 const saved=log.finish();
 assert.deepEqual(saved.changes.map(c=>[c.tick,c.adaptive]),[[0,true],[1,false],[802,true]]);
 assert.deepEqual(readComparison(comparisonFile(saved,null,[])).tape,saved);
 assert.equal(early.changes.at(-1).adaptive,true);
 for(const change of [{tick:3201},{start:true},{adaptive:false},{kind:'pad',vector:[30,0,0],assist:true}]){
  const data=structuredClone(saved);
  Object.assign(data.changes.at(-1),change);
  assert.throws(()=>readComparison(comparisonFile(data,null,[])));
 }
});

// Le direct n'utilise aucune méthode de la classe ReplayPair. Une égalité
// d'empreintes exige chaque pose, vitesse, moteur et force à chaque pas.
function direct(padGesture){
 const p=new Physics(lab.mj,lab.xml);
 const yaw=padGesture?0:37,pad=new PadDrive(),tape=new CommandTape(yaw);
 p.setMode('balance');
 if(yaw)orientStart(p,yaw);
 const options={assets:lab.assets,adaptiveRecovery:true};
 const c=new lab.Controller(p,options),h=hash();
 const trial=padGesture&&new GestureTrial(p,padGesture,true);
 const end=trial?trial.end:6800;
 let drag;
 try{
  for(let i=0;i<end;i++){
   if(trial)trial.prepare(p,pad);
   else{
    if(i===880)p.smallPush();
    if(i===1600){
     const point=p.worldPoint(16,[.01,0,0]);
     p.beginGrab(16,point);
     drag=new PullDrive(p,point);
     options.adaptiveRecovery=false;
    }
    if(i===3600){p.release();drag=null}
    if(i===3890)options.adaptiveRecovery=true;
    if(drag){
     const distance=i<2360?.28:.5,angle=yaw*Math.PI/180;
     drag.point=[drag.origin[0]+distance*Math.cos(angle),drag.origin[1]+distance*Math.sin(angle),drag.origin[2]];
     drag.step(p);
    }
   }
   const push=pad.step(p);
   if(pad.active)p.push=push;
   tape.record(p,pad,drag,options.adaptiveRecovery);
   c.step();
   trace(h,p);
  }
  const saved=JSON.parse(JSON.stringify(tape.finish()));
  const {tape:commands}=readComparison(comparisonFile(saved,null,[]));
  assert.deepEqual(commands,saved);
  assert.equal(commands.end,end);
  return {commands,digest:h.digest('hex')};
 }finally{c.dispose();p.dispose()}
}

for(const name of ['disque assisté avec virage','orientation, impulsion puis main gauche']){
 test('Même intégration à 800 Hz en direct et en relecture A/B · '+name,()=>{
  const gesture=name.startsWith('disque')&&PadGesture.parse(old('quart-de-tour'));
  const {commands,digest}=direct(gesture);
  const session=new ReplayPair(lab,commands);
  const [a,b]=session.worlds,ha=hash(),hb=hash();
  try{
   assert.throws(()=>session.results(),/incomplète/);
   assert.notEqual(a.p.data,b.p.data);
   assert.deepEqual(a.p.data.qpos,b.p.data.qpos);
   for(let i=0;i<commands.end;i++){
    session.advance();
    trace(ha,a.p);
    trace(hb,b.p);
   }
   assert.equal(ha.digest('hex'),digest);
   const [first,second]=session.results();
   assert.deepEqual(first.rec.frames.map(f=>f.t),second.rec.frames.map(f=>f.t));
   assert.equal(first.report.controller,'Balance');
   assert.equal(first.report.profile,null);
   assert.equal(second.report.controller,'GuidedBalance');
   assert.equal(second.report.profile,cmuProfile.id);
   assert(first.report.complete&&second.report.complete);
   assert.equal(first.report.ticks,commands.end-commands.onset);
   assert.equal(second.report.ticks,first.report.ticks);
   assert.equal(first.report.human.walk.sufficient,false);
   if(gesture){
    assert(first.report.behaviour.force.missingTicks>0);
    assert.equal(first.report.turnCount,1);
   }else{
    assert.equal(commands.changes.at(-1).tick,3890);
    assert.equal(first.report.adaptiveRecovery,false);
    assert.equal(second.report.adaptiveRecovery,false);
    assert(second.report.coordination.activeTicks>0);
    assert.notEqual(hb.digest('hex'),digest);
   }
  }finally{session.dispose()}
 });
}
