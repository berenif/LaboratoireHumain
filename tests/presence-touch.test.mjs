import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceActivities} from '../web/dist/presence-activities.js';
import {LiveRecorder} from '../web/dist/live-session.js';
import {mannequin} from '../web/dist/mannequin.js';
import {PresenceScene} from '../web/dist/presence-scene.js';
import {projectTargets} from '../web/dist/presence-field.js';
import {Vector3} from '../web/dist/vendor/three.module.min.js';
import {hitTest} from '../web/dist/presence-interaction.js';
import {headTarget,locateTouch,moveTouch,pullsFace,startTouch,tapVariant,touchMode,trackBand} from '../web/dist/presence-touch.js';
import {touchResponse} from '../web/dist/presence-attention.js';
import {feelerTip} from '../web/dist/companion-face.js';
import {playroom,camera} from './presence-fixture.mjs';

const head={body:2,kind:'head',begin:0};
const companion={life:{traits:{trust:.65,play:.5,energy:.86,joy:.55,alarm:0},relationship:{confidence:.55}}};
test('Houppette · viser la mèche haute et la boucle au-dessus des yeux dans les deux vues',async()=>{
  await playroom(({c,p})=>{
    const frame=new LiveRecorder(3).capture(p,'omni',c),pose=mannequin(frame);
    const fingers=[];
    for(const g of pose.geometries)if(g.body===13||g.body===16)fingers[g.body]=g.a;
    for(const [w,lift,focal] of [[1366,0,1750],[320,.25,690]]){
      const scene=Object.assign(Object.create(PresenceScene.prototype),{
        u:camera.u,center:[.03,-.015,.695],handheld:{lift},w,cx:w/2,cy:364,focal,pose,fingers
      });
      scene.aim();
      Object.assign(scene,projectTargets(scene,frame));
      // Points sur les deux mèches de companion.js, indépendants du
      // placement des cibles utilisées par les raccourcis clavier.
      for(const [x,y,z,region] of [[-.03,-.063,.504,'crown'],[-.02,-.033,.491,'crown'],
        [.09,0,.411,'crown'],[.17,0,.381,'forehead'],[.186,0,.365,'forehead']]){
        const q=scene.project(new Vector3(x,y,z).applyMatrix4(pose.coat.bones[2]).toArray());
        const hit=hitTest(scene,q.x,q.y,w===320);
        assert.equal(hit?.kind,'head');
        assert.equal(locateTouch(scene,hit.kind,hit.body,q.x,q.y,w===320).region,region);
      }
    }
  });
});

test('De la tête à la paume · la patte ralentit sans poursuivre son geste ni décaler la prise',async()=>{
  await playroom(({c,p,step,contact,life})=>{
    const pad=()=>Array.from(p.data.xpos.subarray(39,42));
    const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
    step(.54);
    c.act('play',13);
    c.gesture.solo=true;
    step(.5);
    const before=pad();
    contact.begin('head',2,camera,.55,headTarget());
    contact.end();
    assert(!c.gesture&&!c.strike&&!contact.current?.pull);
    step(.14);
    const hand=pad();
    step(.09625);
    // Toujours à portée de sa propre paume, sans agrandir sa cible.
    assert(distance(before,hand)<.05&&distance(hand,pad())<.025);
    assert(!c.gesture&&!c.falls&&!life.rally);
    contact.begin('hand',13,camera);
    contact.move(.06,0);
    step(.26);
    assert.equal(p.grab.body,13);
    assert(!c.activities.lowering&&p.lastForce>0);
    contact.end(true);
    assert(!life.moments.some(m=>['return','swing'].includes(m.kind)));
  });
});

