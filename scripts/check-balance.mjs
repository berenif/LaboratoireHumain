// Exécuter après npm run build. Une ligne par essai, y compris les échecs.
// --baseline répète les gestes avec R29. --dense ajoute les angles intermédiaires.
// node scripts/check-balance.mjs --only=push --degrees=1 --yaw=37
// node scripts/check-balance.mjs --only=pull --hand=right
// --only=walk ou --only=drag pour les essais prolongés. --body=torso déplace
// la prise de la main au torse. Les poussées restent au torse.
// node scripts/check-balance.mjs --only=drag --seconds=12 --body=torso
// node scripts/check-balance.mjs --only=push --seconds=.2 --degrees=1
// node scripts/check-balance.mjs --only=walk --newtons=25 --seconds=20
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,add,mul} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import {DenseActor,target} from '../web/dist/local-getup/slow.js';
import {origin,tilt,vec} from '../web/dist/recovery.js';
import {poseBefore} from './r30-observer.mjs';

const read=name=>readFileSync(new URL('../web/dist/'+name,import.meta.url));
const feet=[7,10],hz=800;
const ticks=seconds=>Math.round(seconds*hz);
const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// L'entrée enregistrée du scénario GetUp n'est jamais chargée dans ces essais.
export function loadBalanceAssets(){
  const json=name=>JSON.parse(read('getup-assets/'+name));
  const weights=read('getup-assets/student.bin');
  return {
    actor:new DenseActor(weights.buffer.slice(weights.byteOffset,weights.byteOffset+weights.byteLength)),
    reference:json('reference.json'),
    terminal:target(json('getup-v1.json').referenceMetadata.standingPose),
  };
}

export async function balanceLab(baseline=false){
  return {
    mj:await load(),xml:read('humanoid.xml').toString(),
    Controller:baseline?Decision:(await import('../web/dist/balance.js')).Balance,
    assets:baseline?null:loadBalanceAssets(),
  };
}

// Suivre la séparation réelle. Le déplacement à plat avant le décollage ou
// après le toucher, et la rotation d'un pied encore en appui, ne comptent pas.
function observeFoot(foot,loads,{pos,z},axis,track,steps,i){
  const load=loads[foot]??0;
  if(z>0&&load<1){
    if(!track.air){
      track.air={from:pos,lift:i/hz,peak:0,high:0,supported:true};
      track.pending=null;
      track.streak=0;
    }
    const f=track.air;
    f.peak=Math.max(f.peak,z);
    track.streak=z>=.008?track.streak+1:0;
    f.high=Math.max(f.high,track.streak);
    f.supported&&=loads[17-foot]>1;
    const dx=pos[0]-f.from[0],dy=pos[1]-f.from[1];
    f.advance=dx*axis[0]+dy*axis[1];
    f.travel=Math.hypot(dx,dy);
    return;
  }
  if(track.air){
    const f=track.air;
    if(f.supported&&f.high>=ticks(.05)&&f.travel>=.03)track.pending={...f,touch:i/hz};
    track.air=null;
    track.reload=0;
  }
  if(track.pending){
    track.reload=load>30?track.reload+1:0;
    if(track.reload===ticks(.05)){
      const {lift,touch,advance,travel,peak}=track.pending;
      steps.push({foot,lift,touch,loaded:(i+1)/hz,advance,travel,peak});
      track.pending=null;
    }
  }
}

// Un pas engagé avant le lâcher peut finir en vol après celui-ci. Mesurer
// aussi l'attente initiale et le temps sans progression juste avant le lâcher.
function walking(steps,seconds,release,final,peakN,meanN,stopped,interrupted){
  const active=steps.filter(s=>s.lift<seconds);
  const alternating=active.length>=2&&active.every((s,i)=>i===0||s.foot!==active[i-1].foot);
  let advancing=0,last=0,maxGap=0;
  for(const s of active)if(s.advance>=.02){
    maxGap=Math.max(maxGap,s.lift-last);
    last=s.lift;
    advancing++;
  }
  maxGap=Math.max(maxGap,seconds-last);
  const continuous=!interrupted&&advancing>=4&&alternating&&maxGap<=1.5
    &&release.com>=.20&&release.right>=.10&&release.left>=.10;
  return {continuous,interrupted,stopped,alternating,advancing,maxGap,release,final,peakN,meanN};
}

// Dérive horizontale du repère de pied par épisode de charge continue > 30 N.
// Un pivot peut déplacer ce repère même sans glissement du point de contact.
function plantedDrift(track,load,from,to,active){
  if(!(load>30)){
    track.anchor=track.postAnchor=null;
    return;
  }
  track.anchor??=from;
  track.drift=Math.max(track.drift,horizontal(to,track.anchor));
  if(!active){
    track.postAnchor??=from;
    track.postDrift=Math.max(track.postDrift,horizontal(to,track.postAnchor));
  }
}

