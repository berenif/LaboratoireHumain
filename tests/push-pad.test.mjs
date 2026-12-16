import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {attachPad,PadDrive,pushVector} from '../web/dist/push-pad.js';
import {PadGesture,GestureTrial} from '../web/dist/walk-trial.js';

const near=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' au lieu de '+y);
test('Disque de poussée horizontal, relatif à la caméra et limité à 45 N',()=>{
 assert.equal(pushVector(0,0,0),null);
 assert.equal(pushVector(.1,.05,1.3),null);
 for(const yaw of [0,.45,Math.PI/2,Math.PI,4.35]){
  for(let i=0;i<360;i++){
   const a=i*Math.PI/180;
   const [x,y,z]=pushVector(3*Math.cos(a),3*Math.sin(a),yaw);
   near(x,45*Math.cos(yaw+a));
   near(y,45*Math.sin(yaw+a));
   assert.equal(z,0);
  }
 }
 near(pushVector((.13+.82)/2,0,0)[0],22.5);
});

function setup(yaw=()=>0){
 const {window}=new JSDOM('<div><button></button><span></span></div>');
 const root=window.document.querySelector('div'),b=root.querySelector('button');
 const forces=[];
 let captured,enabled=true;
 b.getBoundingClientRect=()=>({left:10,top:20,width:100,height:100});
 b.setPointerCapture=id=>captured=id;
 b.hasPointerCapture=id=>captured===id;
 b.releasePointerCapture=()=>captured=null;
 const pad=attachPad(root,{ready:()=>enabled,change:f=>forces.push(f),yaw});
 const send=(type,props={})=>b.dispatchEvent(Object.assign(new window.Event(type,{bubbles:true,cancelable:true}),
  {pointerId:1,isPrimary:true,button:0,clientX:60,clientY:70,...props}));
 return {pad,forces,send,button:b,disable:()=>enabled=false};
}

test('Glisser, réorienter, revenir au centre et lâcher hors du disque',()=>{
 const {pad,forces,send,button}=setup();
 send('pointerdown');
 assert(pad.active());
 assert.equal(forces.at(-1),null);
 send('pointermove',{clientX:95});
 assert(forces.at(-1)[0]>0&&forces.at(-1)[0]<45);
 send('pointermove',{clientY:-100});
 assert.deepEqual(forces.at(-1),[0,45,0]);
 send('pointerup',{pointerId:2});
 assert(pad.active());
 send('pointermove');
 assert.equal(forces.at(-1),null);
 send('pointermove',{clientX:-200});
 assert.equal(button.getAttribute('aria-pressed'),'true');
 send('pointerup');
 assert(!pad.active());
 assert.equal(forces.at(-1),null);
 assert.equal(button.getAttribute('aria-pressed'),'false');
});

test('La relecture montre la demande et la force réelle sans appliquer de poussée',()=>{
 let yaw=0;
 const {pad,button,forces}=setup(()=>yaw);
 const recording={intent:[45,0]};
 const value=name=>parseFloat(button.style.getPropertyValue(name));
 pad.display([0,30,0],recording);
 near(value('--dx'),33);
 near(value('--dy'),0);
 near(value('--bearing'),-Math.PI/2);
 assert(button.hasAttribute('data-replay'));
 assert(button.hasAttribute('data-pushing'));
 assert.equal(button.nextElementSibling.textContent,'30 N');
 yaw=Math.PI/2;
 pad.display([0,0,0],recording);
 near(value('--dx'),0);
 near(value('--dy'),33);
 assert(button.hasAttribute('data-waiting'));
 assert(!button.hasAttribute('data-pushing'));
 assert.equal(button.nextElementSibling.textContent,'Appuis…');
 pad.display([0,0,0],{});
 assert.equal(button.nextElementSibling.textContent,'Lâché');
 assert(!button.hasAttribute('data-waiting'));
 pad.display(null);
 assert(!button.hasAttribute('data-replay'));
 assert.equal(button.nextElementSibling.textContent,'Pousser');
 assert.equal(button.getAttribute('aria-pressed'),'false');
 assert(!pad.active());
 assert.deepEqual(forces,[]);
});

test('Annulation et perte de capture ne laissent aucune poussée active',()=>{
 for(const end of ['pointercancel','lostpointercapture','blur','Escape']){
  const {pad,forces,send,disable}=setup();
  send('pointerdown',{clientX:95});
  if(end==='Escape')pad.cancel();
  else send(end);
  assert(!pad.active());
  const n=forces.length;
  assert.equal(forces.at(-1),null);
  send('pointermove',{clientX:95});
  disable();
  send('pointerdown',{clientX:95});
  send('keydown',{code:'ArrowRight'});
  assert.equal(forces.length,n);
 }
});