test('Patte freinée · le repos cède aux appuis, au jouet, aux gestes et aux activités',async()=>{
  await playroom(({c,p,step,contact,life})=>{
    function settle(kind,body){
      c.act(kind,body);
      step(.28);
      contact.begin('head',2,camera,.55,headTarget());
      assert(!c.gesture&&!c.attempt);
      step(.14);
      assert.equal(c.activities.lowering?.body,body);
      contact.end(true);
    }
    settle('choice',13);
    c.act('offer',16);
    assert(!c.activities.lowering);
    settle('firefly',16);
    c.selectToy('balloon');
    assert(!c.activities.lowering);
    settle('choice',13);
    c.activities.start('mirror');
    assert(!c.activities.lowering&&c.activities.occupied);
    c.activities.clear();
    step(.3);
    settle('firefly',16);
    step(1.3);
    assert(!c.activities.lowering&&!c.gesture);
    settle('choice',13);
    p.smallPush('lateral');
    c.decide();
    assert(!c.activities.lowering);
    assert(!life.rally&&!life.achievements.length&&!c.falls);
  });
});

test('De la caresse au salut · la patte finit de descendre pendant qu’il se penche',async()=>{
  await playroom(({c,p,step,contact})=>{
    step(.54);
    c.act('greet',16);
    step(.81);
    const height=()=>p.data.xpos[50];
    const start=height();
    assert(start>.92);
    contact.begin('head',2,camera,.55,headTarget('cheek',1,0));
    step(.42,i=>{
      if(i%32===31){
        const u=(i+1)/336;
        contact.move(.06*u,0,headTarget('cheek',1,u));
      }
    });
    assert(!c.gesture&&height()>start-.065);
    contact.end();
    const hand=()=>Array.from(p.data.xpos.subarray(48,51));
    let last=hand(),speed=0;
    step(1.65,i=>{
      if(i%16!==15)return;
      const current=hand();
      speed=Math.max(speed,Math.hypot(...current.map((x,j)=>x-last[j]))/.02);
      last=current;
    });
    assert.equal(c.gesture?.kind,'bow');
    assert(!c.activities.lowering&&height()<.68&&!c.falls);
    assert(speed<1.1,`Vitesse de la paume après la caresse : ${speed} m/s`);
  },()=>.64);
});

test('Téléphone · toucher toute la paume et les doigts sans accrocher le vide voisin',()=>{
  const hand={body:16,x:235.6,y:337.3,tip:{x:242.5,y:333.8},depth:5,scale:135.7,reach:.096};
  const scene={hands:[hand],contacts:[]};
  for(const p of [hand,hand.tip,{x:hand.x+12,y:hand.y}]){
    assert.equal(hitTest(scene,p.x,p.y,true).kind,'hand');
  }
  assert.equal(hitTest(scene,hand.x+.113*hand.scale,hand.y,true)?.kind,undefined);
});

test('Paysage court · la cuisse derrière le visage ne reçoit pas la tape',()=>{
  const point={x:325,y:76,scale:64};
  const face={...point,...head,x:322,radius:18,depth:4.69,tip:{x:322,y:76}};
  const thigh={...point,kind:'thigh',body:8,radius:3.3,depth:5.06,tip:{x:333,y:96}};
  const scene={hands:[],contacts:[face],limbs:[thigh]};
  assert.equal(hitTest(scene,325,76,true).kind,'head');
  // Après le lâcher, le museau se décale d'une dizaine de pixels.
  // Cette position reste dans la joue, devant l'extrémité de la cuisse.
  const moving={...face,x:320,y:79,tip:{x:320,y:79}};
  scene.contacts=[moving];
  assert.equal(hitTest(scene,330,75,true).kind,'head');
  scene.limbs=[{...thigh,depth:4.54}];
  assert.equal(hitTest(scene,330,75,true).kind,'thigh');
  scene.limbs=[thigh];
  scene.contacts=[face];
  assert.equal(hitTest(scene,333,96,true).kind,'thigh');
  scene.activity={id:'thigh',target:{body:8}};
  assert.equal(hitTest(scene,325,76,true).kind,'thigh');
});

