import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {bodyXML,compact} from '../web/dist/compact.js';
import {Physics} from '../web/dist/engine.js';
import {PresenceBalance} from '../web/dist/presence-behavior.js';
import {PresenceMemory,memoryKey} from '../web/dist/presence-memory.js';
import {PresenceBall} from '../web/dist/presence-ball.js';
import {suggestion} from '../web/dist/presence-journal.js';
import {startWaiting} from '../web/dist/waiting.js';
import {origin} from '../web/dist/recovery.js';
import {reuseViews} from '../web/dist/wasm-views.js';

function local(){
  let clock=new Date(2026,1,7,18).getTime(),record=null;
  const store={
    getItem:key=>{assert.equal(key,memoryKey);return record},
    setItem:(key,raw)=>{assert.equal(key,memoryKey);record=raw},
    removeItem:key=>{assert.equal(key,memoryKey);record=null}
  };
  return {
    store,read:()=>JSON.parse(record),advance:s=>clock+=s*1000,
    open:()=>new PresenceMemory({storage:()=>store,now:()=>clock})
  };
}
const lesson={body:16,arm:[.18,.79,-.56],tempo:1.04};
const kinds=m=>m.moments.map(e=>e.kind);

test('Absence · le temps console, la nuit consolide un geste, la pause fige les habitudes',()=>{
  const home=local(),life=home.open();
  assert.equal(life.arrival,null);
  life.remember('startle');
  const alarm=life.traits.alarm;
  life.remember('stroke');
  assert(life.traits.alarm<alarm*.3);
  life.remember('lift',lesson);
  life.save();
  home.advance(5);
  const recent=home.open();
  assert(!recent.arrival.rested&&!recent.thought);
  assert.deepEqual(recent.lesson,life.lesson);
  home.advance(8*3600-5);
  const rested=home.open();
  assert.equal(rested.arrival.seconds,8*3600);
  assert(rested.arrival.slept&&rested.thought.slept);
  assert.equal(rested.thought.kind,'lesson');
  assert.equal(rested.visits,2);
  assert.equal(rested.favorite,16);
  assert(rested.lesson.confidence>life.lesson.confidence+.5);
  assert(rested.traits.alarm<.0001);
  assert.deepEqual(rested.moments,life.moments);
  home.advance(45*86400);
  const later=home.open();
  assert(later.lesson.confidence<rested.lesson.confidence);
  assert.deepEqual(later.lesson.arm,lesson.arm);
  assert(Math.abs(later.traits.preference)<Math.abs(rested.traits.preference));
  rested.save(true);
  home.advance(5*86400);
  const paused=home.open();
  assert.equal(paused.arrival.seconds,0);
  assert.deepEqual(paused.traits,rested.traits);
  assert.deepEqual(paused.thought,rested.thought);
  paused.save();
  home.advance(-10);
  assert.equal(home.open().arrival.seconds,0);
});

test('Un jeu refusé ne lui donne pas envie de rejouer après une nuit',()=>{
  const home=local(),life=home.open();
  life.remember('startle');
  home.advance(2.5);
  life.remember('startle');
  life.save();home.advance(8*3600);
  const wary=home.open();
  assert(wary.wary);
  const {trust,play}=wary.traits;
  wary.remember('swing');
  assert.equal(wary.traits.trust,trust);
  assert.equal(wary.traits.play,play);
  assert.equal(wary.interest(),'quiet');
  wary.save();home.advance(8*3600);
  const next=home.open();
  assert.equal(next.mood,'Méfiant');
  assert.equal(next.thought.kind,'quiet');
  assert.equal(next.arrival.kind,'quiet');
  next.remember('stroke');
  assert(!next.wary);
  next.remember('swing');
  assert.equal(next.interest(),'ball');
});

test('Balle · un lancer manqué interrompt la série même si le carnet regroupe deux lancers',()=>{
  const home=local(),life=home.open();
  for(let n=1;n<=2;n++){
    life.remember('swing');
    home.advance(1);
    life.remember('return',{body:13});
    assert.equal(life.rally,n);
  }
  life.remember('swing');
  home.advance(8);
  life.remember('swing');
  life.save();
  const later=home.open();
  assert.equal(later.rally,0);
  later.remember('return',{body:13});
  assert.equal(later.rally,1);
});