test('Les flèches simultanées tournent la force et gardent 35 N',()=>{
 const {pad,forces,send}=setup();
 send('keydown',{code:'ArrowUp'});
 send('keydown',{code:'ArrowRight'});
 near(Math.hypot(...forces.at(-1)),35);
 near(forces.at(-1)[0],forces.at(-1)[1]);
 send('keyup',{code:'ArrowRight'});
 near(forces.at(-1)[1],35);
 send('keyup',{code:'ArrowUp',ctrlKey:true});
 assert.equal(forces.at(-1),null);
 send('keydown',{code:'Space'});
 near(forces.at(-1)[0],35);
 pad.cancel();
 send('keydown',{code:'Space',repeat:true});
 assert(!pad.active());
 assert.equal(forces.at(-1),null);
});

function simulation(){
 const drive=new PadDrive(),loads={7:180,10:210};
 const p={dt:1/800,reactions:{normalLoads:loads},data:{xpos:{8:1.75,21:0,22:-.09,30:0,31:.09},
  subtree_com:new Float64Array(6),subtree_linvel:new Float64Array(6)}};
 function advance(n){
  for(let i=0;i<n;i++)p.push=drive.step(p);
  return p.push;
 }
 return {drive,loads,p,advance};
}

test('Refaire un geste conserve la demande à chaque intervalle, même pendant une reprise d’appui',()=>{
 const gesture=new PadGesture();
 const f=[35,0,0];
 for(let i=0;i<480;i++){
  if(i===80)f[0]=-35;
  if(i===104)f[1]=2;
  gesture.sample(f);
 }
 f[0]=0;
 assert.deepEqual(gesture.changes,[
  {tick:0,force:[35,0,0]},{tick:80,force:[-35,0,0]},{tick:104,force:[-35,2,0]},
 ]);
 const repeat=(assist,cut=gesture.ticks)=>{
  const {drive,p,advance}=simulation();
  p.steps=124;
  const trial=new GestureTrial(p,gesture,assist),samples=[],applied=[];
  for(let i=0;i<1600+cut+3200;i++,p.steps++){
   if(i===1600+cut&&cut<gesture.ticks)trial.release(p,drive);
   const end=trial.prepare(p,drive);
   const push=advance(1);
   if(i>=1600&&i<1600+cut){
    samples.push(drive.target.slice());
    applied.push(push?.force??null);
   }else assert(!drive.active&&!push);
   assert.equal(end,i===1600+cut+3200-1);
  }
  assert.equal(trial.end,1600+cut+3200);
  assert.equal(trial.schedule[2][0],2+cut/800);
  return {samples,applied};
 };
 const direct=repeat(false),helped=repeat(true);
 assert.deepEqual(direct.samples,direct.applied);
 assert.deepEqual(helped.samples,direct.samples);
 assert.deepEqual(helped.applied[79],[35,0,0]);
 assert.equal(helped.applied[80],null);
 assert.deepEqual(helped.applied.at(-1),[-35,2,0]);
 // Le lâcher pendant la pause doit couper aussi les commandes futures.
 const stop=repeat(true,90);
 assert.deepEqual(stop.samples,helped.samples.slice(0,90));
 assert.deepEqual(stop.applied,helped.applied.slice(0,90));
 assert.deepEqual(repeat(false),direct);
});

test('Le fichier du disque garde exactement les forces, les intervalles et aucun état physique',()=>{
 const gesture=new PadGesture();
 const a=[Math.PI,12.78901,0],b=[-45,0,0];
 gesture.sample(a,null);
 gesture.sample(a,[0,25,0]);
 gesture.sample(b);
 gesture.runs={direct:{measurement:{stop:false}}};
 const text=gesture.serialize(),job=JSON.parse(text);
 assert.deepEqual(job,{format:'laboratoire-humain/disque-v1',hz:800,ticks:3,commands:[
  [0,...a.slice(0,2)],[2,-45,0],
 ]});
 const copy=PadGesture.parse(text);
 assert(copy.matches(gesture));
 assert.deepEqual(copy.runs,{});
 for(const bad of ['null','','{}','[]','{','"geste"'])assert.equal(PadGesture.parse(bad),null);
 for(const change of [{format:'inconnu'},{hz:60},{ticks:0},{ticks:2.5},{ticks:'3'},
  {ticks:Number.MAX_SAFE_INTEGER},...[null,[],[null],[[0,1]],[[0,10,0,2]],
   [[0,0,0]],[[0,45,1]],[[0,-46,0]],[[0,'1',2]],[[0,NaN,0]],[[1,8,0]],
   [[0,5,0],[0,-5,0]],[[0,5,0],[3,-5,0]],[[0,5,0],[2,-5,0],[1,0,1]],
   [[0,5,0],[1.5,0,1]],
  ].map(commands=>({commands}))]){
  assert.equal(PadGesture.parse(JSON.stringify({...job,...change})),null);
 }
});

