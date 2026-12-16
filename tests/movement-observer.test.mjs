import test from 'node:test';
import assert from 'node:assert/strict';
import {MovementObserver} from '../web/dist/movement-observer.js';
import {fingerprint,landingTiming,groupTurns,gestureJobs,sha,summarizeGestures} from '../scripts/movement-report.mjs';
import {verifyCampaign} from '../scripts/verify-movement.mjs';

const near=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' au lieu de '+y);
function world(){
 const data={time:0,xpos:new Float64Array(33),xmat:new Float64Array(99),qvel:new Float64Array(4),
  qpos:new Float64Array(4),ctrl:new Float64Array(4),xfrc_applied:new Float64Array(12),
  subtree_angmom:new Float64Array(6),subtree_linvel:new Float64Array(6),
  subtree_com:new Float64Array([0,0,0,.006,0,.81]),ncon:0,contact:{delete(){}}};
 for(const id of [1,7,10])data.xmat.set([1,0,0,0,1,0,0,0,1],id*9);
 data.xpos[8]=1.7;
 data.xpos[22]=-.09;data.xpos[31]=.09;
 const model={body_subtreemass:[0,50],body_geomadr:{7:0,10:0},body_geomnum:{7:1,10:1},
  geom_size:[.027,0],geom_pos:[0,0,0],geom_quat:[1,0,0,0],jnt_range:[-1,1,-1,1,-1,1,-1,1]};
 const joints=['right_shoulder2','left_shoulder2','right_hip_y','left_hip_y'].map((name,j)=>({j,a:j,q:j,v:j,name}));
 const p={dt:1/800,data,model,joints,worldPoint(id){return data.xpos.slice(3*id,3*id+3)},
  reactions:{normalLoads:{7:200,10:200}}};
 const c={memory:{frame:[1,0]}};
 return {p,c,d:data};
}

function walk({delay=80,miss=false,offset=0,fall=false,reference=null}={}){
 const {p,c,d}=world(),o=new MovementObserver(p,{reference});
 let snapshot;
 for(let i=0;i<1200+3200;i++){
  const request=i>=1200?null:i>=delay?[0,45,0]:[45,0,0];
  const swings=[[10,40,160],[7,240,360],[10,440,560],[7,640,760+offset],[10,840,960],[7,1040,1160+offset]];
  const phase=swings.find(([,a,b])=>i>=a&&i<b);
  c.memory.swing=phase?{id:phase[0],begin:phase[1]/800,duration:(phase[2]-phase[1])/800}:null;
  for(const id of [7,10])d.xpos[3*id+2]=phase?.[0]===id ? .045 : .027;
  o.before(p,c,request);
  d.time=(i+1)/800;
  for(const id of [7,10])p.reactions.normalLoads[id]=phase?.[0]===id?0:200;
  d.xfrc_applied.fill(0);
  if(request&&!(miss&&i===delay))d.xfrc_applied.set(request,6);
  d.ctrl[0]=i<3?1:0;
  d.qpos[0]=d.qpos[2]=.1*Math.sin(i/50);
  d.qpos[3]=i===500?1.01:0;
  d.qvel[1]=(i/800)**2;
  p.fallen=fall&&i>=100&&i<200;
  o.inspect(p);
  o.after(p,c);
  if(i===delay)snapshot=o.snapshot(false);
 }
 return {movement:o.snapshot(),snapshot};
}

test('À 800 Hz, dater le contact, les deux placements et le retour en double appui',()=>{
 const {movement:m,snapshot}=walk();
 const {physical:p,behaviour:b,quality:q,turns:[e]}=m;
 assert.equal(m.hz,800);
 assert(m.complete);
 assert.equal(m.ticks,4400);
 assert.equal(b.force.requestedTicks,1200);
 assert.equal(b.force.appliedTicks,1200);
 assert(b.force.continuous&&b.stableStop);
 near(b.quietAfterS,0);
 assert.equal(p.saturationTicks,3);
 assert.equal(p.limitTicks,1);
 near(p.minMarginRad,-.01);
 assert.equal(p.limitingJoint,'left_hip_y');
 assert.equal(e.support,'right');
 assert.equal(e.swingFoot,'left');
 assert.deepEqual(e.inFlight,['left']);
 assert.equal(e.phase,'early');
 near(e.swingProgress,1/3);
 near(e.estimatedLandingS,.1);
 near(e.measuredLandingS,.1);
 near(e.landingErrorS,0);
 near(e.stableSupportS,.1);
 assert.deepEqual(e.requestedN,e.deliveredN);
 assert.deepEqual(e.previousN,[45,0,0]);
 assert.deepEqual(e.placements.map(r=>r.time),[.2,.45]);
 assert.deepEqual(snapshot.turns[0].placements,[null,null]);
 assert.equal(snapshot.turns[0].stableSupportS,null);
 assert.equal(q.stepIntervals,5);
 near(q.meanStepS,.25);
 near(q.strides.right.durationS,.5);
 near(q.strideTimeAsymmetry,0);
 near(q.meanDoubleSupportS,.1);
 assert(Math.abs(q.rmsJerkRadS3-1)<1e-6);
 assert.equal(q.strideLengthAsymmetry,null);
 assert.equal(m.reference.humanAvailable,false);
 assert.deepEqual(JSON.parse(JSON.stringify(m)),m);
});