test('Carnet · une longue partie laisse de la place aux rencontres et reprend les anciennes sauvegardes',()=>{
  const home=local(),life=home.open();
  life.remember('stroke');
  life.remember('lift',lesson);
  for(let n=1;n<=20;n++){
    home.advance(1);
    life.remember('swing');
    const launch=life.moments[0].at;
    home.advance(1);
    life.remember('return',{body:13});
    assert.equal(life.rally,n);
    assert.equal(life.moments[0].launched,launch);
    assert.deepEqual(kinds(life),['return','lift','stroke']);
  }
  // Le rangement du carnet ne doit pas faire compter chaque nouvelle
  // relance comme une première rencontre.
  assert(life.traits.trust<.78);
  life.save();
  const data=home.read();
  assert.deepEqual(home.open().moments,data.moments);
  // Format précédent, deux lignes par renvoi.
  data.moments=data.moments.slice(1);
  for(let n=1;n<=5;n++){
    data.moments.unshift({kind:'swing',body:0,steps:0,at:data.saved-20000+3000*n});
    data.moments.unshift({kind:'return',body:13,steps:0,passes:n,at:data.saved-19000+3000*n});
  }
  home.store.setItem(memoryKey,JSON.stringify(data));
  const read=home.open();
  assert.equal(read.rally,5);
  assert.deepEqual(kinds(read),['return','lift','stroke']);
  assert.equal(read.moments[0].launched,data.saved-5000);
});

test('Répertoire · trois gestes distincts, préférence, rythme, ancienne sauvegarde et oubli',()=>{
  const home=local(),life=home.open();
  life.remember('lift',lesson);
  life.save();
  const original=home.read();
  delete original.older;
  home.store.setItem(memoryKey,JSON.stringify(original));
  const learned=home.open();
  assert.deepEqual(learned.repertoire,[life.lesson]);
  const right={body:13,arm:[-.25,-.68,-.18],tempo:.46};
  learned.remember('lift',right);
  const rightSlow={...right,tempo:1.4};
  learned.remember('lift',rightSlow);
  const slow=learned.lesson,fast=learned.older[0];
  // Le même tirage et le même côté. Seuls changent entrain et fatigue.
  const choose=()=>learned.recall({body:13,random:()=>.5});
  learned.traits.energy=learned.traits.joy=1;
  assert.equal(choose(),fast);
  learned.traits.energy=.34;
  assert.equal(choose(),slow);
  learned.remember('lift',lesson);
  assert.equal(learned.repertoire.length,3);
  assert(learned.lesson.confidence>life.lesson.confidence);
  learned.remember('lift',{...right,arm:[.56,-.56,-.82]});
  assert.equal(learned.repertoire.length,3);
  assert.deepEqual(learned.recall({body:16}).arm,lesson.arm);
  learned.save();
  assert.deepEqual(home.open().repertoire,learned.repertoire);
  const malformed={...home.read(),older:[{},null,{}]};
  home.store.setItem(memoryKey,JSON.stringify(malformed));
  assert.deepEqual(home.open().repertoire,[]);
  learned.forget();
  assert.deepEqual(learned.repertoire,[]);
  assert.deepEqual(home.open().repertoire,[]);
});

test('Confiance · six contacts rapprochés apaisent sans valoir six visites',()=>{
  const home=local(),life=home.open();
  life.traits.trust=.92;
  life.remember('startle');
  home.advance(1);
  life.remember('startle');
  const before=life.traits.trust;
  for(let i=0;i<6;i++){
    home.advance(.25);
    life.remember('stroke');
  }
  assert(life.traits.alarm<.001);
  assert(life.traits.trust>before+.1&&life.traits.trust<before+.115);
  assert(life.traits.joy<.45);
  assert.deepEqual(kinds(life),['stroke','startle']);
  home.advance(90);
  const after=life.traits.trust;
  life.remember('stroke');
  assert(life.traits.trust>after+.09);
});

test('Temps long · un sursaut récent le rend prudent, un sursaut ancien ne dicte plus son accueil',()=>{
  const home=local(),life=home.open();
  life.remember('startle');
  life.save();
  home.advance(8*60);
  assert.equal(home.open().arrival.kind,'quiet');
  for(const days of [30,335]){
    home.advance(days*86400);
    const later=home.open();
    assert(!later.wary);
    assert.notEqual(later.arrival.kind,'quiet');
    assert.notEqual(later.interest(),'quiet');
    assert.equal(later.goal.kind,'hand');
    assert.equal(later.moments[0].kind,'startle');
  }
});

test('Conseils · privilégier la prudence, le repos, le projet en cours et ce qui reste à faire',()=>{
  const home=local(),life=home.open();
  const c={life,get wary(){return life.wary},canRecall:false};
  assert.match(suggestion(c),/Levez sa main/);
  life.remember('lift',lesson);
  assert.match(suggestion(c),/autre main, la droite/);
  life.remember('startle');
  assert.match(suggestion(c),/doucement/);
  life.remember('stroke');
  assert.match(suggestion(c),/saluer/);
  life.remember('walk',{body:13,steps:6});
  c.canRecall=true;
  assert.match(suggestion(c),/restée en arrière/);
  c.canRecall=false;
  assert(!suggestion(c).includes('marcher'));
  life.traits.energy=.16;
  assert.match(suggestion(c),/fatigué/);
  life.traits.energy=.9;
  life.remember('lift',lesson);
  life.save();
  home.advance(3600);
  c.life=home.open();
  assert.match(suggestion(c),/main gauche/);
  c.life.advanceGoal({since:c.life.goal.since,from:0,to:1});
  assert.match(suggestion(c),/suite/);
});

