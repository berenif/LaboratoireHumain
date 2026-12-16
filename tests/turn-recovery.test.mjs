import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinateTurn,lateralStep,observeTurn,planCorrection,placementError,reachable,redirectSwing,transferStep} from '../web/dist/turn-recovery.js';
import {landingGuard} from '../web/dist/movement-state.js';

const near=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' au lieu de '+y);
function fixture(angle=0){
 const axis=[Math.cos(angle),Math.sin(angle)],left=[-axis[1],axis[0]];
 const world=(x,y)=>[x*axis[0]+y*left[0],x*axis[1]+y*left[1]];
 const feet={7:[...world(0,-.09),.027],10:[...world(0,.09),.027]};
 const push={body:1,held:true,force:[...world(0,45),0]};
 const p={push,dt:1/800,reactions:{normalLoads:{7:100,10:300}},data:{xpos:new Float64Array(33)},
  joints:Array.from({length:21},(_,j)=>({j})),model:{jnt_range:Array.from({length:42},(_,i)=>i%2?.2:-.2)}};
 p.data.xpos.set([...world(0,-.10),.79],15);
 p.data.xpos.set([...world(0,.10),.79],24);
 const a={force:[...world(45,0),0],motion:{input:push,active:true},swing:null};
 const ref={axis,left,world,feet,xi:world(-.035,.035),v:[0,0,0],c:[0,0,.81],e:[0,0],mid:[0,0],
  beta:world(0,.135),omega:3.5,effort:push,time:1,age:.05,width:.18,stagger:0,
  desired:[0,0,0],speed:[0,0,0],acc:[0,0,0],posture:{lean:0,roll:0,twist:0,arms:[0,0,0,0,0,0]}};
 const swing=duration=>a.swing={id:10,begin:ref.time,duration,start:feet[10],delta:[...world(.1,0),.025],
  phase:'Marche',clear:true};
 const observe=()=>{observeTurn(p,a,ref);a.force=push.force.slice()};
 return {p,a,ref,swing,observe};
}

test('Prévision et choix du pied invariants par rotation du monde',()=>{
 const decisions=[];
 for(const angle of [0,.9,Math.PI,4.7]){
  const {p,a,ref,observe}=fixture(angle);
  observe();
  assert.equal(a.adaptive.phase,'double');
  const plan=planCorrection(p,a,ref);
  assert(plan.ready);
  assert.equal(plan.id,10);
  assert.equal(a.adaptive.pending,null);
  const [x,y]=plan.delta;
  const decision=[...ref.axis.map((v,k)=>v*plan.delta[k]),x*ref.left[0]+y*ref.left[1]];
  decisions.push([decision[0]+decision[1],decision[2]]);
  near(Math.hypot(...a.adaptive.direction),1);
  assert(Math.hypot(...a.adaptive.residual)<=.3000001);
 }
 for(const [x,y] of decisions){near(x,decisions[0][0]);near(y,decisions[0][1])}
});

test('À erreur longitudinale égale, libérer la jambe allégée et garder un porteur',()=>{
 for(const id of [7,10]){
  const {p,a,ref,observe}=fixture();
  ref.effort.force=[-45,0,0];ref.xi=[-.02,0];ref.beta=[-.135,0];
  p.reactions.normalLoads={[id]:50,[17-id]:350};
  observe();
  const plan=planCorrection(p,a,ref);
  assert.equal(plan.id,id);
  assert(plan.ready);
 }
 const {p,a,ref,observe}=fixture();
 p.reactions.normalLoads={7:0,10:400};
 observe();
 assert(!planCorrection(p,a,ref).ready);
 assert(a.adaptive.pending);
});

test('Dans la zone de pression, réorienter le transfert sans imposer un pas en plus',()=>{
 for(const sign of [-1,1])for(const width of [.20,.30]){
  const {a,ref,observe}=fixture();
  ref.width=width;
  ref.feet[7][1]=-width/2;
  ref.feet[10][1]=width/2;
  ref.xi=[0,0];
  ref.beta=[0,sign*(width/2-.005)];
  ref.effort.force=[0,sign*40,0];
  observe();
  const toward=sign===1?10:7;
  assert.equal(a.motion.next,width<.26?toward:17-toward);
  assert(!a.adaptive&&!a.swing);
 }
});

