import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceAttention} from '../web/dist/presence-attention.js';
import {pullHand,hitTest} from '../web/dist/presence-interaction.js';
import {armCue,armCues} from '../web/dist/presence-field.js';
import {BodyGame} from '../web/dist/presence-body-games.js';
import {contactGeometry} from '../web/dist/contact-feedback.js';
import {labelPosition} from '../web/dist/overlay.js';
import {sampleExpression} from '../web/dist/expression.js';
import {Physics} from '../web/dist/engine.js';
import {AdaptiveBalance} from '../web/dist/adaptive-balance.js';
import {startWaiting} from '../web/dist/waiting.js';
import {reuseViews} from '../web/dist/wasm-views.js';
import {balanceLab} from '../scripts/check-balance.mjs';

function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
}

test('Contact · seule la cible au premier plan reçoit la prise, même sur les doigts',()=>{
  const hand={x:100,y:100,scale:260,tip:{x:105,y:120}};
  const scene={hands:[{...hand,body:13,depth:5},{...hand,body:16,depth:4}],
    ball:{x:105,y:120,radius:22,depth:3},contacts:[]};
  for(const touch of [false,true]){
    scene.ball.depth=3;
    assert.equal(hitTest(scene,105,120,touch).kind,'ball');
    scene.ball.depth=4.5;
    assert.equal(hitTest(scene,105,120,touch).body,16);
    assert.equal(hitTest(scene,131,120,touch)?.kind,undefined);
  }
});

test('Contact · les marges tactiles en paysage laissent les deux centres accessibles',()=>{
  const hand={body:13,x:80,y:70,tip:{x:80,y:76},depth:5,scale:92};
  const ball={x:65,y:70,radius:5.8,depth:4};
  const scene={hands:[hand],ball,contacts:[]};
  for(const z of [4,6]){
    ball.depth=z;
    assert.equal(hitTest(scene,80,70,true).kind,'hand');
    assert.equal(hitTest(scene,65,70,true).kind,'ball');
  }
});

test('Présence · la cible du bras reste accessible près de la joue et sous la patte',()=>{
  const face={kind:'head',body:2,x:160,y:221,tip:{x:160,y:221},radius:53,depth:5};
  const hand={body:13,x:114,y:255,tip:{x:110,y:255},depth:4,scale:185};
  const scene={hands:[hand],contacts:[face]};
  for(const [id,kind,body,from,to,y] of [
    ['shoulder','shoulder',11,0,.23,236],['elbow','upper',11,.27,.99,259],
    ['forearm','forearm',12,.04,.84,267],['resist','forearm',12,.04,.84,267]
  ]){
    const part={kind,body,from,to,x:123,y:y-5,tip:{x:123,y:y+5},center:{x:123,y},radius:8,depth:5};
    scene.limbs=[part];
    scene.activity={id,target:{body}};
    const cue=armCue(scene);
    assert(Math.hypot(cue.x-face.x,cue.y-face.y)>face.radius*.82+cue.radius);
    for(const touch of [false,true]){
      for(const dx of [-1,0,1]){
        const hit=hitTest(scene,cue.x+dx*(touch?22:cue.radius),cue.y,touch);
        assert.equal(hit.kind,kind);
        assert.equal(hit.body,body);
        assert(hit.fraction>=from&&hit.fraction<=to);
      }
    }
    scene.activity=null;
    assert.equal(armCue(scene),undefined);
    assert.equal(hitTest(scene,hand.x,hand.y,true).kind,'hand');
    if(id==='resist')continue;
    scene.armGuide=id;
    scene.limbs.push({...part,body:body+3,center:{x:197,y}});
    const both=armCues(scene);
    assert.deepEqual(both.map(p=>hitTest(scene,p.x,p.y,true).body),[body,body+3]);
    scene.armGuide=null;
  }
});