test('Tapoter · variation au lâcher, retenue si fatigué ou inquiet',()=>{
  const choose=(p,t={},last)=>tapVariant({random:()=>p,life:{traits:{...companion.life.traits,...t}}},last);
  assert.equal(choose(.42,{energy:.12}),0);
  assert.equal(choose(.9,{alarm:.94}),2);
  assert.equal(choose(.9),3);
  assert.notEqual(choose(.9,{},3),3);
  const t={...press('forehead'),mode:'tap',end:.21};
  const look=variation=>touchResponse({...t,variation},.31,companion);
  assert(look(0).blink>.65&&!look(2).blink);
  assert(look(3).perk>look(0).perk&&look(3).nod<0&&look(2).gaze<0);
});
function press(region,side=0){
  return {...startTouch(head,headTarget(region,side)),force:3.5};
}

test('Front · une respiration sous le doigt ne franchit pas la limite du sommet',()=>{
  const pointer={};
  const zone=(old,region,z)=>{
    const t=headTarget(region);
    trackBand(pointer,old,t,z);
    return t.region;
  };
  assert.equal(zone('forehead','crown',.009),'forehead');
  assert.equal(zone('forehead','crown',.044),'crown');
  assert.equal(zone('crown','forehead',.037),'crown');
  assert.equal(zone('crown','forehead',.018),'forehead');
  assert.equal(zone('forehead','cheek',.018),'cheek');
  assert.equal(zone('cheek','antenna',.018),'antenna');
});

test('Caresse · vitesse entre échantillons, main posée et demi-tour sans dérive de caméra',()=>{
  const eyes={region:'forehead',point:[.41,0,.148]};
  assert(pullsFace(eyes,-.18));
  assert(!pullsFace(eyes,-.06)&&!pullsFace(eyes,.28));
  for(const start of [press('forehead'),press('cheek',1),press('cheek',-1),press('crown'),press('antenna',1)]){
    assert(!pullsFace(start,-.29));
  }
  const t=press('forehead');
  assert.equal(touchMode(t,.2),'touch');
  assert.equal(touchMode(t,.4),'hold');
  const rest=touchResponse(t,.8,companion);
  assert.equal(rest.tilt,0);
  assert(rest.warmth>.8);
  const a=headTarget('forehead',0,0),b=headTarget('forehead',0,1);
  // Même adresse reprojetée depuis une autre pose.
  assert(!moveTouch(t,a,.6,a.point));
  assert.equal(t.travel,0);
  assert(moveTouch(t,b,1.3));
  assert.equal(touchMode(t,1.3),'stroke');
  assert.deepEqual(t.previous,a.point);
  assert(Math.abs(t.speed-.21/.7)<1e-8);
  assert.equal(t.reversals,0);
  const slow=touchResponse(t,1.3,companion);
  assert(slow.tilt<0&&t.direction[1]>.99);
  moveTouch(t,a,1.4);
  const fast=touchResponse(t,1.4,companion);
  assert(t.speed>2&&fast.tilt>0&&fast.warmth<slow.warmth);
  assert.equal(t.reversals,1);
  assert(Math.abs(t.travel-.42)<1e-8);
  assert.equal(touchResponse(t,1.9,companion).tilt,0);
});

test('Joues et antennes · inclinaison, curiosité et rebond du seul côté touché',()=>{
  for(const s of [-1,1]){
    const cheek=touchResponse(press('cheek',s),.7,companion);
    assert(cheek.tilt*s<-.19&&cheek.turn*s>0&&cheek.lean>.4);
    const antenna=press('antenna',s);
    const r=touchResponse(antenna,.07,companion);
    assert(r.gaze*s>.8&&r.warmth===0);
    const e={feelerSide:s,twitch:r.twitch};
    assert.deepEqual(feelerTip(e,-s),feelerTip({},-s));
    assert(Math.abs(feelerTip(e,s)[1]-feelerTip({},s)[1])>.045);
    assert(Math.abs(touchResponse(antenna,.95,companion).twitch)<.01);
  }
  const crown=touchResponse(press('crown'),.75,companion);
  assert(crown.warmth>.4&&crown.warmth<.7);
  assert.equal(crown.tilt,0);
});