// Le système flottant n'a pas de moteur à la racine. Vérifier à chaque
// intervalle que le nouvel état suit l'intégration et que l'unique effort
// extérieur vient de la perturbation demandée, y compris au relevage.
function checkedStep(p,c,q,body,force,observer){
  const d=p.data,n=p.steps,t=d.time;
  q.GetView().set(d.qpos);
  observer?.before(p);
  c.step(observer?.inspect);
  observer?.after(p,c);
  assert.equal(p.steps,n+1);
  assert.equal(p.resets,1);
  assert.equal(p.data,d);
  assert.equal(d.time,t+1/hz);
  assert(d.ctrl.every(x=>Math.abs(x)<=1));
  assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
  assert(d.qfrc_applied.every(x=>x===0));
  assert(d.xfrc_applied.every((x,i)=>Math.floor(i/6)===body?Number.isFinite(x):x===0));
  if(force)assert(d.xfrc_applied.subarray(body*6,body*6+3).every((x,i)=>x===force[i]));
  p.mj.mj_integratePos(p.model,q,d.qvel,1/hz);
  const expected=q.GetView();
  assert(d.qpos.every((x,i)=>Math.abs(x-expected[i])<1e-12),'Discontinuité de pose');
}

function run(p,c,q,{degrees,newtons,seconds,meters,speed,observer,body=meters||speed?16:1,
  sustained=!!speed||newtons>0&&seconds>=4},yaw){
  const rad=(degrees+yaw)*Math.PI/180,axis=[Math.cos(rad),Math.sin(rad),0];
  const force=meters||speed?null:mul(axis,newtons);
  const duration=ticks(seconds);
  const start=vec(p.data.subtree_com,3),steps=[];
  const tracks={7:{drift:0,postDrift:0},10:{drift:0,postDrift:0}};
  const [right,left]=feet.map(b=>origin(p,b));
  const along=(pos,from)=>(pos[0]-from[0])*axis[0]+(pos[1]-from[1])*axis[1];
  const distances=()=>({com:along(vec(p.data.subtree_com,3),start),
    right:along(origin(p,7),right),left:along(origin(p,10),left)});
  const first=p.steps;
  let grip,calm=0,fall=false,getup=false,nonfoot=false,peakCOM=0,peakXi=0;
  let peakN=0,sumN=0,release,releaseCOM,maxExcursion=0,interrupted=false;
  if(meters||speed){
    grip=p.worldPoint(body,[0,0,0]);
    p.beginGrab(body,grip);
  }else p.push={body,remaining:(duration-.5)*p.dt,force,held:sustained};
  for(let i=0;i<duration+ticks(30);i++){
    const active=i<duration;
    if(grip&&active){
      const u=Math.min(1,i/ticks(.5));
      const distance=speed?speed*i/hz:meters*u*u*u*(10+u*(6*u-15));
      p.moveGrab(add(grip,mul(axis,distance)));
    }
    if(grip&&i===duration)p.release();
    const before=poseBefore(p);
    checkedStep(p,c,q,active?body:null,active?force:null,observer?.complete?null:observer);
    const d=p.data,L=p.reactions.normalLoads;
    const com=vec(d.subtree_com,3);
    if(i+1===duration)releaseCOM=com;
    if(!active)maxExcursion=Math.max(maxExcursion,horizontal(com,releaseCOM));
    for(const b of feet)plantedDrift(tracks[b],L[b],before.feet[b].pos,origin(p,b),active);
    if(sustained&&active){
      const applied=Math.hypot(...vec(d.xfrc_applied,6*body));
      sumN+=applied;
      peakN=Math.max(peakN,applied);
      if(i+1===duration)release=distances();
    }
    const other=p.reactions.supportedBodies.some(b=>!feet.includes(b));
    nonfoot||=other;
    const angle=tilt(p),head=d.xpos[8],v=vec(d.subtree_linvel,3);
    fall||=head<.9&&(other||d.xmat[17]<.5);
    getup||=!!c.getup;
    if(active&&(fall||nonfoot||getup))interrupted=true;
    if(!fall&&!getup&&!nonfoot){
      const dx=along(com,start);
      peakCOM=Math.max(peakCOM,dx);
      peakXi=Math.max(peakXi,dx+(v[0]*axis[0]+v[1]*axis[1])*Math.sqrt(com[2]/9.81));
      for(const b of feet)observeFoot(b,L,before.feet[b],axis,tracks[b],steps,i);
    }
    const stable=!active&&!c.getup&&!other&&head>1.4&&angle<.2
      &&L[7]>30&&L[10]>30&&Math.hypot(...v)<.03;
    calm=stable?calm+1:0;
    if(i>=duration+ticks(4)-1&&(!getup||calm>=hz))break;
  }
  const elapsed=p.steps-first,steady=calm>=hz;
  // Temps jusqu'au début de la dernière seconde calme ou de la période
  // continue plus longue. Un retour ultérieur via GetUp reste une chute.
  const timeToQuiet=steady?(elapsed-duration-calm)/hz:null;
  const maxDrift=Math.max(tracks[7].drift,tracks[10].drift);
  const postDrift=Math.max(tracks[7].postDrift,tracks[10].postDrift);
  const lastLift=steps.length?steps.at(-1).lift-duration/hz:null;
  const ok=steady&&!fall&&!getup&&!nonfoot&&maxExcursion<=.35
    &&maxDrift<=.05&&postDrift<=.05&&(lastLift===null||lastLift<=1.5);
  return {degrees,peakCOM,peakXi,fall,nonfoot,getup,steps,steady,
    elapsed:elapsed/hz,quietTail:calm/hz,
    stop:{ok,timeToQuiet,maxExcursion,maxDrift,postDrift,lastLift},
    walking:sustained?walking(steps,duration/hz,release,distances(),peakN,sumN/duration,ok,interrupted):undefined,
    headingStep:steps.some(s=>s.advance>=.02&&s.advance/s.travel>=Math.SQRT1_2),
    rises:c.state.rises,falls:c.state.falls,reportedSteps:c.state.stepsTaken};
}