test('Présence · le signal de relâchement dépend du geste et disparaît à l’annulation',()=>{
  const contact={},c={contact,time:0,life:{familiarity:{}}};
  for(const [id,kind,measure] of [
    ['forearm','forearm',{displacement:.04}],['elbow','upper',{displacement:.04,compensation:.05}],
    ['resist','forearm',{braced:.08,tension:.6,peak:8}]
  ]){
    const game=new BodyGame({c},id);
    game.start();
    contact.current={kind,limb:true,pull:{arm:true},impulse:.1,moved:true};
    assert(!game.armRelease);
    Object.assign(contact.current,measure);
    assert.match(game.armRelease,/Relâchez/);
    contact.current=null;
    assert(!game.armRelease);
  }
});

test('Atelier · mesure entre les outils de relecture et la flèche en paysage',()=>{
  const controls={left:10,right:144,top:120,bottom:165};
  const body={left:240,right:330,top:0,bottom:174};
  const free=labelPosition({x:270,y:130},110,568,174,[controls,body]);
  assert.deepEqual(free,{x:180,y:103});
});

test('Contact · contour ouvert, prise immobile et flèche proportionnée à la charge',()=>{
  const cue={kind:'hand',radius:8,dx:-1,dy:0,force:20};
  assert.equal(contactGeometry(cue).length,0);
  cue.active=true;
  const load=contactGeometry(cue);
  assert.equal(load.angle,Math.PI);
  assert(load.radius>18);
  const gentle=contactGeometry({...cue,force:3});
  assert(gentle.length>0&&gentle.length<load.length);
  assert.equal(gentle.tips,1);
  assert.equal(load.tips,2);
  assert.equal(contactGeometry({...cue,kind:'ball',force:4}).tips,2);
  assert.equal(contactGeometry({...cue,force:0}).length,0);
  assert.equal(contactGeometry({...cue,dx:0}).length,0);
  const face={x:100,y:140,radius:55};
  const crossing=contactGeometry({...cue,face,x:100,y:140});
  assert(crossing.radius>face.radius*.82);
  const edge=contactGeometry({...cue,x:42,y:140},390,844);
  assert(edge.behind);
  assert.equal(edge.angle,load.angle);
  const diagonal={...cue,x:284,y:86,dx:-32,dy:27,force:13};
  const normal=contactGeometry(diagonal,568,173);
  const masked=contactGeometry({...diagonal,finger:{x:252,y:109}},568,173);
  assert(!normal.behind&&masked.behind);
  assert.equal(masked.angle,normal.angle);
  assert.equal(masked.length,normal.length);
  const center=contactGeometry({...diagonal,finger:{x:284,y:86}},568,173);
  assert.deepEqual(center,normal);
  const panel={top:190,bottom:225,left:50,right:170};
  const foot={...cue,x:100,y:140,kind:'limb',dx:0,dy:1,reserved:[panel]};
  assert(contactGeometry(foot,390,844).behind);
  assert.equal(contactGeometry({...cue,vector:false,force:3.7}).pressure,1);
  assert.equal(contactGeometry({...cue,vector:false,force:17}).pressure,2);
  assert.equal(contactGeometry({...cue,vector:false,force:0}).pressure,0);
  const head=contactGeometry({...cue,x:280,y:34,dx:0,dy:-10,kind:'head'},568,173);
  assert(head.behind&&Math.abs(head.offset)>head.radius*.85);
  assert.equal(Math.hypot(head.offset,head.rim),head.radius);
});

// Repère fixe pour isoler le mouvement des yeux de celui du corps. Garder
// les vrais ressorts et le clignement périodique du témoin en entrée.
function observer(draw=random(7),eye=[4.34,-2.48,1.64]){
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
    return a.sample(source,controller,eye);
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

test('Présence · le compagnon retrouve les yeux du visiteur en hauteur après le salut',()=>{
  const {a,sample}=observer(random(7),[4,-2.3,3.35]);
  const morphology={id:'compact',spine:.8};
  for(let i=0;i<310;i++)sample(i/100,{morphology});
  const {expression:e}=sample(3.1,{morphology});
  assert.equal(a.focus.kind,'idle');
  assert(e.turn<-.35&&e.nod<-.3&&e.liftEyes>0);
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