test('Mémoire · deux onglets préservent les contacts de l’autre et un effacement ne se défait pas',()=>{
  const home=local(),a=home.open();
  a.remember('stroke');a.save();
  const b=home.open();
  b.remember('startle');b.save();
  a.save(true);
  assert.deepEqual(kinds(home.read()),['startle','stroke']);
  a.remember('lift',lesson);
  b.remember('walk',{body:13,steps:7});b.save();
  a.save();
  assert.deepEqual(kinds(home.read()),['lift','walk','startle','stroke']);
  assert.equal(b.sync(),'updated');
  assert.deepEqual(b.lesson,a.lesson);
  b.remember('stroke');
  assert(a.forget());
  b.save();
  assert.equal(home.read(),null);
  assert.deepEqual(b.moments,[]);
  assert.equal(b.lesson,null);
  b.remember('palm',{body:13});b.save();
  assert.deepEqual(kinds(home.read()),['palm']);
});

test('Mémoire · liste bornée, angles et dates vérifiés, refus du stockage sans blocage de la scène',()=>{
  const home=local(),life=home.open();
  for(let i=0;i<30;i++){
    life.remember('walk',{body:i%2?13:16,steps:2});home.advance(1);
  }
  life.remember('walk',{body:13,steps:3});
  assert.equal(life.moments.length,12);
  assert.equal(life.moments[0].steps,5);
  life.remember('lift',lesson);life.save();
  assert.deepEqual(home.open().moments,life.moments);
  const ok=home.read();
  for(const record of ['{','a'.repeat(9000),
    JSON.stringify({...ok,lesson:{...lesson,arm:[0,0,1.1]}}),
    JSON.stringify({...ok,moments:[{at:-1,kind:'startle'}]}),
    JSON.stringify({...ok,traits:{...ok.traits,trust:2}})]){
    home.store.setItem(memoryKey,record);
    const clean=home.open();
    assert.equal(clean.lesson,null);
    assert.deepEqual(clean.moments,[]);
  }
  const denied=new PresenceMemory({storage(){throw Error('refus')}});
  denied.remember('palm',{body:13});denied.save();
  assert(!denied.persistent);
  assert.equal(denied.moments.length,1);
  assert.equal(denied.forget(),false);
  assert.equal(denied.moments.length,0);
});

const cam={u:[Math.sin(.52),Math.cos(.52),0],back:[.855,-.49,.16]};
let lab;
async function trial(run,{life=local().open(),raised=false,body='reference'}={}){
  const {mj,xml,assets}=await(lab??=balanceLab());
  const p=reuseViews(new Physics(mj,bodyXML(xml,body)));
  if(body==='compact')p.morphology=compact;
  p.setMode('balance');
  const c=new PresenceBalance(p,{intent:'auto',assets},life,()=>.42);
  try{
    startWaiting(c,{wristRaised:raised,place:life.place});
    if(life.place)c.ball.resume(p,life.place,life.arrival.seconds);
    const step=(seconds,watch)=>{
      for(let i=0;i<Math.round(800*seconds);i++){
        c.step();
        watch?.();
      }
      assert.equal(p.dt,1/800);
      assert.equal(c.falls,0);
      assert(p.data.qpos.every(Number.isFinite));
    };
    run({step,p,c,life,contact:c.contact});
  }finally{c.dispose();p.dispose()}
}

test('Contact · tap, annulation et véritable poussée, puis apaisement',async()=>{
  await trial(({p,c,step,life,contact})=>{
    step(1);
    contact.begin('hand',13,cam);
    const g=contact.current;
    contact.end();
    assert(g.ended&&!contact.feedback);
    step(.3);
    assert(g.impulse>.2&&g.peak>3);
    assert.deepEqual(kinds(life),['palm']);
    contact.begin('torso',1,cam);
    contact.move(.32,0);contact.end(true);
    assert.equal(contact.feedback,null);
    step(.3);
    assert.deepEqual(kinds(life),['palm']);
    contact.begin('torso',1,cam);
    contact.move(.32,0);
    const push=contact.current;
    const before=p.data.subtree_com[4];
    step(.25);
    assert(push.impulse>6&&push.impulse<10.15);
    assert.equal(contact.feedback,null);
    assert(Math.abs(p.data.subtree_com[4]-before)>.01);
    assert.equal(life.mood,'Surpris');
    step(2);
    assert.equal(c.gesture?.kind,'guard');
    contact.begin('head',2,cam);
    contact.move(.01,0);
    step(.5);contact.end();step(.35);
    assert(life.traits.alarm<.3&&!c.wary);
    assert.equal(c.gesture?.kind,'bow');
    assert.deepEqual(kinds(life),['stroke','startle','palm']);
  });
});