test('Départ du disque au bon intervalle, y compris dès la première intégration',()=>{
 const free=new PadGesture();
 for(const f of [[15,0,0],[15,0,0],[0,35,0]])free.sample(f);
 const original=free.serialize();
 const state={steps:350};
 for(const tick of [0,1,1200,1600,3200,7200,24000]){
  const timed=free.withStart(tick);
  const text=timed.serialize(),event=PadGesture.parse(text);
  assert(event.matches(timed));
  assert.equal(event.startTick,tick);
  assert.equal(event.matches(free),tick===1600);
  assert.equal(timed.withStart(1600).serialize(),original);
  assert.equal(text===original,tick===1600);
  assert.equal(JSON.parse(text).format,'laboratoire-humain/disque-v'+(tick===1600?1:2));
  const trial=new GestureTrial(state,event,false),actions=[];
  const drive={set(f){this.active=!!f;actions.push([state.steps-trial.start,f])}};
  assert.equal(trial.onset,tick/800);
  assert.equal(trial.schedule.filter(r=>r[0]===0).length,1);
  assert.equal(trial.schedule.find(r=>r[1]==='Geste du disque')[0],tick/800);
  for(let step=0;step<tick+3+3200;step++){
   state.steps=trial.start+step;
   assert.equal(trial.prepare(state,drive),step===tick+3+3199);
  }
  assert.deepEqual(actions,[[tick,[15,0,0]],[tick+2,[0,35,0]],[tick+3,null]]);
 }
 const data=JSON.parse(free.withStart(0).serialize());
 for(const startTick of [null,undefined,false,'0',-1,1.5,24001,Number.MAX_SAFE_INTEGER])
  assert.equal(PadGesture.parse(JSON.stringify({...data,startTick})),null);
 assert.equal(PadGesture.parse(JSON.stringify({...JSON.parse(original),startTick:0})),null);
 assert.throws(()=>free.withStart(-1),/invalide/);
 assert.equal(free.serialize(),original);
});

test('Une nouvelle mise en charge sépare les comparaisons du disque',()=>{
 const input=new PadGesture();
 input.sample([35,0,0]);
 const measured=new PadGesture();
 measured.sample([35,0,0]);
 new GestureTrial({steps:0},input,false).finish(measured,{assist:false,complete:true});
 assert(measured.runs.direct);
 const earlier=measured.withStart(1200);
 assert.deepEqual(earlier.runs,{});
 const retake=new PadGesture(1200);
 retake.sample([35,0,0]);
 new GestureTrial({steps:0},earlier,true).finish(retake,{assist:true,complete:true});
 assert(!retake.runs.direct&&retake.runs.assisted);
 assert(measured.runs.direct&&!measured.runs.assisted);
});

test('Comparer seulement deux reprises complètes des mêmes commandes à 800 Hz',()=>{
 function sample({assist=false,ticks=800,flip=400}={}){
  const r=new PadGesture();
  for(let i=0;i<ticks;i++){
   const ask=[i<flip?35:-35,0,0];
   r.sample(ask,assist&&i>=flip&&i<flip+200?null:ask);
  }
  return r;
 }
 const free=sample(),direct=sample(),helped=sample({assist:true});
 const p={steps:0};
 const one=new GestureTrial(p,free,false);
 one.finish(direct,{assist:false,complete:false});
 assert.deepEqual(direct.runs,{});
 one.finish(direct,{assist:false,complete:true});
 const two=new GestureTrial(p,direct,true);
 two.finish(helped,{assist:true,complete:true});
 assert(!free.runs.direct&&!direct.runs.assisted);
 near(helped.requested,35);
 near(helped.runs.direct.impulse,35);
 near(helped.runs.direct.waiting,0);
 near(helped.runs.assisted.impulse,26.25);
 near(helped.runs.assisted.waiting,.25);
 const again=sample();
 new GestureTrial(p,helped,false).finish(again,{assist:false,complete:true},{adaptiveRecovery:true});
 assert(!again.runs.assisted);
 assert.equal(again.controller,'adaptive');
 assert.equal(again.controllers.original.direct,direct.runs.direct);
 assert.equal(again.controllers.adaptive.direct,again.runs.direct);
 assert(!again.withStart(0).controllers);
 assert.equal(again.serialize(),free.serialize());
 for(const changed of [sample({flip:401}),sample({ticks:730})]){
  new GestureTrial(p,again,true).finish(changed,{assist:true,complete:true});
  assert(changed.runs.assisted&&!changed.runs.direct);
  assert(!changed.controllers.adaptive);
 }
});

