import assert from 'node:assert/strict';
import test from 'node:test';
import {camera,playroom} from './presence-fixture.mjs';
import {headTarget} from '../web/dist/presence-touch.js';
import {PresenceAttention} from '../web/dist/presence-attention.js';
import {followLight,invite,invitationLook} from '../web/dist/presence-curiosity.js';

function idle(c){
  c.previous='play';
  c.next=c.time;
  c.wonderAfter=0;
  c.lastInput=-10;
}

function stroke(contact,step,side){
  contact.begin('head',2,camera,.55,headTarget('cheek',side,0));
  for(let i=1;i<=18;i++){
    step(.05);
    contact.move(side*.04*i/18,0,headTarget('cheek',side,i/18));
  }
  contact.end();
}

test('Encore une caresse · même joue, une seule invitation malgré deux caresses rapprochées',async()=>{
  for(const side of [-1,1])await playroom(({c,step,contact,life})=>{
    stroke(contact,step,side);
    const history=structuredClone(life.moments);
    assert.equal(history[0].kind,'stroke');
    assert(c.pending.kind==='more'&&c.pending.after>c.time);
    step(1.74);
    const look=invitationLook(c);
    assert(look?.subject==='visitor'&&look.side===side&&look.amount>.95);
    assert.deepEqual(life.moments,history);
    assert(c.moreAfter>c.time+10);
    stroke(contact,step,-side);
    assert(!invitationLook(c)&&c.pending?.kind!=='more');
    step(3.7);
    assert(!c.gesture&&!life.achievements.length);
  },()=>.37);
});

test('Invitation ignorée · attendre une passe du visiteur, y répondre puis respecter le silence',async()=>{
  for(const kind of ['balloon','wobbler'])await playroom(({c,step,contact,life})=>{
    life.relationship.quiet=63;
    c.selectToy(kind);
    step(2.28);
    assert(!c.attempt&&!c.gesture);
    contact.begin('toy',0,camera);
    step(.07);
    contact.end();
    step(4.4);
    const reply=c.attempt;
    assert(reply&&!reply.solo&&reply.contact?.impulse>.005,JSON.stringify(reply));
    assert.equal(reply.result,'returned');
    step(8);
    assert.equal(c.attempt,reply);
    assert(life.relationship.quiet>40&&!life.moments.length&&!life.achievements.length);
  },()=>.014);
});

test('À toi de choisir · la patte, le jouet puis le visiteur sans lancer d’activité ni ajouter de souvenir',async()=>{
  await playroom(({c,step,life})=>{
    idle(c);
    c.wonder='firefly';
    life.traits.play=.9;
    life.relationship.confidence=.95;
    step(.82);
    const hand=invitationLook(c);
    assert.equal(hand?.subject,'paw');
    assert.equal(hand.body,13);
    step(1.2);
    const toy=invitationLook(c);
    assert.equal(toy.subject,'toy');
    assert.deepEqual(toy.point,c.ball.point);
    step(1.8);
    assert.equal(invitationLook(c).subject,'visitor');
    step(1.18);
    assert(!c.gesture&&!c.activities.current);
    assert(!invite(c)&&c.wonderAfter>c.time+20);
    assert(!life.moments.length&&!life.achievements.length);
  },()=>.7);
});