// Plusieurs perturbations d'une série partagent le même état, même après chute.
// La rotation initiale n'intervient qu'avant le premier pas de simulation.
export function simulate({mj,xml,Controller,assets},events,yaw=0,{adaptiveRecovery=false}={}){
  const p=new Physics(mj,xml);
  p.setMode('balance');
  if(yaw){
    const half=yaw*Math.PI/360;
    p.data.qpos.set([Math.cos(half),0,0,Math.sin(half)],3);
    p.forward();
  }
  const c=new Controller(p,{assets,adaptiveRecovery}),q=new mj.DoubleBuffer(p.model.nq);
  try{
    assert.equal(p.dt,1/hz);
    const control=p.control;
    p.control=()=>{
      const velocity=p.data.qvel.slice();
      control.call(p);
      assert(p.data.qvel.every((x,i)=>x===velocity[i]),'Commande directe des vitesses');
    };
    for(let i=0;i<ticks(2);i++)checkedStep(p,c,q,null,null);
    assert(feet.every(b=>p.reactions.normalLoads[b]>30),'Départ sans double appui');
    return events.map(event=>run(p,c,q,event,yaw));
  }finally{q.delete();c.dispose();p.dispose()}
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  const {values}=parseArgs({options:{
    baseline:{type:'boolean'},dense:{type:'boolean'},only:{type:'string'},
    degrees:{type:'string'},yaw:{type:'string',default:'0'},hand:{type:'string',default:'left'},
    body:{type:'string',default:'hand'},seconds:{type:'string'},newtons:{type:'string'},
  }});
  const increment=Number(values.degrees??(values.dense?22.5:45)),count=360/increment;
  const yaw=Number(values.yaw),body=values.body==='torso'?1:values.hand==='right'?13:16;
  const trials={
    mild:{newtons:15,seconds:.15},push:{newtons:100,seconds:.10},fall:{newtons:120,seconds:.40},
    pull:{meters:.33,seconds:3.8,body},strong:{meters:.50,seconds:3.8,body},
    walk:{newtons:35,seconds:5},drag:{speed:.18,seconds:6,body},
  };
  assert(Number.isSafeInteger(count)&&count>0,'--degrees doit être un diviseur positif de 360');
  assert(values.yaw.trim()&&Number.isFinite(yaw),'--yaw doit être un angle fini');
  assert(['left','right'].includes(values.hand),'--hand=left|right');
  assert(['hand','torso'].includes(values.body),'--body=hand|torso');
  assert(values.only===undefined||Object.hasOwn(trials,values.only),'--only='+Object.keys(trials).join('|'));
  if(values.seconds!==undefined){
    assert(['push','walk','drag'].includes(values.only),'--seconds nécessite --only=push, walk ou drag');
    const n=ticks(Number(values.seconds));
    assert(Number.isSafeInteger(n)&&n>0,'Durée non valide');
    Object.assign(trials[values.only],{seconds:n/hz,sustained:values.only!=='push'});
  }
  if(values.newtons!==undefined){
    assert(['push','walk'].includes(values.only),'--newtons nécessite --only=push ou --only=walk');
    const force=Number(values.newtons);
    assert(Number.isFinite(force)&&force>0,'Force non valide');
    trials[values.only].newtons=force;
  }
  const lab=await balanceLab(values.baseline);
  for(const [kind,event] of Object.entries(trials)){
    if(values.only?values.only!==kind:kind==='walk'||kind==='drag')continue;
    for(let i=0;i<count;i++){
      const [result]=simulate(lab,[{...event,degrees:i*increment}],yaw);
      console.log(JSON.stringify({controller:lab.Controller.name,kind,yaw,...event,...result}));
    }
  }
}
