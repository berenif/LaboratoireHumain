import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {PresenceBalance} from '../web/dist/presence-behavior.js';
import {PresenceMemory} from '../web/dist/presence-memory.js';
import {demonstration} from '../web/dist/presence-demo.js';
import {activities,catalogue,challenges,families} from '../web/dist/presence-catalog.js';
import {five,lift as learnedLift,palm,stable} from '../web/dist/presence-activity.js';
import {crossesHoop} from '../web/dist/presence-rally.js';
import {startWaiting} from '../web/dist/waiting.js';
import {reuseViews} from '../web/dist/wasm-views.js';

import {compact,bodyXML} from '../web/dist/compact.js';
const cam={u:[Math.sin(.52),Math.cos(.52),0],back:[.855,-.49,.16]};
let lab;
async function trial(run,{raised=false,prepare}={}){
  const {mj,xml,assets}=await(lab??=balanceLab());
  const p=reuseViews(new Physics(mj,bodyXML(xml,'compact')));
  p.morphology=compact;
  p.setMode('balance');
  const life=new PresenceMemory({storage:()=>null,now:()=>1700000000000+Math.round(p.data.time*1000)});
  prepare?.(life);
  const c=new PresenceBalance(p,{intent:'auto',adaptiveRecovery:true,assets},life,()=>.42);
  const {activities:a,contact}=c;
  const signal=action=>a.signal(action);
  const game=()=>a.current;
  const start=(id,routine)=>{a.start(id,routine);return game()};
  const trace=()=>[c.time.toFixed(3),game()?.id,game()?.stage,game()?.state,game()?.hint].join(' · ');
  function step(seconds,until){
    for(let i=0;i<Math.round(800*seconds);i++){
      c.step();
      if(until?.())break;
    }
    assert.equal(p.dt,1/800);
    assert(p.data.qpos.every(Number.isFinite),trace());
  }
  function wait(until,seconds=15){
    if(!until())step(seconds,()=>until()||game()?.ended);
    assert(until(),trace());
  }
  const stage=(name,seconds)=>wait(()=>game()?.stage===name,seconds);
  const state=(name,seconds)=>wait(()=>game()?.state===name,seconds);
  // Même prise et même durée physique que le visiteur. Aucun membre
  // n'est déplacé par écriture dans qpos, qvel ou les forces du solveur.
  function touch(kind,body,dx=0,dz=0,duration=.14,rest=.30,until,fraction){
    const view={...cam};
    if(kind==='ball'){
      const [x,y]=c.memory.frame,s=game().ballHand===16?-1:1;
      view.u=[x*cam.u[0]*s-y*cam.u[1],y*cam.u[0]*s+x*cam.u[1],0];
    }
    contact.begin(kind,body,view,fraction);
    const hold=contact.current;
    if(dx||dz)contact.move(dx,dz);
    step(duration,()=>until?.(hold));
    contact.end();
    step(rest);
    return hold;
  }
  const tap=(hand=13)=>touch('hand',hand);
  const lift=(hand=13)=>touch('hand',hand,0,.31,.80,.42);
  const foot=(body=7)=>touch('foot',body,0,.17,2,.48,g=>g.raised&&c.time-g.raised>.035);
  const stroke=()=>touch('head',2,.04,0,.7,.42);
  const push=()=>touch('torso',1,.24,0,.16,1);
  const sign=s=>s.kind==='lift'?lift(s.body):tap(s.body);
  const guide=()=>touch('hand',16,.32,0,1.12);
  const launch=()=>{
    stage('launch',21);
    const body=game().ballHand;
    const hits=c.ball.hits;
    const result=touch('ball',0,body===16?-.34:.34,.09,.36,0);
    assert(result.excursion>.055);
    wait(()=>game().ended||game().stage==='reel');
    assert(c.ball.hits>hits,trace());
    assert.equal(life.moments[0].kind,'return',trace());
    assert.equal(life.moments[0].body,body);
    return body;
  };
  try{
    startWaiting(c,{wristRaised:raised});
    step(1.45);
    await run({c,p,life,a,game,contact,start,signal,step,wait,stage,state,touch,tap,lift,foot,stroke,push,sign,guide,launch});
  }finally{c.dispose();p.dispose()}
}

