import {test} from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {GuidedBalance} from '../web/dist/guided-balance.js';
import {cmuProfile} from '../web/dist/cmu-profile.js';
import {compatibleProfile} from '../web/dist/gait-profile.js';
import {ContactPhase,WholeBodyCoordination,grabbedArm} from '../web/dist/coordination.js';

const lab=await balanceLab();
const dt=1/800,both={7:210,10:190};
const makeWorld=()=>{const p=new Physics(lab.mj,lab.xml);p.setMode('balance');return p};
const near=(x,y,tol)=>assert(Math.abs(x-y)<tol,[x,y].join(' ≠ '));

test('Compatibilité contrôlée sur le véritable modèle, y compris les axes obliques et les proportions',()=>{
 const p=makeWorld();
 try{
  assert(compatibleProfile(p,cmuProfile));
  assert(!compatibleProfile(p,null));
  for(const damage of [
   g=>g.version++,g=>g.target.axes.reverse(),g=>g.target.legM+=.01,g=>g.target.forearmM+=.01,
   g=>g.target.ranges[8][0]+=.001,g=>g.target.directions[7][2]=0,g=>g.channels.shift(),
   g=>g.walk.bins.reverse(),g=>g.run.bins[0].strideS=0,g=>g.run.bins.length=0,
   g=>g.walk.bins[0].curves[0][3]=Infinity,g=>delete g.walk.bins[0].curves[0][0],
   g=>delete g.run.bins[0].curves[20],g=>g.target.ranges.push([1,2])
  ]){
   const profile=structuredClone(cmuProfile);
   damage(profile);
   assert(!compatibleProfile(p,profile),String(damage));
  }
  assert(!compatibleProfile({...p,dt:1/400},cmuProfile));
 }finally{p.dispose()}
});

test('Désactivation et profil incompatible gardent la commande Balance sans tâche ajoutée',()=>{
 for(const [options,reason] of [[{guided:false},'disabled'],[{profile:null},'incompatible-profile'],
  [{profile:{...cmuProfile,version:2}},'incompatible-profile']]){
  const p=makeWorld(),original=p.control;
  const c=new GuidedBalance(p,options);
  try{
   assert.equal(c.fallback,reason);
   assert.equal(c.coordination,undefined);
   assert.equal(c.profileId,null);
   assert.equal(c.drive.constructor.name,'Dynamics');
  }finally{c.dispose();p.dispose()}
  assert.equal(p.control,original);
 }
});

test('L’horloge ne démarre ni au double appui initial ni au bruit de réaction',()=>{
 const clock=new ContactPhase();
 let t=0;
 const advance=(loads,n)=>{let events;while(n--){events=clock.update(loads,t,dt,1);t+=dt}return events};
 advance(both,80);
 advance({10:400},12);
 advance(both,80);
 assert.equal(clock.phase,null);
 advance({10:400},100);
 assert.deepEqual(advance(both,1),[7]);
 near(clock.phase,0,.002);
 advance({7:400},319);
 assert.deepEqual(advance(both,1),[10]);
 assert.equal(clock.strikes,2);
 near(clock.strideS,.8,.04);
 advance({10:400},319);
 assert.deepEqual(advance(both,1),[7]);
 assert.equal(clock.strikes,3);
 assert(Math.min(clock.phase,1-clock.phase)<.08);
 advance(both,1000);advance({7:400},80);advance(both,1);
 assert.equal(clock.strikes,1);
 near(clock.phase,.5,.002);
});

function laboratory(paced=true){
 const guide=new WholeBodyCoordination(cmuProfile);
 const p={dt,steps:0,reactions:{normalLoads:both,supportedBodies:[7,10]},
  model:{body_subtreemass:[0,40]},data:{xmat:Array(18).fill(1)},
  joints:cmuProfile.target.axes.map(name=>({name}))};
 const g={period:.4,start:-1,speed:.7,demand:.7,swing:{},acc:[0,0,0],turn:0,run:0,flight:0};
 const ref={axis:[1,0],left:[0,1],v:[.53,0,0],time:0,effort:{force:[30,0,0]},heading:[1,0],
  posture:{arms:Array(6).fill(.07),lean:.10,roll:0,twist:0},gait:paced?g:null,walking:true};
 const memory={};
 function steps(n,loads=both){
  p.reactions.normalLoads=loads;
  while(n--){
   ref.time=p.steps++*dt;
   guide.update(p,memory,ref);
  }
  return guide.state;
 }
 function strikes(n){
  steps(20);
  for(let i=0;i<n;i++){
   steps(250,i%2?{7:400}:{10:400});
   steps(70);
  }
 }
 return {p,g,ref,guide,memory,steps,strikes};
}

test('Sans cadence prescrite, observer plusieurs alternances avant de guider',()=>{
 const {guide,strikes,steps}=laboratory(false);
 strikes(6);
 assert.equal(guide.state.weight,0);
 assert.equal(guide.state.reason,'contacts');
 strikes(4);
 assert(guide.state.weight>.4);
 steps(120,{10:400});
 assert(guide.state.leftShare>.96);
 steps(1000);
 assert.equal(guide.state.phase,null);
 assert.equal(guide.state.weight,0);
});

