import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceAttention} from '../web/dist/presence-attention.js';
import {pullHand} from '../web/dist/presence-interaction.js';
import {sampleExpression} from '../web/dist/expression.js';
import {Physics} from '../web/dist/engine.js';
import {AdaptiveBalance} from '../web/dist/adaptive-balance.js';
import {startWaiting} from '../web/dist/waiting.js';
import {reuseViews} from '../web/dist/wasm-views.js';
import {balanceLab} from '../scripts/check-balance.mjs';

function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
}

// Repère fixe pour isoler le mouvement des yeux de celui du corps. Garder
// les vrais ressorts et le clignement périodique du témoin en entrée.
function observer(draw=random(7)){
  const a=new PresenceAttention(draw);
  const xmat=new Float64Array(153),xpos=new Float64Array(51);
  for(let i=0;i<17;i++)xmat.set([1,0,0,0,1,0,0,0,1],9*i);
  xpos[5]=1.27;xpos[8]=1.46;
  xpos.set([.34,-.03,1.24],39);
  xpos.set([.08,.27,.74],48);
  const controller={intent:{action:null},memory:{}};
  let previous;
  function sample(t,options={}){
    const source={t,xpos,xmat,velocity:[0,0,0],forceVector:[0,0,0],
      left:205,right:195,leftClear:0,rightClear:0,tilt:.04,...options};
    source.expression=sampleExpression(source,previous);
    previous=source;
    return a.sample(source,controller,[4.34,-2.48,1.64]);
  }
  return {a,controller,sample};
}

test('Présence · du poignet au visiteur, puis ailleurs. Le témoin reste intact',()=>{
  const {a,sample}=observer();
  const start=sample(0);
  assert.equal(a.focus.kind,'wrist');
  assert(start.expression.nod>.25&&start.expression.liftEyes<-.3);
  assert.equal(start.wrist.body,13);
  for(let i=1;i<110;i++)sample(i/100);
  const meet=sample(1.1);
  assert.equal(a.focus.kind,'visitor');
  assert(meet.expression.turn<-.37&&Math.abs(meet.expression.nod)<.13);
  for(let i=111;i<300;i++)sample(i/100);
  assert.equal(a.focus.kind,'away');
  assert(sample(3).expression.turn>.34);
  assert.equal(start.expression.eyeContact,0);
  assert.deepEqual(observer().sample(0),start);
});

test('Présence · deux minutes sans entrée, regards irréguliers et clignements indépendants',()=>{
  for(const seed of [7,241,584]){
    const {a,sample}=observer(random(seed));
    const looks=[],blinks=[],turns=[];
    let closed=false,previous,fixations=0;
    for(let i=0;i<=6000;i++){
      const {expression:e}=sample(i/50);
      if(a.focus.kind==='glance'&&looks.at(-1)!==a.focus)looks.push(a.focus);
      if(e.open<.5&&!closed)blinks.push(i);
      closed=e.open<.5;
      if(a.focus.kind==='idle'&&i/50-a.focus.since>1.1&&
        Math.abs(e.turn-previous.turn)<.001&&Math.abs(e.gaze-previous.gaze)>.06)fixations++;
      previous=e;
      turns.push(e.turn);
    }
    assert(looks.length>=10&&blinks.length>=15&&fixations>5);
    assert(new Set(looks.map(f=>f.subject)).size>=4);
    const intervals=looks.slice(1).map((f,i)=>{
      assert.notEqual(f.subject,looks[i].subject);
      if(i)assert.notEqual(f.subject,looks[i-1].subject);
      return f.since-looks[i].since;
    });
    assert(intervals.every(dt=>dt>=4&&dt<=12.02));
    assert(new Set(intervals.map(dt=>Math.round(dt*10))).size>=7);
    // Une reprise des deux coups d'œil et des trois clignements à chaque
    // cycle de l'atelier rendrait les séries quasi identiques à +8,6 s.
    const shifted=turns.slice(430);
    assert(shifted.filter((x,i)=>Math.abs(x-turns[i])>.12).length>.22*shifted.length);
    assert(blinks.filter(i=>blinks.includes(i+430)).length<blinks.length/3);
  }
});