test('Poignée de main · réponse mesurée contre le ressort et refus quand il se méfie',async()=>{
  for(const body of [13,16])for(const wary of [false,true])await trial(({p,c,step,life,contact})=>{
    step(1.3);
    if(wary)life.traits.trust=.17;
    contact.begin('hand',body,cam);
    const g=contact.current;
    let response=0,load=0;
    step(1.68,()=>{
      const height=origin(p,body)[2];
      response=Math.max(response,height-(g.offered??height));
      load=Math.max(load,-p.data.xfrc_applied[6*body+2]);
    });
    assert.equal(p.grab.body,body);
    assert.deepEqual(contact.feedback,{kind:'hand',body,load:[0,0,0]});
    contact.end();
    assert.equal(c.stepsTaken,0);
    if(wary){
      assert(!g.replied);
      assert.deepEqual(kinds(life),['palm']);
      assert.equal(c.pending.kind,'guard');
    }else{
      assert(g.replied&&response>.035&&load>2);
      assert.deepEqual(kinds(life),['handshake']);
    }
  });
});

test('Apprentissage · attraper une main déjà levée pendant le salut ou une invitation',async()=>{
  for(const body of [13,16])for(const raised of [false,true])await trial(({p,c,step,life,contact})=>{
    if(raised)step(.07);
    else{step(1);c.act('greet',body);step(1.04)}
    const z=origin(p,body)[2];
    contact.begin('hand',body,cam);
    contact.move(0,.31);step(1.05);contact.end();
    assert(origin(p,body)[2]>z+.17);
    assert.equal(c.stepsTaken,0);
    assert.equal(life.lesson?.body,body);
  },{raised});
});

test('Apprentissage · les deux bras refont leur pose mesurée et le geste s’interrompt au contact',async()=>{
  for(const body of [13,16])await trial(({p,c,step,life,contact})=>{
    step(1.35);
    const bottom=origin(p,body)[2];
    contact.begin('hand',body,cam);
    contact.move(.012,.35);
    let peak=-Infinity,angles;
    const offset=body===13?15:18;
    const arm=()=>[0,1,2].map(j=>p.data.qpos[p.joints[offset+j].q]);
    step(1.25,()=>{
      const z=origin(p,body)[2];
      if(z>peak){peak=z;angles=arm()}
    });
    contact.end();
    assert(peak>bottom+.25);
    assert.deepEqual(life.lesson.arm,angles);
    assert.equal(life.favorite,body);
    step(1.7);
    assert(origin(p,body)[2]<bottom+.06);
    step(2.45);
    assert.equal(c.gesture.kind,'echo');
    assert.equal(c.gesture.body,body);
    assert(Math.abs(origin(p,body)[2]-peak)<.08);
    assert(!p.grab&&!p.push);
    contact.begin('hand',body,cam);
    step(.04);
    assert.equal(c.gesture,null);
    contact.end(true);
    assert.deepEqual(kinds(life),['lift']);
  });
});

test('Flexion · la paume tendue ou relevée garde une prise verticale et les genoux fléchissent',async()=>{
  for(const kind of ['guard','offer'])for(const body of [13,16])await trial(({p,c,step,life,contact})=>{
    step(1);
    c.act(kind,body);step(.95);
    const z=p.data.subtree_com[5];
    contact.begin('hand',body,cam);
    contact.move(0,-.16);step(1.35);
    assert.equal(c.intent.action,'crouch');
    assert(p.data.subtree_com[5]<z-.055);
    contact.end();
    assert.equal(life.moments[0].kind,'bend');
    assert.equal(c.stepsTaken,0);
  });
});

