import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {reuseViews} from '../web/dist/wasm-views.js';
import {compact,bodyXML,morphology,CompactBalance} from '../web/dist/compact.js';
import {bodies,dimensions,bodyXML as experimentXML} from '../web/dist/morphology.js';
import {compatibleProfile} from '../web/dist/gait-profile.js';
import {cmuProfile} from '../web/dist/cmu-profile.js';
import {intentions} from '../web/dist/hand-intent.js';
import {postureReader} from '../web/dist/live-session.js';
import {PadDrive,pushVector} from '../web/dist/push-pad.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {startWaiting} from '../web/dist/waiting.js';
import {HandTrial} from '../web/dist/hand-trial.js';

const {mj,xml,assets}=await balanceLab();
function world(t,intent){
  const p=reuseViews(new Physics(mj,bodyXML(xml,'compact')));
  p.morphology=compact;
  p.setMode('balance');
  const c=new CompactBalance(p,{assets,intent});
  t.after(()=>{c.dispose();p.dispose()});
  return {p,c};
}

test('Compact · compilation à masse, garde et semelles constantes, hors des sept expériences',t=>{
  for(const body of bodies){
    assert.equal(bodyXML(xml,body.id),experimentXML(xml,body.id));
    assert.equal(morphology(body.id),body);
  }
  assert.equal(bodies.length,7);
  assert.throws(()=>bodyXML('<mujoco/>','compact'));
  const {p}=world(t),reference=new Physics(mj,xml);
  t.after(()=>reference.dispose());
  const a=dimensions(reference),b=dimensions(p);
  assert.equal(p.dt,1/800);
  assert.equal(morphology('compact'),compact);
  assert(Math.abs(b.heightM-1.22)<.002);
  assert(Math.abs(b.heightM-compact.heightM)<1e-12);
  assert(Math.abs(b.clearanceM-a.clearanceM)<1e-12);
  assert(Math.abs(b.massKG-a.massKG)<1e-10);
  assert(!compatibleProfile(p,cmuProfile));
  assert.deepEqual(p.joints,reference.joints);
  assert.notDeepEqual(p.model.body_inertia,reference.model.body_inertia);
  for(const [i,id] of p.model.geom_bodyid.entries()){
    if(!id)continue;
    const foot=id===7||id===10;
    for(const key of ['geom_size','geom_pos'])for(let k=3*i;k<3*i+3;k++){
      const expected=reference.model[key][k]*(foot?1:compact.spine);
      assert(Math.abs(p.model[key][k]-expected)<1e-12,key+' · '+id);
    }
  }
  for(const [i,body] of p.model.jnt_bodyid.entries()){
    if(body<2)continue;
    const factor=body===7||body===10?1:compact.legs;
    for(let k=3*i;k<3*i+3;k++)assert(Math.abs(p.model.jnt_pos[k]-reference.model.jnt_pos[k]*factor)<1e-12);
  }
});

function standing(p){
  const load=p.reactions.normalLoads;
  assert(!p.fallen&&load[7]>80&&load[10]>80);
  assert(p.balance.tilt<.15&&Math.hypot(...p.balance.velocity)<.03);
  assert(Math.abs(p.data.subtree_com[5]-.646)<.01);
  assert(Math.abs(p.balance.com[2]-p.data.subtree_com[5])<.001);
  assert.equal(p.resets,1);
}

for(const [body,intent] of [[13,'reach'],[16,'reach'],[13,'crouch'],[13,'follow'],[16,'follow']]){
  const hand=body===13?'droite':'gauche';
  test('Compact · station, '+intentions[intent].toLowerCase()+' avec la main '+hand+' et freinage',t=>{
    const {p,c}=world(t,intent);
    const trial=new HandTrial(p,{body,intent,newtons:10,ticks:960});
    for(let i=0;i<3760;i++){
      if(i===1600)standing(p);
      trial.prepare(p);
      c.step();
      trial.observe(p);
      assert(p.data.qfrc_actuator.subarray(0,6).every(x=>x===0));
      assert(p.data.qfrc_applied.every(x=>x===0));
      assert(p.data.ctrl.every(x=>Math.abs(x)<=1));
      assert(p.data.xfrc_applied.every((x,j)=>x===0||p.grab&&Math.floor(j/6)===body));
    }
    assert.equal(c.falls,0);
    standing(p);
    if(intent==='reach')assert(trial.measures.reachM>.12);
    if(intent==='crouch')assert(trial.measures.dropM>.045);
    if(intent==='follow'){
      assert(c.stepsTaken>=2);
      assert(p.data.subtree_com[3]>.15);
      assert(!c.memory.gait);
    }
  });
}

for(const force of [[350,0,0],[-350,0,0],[0,350,0]]){
  test('Compact · chute et relevage par les seuls moteurs après '+force.join(',')+' N',t=>{
    const {p,c}=world(t);
    let impact=false,active=0,after=0;
    for(let i=0;i<800*16;i++){
      if(i===1200)p.push={body:1,remaining:.2,force};
      if(p.fallen&&p.reactions.supportedBodies.some(b=>b!==7&&b!==10))impact=true;
      c.step();
      if(p.fallen&&p.command.length){
        assert(impact);
        active++;
      }
      assert(p.data.ctrl.every(x=>Math.abs(x)<=1));
      assert(p.data.qfrc_actuator.subarray(0,6).every(x=>x===0));
      assert(p.data.qfrc_applied.every(x=>x===0));
      if(i>1360)assert(p.data.xfrc_applied.every(x=>x===0));
      if(c.rises&&++after>=1600)break;
    }
    assert(active>0);
    assert.equal(c.falls,1);
    assert.equal(c.rises,1);
    standing(p);
  });
}

test('Atelier compact · le disque assisté attend les appuis et mesure le freinage après un virage',t=>{
  const {p,c}=world(t),pad=new PadDrive(),read=postureReader(p);
  startWaiting(c);
  let meter;
  for(let i=0;i<1600+2320+3200;i++){
    if(i===1600){
      assert(p.data.xpos[8]<1.22);
      assert(read().data.xpos[8]>1.4);
      assert(p.data.xpos[8]<1.22);
      pad.set(pushVector(.67,0,0));
      meter=new BalanceMeter(p,null,true);
    }
    if(i===2720)pad.set(pushVector(1,.55,0));
    if(i===3920)pad.set(null);
    p.push=pad.step(read());
    if(i===1600)assert(p.push?.force[0]>30);
    if(i===3919)assert(p.push?.force[1]>15);
    meter?.before(p);
    c.step(()=>meter?.inspect(p));
    meter?.after(read(),c);
  }
  const m=meter.snapshot();
  assert(m.steps>=4);
  assert(m.stop,JSON.stringify(m));
  assert.equal(c.falls,0);
});
