import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceBall} from '../web/dist/presence-ball.js';
import {sphereContacts} from '../web/dist/presence-collision.js';
import {Balloon} from '../web/dist/presence-balloon.js';
import {Wobbler} from '../web/dist/presence-wobbler.js';
import {aimArm} from '../web/dist/presence-bat.js';
import {LiveRecorder} from '../web/dist/live-session.js';
import {PresenceScene} from '../web/dist/presence-scene.js';
import {mannequin} from '../web/dist/mannequin.js';
import {dressToy,projectToy} from '../web/dist/presence-toy-view.js';
import {Vector3} from '../web/dist/vendor/three.module.min.js';
import {playroom,camera} from './presence-fixture.mjs';

const close=(a,b,tolerance=1e-10)=>assert(Math.abs(a-b)<tolerance,a+' ≠ '+b);
const near=(a,b,tolerance)=>a.forEach((v,i)=>close(v,b[i],tolerance));
function contactBody(position,half=0,body=13){
  const cvel=new Float64Array(6*(body+1));
  return {dt:1/800,body,contacts:[],model:{ngeom:1,geom_bodyid:[body],
    geom_type:[half?3:2],geom_size:[.04,half,0]},
    data:{time:1,geom_xpos:position,geom_xmat:[1,0,0,0,1,0,0,0,1],subtree_com:[0,0,0,0,0,0],cvel},
    apply(body,point,force){this.contacts.push({body,point,force:[...force]})}};
}
const empty=()=>({dt:1/800,model:{ngeom:0},data:{time:1}});
const room={x:0,y:0,a:1,b:0,side:-1};
const right=[0,1,0];
function run(toy,seconds,watch,p=empty()){
  for(let i=0;i<Math.round(800*seconds);i++){
    const hit=toy.step(p);
    p.data.time+=p.dt;
    watch?.(i,hit);
  }
}

test('Sphère et capsule · profondeur, levier, fermeture relative et forces opposées',()=>{
  for(const [half,z] of [[0,.82],[.14,.91],[.07,.75]]){
    const p=contactBody([.1,0,z],half);
    // Le corps tourne autour de y. Le jouet tourne autour de la même
    // direction avec son propre pivot et une vitesse différente.
    p.data.cvel[6*p.body+1]=1.25;
    p.data.cvel[6*p.body+3]=.1;
    const toy={point:[.23,0,.82],velocity:[.1,0,0],radius:.1,
      stiffness:300,damping:5,omega:[0,.8,0],pivot:[0,0,.22],torque:[0,0,0]};
    const force=[0,0,0];
    assert.equal(sphereContacts(p,toy,null),true);
    assert.equal(p.contacts.length,0);
    const hit=sphereContacts(p,toy,force);
    assert.equal(p.contacts.length,1);
    near(hit.point,[.13,0,.82]);
    near(hit.normal,[1,0,0]);
    close(hit.depth,.01);
    close(hit.approach,1.25*.82+.1);
    close(hit.speed,1.25*.82-.8*.6);
    close(hit.load,300*.01+5*hit.speed);
    near(force,[hit.load,0,0]);
    near(toy.torque,[0,.6*hit.load,0]);
    const [reaction]=p.contacts;
    assert.equal(reaction.body,13);
    near(reaction.point,hit.point);
    near(reaction.force,force.map(v=>-v));
    p.data.cvel[6*p.body+3]=-3;
    assert.equal(sphereContacts(p,toy,force),null);
    assert.equal(p.contacts.length,1,'jamais de traction de rappel entre les objets');
  }
});