test('Répertoire · toucher la paume rappelle le premier des deux gestes réellement appris',async()=>{
  const home=local(),first=home.open();
  const heights={};
  await trial(({p,c,step,contact})=>{
    for(const body of [13,16]){
      step(1.45);
      contact.begin('hand',body,cam);
      contact.move(0,body===13?.32:.21);
      step(1.2,()=>heights[body]=Math.max(heights[body]??0,origin(p,body)[2]));
      contact.end();
      assert.equal(first.lesson.body,body);
    }
    assert.deepEqual(first.repertoire.map(item=>item.body),[16,13]);
    first.save();
  },{life:first});
  home.advance(8*3600);
  for(const tap of [false,true])await trial(({p,c,life,step,contact})=>{
    c.welcome(life.arrival);
    step(5.65);
    assert.equal(c.gesture.kind,'echo');
    assert.equal(c.gesture.body,16);
    assert(Math.abs(origin(p,16)[2]-heights[16])<.08);
    if(tap){
      contact.begin('hand',13,cam);step(.18);contact.end();
      assert.equal(life.moments[0].kind,'palm');
      step(5.5);
    }else step(4.65);
    assert.equal(c.gesture.kind,'echo');
    assert.equal(c.gesture.older,true);
    assert.equal(c.gesture.body,13);
    assert.deepEqual(c.gesture.lesson.arm,first.older[0].arm);
    assert.equal(c.gesture.lesson.tempo,first.older[0].tempo);
    assert(Math.abs(origin(p,13)[2]-heights[13])<.08);
    assert.equal(life.lesson.body,16);
    contact.begin('head',2,cam);step(.05);
    assert(!c.gesture&&!c.pending&&!c.agenda.length);
    contact.end(true);
    assert.deepEqual(kinds(life),tap?['palm','lift','lift']:['lift','lift']);
  },{life:home.open()});
});
test('Balle · équilibre au repos, souplesse du fil et force opposée au point de contact',()=>{
  const ball=new PresenceBall();
  const p={dt:1/800,model:{ngeom:0},data:{time:1}};
  const rest=[...ball.point];
  for(let i=0;i<800;i++)ball.step(p);
  assert(ball.speed<1e-10);
  assert(Math.abs(ball.point[2]-rest[2])<1e-10);
  ball.point[2]+=.35;
  ball.step(p);
  assert(Math.abs(ball.velocity[2]+9.81*p.dt)<1e-9);
  // Sphère mobile en approche, avec une légère compression de l'enveloppe.
  const body=13;
  p.model={ngeom:1,geom_bodyid:[body],geom_type:[2],geom_size:[.04,0,0]};
  p.data.geom_xpos=[ball.point[0]-.12,...ball.point.slice(1)];
  p.data.geom_xmat=[1,0,0,0,1,0,0,0,1];
  p.data.subtree_com=[0,0,0,0,0,0];
  p.data.cvel=new Float64Array(6*(body+1));
  p.data.cvel[6*body+3]=.4;
  let reaction;
  p.apply=(id,point,force)=>{reaction={id,point,force}};
  const force=[0,0,0],hit=ball.contact(p,force);
  assert.equal(hit.body,body);
  assert.equal(reaction.id,body);
  assert(Math.abs(reaction.point[0]-(ball.point[0]-ball.radius))<1e-12);
  assert(force[0]>8);
  assert(force.every((f,k)=>f+reaction.force[k]===0));
});

test('Balle · le repère mesure le ressort du visiteur sans inclure le fil ni la pesanteur',()=>{
  const ball=new PresenceBall(),p={dt:1/800,model:{ngeom:0},data:{time:1}};
  ball.hold();
  ball.step(p);
  assert.equal(Math.hypot(...ball.userForce),0);
  ball.target[0]-=.6;
  ball.step(p);
  assert(Math.abs(ball.userForce[0]+12)<1e-10);
  ball.release();
  assert.equal(ball.userForce,null);
});

test('Pièce · deux secondes hors écran conservent le trajet du pendule, une nuit le laisse au repos',()=>{
  const home=local(),life=home.open(),ball=new PresenceBall();
  const p={dt:1/800,model:{ngeom:0},data:{}};
  ball.recall([1.42,1.08]);
  for(let i=0;i<980;i++)ball.step(p);
  const place=ball.snapshot([.4,.7],-2.2);
  assert(place.motor);
  life.save(false,place);
  home.advance(2);
  const brief=home.open();
  assert.deepEqual(brief.place,place);
  const next=new PresenceBall();
  next.resume(p,brief.place,brief.arrival.seconds);
  for(let i=0;i<1600;i++)ball.step(p);
  assert(Math.hypot(...ball.point.map((x,j)=>x-next.point[j]))<1e-10);
  assert(Math.hypot(...ball.velocity.map((x,j)=>x-next.velocity[j]))<1e-10);
  assert(next.carriage);
  home.advance(8*3600);
  const later=home.open();
  const rested=new PresenceBall();
  rested.resume(p,later.place,later.arrival.seconds);
  assert(!rested.carriage&&!rested.hits);
  assert(Math.hypot(...rested.point.map((x,j)=>x-[1.42,1.08,1.015][j]))<1e-10);
  assert.equal(rested.speed,0);
  for(const broken of [{hook:[0,0]},{yaw:12},{velocity:[0,0,500]},{offset:[0,1e8,0]},{motor:[0]}]){
    const data=home.read();
    data.place={...place,...broken};
    home.store.setItem(memoryKey,JSON.stringify(data));
    assert.equal(home.open().place,null);
  }
});

