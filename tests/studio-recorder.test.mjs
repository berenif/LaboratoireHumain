import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Balance} from '../web/dist/balance.js';
import {mannequin} from '../web/dist/mannequin.js';
import {loadBalanceAssets} from '../scripts/check-balance.mjs';
import {sampleExpression} from '../web/dist/expression.js';
import {orientStart} from '../web/dist/walk-trial.js';
import {Decision} from '../web/mujoco/r29.js';
import {GetUpCycle} from '../web/mujoco/local-getup/cycle.js';
import {DenseActor,target} from '../web/mujoco/local-getup/slow.js';
import {Recorder,supportHull,signedMargin} from '../web/mujoco/recorder.js';
import {footFraming} from '../web/dist/stage.js';

const mj=await load(), xml=read('web/dist/humanoid.xml','utf8');
const near=(x,y,tol=1e-10)=>assert(Math.abs(x-y)<tol,x+' ≠ '+y);

// Contre-lecture depuis le repère du corps. Le cache des géométries appartient
// à l'image courante uniquement après refresh, forward ou la mise à jour GetUp.
function checkGeometries(p,frame) {
  const m=p.model;
  assert.equal(frame.geometries.length,19);
  for (const {id,body,a,b,radius} of frame.geometries) {
    const [w,x,y,z]=m.geom_quat.subarray(4*id,4*id+4);
    const axis=[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
    const half=m.geom_type[id]===3 ? m.geom_size[3*id+1] : 0;
    assert.equal(radius,m.geom_size[3*id]);
    for (const [end,sign] of [[a,-1],[b,1]]) {
      const local=axis.map((q,k)=>m.geom_pos[3*id+k]+q*half*sign);
      for (let k=0;k<3;++k) {
        const r=9*body+3*k;
        const delta=local.reduce((n,x,j)=>n+frame.xmat[r+j]*x,0);
        near(end[k],frame.xpos[3*body+k]+delta,1e-14);
      }
    }
  }
}

test('La marge suit les segments du contour, sans surface fictive',()=>{
  assert.equal(signedMargin([], [0,0]), null);
  const segment=supportHull([[1,0],[1,0],[0,0],[.5,0]]);
  assert.deepEqual(segment, [[0,0],[1,0]]);
  assert.equal(signedMargin(segment,[.5,0]), 0);
  near(signedMargin(segment,[.5,.1]), -.1);
  near(signedMargin([[1,0]],[0,0]), -1);
  const hull=supportHull([[0,1],[1,1],[1,0],[0,0],[.25,.25],[0,0]]);
  assert.equal(hull.length,4);
  near(signedMargin(hull,[.5,.5]), .5);
  near(signedMargin(hull,[2,2]), -Math.SQRT2);
});

test('Le plan des appuis englobe les deux semelles sur tout le passage, sans suivre le torse',()=>{
  const sole=(body,x,y)=>({body,a:[x,y,.027],b:[x+.20,y,.027],radius:.027});
  const frames=[{geometries:[sole(7,0,-.1),sole(10,.4,.1)]},
    {geometries:[sole(7,.8,-.1),sole(10,.4,.1),sole(1,-10,2)]}];
  const copy=structuredClone(frames);
  const {center,soles}=footFraming(frames);
  near(center[0],.5);
  near(center[1],0);
  near(center[2],.027+.085);
  assert.equal(soles.length,4);
  assert.deepEqual(frames,copy);
  assert.deepEqual(footFraming(frames.toReversed()).center,center);
});

function checkSupports(frame,pose){
  const soles=g=>g.body===7||g.body===10;
  assert.deepEqual(pose.geometries.filter(soles),frame.geometries.filter(soles));
  assert.deepEqual(pose.com.slice(0,2),frame.com.slice(0,2));
  for(const id of [7,10]){
    const m=pose.matrices[id].elements;
    for(let i=0;i<3;i++){
      assert.equal(m[12+i],frame.xpos[id*3+i]);
      for(let j=0;j<3;j++)assert.equal(m[4*j+i],frame.xmat[id*9+3*i+j]);
    }
  }
}

test('La silhouette compacte raccourcit et épaissit les membres sans déplacer les appuis',()=>{
  const p=new Physics(mj,xml);
  try {
    const frame=new Recorder().capture(p,'passive'),copy=structuredClone(frame);
    const height=gs=>Math.max(...gs.map(g=>Math.max(g.a[2],g.b[2])+g.radius))
      -Math.min(...gs.map(g=>Math.min(g.a[2],g.b[2])-g.radius));
    const length=g=>Math.hypot(...g.a.map((x,i)=>x-g.b[i]));
    for(const expressive of [false,true]){
      const pose=mannequin(frame,{expressive});
      checkSupports(frame,pose);
      const ratio=height(pose.geometries)/height(frame.geometries);
      assert(ratio>.72&&ratio<.82);
      for(const [i,g] of frame.geometries.entries()){
        const shown=pose.geometries[i];
        assert.equal(shown.body,g.body);
        if([5,6,8,9,11,12,14,15].includes(g.body)){
          assert(length(shown)<.75*length(g));
          assert(shown.radius>g.radius);
        }
        if(g.body===13||g.body===16){
          const center=pose.matrices[g.body].elements.slice(12,15);
          pose.point(g.body,g.a).forEach((x,j)=>near(x,center[j]));
        }
      }
    }
    assert.deepEqual(frame,copy);
  } finally { p.dispose(); }
});

test('Les mains rejoignent le sol pendant le relevage et les deux pieds reprennent la charge',()=>{
  const p=new Physics(mj,xml),rec=new Recorder();
  p.setMode('balance');
  const controller=new Balance(p,{assets:loadBalanceAssets()});
  try {
    const touched=new Set();
    for(let i=0;i<6400;i++){
      if(i===1600)p.push={body:1,remaining:.4-.5*p.dt,force:[-120,0,0]};
      if((i+1)%16){controller.step();continue;}
      controller.step(()=>rec.inspect(p));
      const frame=rec.capture(p,'omni',controller),pose=mannequin(frame);
      checkSupports(frame,pose);
      assert(pose.matrices.every(m=>m.elements.every(Number.isFinite)));
      if(frame.fallen||frame.support==='Autre appui'){
        near(frame.expression.available,0);
        assert.deepEqual(pose.matrices,mannequin(frame,{expressive:false}).matrices);
      }
      for(const [index,g] of frame.geometries.entries()){
        if((g.body===13||g.body===16)&&g.a[2]<=g.radius){
          const hand=pose.geometries[index];
          near(hand.a[2],hand.radius,.002);
          touched.add(g.body);
        }
      }
    }
    assert.deepEqual(touched,new Set([13,16]));
    assert.equal(controller.falls,1);
    assert.equal(controller.rises,1);
    const last=rec.frames.at(-1);
    assert(!last.fallen&&last.left>30&&last.right>30);
  } finally { controller.dispose();p.dispose(); }
});

test('À l’arrivée le regard rencontre la caméra, puis cède la place au mouvement',()=>{
  const p=new Physics(mj,xml);
  try {
    const start=new Recorder().capture(p,'passive'),copy=structuredClone(start);
    const natural=mannequin(start);
    for(const eye of [[4,-2.9,1.59],[4,2.9,1.59],[5,0,1]]){
      const pose=mannequin(start,{eye}),head=pose.matrices[2].elements;
      const target=eye.map((v,i)=>v-head[12+i]),forward=head.slice(0,3);
      const dot=forward.reduce((sum,v,i)=>sum+v*target[i],0);
      assert(dot/(Math.hypot(...target)*Math.hypot(...forward))>.99999);
      near(pose.expression.gaze,0);
      assert(pose.expression.open>.95&&pose.expression.worry>.8);
      assert(pose.expression.tilt>.1&&pose.expression.tilt<.22);
      checkSupports(start,pose);
      assert(!mannequin(start,{eye,expressive:false}).expression);
    }
    // En vue arrière ou de dessus, ne pas tordre la nuque vers la caméra.
    for(const eye of [[-5,0,1],[0,0,5]])
      assert.deepEqual(mannequin(start,{eye}).matrices,natural.matrices);
    const at=(t,previous,patch)=>{
      const frame={...start,t,...patch};
      return {...frame,expression:sampleExpression(frame,previous)};
    };
    const quiet=at(2,start);
    near(quiet.expression.eyeContact,1);
    near(at(3,quiet).expression.eyeContact,0);
    for(const action of [{grab:{body:13}},{forceVector:[0,25,0]},{forceVector:[0,0,15]}]){
      const first=at(.2,start,action),released=at(.5,first),end=at(1,released);
      near(first.expression.eyeContact,1);
      assert(released.expression.eyeContact>0&&released.expression.eyeContact<1);
      near(end.expression.eyeContact,0);
      assert.deepEqual(mannequin(end,{eye:[4,-3,1]}).matrices,mannequin(end).matrices);
    }
    assert.deepEqual(start,copy);
  } finally { p.dispose(); }
});

test('Le regard suit le déplacement local sans sauter d’une épaule à l’autre en reculant',()=>{
  const p=new Physics(mj,xml);
  try {
    const start=new Recorder().capture(p,'passive');
    let previous=start;
    function advance(x,y,dt=.02){
      const frame={...start,t:previous.t+dt,velocity:[x,y,0]};
      const e=sampleExpression(frame,previous);
      assert(Math.abs(e.turn-previous.expression.turn)<=5*dt+1e-10);
      assert(Math.abs(e.turn)<Math.PI/2);
      previous={...frame,expression:e};
      return e;
    }
    for(let i=0;i<35;i++)advance(0,.3);
    assert(previous.expression.turn>1);
    for(let i=0;i<40;i++)assert(advance(-.3,.02*Math.sin(i)).turn>0);
    for(let i=0;i<25;i++)advance(0,-.3,.04);
    assert(previous.expression.turn < -1);
    for(let i=0;i<80;i++)advance(.001,-.002);
    assert(Math.abs(previous.expression.turn)<.01);
    assert.equal(previous.expression.step,0,'Aucun rebond de marche en vol');
  } finally { p.dispose(); }
});

test('Le regard anticipe la poussée et suit la main saisie au repos',()=>{
  const p=new Physics(mj,xml);
  try {
    const start=new Recorder().capture(p,'passive');
    const pose=(t,changes)=>sampleExpression({...start,t,...changes},start);
    const first=pose(.06,{forceVector:[0,35,0]});
    assert(first.gaze>.4 && first.turn>0 && first.turn<.25);
    const left=pose(.45,{grab:{body:16}}),right=pose(.45,{grab:{body:13}});
    assert(left.turn>.5 && right.turn<-.5);
    near(left.turn,-right.turn);
    assert(left.nod>pose(.45).nod);
    const flinch=pose(.18,{velocity:[0,0,-1.7]});
    assert(flinch.open<.2 && flinch.nod>pose(.18).nod);
    const held=pose(.8,{grab:{body:2},velocity:[0,.3,0]});
    assert(Math.abs(held.turn)<.01 && Math.abs(held.chest)<.0001);
    const floor=pose(.8,{fallen:true,xpos:[0,0,0,0,0,.4]});
    near(floor.nod,0);
    near(floor.rise,0);
  } finally { p.dispose(); }
});

test('Regard curieux, anticipation, compression puis détente à la fin de la poussée',()=>{
  const p=new Physics(mj,xml);
  try{
    const seed=new Recorder().capture(p,'passive');
    const frames=[];
    for(let i=0;i<=600;i++){
      const frame={...seed,t:i/100,left:200,right:200,leftClear:0,rightClear:0,
        forceVector:[0,i>420&&i<=432?95:0,0]};
      frame.expression=sampleExpression(frame,frames.at(-1));
      frames.push(frame);
    }
    const e=i=>frames[i].expression;
    near(e(132).open,0);
    const startled=sampleExpression({...frames[132],forceVector:[0,95,0]},frames[131]);
    assert(startled.open>1.2,'Une poussée interrompt le clignement');
    assert(e(328).gaze>e(328).turn&&e(370).turn>.3);
    assert(e(421).anticipation>.8&&e(421).open>1.2);
    assert(e(428).chest<-.01&&e(428).rise>.008);
    assert(e(440).spread>.2&&e(440).spread>e(428).spread);
    // Un appui hors des pieds coupe le geste même avant la détection d’une chute.
    const supported={...frames[440],support:'Autre appui',fallen:false};
    supported.expression=sampleExpression(supported,frames[439]);
    near(supported.expression.available,0);
    assert.deepEqual(mannequin(supported).matrices,mannequin(supported,{expressive:false}).matrices);
    assert(e(452).relief>.5&&e(452).open<.8);
    assert(e(460).spread<0,'Le bras dépasse brièvement sa position de repos');
    assert(Math.abs(e(600).spread)<.001&&e(600).relief<.03);
    // Un changement de vitesse seul provoque aussi une réponse inertielle.
    const impulse=v=>sampleExpression({...frames[420],t:4.22,velocity:[v,0,0]},frames[420]);
    assert(impulse(.4).lean>impulse(0).lean&&impulse(-.4).lean<impulse(0).lean);
  }finally{p.dispose()}
});

test('Le coude suit le bras avec retard, même à faible cadence de capture',()=>{
  const p=new Physics(mj,xml);
  try{
    const seed=new Recorder().capture(p,'passive');
    for(const dt of [.01,.02,.04,.07]){
      const delay=Math.round(.07/dt),angles=[];
      let prior=seed,lagged=0,together=0;
      for(let i=1;i*dt<3;i++){
        const t=i*dt,frame={...seed,t,xpos:seed.xpos.slice(),velocity:[1.05,0,0]};
        frame.xpos[30]+=.22*Math.sin(2*Math.PI*1.1*t);
        const e=frame.expression=sampleExpression(frame,prior);
        if(t>.8){
          together+=(e.trail-e.swing)**2;
          lagged+=(e.trail-angles.at(-delay))**2;
        }
        angles.push(e.swing);
        prior=frame;
      }
      assert(lagged<.35*together,'Retard du coude à '+dt*1000+' ms par image');
    }
  }finally{p.dispose()}
});

test('Les coques gardent leurs dimensions et les prises hors centre restent fixes',()=>{
  const p=new Physics(mj,xml);
  try{
    const initial=new Recorder().capture(p,'passive');
    const frame={...initial,t:.1,forceVector:[60,-40,0],velocity:[.4,.15,0]};
    frame.expression=sampleExpression(frame,initial);
    const plain=mannequin(frame,{expressive:false});
    for(let body=1;body<=16;body++){
      const grab={body,point:p.worldPoint(body,[.012,.025,-.03])};
      const held={...frame,grab};
      held.expression=sampleExpression(held,initial);
      const pose=mannequin(held,{eye:[4,-2,1.3]});
      checkSupports(held,pose);
      assert.deepEqual(pose.point(body,grab.point),plain.point(body,grab.point));
      assert.deepEqual(pose.matrices[body],plain.matrices[body]);
      if(body>=11){
        const upper=body<14?11:14;
        for(let id=upper;id<=upper+2;id++)assert.deepEqual(pose.matrices[id],plain.matrices[id]);
      }
      // Les produits scalaires des trois axes ne changent ni sous une
      // translation ni sous une rotation, mais révèlent échelle et cisaillement.
      for(let id=1;id<=16;id++){
        const dot=(m,j,k)=>[0,1,2].reduce((s,i)=>s+m.elements[i+j]*m.elements[i+k],0);
        for(const j of [0,4,8])for(const k of [0,4,8])
          near(dot(pose.matrices[id],j,k),dot(plain.matrices[id],j,k));
      }
    }
  }finally{p.dispose()}
});

test('Le torse, le casque et le bassin reprennent le mouvement sans saut au lâcher',()=>{
  const p=new Physics(mj,xml);
  try{
    const seed=new Recorder().capture(p,'passive');
    const stride={...seed,xpos:seed.xpos.slice(),velocity:[1.2,.1,.1],left:420,right:0,rightClear:.04};
    stride.xpos[30]+=.22;
    for(const body of [1,2,3,4]){
      let prior=seed;
      function advance(t,grab=null){
        const frame={...stride,t,grab};
        frame.expression=sampleExpression(frame,prior);
        prior=frame;
        const m=mannequin(frame).matrices[body].elements;
        const rest=mannequin(frame,{expressive:false}).matrices[body].elements;
        return Math.max(...m.map((v,i)=>Math.abs(v-rest[i])));
      }
      for(let i=1;i<=25;i++)near(advance(.01*i,{body}),0);
      assert(advance(.25+p.dt)<.005,'Le premier pas reste proche de la prise');
      assert(advance(.55)>.01,'La coque accompagne à nouveau la foulée');
    }
  }finally{p.dispose()}
});

test('Marche de côté, casque et épaules suivent les appuis sans modifier la pose enregistrée',()=>{
  const p=new Physics(mj,xml),rec=new Recorder();
  p.setMode('balance');
  orientStart(p,90);
  const controller=new Balance(p);
  try {
    rec.capture(p,'omni',controller);
    let peak;
    for(let i=0;i<4000;i++){
      // Le mannequin regarde vers +Y. Sa gauche est donc -X.
      if(i===1600)p.push={body:1,held:true,remaining:1,force:[-35,0,0]};
      if((i+1)%16){controller.step();continue;}
      controller.step(()=>rec.inspect(p));
      const frame=rec.capture(p,'omni',controller);
      const pose=mannequin(frame);
      checkSupports(frame,pose);
      assert(!frame.fallen);
      assert.deepEqual(frame.xpos,p.data.xpos);
      assert.deepEqual(frame.xmat,p.data.xmat);
      assert(Object.values(frame.expression).every(Number.isFinite));
      if(!peak && frame.t>2.3 && Math.max(frame.leftClear,frame.rightClear)>.02)
        peak={t:frame.t,expression:structuredClone(frame.expression),matrices:pose.matrices};
    }
    const walk=rec.frames.filter(f=>f.t>2.3&&f.t<3);
    assert(walk.every(f=>f.expression.turn>.8));
    assert(peak?.expression.chest>.003);
    assert(walk.some(f=>f.expression.rise>0));
    assert(Math.abs(rec.at(5).expression.turn)<.03);
    assert.deepEqual(rec.at(peak.t).expression,peak.expression);
    assert.deepEqual(mannequin(rec.at(peak.t)).matrices,peak.matrices);
    // Relire à rebours, puis reconstruire un échantillon à partir du seul
    // état conservé dans la prise, y compris les vitesses des ressorts.
    const index=rec.frames.findIndex(f=>f.t===peak.t);
    const before=structuredClone(rec.frames[index-1]);
    const replay=structuredClone(rec.frames[index]);
    for(const t of [4,3.8,1,0,2])mannequin(rec.at(t));
    assert.deepEqual(sampleExpression(replay,before),peak.expression);
    assert.deepEqual(mannequin(rec.at(peak.t)).matrices,peak.matrices);
    near(rec.at(1.32).expression.open,0);
    assert(rec.at(1.6).expression.open>.95);
    const last=rec.frames.at(-1),count=rec.frames.length;
    assert.deepEqual(rec.capture(p,'omni',controller).expression,last.expression);
    assert.equal(rec.frames.length,count);
  } finally { controller.dispose();p.dispose(); }
});

test('La prise garde la pose exacte, remplace un instant identique et borne son historique',()=>{
  const p=new Physics(mj,xml), rec=new Recorder(4);
  try {
    assert.equal(rec.at(0),null);
    const initial=rec.capture(p,'passive');
    checkGeometries(p,initial);
    assert.equal(initial.left,null);
    assert.equal(initial.cop,null);
    assert.equal(initial.margin,null);
    near(initial.leftClear,.21446798250142765);
    const copy=structuredClone(initial);
    p.setMode('balance');
    rec.capture(p,'balance');
    assert.equal(rec.frames.length,1);
    assert.equal(rec.at(0).mode,'balance');
    p.smallPush('forward');
    for (let i=1;i<=200;++i) {
      p.step();
      rec.inspect(p);
      p.forward();
      const current=rec.capture(p,'balance');
      checkGeometries(p,current);
      assert.equal(current.t,p.data.time);
      assert.equal(current.force,i<=120?15:0);
      if (i===1) {
        assert.deepEqual(current.external[0].force,[15,0,0]);
        assert.equal(current.reactionTime,0);
        assert.equal(current.support,'Pieds déchargés');
        assert.equal(rec.markers[0].label,'Poussée');
      }
    }
    assert.deepEqual(initial,copy);
    assert(rec.truncated);
    assert.equal(rec.frames.length,4);
    assert(rec.markers.every(m=>m.t>=rec.frames[0].t));
    assert.equal(rec.at(-1),rec.frames[0]);
    assert.equal(rec.at(1),rec.frames.at(-1));
    assert.equal(rec.at((rec.frames[1].t+rec.frames[2].t)/2),rec.frames[1]);
    const rows=rec.csv().trim().split('\r\n').map(s=>s.split(';'));
    assert.equal(rows.length,5);
    assert(rows.every(r=>r.length===rows[0].length));
    assert.equal(rows.at(-1)[0],String(p.data.time).replace('.',','));
    assert.equal(p.steps,200);
  } finally { p.dispose(); }
});

test('R29 avec pas, 12 800 états complets inchangés avec instrumentation et relecture',()=>{
  const p=new Physics(mj,xml), rec=new Recorder(), hash=createHash('sha256');
  p.setMode('balance');
  const controller=new Decision(p,{action:'step'});
  const spec=mj.mjtState.mjSTATE_INTEGRATION.value;
  const state=new mj.DoubleBuffer(mj.mj_stateSize(p.model,spec));
  const reference=JSON.parse(read('tests/studio-physics.json')).cases['S-step'];
  let start;
  try {
    rec.capture(p,'r29-step',controller);
    for (let n=0;n<12800;++n) {
      const i=n-8000;
      if (i===0) {
        start=p.worldPoint(16,[0,0,0]);
        p.beginGrab(16,start);
      }
      if (i>=0 && i<3040) {
        const u=Math.min(1,i/400);
        p.moveGrab([start[0]+.33*(u*u*u*(10+u*(6*u-15))),start[1],start[2]]);
      }
      if (i===3040) p.release();
      if ((n+1)%10===0) {
        const {com,velocity}=controller.state;
        const time=p.data.time;
        controller.step(()=>rec.inspect(p));
        const frame=rec.capture(p,'r29-step',controller);
        checkGeometries(p,frame);
        near(frame.reactionTime,time);
        near(frame.dcm[0],com[0]+velocity[0]*Math.sqrt(com[2]/9.81));
        near(frame.dcm[1],com[1]+velocity[1]*Math.sqrt(com[2]/9.81));
        near(frame.leftClear,p.footClearance(10));
        near(frame.rightClear,p.footClearance(7));
        for (const r of frame.reactions) near(r.force[2],p.reactions.normalLoads[r.body]);
        if (controller.pressure && frame.points.length===8) {
          near(frame.cop[0],controller.pressure[0]);
          near(frame.cop[1],controller.pressure[1]);
        }
        near(frame.force,p.lastForce);
        assert.equal(frame.saturated,p.data.ctrl.filter(v=>Math.abs(v)>=1).length);
        p.joints.forEach(j=>near(frame.torques[j.a],p.data.ctrl[j.a]*j.gear));
      } else controller.step();
      mj.mj_getState(p.model,p.data,state,spec);
      hash.update(state.GetView());
    }
    assert.equal(hash.digest('hex'),reference.trajectorySHA256);
    assert.equal(rec.frames.length,1281);
    assert.equal(rec.at(10).support,'Deux pieds');
    assert.equal(rec.at(10).forecast,null);
    assert.equal(rec.at(11).grab.body,16);
    assert(Number.isFinite(rec.at(11).forecast));
    assert.equal(rec.at(16).forecast,null);
    assert.equal(rec.at(16).grab,null);
    assert(rec.markers.some(m=>m.label==='Séparation G' && m.t>10));
    assert(rec.markers.some(m=>m.label==='Charge G' && m.t>10));
    assert.equal(p.steps,12800);
    assert.equal(p.resets,1);
  } finally { state.delete(); controller.dispose(); p.dispose(); }
});

test('GetUp, charges du dernier sous-pas et aucun contour reconstruit après mise à jour',()=>{
  const get=path=>read('web/dist/getup-assets/'+path);
  const bin=get('student.bin');
  const assets={
    entry:JSON.parse(get('weak-final.json')),reference:JSON.parse(get('reference.json')),
    actor:new DenseActor(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length)),
    terminal:target(JSON.parse(get('getup-v1.json')).referenceMetadata.standingPose)
  };
  const p=new Physics(mj,xml.replace('<option timestep=".00125"/>','<option timestep=".005" integrator="Euler"/>'));
  const getup=new GetUpCycle(p,assets), rec=new Recorder();
  try {
    rec.capture(p,'getup',null,getup);
    for (let i=0;i<81;++i) {
      const row=getup.advance();
      const f=rec.capture(p,'getup',null,getup);
      checkGeometries(p,f);
      near(f.reactionTime,row.t-p.dt);
      assert.deepEqual(f.com,row.com);
      assert.equal(f.left,row.loads[10]??0);
      assert.equal(f.right,row.loads[7]??0);
      assert.equal(f.cop,null);
      assert.equal(f.margin,null);
      assert.deepEqual(f.hull,[]);
    }
    assert.equal(getup.ticks,420);
    assert.equal(rec.frames.at(-1).phase,'Relevage SLOW');
  } finally { getup.dispose(); p.dispose(); }
});