test('Guide · six familles de six, cinq défis, identifiants uniques et descriptions complètes',()=>{
  assert.equal(activities.length,36);
  assert.equal(challenges.length,5);
  assert.equal(catalogue.size,41);
  assert.equal(families.length,6);
  for(const [id] of families)assert.equal(activities.filter(item=>item.family===id).length,6);
  for(const item of catalogue.values()){
    const {id,title,help,keys,demo}=item;
    assert(id&&title&&help&&keys&&demo);
    const still=demonstration(item,true),animated=demonstration(item,false);
    assert(still.includes(title)&&animated.includes(title));
    assert(!/NaN|undefined|null/.test(still+animated));
    assert(!still.includes('<animate')&&animated.includes('<animate'));
  }
});

const journeys={
  highFive({stage,tap,game,c}){
    const hits=c.ball.hits;
    stage('five');
    const g=tap();
    assert(g.start[2]>.98&&g.impulse>.22&&g.five);
    assert(game().progress.impulse>.22);
    assert.equal(c.ball.hits,hits);
  },
  shoulder({touch,game}){
    touch('shoulder',14,0,0,.15,.4,null,.10);
    assert.equal(game().look.body,14);
    assert.equal(game().player.sign.body,16);
  },
  forearm({touch}){
    const g=touch('forearm',12,-.06,.105,.55);
    assert(g.displacement>.026&&g.tension<1);
  },
  elbow({touch}){
    const g=touch('upper',11,-.10,.08,.56,.4,null,.90);
    assert(g.displacement>.026&&g.compensation>.03);
  },
  pats({stroke,touch,a}){
    stroke();
    assert.equal(a.patReaction.kind,'soft');
    touch('head',2);
    touch('head',2);
    assert.equal(a.patReaction.kind,'playful');
  },
  rock({touch,game}){
    for(const x of [-.076,.076,-.076]){
      const g=touch('torso',1,x,0,.22,.33);
      assert(Math.abs(g.lateral)>.42&&g.soft);
      if(game().progress.done<3)assert(game().pressure*g.lateral<0);
    }
  },
  liftFoot({foot}){
    const g=foot(10);
    assert(g.transferred<g.raised&&g.clearance>.012);
  },
  oneLeg({foot,p,game,state}){
    foot();
    assert(!p.grab&&!p.push);
    state('completed');
    assert(game().progress.held>=.85);
  },
  weight({touch,game}){
    touch('torso',1,-.085,0,.8);
    assert(game().progress.load>.62);
  },
  squats({touch,p}){
    for(let i=0;i<2;i++){
      const g=touch('hand',13,0,-.16,.85,1.3);
      assert(g.bent&&p.data.subtree_com[5]>g.height-.023);
    }
  },
  resist({touch}){
    const g=touch('forearm',12,-.216,.025,.45);
    assert(g.braced>.06&&g.tension>.45&&g.peak>6);
  },
  freeze({touch,signal,c}){
    touch('hand',13,-.32,0,1.15,.05);
    assert(c.stepsTaken>0);
    signal('stop');
  },
  double({tap,game,life}){
    tap();
    tap();
    assert.equal(game().signs.length,2);
    assert.equal(life.moments.length,1);
  },
  mirror({lift,game,wait}){
    const g=lift();
    wait(()=>game().player?.sign);
    const s=game().player.sign;
    assert.equal(s.body,16);
    assert.deepEqual(s.arm,[-g.arm[0],-g.arm[1],g.arm[2]]);
  },
  rhythm({tap,step,signal,game}){
    tap(13);tap(16);step(.43);tap(16);
    signal('finish');
    const [short,long]=game().progress.intervals;
    assert(long>1.5*short);
  },
  leader({game,sign,stage}){
    stage('copy');
    for(const s of game().signs)sign(s);
  },
  reverse({lift,tap,game}){
    lift();tap(16);
    assert.deepEqual(game().player.signs.map(s=>s.body),[16,13]);
  },
  finish({lift,tap,stage}){
    lift();tap(16);stage('copy');tap(16);
  },
  come({signal}){signal('place')},
  guide({signal,guide,life,game,c,state}){
    signal('place');
    const hand=guide();
    assert(hand.guided&&hand.guidedSteps>0);
    state('completed');
    assert.equal(game().progress.guidedSteps,hand.guidedSteps);
    assert.equal(life.moments[0].steps,hand.guidedSteps);
    assert(c.stepsTaken>hand.guidedSteps);
  },
  path({signal,game}){
    for(let i=0;i<4;i++)signal('place');
    assert.equal(game().markers.length,4);
  },
  stopGo({signal,wait,stage,c}){
    signal('place');
    wait(()=>c.stepsTaken>0);
    signal('stop');
    stage('stopped');
    assert(stable(c));
    signal('go');
  },
  turn({signal,wait,c,state,game}){
    signal('place');
    wait(()=>c.stepsTaken>0);
    signal('place');
    state('completed');
    assert(game().progress.turn>.28);
  },
  home({signal,c,state}){
    signal('place');
    state('completed');
    assert(Math.hypot(...c.snapshot().feet)<.18);
  },
  leftBall({launch}){assert.equal(launch(),16)},
  rally({launch}){assert.deepEqual([launch(),launch()],[13,16])},
  target({launch,game}){launch();assert(game().progress.crossed)},
  gentle({launch,game}){launch();assert(game().progress.speed>=.25&&game().progress.speed<=1.10)},
  moving({stage,game,step,launch}){
    stage('launch');
    const original=game().target.hoop.center;
    step(.25);
    assert.notDeepEqual(game().target.hoop.center,original);
    launch();
    assert(game().progress.crossed);
  },
  tiles({signal,game,p,step}){
    signal('place');signal('place');signal('go');
    assert.deepEqual(game().target.loads,[0,0]);
    let duration=0;
    step(15,()=>{
      const {loads,lit}=game().target;
      for(const [i,body] of [7,10].entries())
        assert(loads[i]<=(p.reactions.normalLoads[body]??0)+1e-5);
      duration=Math.max(...loads)>30?duration+p.dt:0;
      const recorded=game().progress.activations;
      assert.equal(recorded.length,Number(lit));
      if(lit){
        assert(duration>=.06);
        assert.equal(recorded[0].duration,duration);
        assert.deepEqual(recorded[0].loads,loads);
        assert.equal(recorded[0].at,game().time);
      }
      return lit;
    });
    assert(game().target.lit);
  },
  invite(t){
    const {game,signal,life}=t;
    assert.equal(game().state,'invitation');
    const proposed=game().id;
    signal('other');
    assert.notEqual(game().id,proposed);
    assert.equal(life.proposals[0],game().id);
    signal('accept');
    journeys[game().id](t);
  },
  greeting({stage,sign,game}){
    stage('copy');sign(game().expected);
  },
  teach({lift,tap,game,signal,life,state}){
    lift();tap(16);
    assert.equal(life.routines.length,0);
    signal('finish');
    assert(game().player);
    state('completed');
    assert.equal(life.routines[0].signs.length,2);
  },
  practice({game}){assert(game().player.signs.length)},
  reconcile({stroke}){stroke();stroke()},
  ritual({game,signal,tap,stage}){
    assert.equal(game().id,'highFive');
    signal('accept');
    stage('five');tap();
  },
  secret({lift,tap,stage,state,life}){
    lift();tap(16);stage('five');tap();
    state('completed');
    assert.deepEqual(life.routines[0].signs.map(s=>s.kind),['lift','tap','five']);
  },
  obstacle({signal,guide,stage,foot,game,state}){
    signal('place');signal('place');signal('place');
    guide();
    stage('foot',35);
    assert.equal(game().progress.done,3);
    assert(Math.max(...game().target.loads)>30);
    foot();
    state('completed');
    assert(game().progress.held>=.85);
    assert.equal(game().progress.activations.length,3);
    for(const a of game().progress.activations)assert(a.duration>=.06&&Math.max(...a.loads)>30);
  },
  cooperative({signal,guide,launch,stage,game}){
    signal('choose');signal('place');guide();
    let radius=1;
    for(const [i,hand] of [13,16,13].entries()){
      stage('launch',25);
      const hoop=game().target.hoop;
      assert(hoop.radius<radius);
      assert.equal(hoop.moving,i===2);
      radius=hoop.radius;
      assert.equal(launch(),hand);
    }
  },
  duel({lift,tap,game,stage,sign,life}){
    lift();tap(16);
    for(const length of [3,5]){
      stage('copy',20);
      assert.equal(game().signs.length,length);
      for(const s of [...game().signs])sign(s);
      assert.equal(game().stage,'add');
      tap(16);
    }
    assert.equal(game().signs.length,6);
    assert.equal(life.routines.length,0);
  },
  surprise({push,stroke,tap,life,state}){
    push();push();
    const low=life.traits.trust;
    assert(life.wary);
    stroke();tap();state('completed');
    assert(!life.wary&&life.traits.trust>low);
  }
};