for(const body of ['reference','compact'])test(body+' · Balle · un vrai renvoi demande une collision et un départ, un tir vertical ne compte pas',async()=>{
  for(const [x,z] of [[.35,.1],[-.35,.1],[0,.6]])await trial(({c,step,life,contact})=>{
    step(1);
    contact.begin('ball',0,cam);contact.move(x,z);
    step(.35);contact.end();
    let speed=0;
    step(3.2,()=>{
      if(life.moments[0]?.kind==='return'&&!speed){
        speed=c.ball.speed;
        assert(c.ball.hits>0&&c.time-c.ball.lastHit>.05);
      }
    });
    if(x){
      assert(speed>.24);
      assert.deepEqual(kinds(life),['return']);
      assert(life.moments[0].launched<=life.moments[0].at);
    }else{
      assert(!speed);
      assert.deepEqual(kinds(life),[]);
    }
  },{body});
});

test('Marche · compter le freinage, puis ramener la balle avec le treuil sans déplacer le corps',async()=>{
  await trial(({p,c,step,life,contact})=>{
    step(1.4);
    contact.begin('hand',13,cam);contact.move(-.34,0);step(2.4);
    const release=c.stepsTaken;
    contact.end();step(2.5);
    assert(c.stepsTaken>release&&c.stepsTaken>=5);
    assert.equal(life.moments[0].steps,c.stepsTaken);
    assert(c.canRecall);
    const old=[...c.ball.point],feet=origin(p,7),hits=c.ball.hits;
    c.recall();
    assert.deepEqual(old,c.ball.point);
    const travel=c.ball.carriage.travel;
    let high=0,last=old;
    step(travel+2.35,()=>{
      const point=c.ball.point;
      high=Math.max(high,point[2]);
      assert(Math.hypot(...point.map((x,k)=>x-last[k]))<.008);
      last=[...point];
    });
    assert(high>1.92);
    assert(!c.ball.carriage&&!c.canRecall);
    assert.equal(c.ball.hits,hits);
    assert(Math.hypot(...c.hook.map((v,k)=>v-c.ball.point[k]))<.085);
    assert(Math.abs(c.ball.point[2]-1.015)<.02);
    assert(Math.hypot(...origin(p,7).map((v,k)=>v-feet[k]))<.03);
  });
});

test('Repos · le réveil et les étirements laissent la balle tranquille, y compris après deux poussées',async()=>{
  for(const wary of [false,true])await trial(({c,life,step})=>{
    if(wary){
      life.remember('startle');
      life.remember('startle');
      life.elapse(8*3600);
      assert(c.wary);
    }
    step(1);
    for(const activity of ['wake','stretch']){
      c.act(activity);
      step(4.5);
      assert.equal(c.ball.hits,0);
      assert(c.ball.speed<1e-8);
    }
  });
});

test('Retrouvailles · le réveil précède le geste et une nouvelle prise change le programme',async()=>{
  const home=local(),life=home.open();
  life.remember('lift',lesson);life.save();home.advance(8*3600);
  for(const interrupt of [false,true])await trial(({c,life,contact,step})=>{
    c.welcome(life.arrival);
    step(.6);
    assert(c.resting);
    assert.equal(c.gesture.kind,'wake');
    if(interrupt){
      contact.begin('head',2,cam);step(.4);contact.end();
    }
    const activity=[];
    step(5,()=>{
      const kind=c.gesture?.kind;
      if(kind&&kind!==activity.at(-1))activity.push(kind);
    });
    if(interrupt)assert.deepEqual(activity,['bow']);
    else{
      assert.deepEqual(activity,['wake','echo']);
      assert.equal(c.gesture.body,16);
      assert.deepEqual(kinds(life),['lift']);
    }
  },{life:home.open()});
});