test('Émotions · délai, enthousiasme et amplitude dépendent des traits existants',()=>{
  const t=press('cheek',1);
  const reply=(traits,confidence,now=.72)=>touchResponse(t,now,{
    life:{traits:{...companion.life.traits,...traits},relationship:{confidence}}
  });
  assert(reply({energy:.11},.6,.33).warmth<reply({energy:1},.6,.33).warmth);
  assert(reply({alarm:.8},.6,.15).warmth===0);
  assert(reply({trust:.85},.93).lean>reply({trust:.33},.22).lean);
  assert(reply({play:.8,joy:.8},.6).enthusiasm>reply({play:.1,joy:.3},.6).enthusiasm);
  const cancelled={...t,cancelled:true};
  assert(!touchResponse(cancelled,.8,companion));
});

test('Tapes · fenêtre stricte, seuils et progression indépendants de la zone',()=>{
  const c={life:{},time:0},a=c.activities=new PresenceActivities(c);
  function tap(time,duration=.34,impulse=.05){
    c.time=time;
    const g={...head,duration,impulse,inGame:true};
    a.contact(g);
    return g.excess;
  }
  tap(0,.15,.04);
  assert.equal(a.pats.length,0);
  for(const now of [0,.45,1.5,2.4,3.2])assert.equal(tap(now),false);
  assert.equal(a.pats.length,4);
  const t={...press('forehead'),since:3,mode:'tap',end:3.2};
  c.life=companion.life;
  const wary=touchResponse(t,3.25,c);
  assert(wary.defend>.35&&wary.defend<1);
  assert.equal(tap(3.61),true);
  assert.equal(a.patReaction.kind,'enough');
  assert(touchResponse({...t,excess:true},3.65,c).defend>wary.defend);
  tap(4,.3401);
  assert.equal(a.pats.length,0);
});

test('Un contact physique, un seul signe et aucune donnée régionale dans les souvenirs',async()=>{
  await playroom(({c,p,life,step,contact,store})=>{
    const begin=(region,side)=>contact.begin('head',2,camera,.55,headTarget(region,side));
    begin('cheek',-1);
    const g=contact.current;
    for(const [region,side] of [['cheek',-1],['forehead',0],['crown',0],['cheek',1]]){
      const location=headTarget(region,side);
      contact.move(location.point[1]+.31,0,location);
      step(.17);
      assert.equal(contact.current,g);
      assert.equal(g.touch.region,region);
      assert(g.touch.force>1&&g.impulse>.04);
    }
    contact.end();
    assert.equal(c.activities.trail.length,1);
    assert.deepEqual(life.moments.map(m=>m.kind),['stroke']);
    assert.equal(contact.recent.mode,'stroke');
    life.save(false,c.snapshot());
    assert(!/cheek|antenna|forehead|reversals|travel|touch|crown/i.test(store.getItem()));
    step(.25);
    begin('antenna',1);
    const cancel=contact.current;
    step(.06);
    contact.end(true);
    assert(cancel.touch.cancelled&&cancel.touch.released);
    step(.10);
    assert.equal(contact.feedback,null);
    assert.equal(p.push,null);
    assert.equal(c.activities.pats.length,0);
    assert.equal(life.moments.length,1);
    for(const [region,side] of [['antenna',1],['cheek',-1],['forehead',0],['crown',0],['cheek',1]]){
      begin(region,side);
      step(.14);
      contact.end();
      step(.12);
    }
    assert.equal(c.activities.patReaction.kind,'enough');
    assert.equal(contact.recent.excess,true);
    assert.equal(life.moments[0].kind,'startle');
    assert.equal(c.falls,0);
  });
});