for(const {id,title,family} of catalogue.values()){
  test('Activité · '+title,()=>trial(t=>{
    const {c,life,game,start,state}=t;
    if(id==='ritual')for(let i=0;i<2;i++)life.remember('activity',{id:'highFive',success:true});
    start(id);
    journeys[id](t);
    state('completed',40);
    assert.equal(game().progress.done,game().progress.total);
    assert(life.familiarity[id]?.successes>0);
    if(id==='invite'||id==='ritual'){
      assert(!life.favorites.includes(id)&&!life.recent.includes(id));
      assert.equal(life.achievements.length,1);
      assert.equal(life.achievements[0].id,game().id);
    }
    if(family==='travel'||id==='tiles'){
      assert(c.stepsTaken>0&&stable(c));
      assert(game().progress.distance<.16);
    }
    assert.equal(c.falls,0);
  }));
}

test('Cerceau · après deux secondes de visée, le lancer clavier atteint la paume avant l’avant-bras',()=>trial(t=>{
  const {start,stage,step,contact,game,c}=t;
  step(1.25);
  start('target');
  stage('launch');
  game().adjust(-.03,.025);
  step(2);
  const hits=c.ball.hits;
  contact.begin('ball',0,{...cam,u:game().launchAxis()});
  contact.move(.34,.09);
  contact.current.until=c.time+.36;
  stage('done');
  assert.equal(c.ball.hits,hits+1);
  assert.equal(game().progress.hand,13);
  assert(game().progress.crossed);
},{raised:true}));