test('Changement tardif et interruption mesurée au tick exact, même si la force reprend',()=>{
 const {movement:m}=walk({delay:140,miss:true,offset:16});
 const e=m.turns[0];
 assert.equal(e.phase,'late');
 assert.deepEqual(e.deliveredN,[0,0,0]);
 assert.equal(m.behaviour.force.continuous,false);
 assert.equal(m.behaviour.force.missingTicks,1);
 assert.equal(m.behaviour.force.maxErrorN,45);
 near(m.quality.strideTimeAsymmetry,.02/.505/2);
 const rows=[{movement:m,ok:true}];
 const groups=groupTurns(rows);
 assert.equal(groups.length,1);
 assert.equal(groups[0].forceN,45);
 assert.equal(groups[0].angleDeg,90);
 assert.equal(landingTiming(rows).matched,1);
});

test('Un pas annulé ne reçoit pas le contact du pas suivant',()=>{
 const {p,c,d}=world(),o=new MovementObserver(p);
 for(let i=0;i<200;i++){
  c.memory.swing=i<50?{id:7,begin:0,duration:.15}:i>100?{id:7,begin:.125,duration:.14}:null;
  const request=i<20?[40,0,0]:[0,40,0];
  d.time=i/800;
  o.before(p,c,request);
  p.reactions.normalLoads[7]=i>=110&&i<180?0:100;
  d.xfrc_applied.set(request,6);
  o.inspect(p);o.after(p,c);
 }
 const [turn]=o.snapshot().turns;
 assert.equal(turn.swingFoot,'right');
 assert.equal(turn.measuredLandingS,null);
 assert.equal(turn.landingErrorS,null);
});

test('Double appui et chute sans attribuer les contacts de GetUp au rattrapage',()=>{
 const {movement:m}=walk({delay:10,fall:true});
 const e=m.turns[0];
 assert.equal(e.phase,'double');
 assert.equal(e.swingFoot,null);
 assert.equal(e.estimatedLandingS,null);
 assert.deepEqual(e.placements,[null,null]);
 assert.equal(e.stableSupportS,null);
 assert.equal(m.behaviour.falls,1);
 assert.equal(m.behaviour.stableStop,false);
 assert.equal(m.quality.meanStepS,null);
 assert.equal(gestureJobs('highlights').length,8);
 assert.equal(gestureJobs('all').length,280);
});

test('Un contact chargé glisse avec le solide. Les contacts hors pied restent distincts.',()=>{
 const {p,c,d}=world();
 p.model.geom_bodyid=[0,7,2,3];
 const contacts=[[0,1],[0,2],[2,3]];
 d.ncon=contacts.length;
 d.contact.get=i=>({geom1:contacts[i][0],geom2:contacts[i][1],pos:[0,0,0],delete(){}});
 p.mj={mj_contactForce(){}};
 p.contactBuffer={GetView:()=>[200]};
 const o=new MovementObserver(p);
 o.before(p,c,[45,0,0]);o.inspect(p);
 d.xpos[21]+=.005;
 o.after(p,c);
 const r=o.snapshot().physical;
 near(r.loadedSlipMm.right,5);
 assert.equal(r.nonFootTicks,1);
 assert.equal(r.selfContactTicks,1);
 assert.deepEqual(r.peakContactN,{'0-2':200,'2-3':200});
 assert.equal(r.peakSlipMm,null);
});

test('Référence facultative alignée sur les contacts confirmés à 800 Hz',()=>{
 const reference={
  metadata:{id:'sinus',source:'simulation',timeUnit:'s',angleUnit:'rad',skeleton:'getup-humanoid'},
  samples:Array.from({length:1200},(_,i)=>({time:i/800,angles:{right_shoulder2:.1*Math.sin((i-1)/50)}})),
  contacts:Array.from({length:6},(_,i)=>({time:.2+i*.25,foot:i%2?'right':'left'})),
 };
 const {movement:m,snapshot}=walk({reference});
 assert.equal(snapshot.reference.reason,'in-progress');
 assert.equal(m.reference.available,true);
 assert.equal(m.reference.pairs.length,4);
 near(m.reference.rmseRad,0);
 near(m.reference.meanAbsOppositeTimeDeltaS,0);
 assert.equal(m.reference.meanAbsCoordinationDelta,null);
 assert.equal(m.reference.humanAvailable,false);
});

test('Le lecteur refuse les paires incomplètes, désordonnées et les forces manquantes',()=>{
 const jobs=gestureJobs('highlights').map(t=>({...t,assist:false}));
 const rows=jobs.map(t=>{
  const end=Math.round(t.job.duration*800);
  const force={requestedTicks:end,appliedTicks:end,missingTicks:0,unexpectedTicks:0,continuous:true,mismatchTicks:0,maxErrorN:0};
  return {...t,ok:true,applied:end,onTarget:80,falls:0,rises:0,solver:{unavailable:0},trajectorySHA256:sha('essai'),
   movement:{complete:true,hz:800,ticks:end+3200,behaviour:{force},turns:[],turnCount:0},
   measurement:{complete:true,stop:true,fall:false,calm:2,drift:0,postDrift:0,excursion:0,lastLift:null}};
 });
 const report={series:'highlights',directOnly:true,observerPairs:0,sources:{},sourcesSHA256:sha('{}'),
  physics:{hz:800,version:'3.17.0'},inputsSHA256:fingerprint(jobs),results:summarizeGestures(rows)};
 assert.equal(verifyCampaign({report,rows}).passed,8);
 assert.throws(()=>verifyCampaign({report,rows:rows.slice(1)}));
 assert.throws(()=>verifyCampaign({report,rows:rows.slice().reverse()}));
 rows[0].movement.behaviour.force.missingTicks=1;
 assert.throws(()=>verifyCampaign({report,rows}));
});