test('Bout de capsule oblique et deux charges sur la main tenue · le ressort reste identifiable',()=>{
  const p=contactBody([0,0,.2],.1);
  p.grab={body:13};
  // Capsule horizontale. La sphère atteint aussi une seconde primitive.
  p.model.ngeom=2;
  p.model.geom_type.push(2);
  p.model.geom_bodyid.push(13);
  p.model.geom_size.push(.04,0,0);
  p.data.geom_xpos.push(.17,.18,.2);
  p.data.geom_xmat=[0,0,1,0,1,0,-1,0,0,1,0,0,0,1,0,0,0,1];
  const toy={point:[.16,.08,.2],velocity:[0,0,0],radius:.075};
  const force=[0,0,0];
  sphereContacts(p,toy,force);
  assert.equal(p.contacts.length,2);
  near(p.contacts[0].point,[.115,.02,.2]);
  near(toy.onGrab,force.map(v=>-v));
  near(p.contacts[0].force,[-21.6,-28.8,0]);
  assert(force[0]>0&&force[1]<0);
});

test('Balle · le contact physique subsiste quand le délai entre deux impacts interdit un nouveau coup',()=>{
  const p=contactBody([0,0,.8]),ball=new PresenceBall();
  ball.point=[.12,0,.8];
  ball.velocity=[-.31,0,0];
  assert.equal(ball.step(p).body,13);
  assert.equal(ball.hits,1);
  assert.equal(ball.step(p),null);
  assert.equal(ball.hits,1);
  assert.equal(p.contacts.length,2);
  assert(p.contacts[1].force[0]<0);
});

test('Ballon · chute lente, prédiction sans effet, sol souple, envol et rappel par force',()=>{
  const b=new Balloon(room);
  const initial=b.sample(),estimate=b.predict(.55);
  assert.deepEqual(b.sample(),initial);
  run(b,.55);
  near(b.point,estimate,.004);
  run(b,3);
  assert(b.velocity[2]<-.2&&b.velocity[2]>-.23);
  assert(b.point[2]>.44);
  run(b,7);
  close(b.point[2],b.radius,.002);
  b.hold();b.release();b.tap(right,-.4);
  assert(b.speed<.001);
  run(b,.12);
  assert(b.velocity[2]>1.4&&b.velocity[1]>.12);
  assert.equal(b.userForce,null);
  run(b,2);
  assert(b.point[2]>.95&&b.point[2]<1.32);
  run(b,7);
  const start=[...b.point];
  b.recall({...room,side:1});
  near(b.point,start);
  run(b,1.48);
  assert(b.point[1]>.36&&b.point[2]>.89);
  assert(!b.returning&&!b.hits);
});

test('Ballon · ressort de saisie, élan au lâcher et limites du volume de jeu',()=>{
  const b=new Balloon(room);
  b.hold();
  b.target[1]+=.8;
  b.target[2]+=.35;
  run(b,.11);
  const before=b.point[1],speed=b.velocity[1];
  assert(speed>1);
  assert(Math.hypot(...b.userForce)<=4.61);
  b.release();
  assert.equal(b.userForce,null);
  assert.equal(b.velocity[1],speed);
  run(b,.21);
  assert(b.point[1]>before+.15);
  for(let j=0;j<20;j++){
    b.tap(right,j%2?-1:1);
    run(b,.21);
  }
  run(b,3);
  assert(b.point[2]<1.4&&b.point[2]>.12&&Math.abs(b.point[1])<.76);
});

test('Rappel après sept mètres de marche · vitesse bornée, retour continu et arrêt du socle sur interruption',()=>{
  const b=new Balloon(room),w=new Wobbler(room),there={...room,x:7};
  run(b,9);
  b.recall(there);
  const start=[...b.point];
  let peak=0;
  run(b,5.62,()=>{
    peak=Math.max(peak,b.speed);
    assert(Math.hypot(...b.point.map((v,i)=>v-start[i]))<2/800);
    for(let i=0;i<3;i++)start[i]=b.point[i];
  });
  assert(!b.returning&&peak>1.3&&peak<2&&b.point[2]>.99&&b.point[0]>7);
  assert(!b.hits&&!b.userForce);
  w.recall(there);
  run(w,1.3);
  assert(w.returning&&w.speed<.8);
  const stop=[...w.pivot];
  w.cancel();
  run(w,2.4);
  near(w.pivot,stop,.002);
  assert(!w.returning&&!w.hits&&!w.userForce);
  w.recall(there);
  run(w,11.3);
  near(w.pivot,w.anchor,.0002);
  assert(!w.returning&&w.pivot[0]>7&&w.speed<.01);
});