test('Paume droite · depuis la pose d’accueil, la montée et la descente dégagent le pendule',()=>trial(t=>{
  const {start,stage,tap,c,state,step}=t;
  step(3.09);
  start('highFive');
  stage('five');
  step(1.1);
  tap();
  state('completed');
  step(.42);
  assert.equal(c.ball.hits,0);
  assert(c.ball.speed<.001);
  assert(!c.wary);
},{raised:true}));

test('Paume · ni le délai expiré, ni la sortie libre ne doivent relancer la balle',()=>trial(t=>{
  const {start,stage,tap,game,c,p,state,step,life,signal}=t;
  start('highFive');
  stage('five');
  step(7.10);
  state('retry');
  assert.equal(life.familiarity.highFive.successes,0);
  signal('retry');
  stage('five');
  step(.96);
  tap();
  state('completed');
  step(.45);
  assert.equal(c.ball.hits,0);
  start('highFive');
  stage('five');
  signal('quit');
  step(.96);
  assert(!game());
  assert.equal(c.ball.hits,0);
  assert(p.data.xpos[3*13+2]<.95);
  assert.equal(life.familiarity.highFive.successes,1);
},{raised:true}));

test('Paume gauche · sa main préférée monte, encaisse la tape et redescend sans heurter la balle',()=>trial(t=>{
  const {start,stage,tap,game,c,p,state,step,life}=t;
  life.traits.preference=-.8;
  const hits=c.ball.hits;
  start('highFive');
  stage('five');
  assert.equal(game().target.body,16);
  const height=p.data.xpos[3*16+2];
  const g=tap(16);
  assert(height>1.02&&g.impulse>.22&&g.five);
  state('completed');
  step(.32);
  assert(p.data.xpos[3*16+2]<height-.24);
  assert.equal(c.ball.hits,hits);
  assert(!c.wary);
}));

