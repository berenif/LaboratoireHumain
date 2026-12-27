import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceBall} from '../web/dist/presence-ball.js';
import {sphereContacts} from '../web/dist/presence-collision.js';
import {Balloon} from '../web/dist/presence-balloon.js';
import {Wobbler} from '../web/dist/presence-wobbler.js';
import {localPoint,playSpace,toyDrag} from '../web/dist/presence-toy.js';
import {aimArm} from '../web/dist/presence-bat.js';
import {LiveRecorder} from '../web/dist/live-session.js';
import {PresenceScene} from '../web/dist/presence-scene.js';
import {PresenceAttention} from '../web/dist/presence-attention.js';
import {projectTouch} from '../web/dist/presence-touch.js';
import {section} from '../web/dist/companion.js';
import {phoneCamera} from '../web/dist/playroom.js';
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

test('Présence · les vues de calcul suivent les forces et restent locales à la séance',async()=>{
  let buffers,original;
  await playroom(({c,p,step})=>{
    buffers=[...c.buffers,p.contactBuffer];
    original=p.mj.DoubleBuffer.prototype.GetView;
    const views=buffers.map(b=>b.GetView());
    const loads=new Set();
    c.selectToy('balloon');
    step(1.8,i=>{
      if(i%16)return;
      loads.add(views.at(-1)[0]);
      buffers.forEach((b,k)=>{
        const view=views[k];
        assert(view instanceof Float64Array);
        assert(b.GetView()===view);
        assert.equal(view.byteOffset,b.GetPointer());
        assert.deepEqual(view,original.call(b));
      });
    });
    assert(loads.size>50);
    assert.equal(c.attempt?.result,'returned');
  });
  for(const b of buffers){
    assert(b.isDeleted());
    assert(!Object.hasOwn(b,'GetView'));
    assert.equal(b.GetView,original);
  }
});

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