test('Luciole · dérive, suivi du doigt, atterrissage sur la patte réellement levée et départ',async()=>{
  await playroom(({c,p,step,life})=>{
    idle(c);
    step(.94);
    const g=c.gesture,{light}=g;
    assert.equal(invitationLook(c)?.subject,'firefly');
    assert.equal(light.body,16);
    const i=3*light.body;
    const initial=p.data.xpos[i+2];
    assert(light.alpha===1&&!light.perch&&initial<.69);
    const before=[...light.point],y=before[1];
    followLight(c,[.55,-.58,1.15]);
    let distance=0;
    step(4.8,tick=>{
      const gap=Math.hypot(...light.point.map((x,j)=>x-before[j]));
      assert(gap<1.85*p.dt);
      if(tick===360)assert(light.point[1]<y-.46);
      distance+=gap;
      before.splice(0,3,...light.point);
      if(light.perch>.96)assert(p.data.xpos[i+2]>.915);
    });
    assert(distance>1.3&&light.perch>.99);
    assert(Math.hypot(...light.point.map((x,j)=>x-p.data.xpos[i+j]-(j===2?.106:0)))<.02);
    assert.equal(c.falls,0);
    const pointer=g.pointer;
    followLight(c,[.6,-.6,.6]);
    assert.equal(g.pointer,pointer);
    step(4.45);
    assert(!light.perch&&light.alpha<.6);
    step(.65);
    assert(!c.gesture&&p.data.xpos[i+2]<.67&&!c.activities.current);
    assert(!invite(c)&&!life.moments.length&&!life.achievements.length);
  },()=>.37);
});

test('Interruption immédiate · main, tête, balle, choix, activité, appuis et récupération',async()=>{
  await playroom(({c,p,step,contact,life})=>{
    function fly(){
      c.act('firefly',16);
      step(.25);
      assert(c.gesture?.light);
    }
    for(const [kind,body] of [['hand',16],['head',2],['ball',0]]){
      fly();
      contact.begin(kind,body,camera);
      assert(!c.gesture&&!invitationLook(c));
      step(.35);
      assert(!c.gesture);
      contact.end(true);
      step(.55);
      assert(!c.gesture&&!life.moments.length);
    }
    fly();
    c.selectToy('wobbler');
    assert(!c.gesture);
    step(.41);
    fly();
    contact.begin('toy',0,camera);
    assert(!c.gesture&&c.toy.target);
    contact.end(true);
    c.selectToy('ball');
    step(.36);
    fly();
    c.activities.start('mirror');
    assert(!c.gesture&&c.activities.occupied);
    idle(c);
    step(.37);
    assert(!c.gesture&&!invitationLook(c));
    c.activities.clear();
    step(.52);
    fly();
    p.smallPush('lateral');
    step(1/800);
    assert(!c.gesture&&!invitationLook(c));
    step(.7);
    fly();
    p.fallen=true;
    c.decide();
    assert(!c.gesture&&c.quiet===0&&!c.attempt);
    assert(!life.achievements.length);
  });
});

test('Un survol de la patte laisse finir la passe, une vraie prise la remplace',async()=>{
  await playroom(({c,life,step,contact})=>{
    life.traits.trust=.78;
    const gaze=new PresenceAttention(()=>.83);
    c.selectToy('balloon');
    step(1.11);
    const swing=c.gesture;
    assert(swing.reach&&c.attempt.result==='reaching');
    gaze.approach(16,c);
    assert.equal(c.gesture,swing);
    assert(!c.pending&&!gaze.lastApproach);
    step(2.84);
    assert(c.attempt.result==='returned'&&c.attempt.contact.up>.006);
    assert(gaze.approach(16,c));
    assert.equal(c.pending.kind,'offer');
    c.selectToy('wobbler');
    step(1.65);
    assert(c.attempt.result==='reaching');
    contact.begin('hand',16,camera);
    assert(!c.gesture&&!c.attempt);
    contact.end(true);
    assert(!life.moments.length);
  });
});