test('Culbuto · le même choc plus haut produit un couple plus grand au socle',()=>{
  function flick(h){
    const w=new Wobbler(room);
    w.hold({point:w.pivot.map((x,i)=>x+(i===2?h:0))});
    w.release();w.tap(right,1);
    run(w,1/800);
    close(w.torque[0],-h*w.userForce[1]);
    assert(w.support[2]>7);
    return w.omega[0];
  }
  close(flick(.4)/flick(.1),4);
  close(flick(0),0);
  const w=new Wobbler(room);
  const q=w.point,p=contactBody([q[0],q[1]-.15,q[2]]);
  p.data.cvel[6*13+4]=.5;
  const hit=w.step(p);
  assert.equal(hit.body,13);
  assert(w.torque[0]<0&&w.omega[0]<0);
  close(w.torque[0],(hit.point[2]-w.pivot[2])*p.contacts[0].force[1]);
  near(w.force,p.contacts[0].force.map(v=>-v));
  assert(!w.userForce);
});

test('Culbuto · poussée, oscillations amorties, chocs successifs et tenue longue à 800 Hz',()=>{
  const w=new Wobbler(room);
  w.hold();w.target[1]+=.32;
  run(w,.46);
  assert(w.axis[1]>.32);
  w.release();
  const peaks=[];
  let peak=0,sign=1;
  run(w,6,()=>{
    const y=w.axis[1];
    if(y*sign<0){
      peaks.push(peak);
      peak=0;sign=-sign;
    }
    peak=Math.max(peak,Math.abs(y));
    close(Math.hypot(...w.axis),1);
  });
  assert(peaks.length>=7&&peaks[1]>.15);
  assert(peaks.every((peak,i)=>!i||peak<peaks[i-1]));
  for(let i=0;i<80;i++){
    w.hold();w.release();w.tap(right,i%3?-1:1);
    run(w,.325,()=>assert(w.axis[2]>.3&&Math.abs(w.omega[0])<10));
  }
  run(w,120);
  near(w.axis,[0,0,1]);
  near(w.omega,[0,0,0]);
  near(w.pivot,w.anchor);
  close(w.support[2],w.mass*9.81);
});

test('Sélection · le pendule reste figé avec son chariot, ses scores et sa place',async()=>{
  await playroom(({c,step,life,store})=>{
    const {ball}=c;
    assert.equal(c.toy,ball);
    ball.recall([1.5,-.4]);step(.45);
    c.strike={returning:true,body:13,at:c.time,normal:[0,-1,0]};
    const save=c.snapshot();
    c.selectToy('balloon');
    assert(!c.strike&&!c.route&&!c.pending&&!c.gesture);
    step(.37);
    const b=c.toy,view=b.sample();
    assert.equal(b.kind,'balloon');
    c.selectToy('wobbler');
    step(.32);
    assert.equal(c.toy.kind,'wobbler');
    assert.deepEqual(b.sample(),view);
    assert.deepEqual(c.snapshot().motor,save.motor);
    assert.deepEqual(c.snapshot().offset,save.offset);
    assert.equal(ball.hits,0);
    life.save(false,c.snapshot());
    assert(!/balloon|wobbler|toy/i.test(store.getItem()));
    c.selectToy('balloon');
    assert.equal(c.toy,b);
    c.activities.start('cooperative');
    assert.equal(c.toy,ball);
    step(.15);
    assert(ball.carriage.t>save.motor[4]);
    assert.deepEqual(b.sample(),view);
    assert.equal(life.rally,0);
    assert(!life.moments.some(m=>['swing','return'].includes(m.kind)));
  });
});