test('Le porteur doit franchir le seuil de charge avant un départ de côté',()=>{
 const {a,p,ref,observe}=fixture();
 p.reactions.normalLoads={7:30,10:370};
 observe();
 assert(!planCorrection(p,a,ref).ready);
 assert.equal(a.adaptive.pending.id,10);
 p.reactions.normalLoads={7:31,10:369};
 assert(planCorrection(p,a,ref).ready);
 assert.equal(a.adaptive.pending,null);
});

test('Le pas chassé conserve la trajectoire de la seconde jambe et attend un contact mesuré',()=>{
 const {p,a,ref,observe}=fixture();
 Object.assign(p.model,{body_subtreemass:[0,40],body_geomadr:new Int32Array(11),body_geomnum:new Int32Array(11).fill(1),
  geom_quat:[1,0,0,0],geom_size:[.027,0,0],geom_pos:[0,0,0]});
 p.data.xmat=new Float64Array(99);
 p.worldPoint=()=>[0,0,.06];
 observe();
 const plan=planCorrection(p,a,ref);
 assert(plan.ready&&a.adaptive.lateral);
 const {id,duration,delta}=plan;
 const s=a.swing={id,duration,delta:[...delta,.030],start:ref.feet[id],begin:ref.time,phase:'Marche'};
 ref.cop=ref.feet[7];
 lateralStep(p,a.adaptive,ref,s,0);
 assert.deepEqual(Object.keys(ref.gait.swing),['10']);
 const t=duration-.05;
 ref.time+=t;
 lateralStep(p,a.adaptive,ref,s,t);
 assert.deepEqual(Object.keys(ref.gait.swing),['7','10']);
 const left=ref.gait.swing[10],right=ref.gait.swing[7];
 const width=left.goal[1]-right.goal[1];
 assert(width>=.15&&width<=.39);
 assert(right.end>left.end);
 assert(ref.gait.acc.every(Number.isFinite));
 const relay=a.adaptive.relay;
 a.swing=null;
 a.last=id;
 assert(!transferStep(p,a,ref,0));
 assert.equal(a.swing,null);
 assert(transferStep(p,a,ref,90));
 assert.equal(a.swing.id,7);
 assert.equal(a.support,10);
 assert.equal(a.swing.begin,relay.begin);
 assert(a.swing.begin<ref.time);
 assert.equal(a.adaptive.steps,2);
 assert.equal(a.adaptive.relay,null);
 assert(!transferStep(p,a,ref,90));
});

test('Réorienter en début de vol, geler la cible près du contact, préparer le pas suivant',()=>{
 const {p,a,ref,swing,observe}=fixture();
 const s=swing(.185);
 observe();
 assert.equal(a.adaptive.phase,'early');
 redirectSwing(p,ref,s,0);
 assert(s.correction[1]>0);
 assert.deepEqual(ref.desired,[0,0,0]);
 assert.deepEqual(ref.speed,[0,0,0]);
 assert.deepEqual(ref.acc,[0,0,0]);
 const correction=s.correction.slice();
 ref.xi=[-.09,-.07];
 ref.time+=.14;
 observe();
 redirectSwing(p,ref,s,.14);
 assert.deepEqual(s.correction,correction);
 assert(ref.desired[1]>0&&ref.speed[1]>0&&ref.acc[1]<0);
 const late=fixture();
 const leg=late.swing(landingGuard-.001);
 late.observe();
 assert.equal(late.a.adaptive.phase,'late');
 assert(late.a.adaptive.pending);
 redirectSwing(late.p,late.ref,leg,0);
 assert.equal(leg.correction,undefined);
 const buffered=fixture();
 buffered.ref.guardS=.085;
 const fast=buffered.swing(.080);
 buffered.observe();
 assert.equal(buffered.a.adaptive.phase,'late');
 redirectSwing(buffered.p,buffered.ref,fast,0);
 assert.equal(fast.correction,undefined);
});