test('Présence · les yeux précèdent la tête des deux côtés et le délai vaut aussi pour un refus',()=>{
  for(const hand of [13,16]){
    const {a,sample}=observer(()=>.6);
    sample(0);sample(.53);sample(2.2);sample(4);
    const before=sample(5).expression;
    assert(a.approach(hand));
    const eyes=sample(5.07).expression;
    assert.equal(eyes.turn,before.turn);
    assert(Math.abs(eyes.liftEyes-before.liftEyes)>.44);
    const head=sample(5.55).expression;
    assert(head.nod>.24);
    assert.equal(Math.sign(head.turn),hand===13?-1:1);
    assert.equal(a.approach(hand===13?16:13),undefined);
  }
  let refusals=0;
  const {a,sample}=observer(random(216));
  for(let i=0;i<1000;i++){
    sample(5*i);
    const before=a.focus;
    if(!a.approach(13)){
      refusals++;
      assert.equal(a.focus,before);
    }
    assert.equal(a.approach(16),undefined);
  }
  assert(refusals>210&&refusals<290);
});

test('Présence · attendre la récupération avant la rotation du poignet, interrompre le geste sur une prise',()=>{
  const {a,controller,sample}=observer();
  sample(0);
  a.release(16);
  controller.intent.action='recover';
  assert(!sample(.5).wrist);
  controller.intent.action=null;
  assert(!sample(1,{left:0}).wrist);
  assert(!sample(2,{fallen:true}).wrist);
  assert(!sample(3,{velocity:[.4,0,0]}).wrist);
  assert.equal(a.focus.kind,'recover');
  sample(4);
  const glance=sample(4.7);
  assert.equal(a.focus.kind,'release');
  assert.equal(glance.wrist.body,16);
  assert(glance.wrist.angle<-.3);
  assert(!sample(4.72,{grab:{body:16,point:[.08,.27,.74]}}).wrist);
});

test('Présence · un refus laisse agir le ressort, marche réelle à chaque main puis arrêt à 800 Hz',async()=>{
  const {mj,xml,assets}=await balanceLab();
  const p=reuseViews(new Physics(mj,xml));
  try{
    for(const hand of [13,16]){
      p.reset();p.setMode('balance');
      const balance=new AdaptiveBalance(p,{intent:'auto',assets});
      try{
        startWaiting(balance);
        for(let i=0;i<1600;i++)balance.step();
        const a=new PresenceAttention(()=>.1);
        assert.equal(a.approach(hand),false);
        const right=[Math.sin(.52),Math.cos(.52),0];
        const drive=pullHand(p,hand,right);
        assert.equal(Math.hypot(...p.grab.local),0);
        const sign=hand===13?1:-1;
        const start=p.worldPoint(hand,p.grab.local);
        drive.move(sign*.06,0);
        const actions=new Set();
        let reach=0;
        for(let i=0;i<800;i++){
          drive.step();balance.step();
          actions.add(balance.intent.action);
          const point=p.worldPoint(hand,p.grab.local);
          const along=right[0]*(point[0]-start[0])+right[1]*(point[1]-start[1]);
          reach=Math.max(reach,sign*along);
        }
        assert(actions.has('reach')&&actions.has('resist')&&p.lastForce>0);
        assert(reach>.03,'Déplacement réel de la paume vers la cible');
        assert.equal(balance.stepsTaken,0);
        drive.move(sign*.56,-.19);
        for(let i=0;i<4000;i++){
          drive.step();balance.step();
          assert.equal(p.dt,1/800);
          assert.equal(p.grab.body,hand);
          assert(Math.hypot(...p.grab.pace)<.7);
          assert.notEqual(balance.state.phase,'Course');
          assert(!p.fallen);
        }
        assert.equal(balance.intent.action,'follow');
        assert.equal(balance.state.phase,'Marche');
        assert(balance.stepsTaken>=9);
        assert(Math.hypot(...balance.state.com.slice(0,2))>1);
        p.release();
        for(let i=0;i<2800;i++)balance.step();
        assert.equal(balance.falls,0);
        assert.equal(balance.state.phase,'Station');
        assert(!balance.intent.recovering&&Math.hypot(...balance.state.velocity)<.03);
        assert(p.reactions.normalLoads[7]>30&&p.reactions.normalLoads[10]>30);
      }finally{balance.dispose()}
    }
  }finally{p.dispose()}
});