for(const kind of ['balloon','wobbler'])for(const body of [13,16]){
  const toyName=kind==='balloon'?'Ballon':'Culbuto',side=body===13?'droite':'gauche';
  test(toyName+' · contact physique de la paume '+side+', réponse au visiteur et retour sur deux appuis',async()=>{
    await playroom(({c,p,life,step,contact})=>{
      const {xpos,qpos}=p.data;
      const at=body===13?15:18;
      const start=Array.from(xpos.subarray(3*body,3*body+3));
      near(aimArm(c,body,start),[0,1,2].map(j=>qpos[p.joints[at+j].q]),.001);
      c.selectToy(kind,body);
      const ball=c.ball.snapshot([0,0],0);
      const play=visitor=>{
        if(visitor){
          contact.begin('toy',0,camera);
          step(.07);
          contact.end();
        }
        let upward=0,moved=0,slowed=false;
        const time=c.time;
        step(visitor&&kind==='balloon'?3.45:3.64,()=>{
          const a=c.attempt;
          if(!a||a.since<time)return;
          assert.equal(p.lastForce,0);
          assert(!p.grab&&!p.push);
          moved=Math.max(moved,Math.hypot(...start.map((x,j)=>xpos[3*body+j]-x)));
          if(!a.contact||a.result!=='returned')return;
          upward=Math.max(upward,c.toy.velocity[2]);
          if(a.kind==='steady'&&c.time-a.contact.at<.10)
            slowed||=Math.hypot(...c.toy.omega)<Math.hypot(...a.contact.omega)-.075;
        });
        const a=c.attempt;
        assert(a.since>=time&&moved>.04);
        assert.equal(a.body,body);
        assert.equal(a.result,'returned');
        assert(a.contact?.body===body&&a.contact.impulse>.005&&a.contact.depth>0);
        assert(a.contact.speed>.06&&a.contact.point.every(Number.isFinite));
        if(kind==='balloon'){
          assert(upward>.35&&a.contact.up>.006);
          assert.equal(c.reaction.kind,'bounce');
        }else if(visitor){
          assert(slowed);
          assert.equal(a.kind,'steady');
        }else{
          assert(Math.hypot(...a.contact.angular)>.005);
          assert.equal(c.reaction.kind,'rocked');
        }
        assert.equal(c.falls,0);
        assert.equal(c.stepsTaken,0);
        assert(p.reactions.normalLoads[7]>40&&p.reactions.normalLoads[10]>40);
      };
      play(false);
      play(true);
      assert.deepEqual(c.ball.snapshot([0,0],0),ball);
      assert.deepEqual(life.moments,[]);
      assert.deepEqual(life.achievements,[]);
      assert.equal(life.rally,0);
    });
  });
}

test('Longue saisie · laisser passer le jouet de sa droite à sa gauche avant de saluer',async()=>{
  for(const kind of ['balloon','wobbler'])await playroom(({c,step,contact,life})=>{
    c.selectToy(kind);
    step(.37);
    const b=c.toy,base=kind==='wobbler';
    const point=base?b.pivot:b.point;
    contact.begin('toy',0,camera,.55,{base,point});
    for(let i=1;i<=32;i++){
      contact.move((base?1.526:1.413)*i/32,base?0:.094*i/32);
      step(.125);
    }
    step(1.4);
    assert(c.time>c.next&&!c.gesture&&!c.attempt);
    assert(point[1]>.37);
    contact.end();
    assert(!b.target&&!b.userForce);
    step(3.2);
    assert(c.attempt?.body===16&&c.attempt.contact?.body===16,JSON.stringify(c.attempt));
    assert.equal(c.attempt.result,'returned');
    assert(!life.moments.length&&!life.achievements.length&&!c.falls);
  });
});