test('Respecter l’écartement, la portée et les limites des consignes articulaires',()=>{
 const {p,a,ref,observe,swing}=fixture();
 for(const id of [7,10])for(const x of [-10,0,10])for(const y of [-10,0,10]){
  const sign=id===7?-1:1;
  const target=reachable(p,ref,id,[x,y],.16,ref.feet[id]);
  const width=sign*(target[1]-ref.feet[17-id][1]);
  assert(width>=.15-1e-10&&width<=.39+1e-10);
  assert(Math.hypot(target[0],target[1]-sign*.1,.79-.027-.025)<=.791+1e-10);
 }
 swing(.18);observe();ref.time+=.09;
 coordinateTurn(p,a,ref);
 assert(ref.posture.roll&&ref.posture.lean&&ref.posture.twist);
 assert(ref.posture.arms.some(x=>x!==0));
 assert(ref.posture.arms.every(x=>Math.abs(x)<=.175001));
 assert.deepEqual(placementError(ref,[.02,-.05]),[0,0]);
});

test('Fin de poussée, autre entrée, stabilité, grande perte et échéance effacent le rattrapage',()=>{
 for(const end of ['release','grab','new','stable','low','expired','weaken','excess','inactive','other']){
  const {p,a,ref,observe}=fixture();
  observe();
  assert(a.adaptive);
  if(end==='release')p.push=null;
  if(end==='grab')p.grab={};
  if(end==='new')p.push={...p.push};
  if(end==='stable')ref.xi=[0,-.09];
  if(end==='low')ref.c[2]=.55;
  if(end==='expired')ref.time+=1;
  if(end==='weaken')ref.effort.force=[0,10,0];
  if(end==='excess')ref.effort.force=[0,350,0];
  if(end==='inactive')p.push.held=false;
  if(end==='other')p.push.body=3;
  observe();
  assert.equal(a.adaptive,null,end);
 }
});

test('Un cap constant et les petites rotations ne créent pas de correction',()=>{
 const {a,ref,observe}=fixture();
 for(const angle of [0,.1,.32,.50]){
  ref.effort.force=[45*Math.cos(angle),45*Math.sin(angle),0];
  observe();
  assert(!a.adaptive);
 }
});

test('Un cap imprévu remplace l’erreur mémorisée même au milieu du pas',()=>{
 const {p,a,ref,swing,observe}=fixture();
 const s=swing(.16);
 observe();
 redirectSwing(p,ref,s,0);
 const prior=a.adaptive;
 const path=s.redirect;
 prior.relay={id:7};
 ref.time+=.12;
 ref.effort.force=[-45,0,0];
 ref.beta=[-.135,0];
 observe();
 assert(a.adaptive&&a.adaptive!==prior);
 assert(!a.adaptive.relay);
 assert.equal(a.adaptive.phase,'late');
 assert.equal(a.adaptive.steps,0);
 assert.equal(s.redirect,path);
 const fixed=s.correction.slice();
 redirectSwing(p,ref,s,.12);
 assert.deepEqual(s.correction,fixed);
 assert.equal(s.redirect,path);
});

test('Deux virages précoces dans le même pas raccordent position, vitesse et accélération',()=>{
 const {p,a,ref,swing,observe}=fixture();
 const s=swing(.20);
 const at=t=>{
  ref.desired=[0,0,0];ref.speed=[0,0,0];ref.acc=[0,0,0];
  redirectSwing(p,ref,s,t);
  return [...ref.desired,...ref.speed,...ref.acc];
 };
 observe();
 at(0);
 const first=s.correction.slice();
 ref.time+=.060;
 const current=at(.060);
 ref.effort.force=[-45,0,0];ref.beta=[-.135,0];
 observe();
 const revised=at(.060);
 revised.forEach((x,k)=>near(x,current[k]));
 assert.notDeepEqual(s.correction,first);
 assert.equal(s.redirect.path.length,2);
 assert(s.redirect.path.every(curve=>curve.length===6));
 const end=at(.20);
 near(end[0],s.correction[0]);
 near(end[1],s.correction[1]);
 end.slice(3).forEach(x=>near(x,0));
});