test('Échec · une paume absente, trop tôt ou du mauvais côté ne réussit jamais',()=>trial(t=>{
  const {start,signal,stage,state,game,tap,life,step}=t;
  start('highFive');
  tap();
  state('retry');
  signal('retry');
  stage('five');
  tap(16);
  state('retry');
  signal('retry');
  stage('five');
  const end=game().deadline;
  step(end-t.c.time+.05);
  state('retry');
  assert.equal(life.familiarity.highFive.successes,0);
  assert(!life.favorites.includes('highFive'));
  assert.equal(life.achievements.length,0);
  signal('retry');
  stage('five');
  tap(game().target.body);
  state('completed');
  assert.equal(life.familiarity.highFive.successes,1);
}));

test('Échec · un pas encore en l’air, un pied à terre et une statue déjà immobile ne comptent pas',()=>trial(t=>{
  const {start,signal,game,life,touch,c,state,step}=t;
  start('guide');
  signal('place');
  touch('hand',16,.32,0,.13,.01);
  state('retry');
  assert.equal(c.stepsTaken,0);
  assert.equal(game().progress.done,0);
  step(1.7);
  start('oneLeg');
  touch('foot',7,0,.01,.14);
  state('retry');
  start('freeze');
  signal('stop');
  state('retry');
  assert.deepEqual(life.recent,[]);
  assert.deepEqual(life.achievements,[]);
}));

test('Échec · balle lâchée sur place, lancer sans collision et passage hors du disque',()=>trial(t=>{
  const {start,signal,stage,touch,state,life,c,game,launch}=t;
  start('target');
  stage('launch');
  touch('ball',0,0,0,.19);
  state('retry');
  signal('retry');
  stage('launch');
  const hits=c.ball.hits;
  touch('ball',0,.07,.29,.12,0);
  state('retry');
  assert.equal(c.ball.hits,hits);
  assert.equal(life.rally,0);
  assert.equal(life.familiarity.target.successes,0);
  signal('retry');
  stage('launch',21);
  game().adjust(.22,.28);
  launch();
  state('retry');
  assert.equal(game().progress.done,0);
  assert.equal(life.familiarity.target.successes,0);
  assert(!life.achievements.length);
  assert(game().retryAt>c.time);
  t.step(3);
  stage('launch',21);
  assert.equal(life.familiarity.target.successes,0);
  game().adjust(-.22,-.28);
  launch();
  state('completed');
  assert.equal(life.familiarity.target.successes,1);
}));

test('Cerceau · interpolation du passage, rayon de la balle, sens du tir et mouvement relatif',()=>{
  const a={normal:[1,0,0],center:[0,0,0],radius:.20};
  const b={...a,center:[0,.12,0]};
  assert(crossesHoop([-.01,.16,0],[.01,.16,0],a,b,.082));
  assert(!crossesHoop([-.01,.16,0],[.01,.16,0],a,a,.082));
  assert(!crossesHoop([.01,0,0],[-.01,0,0],a,b,.082));
  assert(!crossesHoop([-.01,0,0],[-.005,0,0],a,b,.082));
});

test('Suite secrète · mauvaise main, geste manquant, interruption de sa tentative puis rappel',()=>trial(t=>{
  const {start,lift,tap,stage,state,signal,life,game,stroke}=t;
  start('secret');lift();tap(13);
  state('retry');
  assert.equal(game().signs.length,1);
  signal('retry');tap(16);stage('five');tap();
  stage('show');stroke();state('interrupted');
  assert.equal(life.routines.length,0);
  signal('retry');state('completed');
  const saved=life.routines[0];
  assert.equal(saved.signs.length,3);
  start('reverse',saved);
  assert.deepEqual(game().player.signs,saved.signs.slice().reverse());
  state('completed');
  start('finish');stage('five');tap(13);
  state('completed');
  assert.equal(life.routines.length,1);
}));

test('Duel · une erreur de mémoire ou une interruption laisse reprendre la même manche',()=>trial(t=>{
  const {start,lift,tap,step,stage,state,signal,life,game,stroke}=t;
  start('duel');
  stroke();
  state('retry');
  signal('retry');lift();tap(16);
  stage('copy');tap(16);
  state('retry');
  const round=game().signs.slice();
  assert.equal(round.length,3);
  signal('retry');step(.5);tap();state('interrupted');
  signal('retry');stage('copy');
  assert.deepEqual(game().signs,round);
  assert(!life.recent.length);
  for(const s of round)t.sign(s);
  stage('add');
  signal('quit');
  assert.equal(game(),null);
  assert(!life.routines.length);
}));