test('Ratés · une tentative à la limite du bras, un heurt latéral et une interruption ne sont pas des renvois',async()=>{
  for(const [x,y,result] of [[.33,-.61,'miss'],[.447,-.47,'contact']]){
    await playroom(({c,step,life})=>{
      c.selectToy('balloon');
      c.toy.point[0]=x;
      c.toy.point[1]=y;
      step(2.4);
      assert.equal(c.attempt?.result,result);
      assert.equal(c.toy.hits,result==='miss'?0:1);
      assert(!c.reaction&&life.moments.length===0&&!c.ball.hits);
    });
  }
  await playroom(({c,contact,step,life})=>{
    c.selectToy('balloon');
    step(1.11);
    assert.equal(c.attempt.result,'reaching');
    contact.begin('hand',16,camera);
    step(.12);
    assert(!c.attempt&&!c.gesture);
    contact.end(true);
    step(.7);
    assert(!c.reaction&&!c.ball.hits&&!life.moments.length);
  });
});

test('Parallaxe · distinguer un choc et un passage derrière le culbuto avec chaque patte',async()=>{
  const views=[0,.25].map(lift=>{
    const scene=Object.assign(Object.create(PresenceScene.prototype),{
      u:camera.u,center:[.03,-.015,.695],handheld:{lift},follow:[0,0],w:1366,cx:683,cy:364,focal:1750
    });
    scene.aim();
    return scene;
  });
  for(const body of [13,16])await playroom(({c,p,step,contact})=>{
    const samples=new LiveRecorder(3);
    c.selectToy('wobbler',body);
    const {toy}=c;
    function watch(seconds,success){
      const results=views.map(()=>({nearest:Infinity,onHit:Infinity}));
      let actual=Infinity;
      step(seconds,i=>{
        const hit=toy.contacts.some(h=>h.body===body);
        if(!hit&&i%8)return;
        const frame=samples.capture(p,'omni',c);
        const palm=frame.geometries.find(g=>g.body===body);
        frame.toy={...toy.sample(),space:toy.space};
        for(const s of toy.spheres){
          const d=Math.hypot(...s.point.map((v,k)=>palm.a[k]-v));
          actual=Math.min(actual,d-s.radius-palm.radius);
        }
        for(const [j,scene] of views.entries()){
          const view=dressToy(scene,frame);
          const bone=mannequin(view).coat.bones[body];
          const pad=scene.project(new Vector3().setFromMatrixPosition(bone).toArray());
          const r=results[j];
          // Distance projetée du centre du coussinet au contour le plus
          // proche du jouet, exprimée en mètres à la profondeur de la patte.
          for(const q of projectToy(scene,view).parts){
            const d=(Math.hypot(pad.x-q.x,pad.y-q.y)-q.radius)/pad.scale;
            r.nearest=Math.min(r.nearest,d);
            if(hit)r.onHit=Math.min(r.onHit,d);
          }
          if(r.before)assert(Math.hypot(pad.x-r.before.x,pad.y-r.before.y)/pad.scale<.036);
          r.before=pad;
        }
      });
      assert.equal(c.attempt.result,success?'returned':'miss');
      assert(success?actual<0:actual>.007&&actual<.03);
      for(const {onHit,nearest} of results){
        if(success)assert(onHit>.09&&onHit<.115);
        else assert(onHit===Infinity&&nearest>.117);
      }
    }
    watch(4.224,true);
    const point=toy.point.map((x,k)=>x+.116*camera.back[k]);
    contact.begin('toy',0,camera,.55,{point,part:5});
    for(let i=1;i<=16;i++){
      contact.move((body===13?-.235:.235)*i/16,-.045*i/16);
      step(.032);
    }
    step(.256);
    contact.end();
    watch(2.56,false);
  },()=>.37);
});

