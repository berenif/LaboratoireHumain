import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {attachPad,pushVector} from '../web/dist/push-pad.js';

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

function setup(){
 const {window}=new JSDOM('<div><button></button><span></span></div>');
 const root=window.document.querySelector('div'),b=root.querySelector('button');
 const forces=[];
 let captured,enabled=true;
 b.getBoundingClientRect=()=>({left:10,top:20,width:100,height:100});
 b.setPointerCapture=id=>captured=id;
 b.hasPointerCapture=id=>captured===id;
 b.releasePointerCapture=()=>captured=null;
 const pad=attachPad(root,{ready:()=>enabled,change:f=>forces.push(f),yaw:()=>0});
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