test('La première pose en traction donne une indication partielle, sans imposer la cadence de course',()=>{
 const {p,guide,g,steps,strikes}=laboratory();
 steps(400);
 assert.equal(guide.state.weight,0);
 strikes(1);
 assert(guide.state.weight>0&&guide.state.weight<.5);
 steps(250,{7:400});steps(160);
 assert(guide.state.weight>.5);
 const period=g.period;
 g.start=p.steps*dt;steps(1);
 assert(g.period>period&&g.period<=period+.024);
 g.speed=g.demand=1.7;g.run=1;g.flight=.095;
 g.period=.30;g.start=p.steps*dt;steps(1);
 assert.equal(g.period,.30);
});

test('Un freinage en virage coupe rapidement les cibles et un choc suivant ne raccourcit pas la protection',()=>{
 const {guide,g,ref,steps,strikes}=laboratory();
 strikes(6);
 assert(guide.state.weight>.95);
 g.braking=true;ref.heading=[0,1];
 steps(1);
 const until=guide.blockedUntil;
 ref.effort.force=[0,0,110];steps(1);
 assert.equal(guide.blockedUntil,until);
 ref.effort.force=[0,0,0];steps(98);
 assert(guide.state.weight<.01);
});

test('Mise en charge, passage marche-course, freinage et retour continu à la station',()=>{
 const {guide,strikes,steps,ref,g}=laboratory();
 strikes(6);
 assert(guide.state.weight>.94);
 assert.equal(guide.state.run,0);
 g.speed=g.demand=1.7;g.run=1;g.flight=.09;ref.v[0]=1.25;
 steps(200,{7:400});
 assert(guide.state.run>0&&guide.state.run<1);
 strikes(4);
 assert(guide.state.run>.95);
 assert(guide.legs(ref)<guide.state.weight);
 const before=guide.state.weight;
 g.demand=0;
 steps(1);
 assert(guide.state.weight>0&&guide.state.weight<before);
 steps(1400);
 assert.equal(guide.state.weight,0);
 assert.equal(guide.state.phase,null);
});

test('Le virage, l’impact, le terrain et le rattrapage réduisent l’influence',()=>{
 for(const change of [
  x=>x.ref.heading=[0,1],x=>x.memory.adaptive={},x=>x.ref.effort.force=[0,0,150],
  x=>x.p.reactions.supportedBodies.push(16),x=>x.p.terrain={id:'slope'},x=>x.ref.v[1]=.9,
  x=>x.ref.airborne=true,x=>x.ref.lateral=true
 ]){
  const x=laboratory();x.strikes(6);assert(x.guide.state.weight>.9);
  change(x);x.steps(120);
  assert(x.guide.state.weight<.05,String(change));
 }
});

test('Contact du pied libre trop tôt et tentative répétée sur le même intervalle',()=>{
 const {p,ref,g,guide,memory,steps,strikes}=laboratory();
 strikes(6);
 g.swing[7]={start:ref.time,end:ref.time+.4};
 steps(160,{10:410});
 const state=steps(1);
 assert.equal(state.reason,'disturbance');
 assert.equal(guide.update(p,memory,ref),state);
 assert(steps(120).weight<.01);
});

test('La prise laisse les trois consignes du bras concerné intactes et le ressort libre',()=>{
 assert.equal(grabbedArm(1),null);
 for(const body of [11,12,13,14,15,16]){
  const {p,guide,ref,strikes}=laboratory();
  p.grab={body,pace:[.7,0],target:[0,0,1]};
  strikes(6);
  const input=structuredClone(ref),grab=structuredClone(p.grab);
  const guided=guide.reference(p,ref);
  assert.deepEqual(ref,input);
  assert.deepEqual(p.grab,grab);
  for(let i=0;i<6;i++)assert.equal(guided.posture.arms[i]===ref.posture.arms[i],(body<14)===(i<3));
 }
});

test('Sur refus du solveur, restaurer la cadence et la référence dans le même intervalle',()=>{
 const p=makeWorld(),c=new GuidedBalance(p);
 try{
  const ref={gait:{period:.34}},calls=[];
  c.coordination.update=()=>{ref.gait.period=.36;return {weight:1}};
  c.coordination.reference=()=>({guided:true});
  c.drive.base.solve=r=>{
   calls.push([r,c.tasks.reference]);
   return r===ref;
  };
  assert(c.drive.solve(ref));
  assert.deepEqual(calls,[[{guided:true},ref],[ref,null]]);
  assert.equal(ref.gait.period,.34);
  assert.equal(c.coordination.state.reason,'solver');
  assert.equal(p.steps,0);
 }finally{c.dispose();p.dispose()}
});

test('Une réinitialisation de MuJoCo invalide la phase et la confiance du contrôle guidé',()=>{
 const p=makeWorld(),c=new GuidedBalance(p);
 try{
  const {coordination:guide}=c;
  guide.clock.strikes=8;
  guide.clock.phase=.8;
  guide.weight=1;
  p.reset();
  c.step();
  assert.equal(guide.clock.phase,null);
  assert.equal(guide.clock.strikes,0);
  assert.equal(guide.weight,0);
  assert.equal(guide.state.weight,0);
 }finally{c.dispose();p.dispose()}
});