test('L’assistance attend une station sur les deux pieds. Le lâcher supprime aussi toute attente.',()=>{
 const {drive,loads,p,advance}=simulation();
 const force=[45,0,0];
 drive.set(force);
 loads[7]=30;
 assert.equal(advance(200),null);
 loads[7]=175;
 p.data.subtree_linvel[3]=.1;
 assert.equal(advance(200),null);
 p.data.subtree_linvel[3]=0;
 assert.equal(advance(63),null);
 assert.equal(drive.source,null);
 drive.set(null);
 assert.equal(advance(400),null);
 assert(!drive.active);
 drive.set(force);
 const push=advance(1);
 assert.deepEqual(push.force,force);
 assert.equal(push.body,1);
 assert.equal(push,drive.source);
 drive.set(null);
 assert.equal(advance(1),null);
 assert.equal(drive.source,null);
});

test('Deux appuis chargés ne suffisent pas pendant un transfert latéral',()=>{
 const {drive,p,advance}=simulation();
 const com=p.data.subtree_com;
 drive.set([0,35,0]);
 const push=advance(80);
 drive.set([0,-35,0]);
 assert.equal(advance(1),null);
 // Pieds décalés et tournés, centre de masse à 4 cm du milieu.
 Object.assign(p.data.xpos,{21:1.09,22:2,30:.91,31:2});
 com.set([1.04,2],3);
 assert.equal(advance(400),null);
 com[3]=1.01;
 assert.equal(advance(63),null);
 assert.equal(advance(1),push);
 assert.deepEqual(push.force,[0,-35,0]);
});

test('Un virage progressif garde la même poussée, y compris au passage de ±π',()=>{
 const {drive,p,advance}=simulation();
 const f=a=>[35*Math.cos(a),35*Math.sin(a),0];
 drive.set(f(3));
 const initial=advance(80);
 drive.set(f(-3));
 assert.equal(advance(1),initial);
 near(initial.force[0],f(3+1.4*p.dt)[0]);
 near(initial.force[1],f(3+1.4*p.dt)[1]);
 assert.equal(advance(180),initial);
 assert.deepEqual(initial.force,f(-3));
});

test('La montée reste progressive, la baisse et le lâcher sont immédiats',()=>{
 const {drive,p,advance}=simulation();
 drive.set([35,0,0]);
 const initial=advance(80);
 drive.set([45,0,0]);
 near(advance(1).force[0],35+65*p.dt);
 assert.equal(advance(124),initial);
 near(initial.force[0],45);
 drive.set([5,0,0]);
 near(advance(1).force[0],5);
 drive.set(null);
 assert.equal(advance(1),null);
});

test('Une hausse brusque attend la fin du rapprochement et une intensité stable',()=>{
 const {drive,p,advance}=simulation();
 drive.set([10,0,0]);
 const initial=advance(80);
 drive.set([35,0,0]);
 assert.equal(advance(1),null);
 const x=p.data.xpos;
 x[22]=-.16;x[31]=.16;
 assert.equal(advance(120),null);
 x[22]=-.1;x[31]=.1;
 p.data.subtree_linvel[3]=.022;
 assert.equal(advance(120),null);
 p.data.subtree_linvel[3]=0;
 drive.set([40,0,0]);
 assert.equal(advance(90),null);
 drive.set([41,0,0]);
 assert.equal(advance(10),initial);
 assert.deepEqual(initial.force,[41,0,0]);
});

test('Un demi-tour coupe la force jusqu’au retour des appuis et à une direction stable',()=>{
 const {drive,loads,advance}=simulation();
 drive.set([35,0,0]);
 const initial=advance(100);
 drive.set([-35,0,0]);
 assert.equal(advance(1),null);
 assert.equal(drive.source,initial);
 loads[10]=0;
 assert.equal(advance(320),null);
 loads[10]=180;
 drive.set([0,35,0]);
 assert.equal(advance(80),null);
 drive.set([.2,35,0]);
 assert.equal(advance(20),initial);
 assert.deepEqual(initial.force,[.2,35,0]);
 drive.set([0,-35,0]);
 assert.equal(advance(1),null);
 drive.set(null);
 assert.equal(advance(1000),null);
 assert.equal(drive.source,null);
});

test('Sans assistance, aucune attente, aucune modification du geste',()=>{
 const {drive,loads,advance}=simulation();
 loads[7]=loads[10]=0;
 const first=[45,0,0],second=[-32,3,0];
 drive.set(first,false);
 const push=advance(1);
 assert.deepEqual(push.force,first);
 drive.set(second);
 assert.equal(advance(1),push);
 assert.deepEqual(push.force,second);
 drive.set(null);
 assert.equal(advance(1),null);
});