test('Initiative · il prépare une variante, retrouve le fil après une absence et doit réussir des deux côtés',async()=>{
  const home=local(),first=home.open();
  first.remember('lift',lesson);
  first.save();
  home.advance(5);
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    step(.9);
    assert(!c.gesture&&!c.pending&&!life.goal);
  },{life:home.open()});
  home.advance(55*60);
  const visit=home.open();
  assert(visit.goal.readiness>.52);
  assert(!visit.arrival.waking);
  await trial(({c,life,step})=>{
    c.beginActivity(life.arrival);
    assert.equal(c.gesture.kind,'echo');
    assert.equal(c.gesture.body,16);
    assert.equal(life.discovery,null);
    step(1.7);
    assert.equal(life.goal.stage,1);
    life.save();
  },{life:visit});
  home.advance(16*60);
  const next=home.open();
  assert.equal(next.goal.since,visit.goal.since);
  assert(next.goal.readiness>visit.goal.readiness);
  await trial(({life,c,step,p})=>{
    c.beginActivity(life.arrival);
    assert.equal(c.gesture.task.discovery,'mirror');
    assert.equal(c.gesture.body,13);
    assert.equal(life.discovery,null);
    assert(!p.push&&!p.grab);
    step(1.7);
    assert.equal(life.goal.stage,2);
    assert.equal(life.discovery.kind,'mirror');
    assert.equal(life.discovery.body,13);
    assert.deepEqual(kinds(life),['lift']);
    assert.equal(life.repertoire.length,1);
    assert.equal(c.falls,0);
    life.save();
  },{life:next});
  const later=home.open();
  assert.deepEqual(later.discovery,next.discovery);
  later.forget();
  assert.equal(home.open().discovery,null);
  assert.equal(home.open().goal,null);
});

test('Retrouvailles · après une frayeur il termine un geste simple, même sans envie de le doubler',async()=>{
  const home=local(),life=home.open();
  life.remember('stroke');
  life.remember('lift',lesson);
  life.remember('startle');
  life.save();
  home.advance(7*3600);
  const cautious=home.open();
  assert(cautious.traits.trust<.51&&!cautious.wary);
  assert.equal(cautious.goal.kind,'lesson');
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    step(6.6);
    assert.equal(c.gesture?.kind,'echo');
    assert.equal(life.goal.stage,2);
    assert(!life.discovery&&!c.agenda.length);
    life.save();
  },{life:cautious});
  home.advance(3600);
  const next=home.open();
  assert.notEqual(next.goal.kind,'lesson');
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    step(5);
    assert.equal(c.gesture?.kind,'greet');
  },{life:next});
  // Une visite commencée avec l'ancienne règle peut avoir gardé
  // la première moitié de l'enchaînement. Il doit pouvoir le finir.
  const older=home.read();
  older.goal.stage=1;
  home.store.setItem(memoryKey,JSON.stringify(older));
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    step(6);
    assert.equal(life.goal.stage,2);
    assert.equal(life.discovery.kind,'mirror');
    assert.equal(c.gesture.body,13);
  },{life:home.open()});
});

test('Initiative · une partie préparée demande un impact, une interruption ne valide rien',async()=>{
  const home=local(),first=home.open();
  first.remember('swing');first.save();
  home.advance(1800);
  for(const interrupt of [true,false])await trial(({life,c,step,contact})=>{
    c.beginActivity(life.arrival);
    assert.equal(c.gesture?.kind,'play');
    assert.equal(c.ball.hits,0);
    if(interrupt){
      contact.begin('head',2,cam);step(.4);contact.end();
    }
    step(2);
    if(interrupt){
      assert(!life.goal&&!life.discovery);
      assert.deepEqual(kinds(life),['stroke','swing']);
    }else{
      assert(c.ball.hits>0);
      assert.equal(life.goal.stage,2);
      assert.equal(life.discovery.kind,'play');
      assert.deepEqual(kinds(life),['swing']);
    }
  },{life:home.open()});
});

test('Initiative · loin de la balle il demande le treuil, accepte une aide ou laisse tomber',async()=>{
  for(const accept of [true,false])await trial(({c,step,contact})=>{
    step(1.2);
    contact.begin('hand',13,cam);contact.move(-.34,0);step(2.4);contact.end();
    step(8.65);
    assert.equal(c.gesture?.kind,'ask');
    assert(c.canRecall);
    const before=c.ball.hits;
    if(accept){
      c.recall();
      assert.equal(c.reaction.kind,'accepted');
      step(c.ball.carriage.travel+4.9);
      assert(!c.ball.carriage);
      assert(c.ball.hits>before);
      assert.equal(c.previous,'play');
    }else{
      step(5);
      assert.equal(c.gesture.kind,'bow');
      assert(c.canRecall);
      assert.equal(c.ball.hits,before);
    }
  });
});