test('Parcours · un contact interrompt la marche et une vraie chute déclenche le relevage',()=>trial(t=>{
  const {start,guide,signal,stage,state,life,step,stroke,c,p,game}=t;
  start('obstacle');
  for(let i=0;i<3;i++)signal('place');
  guide();
  stage('walking');
  stroke();
  state('interrupted');
  assert(!c.activities.navigation);
  signal('retry');
  stage('guide');
  assert.equal(game().markers.length,3);
  step(1);
  p.push={body:1,remaining:.4,force:[-120,0,0]};
  step(2,()=>p.fallen);
  assert(p.fallen);
  state('interrupted');
  assert(!life.recent.length);
  step(16,()=>c.rises>0);
  assert.equal(c.rises,1);
  assert(!p.fallen&&!c.activities.navigation);
  assert(!life.favorites.includes('obstacle'));
}));

test('Renvois · interruption et nouvel essai gardent la main du tour en cours',()=>trial(t=>{
  const {start,signal,stage,guide,launch,game,touch,stroke,state,life}=t;
  start('cooperative');
  signal('choose');signal('place');guide();
  launch();
  stage('launch',21);
  assert.equal(game().ballHand,16);
  touch('ball',0,0,0,.12);
  state('retry');
  signal('retry');stage('launch');
  stroke();state('interrupted');
  signal('retry');stage('launch');
  assert.equal(game().ballHand,16);
  assert.equal(game().progress.done,1);
  assert.equal(life.familiarity.cooperative.successes,0);
  assert.equal(launch(),16);
  assert.equal(game().progress.done,2);
}));

test('Confiance · il décline, accepte une activité calme puis se laisse à nouveau approcher',()=>trial(t=>{
  const {start,signal,game,stroke,push,state,life,c,tap,stage}=t;
  push();push();
  assert(c.wary);
  start('duel');
  state('declined');
  signal('quiet');
  assert.equal(game().id,'reconcile');
  stroke();tap();state('completed');
  assert(!c.wary);
  start('highFive');stage('five');tap(life.favorite);state('completed');
  life.traits.energy=.10;
  start('rally');state('declined');
  signal('quiet');
  assert.equal(game().id,'pats');
  life.traits.energy=.41;
  for(let i=0;i<5;i++)life.remember('activity',{id:'double',success:true});
  start('double');state('declined');
  life.elapse(120);
  signal('retry');stage('record');
  tap(16);tap();state('completed');
}));

test('Habitudes · cinq tapotements le lassent, la main offerte invite sans valider le jeu',()=>trial(t=>{
  const {touch,life,a,start,state,game,tap,stroke}=t;
  for(let i=0;i<5;i++)touch('head',2);
  assert.equal(a.patReaction.kind,'enough');
  assert(life.wary);
  stroke();
  assert(!life.wary);
  life.remember('activity',{id:'highFive',success:true});
  start('ritual');
  state('invitation');
  tap(game().target.body);
  assert.equal(game().stage,'raising');
  assert.equal(life.familiarity.highFive.successes,1);
}));

test('Retrouvailles · après deux suites réussies il commence le salut et attend le dernier signe',()=>trial(t=>{
  const {game,wait,stage,life,tap,state,signal}=t;
  wait(()=>game()?.id==='greeting',5);
  assert.equal(game().state,'demonstration');
  assert.equal(life.proposals[0],'greeting');
  stage('five');
  assert.equal(life.routines[0].successes,2);
  tap(13);state('completed');
  assert.equal(life.routines[0].successes,3);
  assert(!life.wary,'En baissant son bras, il ne confond pas son propre choc avec un lancer.');
  assert.equal(game().next.id,'secret');
  signal('next');
  assert.equal(game().id,'secret');
  assert.equal(game().expected.kind,'lift');
},{prepare(life){
  const signs=[learnedLift(13),palm(16),five(13)];
  for(let i=0;i<2;i++)life.remember('activity',{id:'secret',success:true,signs});
  life.resume(false);
}}));

test('Exploration · un double salut spontané puis un enchaînement direct vers le rythme',()=>trial(t=>{
  const {tap,state,signal,game,life}=t;
  tap();tap(16);
  assert.equal(game().id,'double');
  state('completed');
  signal('next');
  assert.equal(game().id,'rhythm');
  tap();tap(16);tap();
  signal('finish');
  state('completed');
  assert.deepEqual(life.recent.slice(0,2),['rhythm','double']);
}));