test('Ballon · un glissé transversal maîtrise la profondeur en gardant la visée des deux côtés',()=>{
  for(const angle of [0,1.18,-.71])for(const side of [-1,1]){
    const a=Math.cos(angle),b=Math.sin(angle);
    const space={x:.37,y:-.54,a,b,side},toy=new Balloon(space);
    const u=[Math.sin(.52-angle),Math.cos(.52-angle),0];
    const scene={u,follow:[space.x,space.y]};
    const across=point=>{
      const {display}=dressToy(scene,{toy:{...toy.sample(),point,space}});
      return u[0]*display.origin[0]+u[1]*display.origin[1];
    };
    const depth=q=>(q[0]-space.x)*a+(q[1]-space.y)*b;
    const near=localPoint(space,.155,-side*.4,1.12);
    // Après un choc oblique, le ballon a avancé vers la caméra.
    toy.point=localPoint(space,.443,side*.48,.86);
    const start=toy.hold(),g={toy,start,center:[...start],u};
    const span=across(near)-across(start);
    for(let i=0;i<=16;i++){
      const p=.5-.5*Math.cos(Math.PI*i/16);
      g.dx=span*p;
      g.dz=.26*p;
      toyDrag(g);
      close(across(toy.target)-across(start),g.dx);
      if(i===0)close(depth(toy.target),.443);
      if(i===3)assert(depth(toy.target)>.38&&depth(toy.target)<.443);
      run(toy,.033);
    }
    run(toy,.17);
    close(depth(toy.target),.155);
    assert(Math.hypot(...toy.point.map((x,j)=>x-near[j]))<.025);
    const v=[...toy.velocity];
    toy.release();
    assert(!toy.target&&!toy.push&&!toy.userForce);
    assert.deepEqual(toy.velocity,v);
    run(toy,.3);
    // En vol, aucune correction horizontale en direction d'une patte.
    close(v[0]*toy.velocity[1]-v[1]*toy.velocity[0],0);
    assert(!toy.hits);
  }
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

// Trajets au doigt échantillonnés toutes les 15 ms. Un balayage rapide
// en diagonale peut traverser presque toute la pièce avant le lâcher.
function sweep(toy,location,width,height,duration,watch){
  const start=toy.hold(location);
  const g={toy,start,u:camera.u,center:[...(toy.pivot??toy.point)]};
  const count=Math.round(800*duration);
  for(let i=0;i<count;i+=12){
    const u=.5-.5*Math.cos(Math.PI*Math.min((i+12)/count,1));
    g.dx=width*u;
    g.dz=height*u;
    toyDrag(g);
    run(toy,Math.min(12,count-i)/800,watch);
  }
  const velocity=[...toy.velocity];
  toy.release();
  near(toy.velocity,velocity);
  run(toy,1.57,watch);
}

test('Ballon · un lancer diagonal vif reste freiné par l’air, y compris au lâcher',()=>{
  const toy=new Balloon(room);
  let peak=0,base=1,far=0;
  sweep(toy,{},1.6,-1.23,.141,()=>{
    if(toy.speed>peak){
      peak=toy.speed;
      const prediction=toy.predict(.55);
      assert(prediction.every(Number.isFinite));
      assert(prediction[1]>toy.point[1]);
    }
    base=Math.min(base,toy.point[2]);
    far=Math.max(far,Math.abs(toy.point[1]));
  });
  assert(peak>3&&peak<5.7&&base>.08&&far<.82);
  assert(!toy.hits&&!toy.userForce);
});

test('Culbuto · en bout de course, le tapis amortit la poussée sans tirer vers le bas',()=>{
  for(const sign of [-1,1]){
    const toy=new Wobbler({...room,side:-sign});
    const {point:p,radius}=toy.spheres.at(-1);
    const point=p.map((v,k)=>v+radius*(-.6*sign*camera.u[k]+.8*camera.back[k]));
    let up=1,minimum=Infinity;
    sweep(toy,{point},sign*1.6,-.32,.256,()=>{
      up=Math.min(up,toy.axis[2]);
      minimum=Math.min(minimum,toy.support[2]);
      assert(toy.pivot[2]>=toy.radius);
    });
    assert(minimum>0&&up>.4&&up<.74);
    run(toy,10);
    near(toy.axis,[0,0,1],.001);
    near(toy.pivot,toy.anchor,1e-6);
  }
});

test('Culbuto · un choc sous le socle peut couper l’appui, la pesanteur le rétablit',()=>{
  const w=new Wobbler(room),[x,y]=w.pivot;
  const p=contactBody([x,y-.156,.06]);
  p.data.cvel[6*13+4]=1.68;
  p.data.cvel[6*13+5]=2.4;
  const hit=w.step(p);
  assert(hit&&hit.force[2]>w.mass*9.81);
  near(p.contacts[0].force,hit.force.map(v=>-v));
  close(w.support[2],0);
  close(w.velocity[2],(hit.force[2]/w.mass-9.81)*p.dt);
  assert(w.pivot[2]>w.radius);
  run(w,1,()=>{
    assert(w.support[2]>=0&&w.pivot[2]>=w.radius);
    if(w.pivot[2]>w.radius)near(w.support,[0,0,0]);
  });
  close(w.pivot[2],w.radius);
  close(w.velocity[2],0);
  close(w.support[2],w.mass*9.81);
});

test('Rappel du culbuto · contourner les pieds depuis l’avant ou l’arrière sans les heurter',async()=>{
  for(const body of [13,16])for(const x of [-.27,.28]){
    await playroom(({c,p,step})=>{
      c.selectToy('wobbler',body);
      const {toy}=c,space=playSpace(c,body);
      // Position initiale libre entre les deux pieds, juste au-delà
      // des orteils ou des talons. Seul le ressort du tapis agira.
      toy.pivot=localPoint(space,x,.014*space.side,toy.radius);
      toy.anchor=[...toy.pivot];
      toy.updateShape();
      step(.38);
      assert(c.canRecall&&!toy.hits&&!toy.contacts.length);
      c.recall();
      assert(toy.returning);
      let speed=0;
      step(2,()=>{
        assert(!toy.contacts.length&&!p.fallen);
        assert(!toy.userForce&&toy.support[2]>0);
        speed=Math.max(speed,toy.speed);
      });
      assert(!toy.returning&&!toy.hits&&speed>0&&speed<1);
      near(toy.pivot,toy.anchor,.01);
    });
  }
});

test('Reprendre le socle pendant un détour annule la destination du rappel',()=>{
  const toy=new Wobbler(room);
  toy.pivot=localPoint(room,.28,.012*room.side,toy.radius);
  toy.anchor=[...toy.pivot];
  toy.updateShape();
  toy.recall(room);
  run(toy,.095);
  assert(toy.via&&toy.returning);
  const here=[...toy.pivot];
  toy.hold({point:here,base:true});
  assert(!toy.via&&!toy.returning);
  run(toy,.26);
  toy.release();
  const released=[...toy.pivot];
  run(toy,2);
  near(toy.pivot,released,.001);
  assert(Math.abs(toy.pivot[1]-here[1])<.06);
  assert(!toy.shift&&!toy.userForce&&!toy.hits);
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

test('Ballon · un lancer en diagonale reste visible sans mouvement de caméra',()=>{
  for(const [w,h] of [[320,568],[390,844],[768,1024]])for(const side of [-1,1]){
    const scene=Object.assign(Object.create(PresenceScene.prototype),{
      w,h,span:(h-135)/2.19,restCy:h/2-38,toyEdge:w,handheld:phoneCamera(w,h),
      pose:{geometries:[{a:[0,0,.7],radius:.64}]}
    });
    scene.reset({yaw:side===1?0:1.04,feet:[0,0]});
    const space={x:0,y:0,a:1,b:0,side},balloon=new Balloon(space);
    let focal;
    // Trajectoire observée après un balayage rapide sur tablette, puis
    // enveloppe haute près du coin avant du volume de jeu.
    for(const point of [balloon.point,[.338,side*.757,.276],[.475,side*.735,1.39]]){
      const frame={t:scene.time+.3,com:[0,0,.646],morphology:{id:'compact'},
        toy:{...balloon.sample(),point,space}};
      scene.track(frame);
      scene.fit(dressToy(scene,frame));
      const {x,radius}=scene.toy;
      assert(Math.min(x,w-x)-radius>4,'Ballon coupé sur '+w+' px');
      close(scene.focal,focal??=scene.focal);
    }
  }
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

test('Invitation · le jouet reste en jeu jusqu’à l’accord, le reprendre décline la proposition',async()=>{
  await playroom(({c,step,contact,life})=>{
    c.selectToy('balloon');
    const toy=c.toy,pendulum=structuredClone(c.ball);
    c.activities.start('invite',null,true);
    const z=toy.point[2];
    step(.42);
    assert.equal(c.activities.current.state,'invitation');
    assert(toy.point[2]<z-.005&&!c.attempt&&!c.attending);
    contact.begin('toy',0,camera);
    step(.14);
    assert(toy.target&&!c.activities.current&&contact.current.kind==='toy');
    contact.end(true);
    c.activities.start('invite');
    c.activities.signal('other');
    assert.equal(c.activities.current.state,'invitation');
    c.activities.signal('accept');
    assert(c.activities.occupied&&c.activities.current.state!=='invitation');
    const stored=structuredClone(toy);
    step(.4);
    contact.begin('toy',0,camera);
    assert(!contact.current);
    assert.deepEqual(structuredClone(toy),stored);
    assert.deepEqual(structuredClone(c.ball),pendulum);
    c.activities.clear();
    step(.15);
    assert(toy.point[2]<stored.point[2]&&!life.rally&&!life.achievements.length);
  },()=>.01);
  await playroom(({c,step})=>{
    c.selectToy('wobbler');
    c.activities.start('invite',null,true);
    assert.equal(c.activities.current.id,'leftBall');
    // Le corps 0 désigne aussi la balle dans le jeu proposé.
    c.contact.begin('toy',0,camera);
    assert(!c.activities.current);
    c.contact.end();
    step(.2);
    assert.equal(c.toy.kind,'wobbler');
    assert(!c.ball.target&&!c.strike&&!c.attempt);
  },()=>.32);
  await playroom(({c,step})=>{
    c.selectToy('balloon');
    c.activities.start('invite',null,true);
    step(.25);
    assert.equal(c.activities.current.id,'leftBall');
    assert.equal(c.toy.kind,'balloon');
    c.activities.signal('accept');
    assert.equal(c.toy,c.ball);
    assert.equal(c.activities.hand,16);
    assert(!c.attempt);
  },()=>.32);
});

test('Invitation · la patte tendue près du culbuto laisse voir les deux yeux',async()=>{
  const [rx,ry,cx]=section(148);
  const x=.001*(cx+rx*Math.sqrt(1-(151/ry)**2)+26.4);
  for(const body of [13,16])await playroom(({p,c,step,life})=>{
    const views=[-.52,0,.52].flatMap(yaw=>[0,.25].map(lift=>{
      const scene=Object.assign(Object.create(PresenceScene.prototype),{
        handheld:{lift},w:1366,cx:683,cy:364,focal:1750
      });
      scene.reset({yaw:yaw+.52,feet:[0,0]});
      return {scene,attention:new PresenceAttention(()=>.52)};
    }));
    const samples=new LiveRecorder(3);
    let gap=Infinity;
    function watch(i){
      if(i%16)return;
      const source=samples.capture(p,'omni',c);
      for(const {scene,attention} of views){
        const eye=scene.track(source,c.memory.frame);
        const frame=attention.sample(source,c,eye);
        const game=c.activities.current;
        if(!game||game.age<.35)continue;
        frame.toy={...c.toy.sample(),space:c.toy.space};
        frame.activity=game.observe();
        scene.pose=mannequin(dressToy(scene,frame));
        const palm=scene.project(scene.pose.geometries.find(g=>g.body===body).a);
        for(const y of [-.151,.151]){
          // Centre de la cornée sur la surface, puis rayons projetés
          // de l'œil ouvert et de l'enveloppe de contact de la paume.
          const q=projectTouch(scene,2,{point:[x,y,.148]});
          gap=Math.min(gap,(Math.hypot(palm.x-q.x,palm.y-q.y)-.096*palm.scale)/q.scale-.119);
        }
      }
    }
    life.traits.preference=body===13?.57:-.57;
    c.selectToy('wobbler');
    step(.68,watch);
    c.activities.start('invite',null,true);
    assert.equal(c.activities.current.target.body,body);
    const start=p.data.xpos[3*body+2];
    step(1.98,watch);
    assert(p.data.xpos[3*body+2]>start+.035);
    assert(Number.isFinite(gap)&&gap>.01,'Marge main–œil '+body+' · '+gap);
    assert(!c.toy.hits&&!c.attempt);
  },()=>.01);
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