test('Retour du culbuto après la marche · dégager les pieds sans choc de mise en place',async()=>{
  await playroom(({c,p,step,contact,life})=>{
    c.selectToy('wobbler',16);
    step(.16);
    const bird=c.toy;
    c.selectToy('balloon');
    const frozen=bird.sample();
    contact.begin('hand',16,camera);
    contact.move(.34,0);
    step(1.65);
    contact.end();
    step(2.1);
    assert(c.stepsTaken>=3);
    assert.deepEqual(bird.sample(),frozen);
    const {subtree_com:com}=p.data;
    const gap=()=>Math.hypot(com[3]-bird.pivot[0],com[4]-bird.pivot[1]);
    assert(gap()<.16);
    c.selectToy('wobbler');
    assert.deepEqual(bird.sample(),frozen);
    const view={...camera,follow:[com[3],com[4]]};
    const visible=()=>dressToy(view,{toy:{...bird.sample(),space:bird.space,shift:bird.shift}}).display.origin;
    let speed=0,depth=0,load=0,support=Infinity,previous=visible();
    step(1.65,i=>{
      speed=Math.max(speed,bird.speed);
      support=Math.min(support,bird.support[2]);
      if(i%12===0){
        const now=visible();
        near(now,previous,.035);
        assert.deepEqual(visible(),now);
        previous=now;
      }
      for(const hit of bird.contacts){
        depth=Math.max(depth,hit.depth);
        load=Math.max(load,hit.load);
      }
    });
    assert(depth>.08&&load>0);
    assert(speed<2&&support>0&&load<8,JSON.stringify({speed,support,load}));
    assert(!bird.returning&&!bird.shift&&gap()>.36&&!c.falls);
    assert(!life.rally&&!life.achievements.length);
  });
});

test('Rangement pendant une saisie · ressort relâché, aucune impulsion différée ni souvenir de balle',async()=>{
  await playroom(({c,contact,step,life,p})=>{
    life.remember('swing');
    life.remember('return',{body:13});
    const history=structuredClone(life.moments);
    assert.equal(life.rally,1);
    for(const kind of ['ball','balloon','wobbler']){
      const toy=c.toy;
      assert.equal(toy.kind,kind);
      contact.begin(kind==='ball'?'ball':'toy',0,camera);
      contact.move(.16,.095);
      step(.09);
      assert(toy.target&&Math.hypot(...contact.feedback.load)>.01);
      assert.equal(p.lastForce,0);
      c.selectToy(kind==='ball'?'balloon':kind==='balloon'?'wobbler':'ball');
      assert(!toy.target&&!toy.push&&!toy.userForce&&!c.strike&&!contact.feedback&&!contact.current);
      const before=structuredClone(toy);
      step(.13);
      assert.deepEqual(structuredClone(toy),before);
      assert.deepEqual(life.moments,history);
      assert.equal(life.rally,1);
    }
    for(const id of ['leftBall','rally','target','gentle','moving','cooperative']){
      c.selectToy('wobbler');
      c.activities.start(id);
      assert.equal(c.toy,c.ball);
      assert.equal(c.activities.current.id,id);
      c.activities.clear();
    }
  });
});

test('Manipulation · la patte tenue ne confond pas sa charge avec celle du jouet',async()=>{
  await playroom(({c,contact,step,p})=>{
    c.selectToy('balloon');
    contact.begin('hand',13,camera);
    contact.move(.09,.18);
    step(.19);
    // Approcher le ballon après la mise en tension du ressort MuJoCo.
    const hand=p.data.xpos.subarray(39,42);
    c.toy.point=[hand[0],hand[1]-.14,hand[2]];
    c.toy.velocity[1]=.9;
    step(1/800);
    assert(Math.hypot(...c.toy.onGrab)>.5);
    const {load}=contact.feedback;
    close(Math.hypot(...load),p.lastForce);
    assert(p.lastForce>1&&!c.attempt);
    c.selectToy('wobbler');
    assert(!p.grab&&!contact.current&&!c.toy.target);
  });
});