test('Pièce · revenir à la fin de la marche, retrouver le treuil en route, puis jouer le troisième échange',async()=>{
  const home=local();
  let feet,hook,yaw;
  await trial(({life,c,step,contact})=>{
    step(1.2);
    contact.begin('hand',13,cam);contact.move(-.34,0);step(2.4);contact.end();
    step(8.9);
    assert.equal(c.gesture?.kind,'ask');
    const place=c.snapshot();
    ({feet,yaw,hook}=place);
    assert(Math.abs(yaw)>1&&Math.hypot(...feet)>.35);
    life.save(false,place);
  },{life:home.open()});
  home.advance(1800);
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    assert.equal(c.gesture.kind,'ask');
    assert(c.canRecall);
    assert.deepEqual(c.snapshot().hook,hook);
    assert(Math.hypot(...feet.map((v,k)=>v-c.snapshot().feet[k]))<.001);
    assert(Math.abs(yaw-c.snapshot().yaw)<.001);
    step(.5);c.recall();step(2.5);
    assert.equal(c.reaction.kind,'accepted');
    assert(c.ball.carriage&&!life.discovery);
    life.save(false,c.snapshot());
  },{life:home.open()});
  home.advance(.1);
  function launch(c,step){
    const q=c.snapshot().yaw-.52;
    c.contact.begin('ball',0,{u:[-Math.sin(q),Math.cos(q),0],back:cam.back});
    c.contact.move(.34,.09);step(.36);c.contact.end();step(3.2);
  }
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    assert(c.ball.carriage&&!life.discovery);
    step(4.5);
    assert.equal(life.discovery.kind,'play');
    assert.equal(life.rally,0);
    for(let i=1;i<=2;i++){
      launch(c,step);
      assert.equal(life.rally,i);
    }
    life.save(false,c.snapshot());
  },{life:home.open()});
  home.advance(1900);
  await trial(({life,c,step})=>{
    c.beginActivity(life.arrival);
    const before=kinds(life);
    step(3.25);
    assert.equal(c.reaction.kind,'rally');
    assert.equal(life.rally,2);
    assert.deepEqual(kinds(life),before);
    assert(c.ball.hits>0);
    launch(c,step);
    assert.equal(life.rally,3);
    life.save(false,c.snapshot());
  },{life:home.open()});
  home.advance(25*3600);
  const later=home.open();
  assert.equal(later.rally,0);
  assert.equal(later.moments[0].passes,3);
  later.forget();
  assert.equal(home.open().place,null);
});
for(const body of ['reference','compact'])test(body+' · Autonomie · après une marche il rejoint la balle sur ses appuis, sans aucune traction',async()=>{
  for(const direction of [1,-1]){
    const home=local();
    await trial(({life,c,step,contact,p})=>{
      step(1.2);
      contact.begin('hand',13,cam);contact.move(direction*.34,0);step(2.4);contact.end();
      step(8.65);
      assert.equal(c.gesture?.kind,'ask');
      const together=life.moments[0].steps;
      const start=c.stepsTaken,from=c.snapshot().feet;
      let active=0,loads=0,moved=0,hit=false;
      step(20,()=>{
        if(!c.route){
          if(c.ball.hits>0&&c.gesture?.kind==='play')hit=true;
          return;
        }
        active++;
        assert(!p.grab&&!p.push&&!c.ball.carriage&&!c.canRecall);
        assert.equal(p.lastForce,0);
        assert(p.data.xfrc_applied.every(x=>x===0));
        if([7,10].some(body=>p.reactions.normalLoads[body]>100))loads++;
        moved=Math.max(moved,Math.hypot(...from.map((x,k)=>x-c.snapshot().feet[k])));
      });
      assert(active>800&&loads>.96*active&&moved>.07);
      assert.equal(c.route,null);
      assert(hit&&c.reachable());
      assert.equal(life.discovery.kind,'play');
      assert.equal(life.discovery.steps,c.stepsTaken-start);
      assert(c.stepsTaken-start>=3);
      assert.equal(life.goal.stage,2);
      assert.deepEqual(kinds(life),['walk']);
      assert.equal(life.moments[0].steps,together);
      life.save(false,c.snapshot());
      assert.deepEqual(home.open().discovery,life.discovery);
    },{life:home.open(),body});
  }
});

test('Autonomie · le projet survit à la fermeture, un toucher l’interrompt sans succès inventé',async()=>{
  const home=local();
  await trial(({life,c,step,contact})=>{
    step(1.2);
    contact.begin('hand',13,cam);contact.move(.34,0);step(2.4);contact.end();
    step(17.2);
    assert(c.route&&life.goal.approach);
    life.save(false,c.snapshot());
  },{life:home.open()});
  home.advance(140);
  await trial(({life,c,step,contact})=>{
    c.beginActivity(life.arrival);
    step(1.2);
    assert(c.route&&life.goal.approach&&!life.discovery);
    contact.begin('head',2,cam);
    step(.12);
    assert.equal(c.route,null);
    contact.end();
    step(2);
    assert(!life.discovery&&!life.goal);
    assert.deepEqual(kinds(life),['stroke','walk']);
    assert(!c.memory.gait);
  },{life:home.open()});
});
