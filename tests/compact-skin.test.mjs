import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {compact,bodyXML} from '../web/dist/compact.js';
import {LiveRecorder} from '../web/dist/live-session.js';
import {startWaiting} from '../web/dist/waiting.js';
import {mannequin} from '../web/dist/mannequin.js';
import {humanSkins} from '../web/dist/human.js';
import {canvasHuman} from '../web/dist/human-canvas.js';
import {Vector3} from '../web/dist/vendor/three.module.min.js';
import {attachPointer} from '../web/dist/pointer.js';
import {demonstration} from '../web/dist/presence-demo.js';
import {catalogue} from '../web/dist/presence-catalog.js';

const {mj,xml}=await balanceLab(true);
function standing(){
  const p=new Physics(mj,bodyXML(xml,compact.id));
  try{
    p.morphology=compact;
    startWaiting({p,memory:{}},{wristRaised:false});
    return new LiveRecorder().capture(p,'passive');
  }finally{p.dispose()}
}

test('Compact · une peau par résolution, semelles mesurées et antennes expressives',()=>{
  const frame=standing(),pose=mannequin(frame);
  assert(frame.expression.available>.99);
  const rig=humanSkins(),world=new Vector3();
  for(const simple of [true,false]){
    const update=expression=>rig.update({...pose,expression},compact,simple);
    update({});
    const geometry=rig.mesh.geometry;
    const {position,part,skinWeight,tint}=geometry.attributes;
    assert.equal(geometry.groups.length,0);
    assert(position.count<(simple?5500:12200));
    const neutral=position.array.slice(),tips=[];
    const low={7:Infinity,10:Infinity};
    for(let i=0;i<position.count;i++){
      const body=part.getX(i);
      rig.mesh.getVertexPosition(i,world);
      assert(Number.isFinite(world.lengthSq()));
      assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6);
      if(body===7||body===10)low[body]=Math.min(low[body],world.z);
      if(body===2&&tint.getX(i)>1&&tint.getY(i)>1&&tint.getZ(i)<.75)tips.push(i);
    }
    for(const id of [7,10])assert(Math.abs(low[id])<.001);
    assert(tips.length>20);
    const height=expression=>{
      update(expression);
      return tips.reduce((sum,i)=>sum+position.getZ(i),0)/tips.length;
    };
    const rest=height({});
    assert(height({interest:1})>rest+.01);
    assert(height({comfort:1,interest:1})<rest-.01);
    assert(height({tired:1})<rest-.04);
    for(let i=0;i<neutral.length;i++)if(neutral[i]!==position.array[i])assert.equal(part.getX(Math.floor(i/3)),2);
    update({});
    assert.deepEqual(position.array,neutral);
    rig.update(pose,undefined,simple);
    assert.notEqual(rig.mesh.geometry,geometry);
    assert(rig.mesh.geometry.attributes.finish.array.every(value=>value===0));
    update({});
    assert.equal(rig.mesh.geometry,geometry);
  }
});

test('Compact · le regard, le clignement et le sourire suivent la pose sans déplacer le pelage',()=>{
  const pose=mannequin(standing()),rig=humanSkins();
  for(const simple of [true,false]){
    const show=expression=>rig.update({...pose,expression},compact,simple);
    show({});
    const {position,finish,part,tint}=rig.mesh.geometry.attributes;
    const coat=[],iris=[],tongue=[],freckles=[];
    for(let i=0;i<position.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      if(finish.getX(i)===1)coat.push(i);
      if(finish.getX(i)===3&&position.getZ(i)<.19)freckles.push(i);
      if(finish.getX(i)!==2)continue;
      if(r<.2&&b>.4&&b>g)iris.push(i);
      if(r>.8&&g<.6&&b<.7)tongue.push(i);
    }
    assert(iris.length&&tongue.length&&freckles.length);
    assert(coat.some(i=>part.getX(i)===4&&tint.getX(i)>.9),'ventre blanc');
    const original=position.array.slice();
    const meanY=()=>iris.reduce((sum,i)=>sum+position.getY(i),0)/iris.length;
    const lowest=()=>Math.min(...tongue.map(i=>position.getZ(i)));
    show({gaze:-.6});
    const left=meanY(),rest=lowest();
    show({gaze:.6,interest:1});
    assert(meanY()>left+.01);
    show({open:0,comfort:1});
    assert(iris.every(i=>position.getY(i)===0),'iris rétractés');
    assert(lowest()>rest,'sourire au repos');
    show({joy:1,open:.92});
    assert(lowest()<rest,'sourire ouvert');
    for(const i of [...coat,...freckles])for(let j=3*i;j<3*i+3;j++)
      assert.equal(position.array[j],original[j]);
    show({});
    assert.deepEqual(position.array,original);
  }
});

test('Compact · les doigts projetés en 3D et sur Canvas sollicitent la bonne paume',()=>{
  const frame=standing(),rig=humanSkins(),pose=mannequin(frame);
  const stage={
    w:440,h:840,maxRatio:1,pose,ctx:{drawImage(){}},
    center:[0,0,.7],back:[1,0,0],u:[0,1,0],v:[0,0,1],right:[0,1,0],up:[0,0,1],
    project:([x,y,z])=>({x:220+600*y,y:828-600*z,depth:5-x,scale:600})
  };
  const canvas=Object.assign(new EventTarget(),{style:{},focus(){},setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0})});
  let grab;
  attachPointer(canvas,stage,{frame:()=>frame,allowed:()=>true,redraw(){},select(){},release(){},move(){},
    grab(body,local){grab={body,local};return [0,0,0]}});
  const pick=(id,x,y)=>{
    grab=null;
    for(const type of ['pointerdown','pointermove','pointerup']){
      canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:1,pointerType:'touch',
        clientX:type==='pointerdown'?x:x+9,clientY:y}));
    }
    assert.equal(grab.body,id);
    assert(Math.hypot(...grab.local)<1e-9);
  };
  for(const simple of [false,true]){
    rig.update(pose,compact,simple);
    stage.fingers=rig.fingers;
    for(const id of [13,16]){
      const {x,y}=stage.project(stage.fingers[id]);
      pick(id,x,y);
    }
  }
  // Rasterisation réelle sur un tampon RGBA en mémoire, sans navigateur.
  let pixels;
  const context={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
    putImageData:image=>pixels=image.data
  };
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>context})};
    canvasHuman()(stage,frame,{});
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
  assert.deepEqual(stage.fingers,rig.fingers);
  for(const id of [13,16]){
    const {x,y}=stage.project(stage.fingers[id]);
    assert.equal(pixels[4*(Math.round(x)+stage.w*Math.round(y))+3],255);
    pick(id,x,y);
  }
});

test('Les 41 fiches illustrent aussi une pose fixe en mouvement réduit',()=>{
  assert.equal(catalogue.size,41);
  for(const item of catalogue.values()){
    const still=demonstration(item,true),motion=demonstration(item,false);
    assert(!/NaN|undefined|<animate/.test(still),item.id);
    assert(!/NaN|undefined/.test(motion),item.id);
    assert.match(motion,/<animate/);
  }
});