test('Accalmie · une seule inclinaison discrète, modulée par la fatigue et le côté préféré',async()=>{
  async function turn(energy,preference,pause){
    let angle;
    await playroom(({c,p,life,step})=>{
      Object.assign(life.traits,{energy,preference});
      let draws=0;
      c.random=()=>{draws++;return pause};
      c.act('company');
      const heading=()=>Math.atan2(p.data.xmat[12],p.data.xmat[9]);
      const start=heading();
      step(3);
      angle=heading()-start;
      step(3.2,()=>{
        const yaw=heading()-start;
        assert(Math.abs(yaw)<.04);
        assert(Math.sign(angle)*yaw>-.002);
        assert(p.reactions.normalLoads[7]>40&&p.reactions.normalLoads[10]>40);
      });
      assert.equal(draws,1);
      assert(Math.abs(heading()-start)<.002&&!c.gesture&&!life.moments.length);
    });
    return angle;
  }
  const alert=await turn(.91,0,.9);
  assert(alert>.022&&await turn(.36,0,.9)<.8*alert);
  assert(await turn(.75,1,.5)>.004);
  assert(await turn(.75,-1,.5)<-.004);
});

test('Priorités · geste appris avant initiative, pas de sollicitation en état d’alarme ou de fatigue',async()=>{
  await playroom(({c,life,step})=>{
    idle(c);
    life.learn(16,[.6,.48,-.77],.84);
    const saved=structuredClone(life.lesson);
    step(.55);
    assert.equal(c.gesture?.kind,'echo');
    assert.equal(c.gesture.body,16);
    assert.deepEqual(life.lesson,saved);
    assert(!invitationLook(c));
  });
  for(const condition of ['alarm','tired','quiet'])await playroom(({c,life,step})=>{
    idle(c);
    if(condition==='alarm')life.traits.alarm=.89;
    if(condition==='tired')life.traits.energy=.18;
    if(condition==='quiet')life.relationship.quiet=45;
    step(.46);
    assert(!invitationLook(c)&&!invite(c));
    assert.equal(c.gesture?.kind,condition==='alarm'?'guard':condition==='tired'?'doze':'company');
    if(condition!=='tired')return;
    assert(c.resting);
    step(5);
    assert(!c.gesture&&c.next>c.time+7);
    c.next=c.time;
    step(1);
    assert(c.gesture?.kind==='stretch'&&c.gesture.calm);
    assert(c.falls===0&&!c.attempt&&!life.achievements.length);
  },()=>.26);
  const attention=new PresenceAttention(()=>.4);
  attention.nextBlink=3;
  attention.time=3.145;
  assert(attention.blink(1)<.01&&attention.blink(0)>.6);
});

test('Ballon · après un lâcher du visiteur, il lui laisse le temps de reprendre la main',async()=>{
  await playroom(({c,step,life,contact})=>{
    life.traits.play=.9;
    life.relationship.confidence=.83;
    c.selectToy('balloon',16);
    contact.begin('toy',0,camera);
    step(.4);
    contact.end();
    const release=c.time;
    step(2.84);
    const first=c.attempt;
    assert(first?.result==='returned'&&!first.solo&&first.contact.up>.006);
    step(2.13);
    assert(c.time-release<5&&c.toy.velocity[2]<0);
    assert.equal(c.attempt,first);
    assert(!life.moments.length&&!life.achievements.length);
  },()=>.15);
});

for(const kind of ['balloon','wobbler']){
  test('Je joue tout seul · '+kind+' · nouvelle impulsion mesurée, aucune récompense',async()=>{
    await playroom(({c,step,life,p})=>{
      life.traits.play=.9;
      life.relationship.confidence=.83;
      const hand=kind==='balloon'?16:13;
      c.selectToy(kind,hand);
      step(2.84);
      const first=c.attempt;
      assert(first?.result==='returned'&&!first.solo);
      const observed=c.toy.hits;
      step(kind==='balloon'?2.4:14.66);
      const next=c.attempt;
      assert(next.solo&&next.since-first.since>2.6);
      assert.equal(next.body,hand);
      assert(next.contact?.body===hand&&next.contact.impulse>.005&&c.toy.hits>observed);
      assert.equal(next.result,'returned');
      assert(!p.push&&!p.grab&&!p.lastForce&&!c.falls);
      assert(!life.moments.length&&!life.rally&&!life.achievements.length&&!c.ball.hits);
      step(2);
      assert.equal(c.attempt,next);
    },()=>.15);
  });
}