test('Apprentissage · une tape sur la mauvaise paume ne remplace jamais le signe demandé',()=>trial(t=>{
  const {tap,signal,start,stage,state,game,life}=t;
  start('teach');tap(16);
  signal('five');stage('five');tap(16);state('retry');
  assert.equal(game().signs.length,1);
  assert(!life.routines.length);
  signal('retry');stage('five');tap(13);
  signal('finish');state('completed');
  assert.equal(life.routines[0].signs[1].kind,'five');
}));

test('Réaction inattendue · interrompre, recommencer et apaiser une méfiance persistante',()=>trial(t=>{
  const {start,stroke,signal,push,tap,state,life,game,step}=t;
  start('surprise');stroke();state('interrupted');
  signal('retry');push();push();push();state('retry');
  assert(life.wary&&!life.favorites.includes('surprise'));
  signal('retry');push();push();
  stroke();tap();step(1);
  assert(life.wary&&game().state==='response');
  for(let i=0;i<8&&game().state!=='completed';i++){
    stroke();step(1);
  }
  state('completed');
  assert(!life.wary);
}));

test('Initiative · à l’écart il propose un jeu, respecte le refus et laisse la mémoire effacée',()=>trial(t=>{
  const {wait,game,signal,life,step}=t;
  wait(()=>game()?.state==='invitation',42);
  assert(game().target);
  assert(!life.recent.length);
  signal('quit');
  assert.equal(game(),null);
  life.forget();
  step(33);
  assert(life.erased&&!life.proposals.length&&!game());
}));

test('Quatre signes · une vraie suite de deux mains, avec une tape en hauteur, puis son inverse',()=>trial(t=>{
  const {start,signal,tap,lift,stage,state,game,life,step}=t;
  start('teach');
  lift(16);
  tap(13);
  signal('five');
  stage('five');
  tap(13);
  stage('record');
  step(.54);
  assert(!life.routines.length);
  lift(13);
  state('completed',22);
  const known=life.routines[0];
  const order=signs=>signs.map(s=>s.kind+s.body);
  assert.deepEqual(order(known.signs),['lift16','tap13','five13','lift13']);
  start('reverse',known);
  assert.deepEqual(order(game().player.signs),order(known.signs).reverse());
  state('completed',24);
  assert.equal(life.routines.length,1);
}));

test('Jeu à deux · prudence, repos, habitude et choix d’un véritable rituel',()=>trial(t=>{
  const {start,signal,stage,game,life,state,push,stroke,tap,guide,launch}=t;
  push();push();
  start('cooperative');state('declined');
  assert(!life.familiarity.cooperative);
  signal('quiet');stroke();tap();
  state('completed');
  life.traits.energy=.12;
  start('cooperative');state('declined');
  assert(!life.familiarity.cooperative);
  life.elapse(600);
  for(let i=0;i<2;i++)life.remember('activity',{id:'cooperative',success:true,score:3});
  start('ritual');
  state('invitation');
  assert.equal(game().invited,'cooperative');
  assert(game().familiarity>.4);
  signal('accept');stage('aim');
  signal('choose');signal('place');guide();
  assert.equal(launch(),13);
  stage('launch',22);
  assert.equal(game().ballHand,16);
  assert.equal(life.familiarity.cooperative.successes,2);
  assert(!life.familiarity.ritual);
  signal('quit');
  assert.equal(game(),null);
}));

test('Initiative · il s’exerce de lui-même sans inventer de contact ou de réussite commune',()=>trial(t=>{
  const {game,life,wait,state}=t;
  wait(()=>game(),42);
  assert(game().observe().automatic);
  assert.equal(game().id,'practice');
  assert.equal(life.proposals[0],'practice');
  assert.equal(game().state,'demonstration');
  assert(!life.familiarity.practice);
  state('completed');
  assert.equal(life.familiarity.practice.successes,1);
  assert.equal(life.routines[0].successes,1);
  assert.equal(life.moments.length,0);
},{prepare(life){
  life.remember('activity',{id:'teach',success:true,signs:[palm(16),learnedLift(13)]});
}}));
