import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPose} from '../web/dist/contact-feedback.js';
import {gloveFrame} from '../web/dist/glove.js';
import {PresenceContact} from '../web/dist/presence-interaction.js';

test('Gant · une tape reste distincte de la caresse et de la prise',()=>{
  assert.equal(contactPose({body:2},.14),'touch');
  assert.equal(contactPose({body:2},.2),'caress');
  assert.equal(contactPose({body:2,dx:.045},0),'caress');
  assert.equal(contactPose({body:2,pose:'caress'},.08),'caress');
  assert.equal(contactPose({body:1,dx:.24},.3),'touch');
  assert.equal(contactPose({body:11,kind:'shoulder'},.3),'touch');
  assert.equal(contactPose({body:16,guideFrom:[0,0],dz:.32},0),'grasp');
});

test('Gant · saisir, soulever et redescendre les douze segments des membres',()=>{
  for(let body=5;body<=16;body++){
    assert.equal(contactPose({body},.1),'touch');
    assert.equal(contactPose({body},.25),'grasp');
    assert.equal(contactPose({body,dx:-.1},0),'grasp');
    assert.equal(contactPose({body,dz:-.1},0),'grasp');
    let pose='grasp';
    const move=(dx,dz)=>pose=contactPose({body,dx,dz,pose},.4);
    assert.equal(move(0,.034),'grasp');
    assert.equal(move(0,.04),'lift');
    assert.equal(move(0,.034),'lift');
    assert.equal(move(.12,.11),'lift');
    assert.equal(move(.12,.04),'grasp');
    assert.equal(move(.12,.11),'grasp');
    assert.equal(move(.12,.16),'lift');
    assert.equal(move(0,0),'grasp');
  }
});

test('Présence · la pose cesse au lâcher même si le solveur termine la tape',()=>{
  const p={morphology:{id:'compact'},data:{time:0,xpos:new Float64Array(9),subtree_com:[]}};
  const ball={point:[1,0,1],target:[1,0,1],userForce:[1,0,0],hold(){}};
  const contact=new PresenceContact({p,ball});
  contact.begin('head',2,{});
  assert.equal(contact.feedback.pose,'touch');
  contact.move(.05,0);
  assert.equal(contact.feedback.pose,'caress');
  contact.end();
  assert(contact.current.ended);
  assert.equal(contact.feedback,null);
  contact.end(true);
  contact.begin('ball',0,{});
  assert.deepEqual(contact.feedback,{kind:'ball',body:0,load:ball.userForce});
});

test('Gant · cinq doigts et poignet, inversion en cours de mouvement et lâcher',()=>{
  const point={x:180,y:200};
  const view={canvas:{clientWidth:600,clientHeight:420},project:p=>p,
    pose:{coat:{center:{toArray:()=>({x:300})}},geometries:[{body:13,a:point,b:point,radius:.096}]}};
  const at=(pose,ms,x=180,scale=350)=>gloveFrame(view,{body:13,x,y:200,scale,pose},null,ms);
  const grasp=at('grasp',0);
  assert.equal(grasp.side,-1);
  assert.deepEqual(at('lift',20).shape,grasp.shape);
  const middle=at('lift',110);
  const lift=at('lift',200);
  assert(middle.angle>grasp.angle&&middle.angle<lift.angle);
  assert.equal(middle.shape.fingers.length,5);
  for(const [i,f] of middle.shape.fingers.entries()){
    assert.notDeepEqual(f,grasp.shape.fingers[i]);
    assert.notDeepEqual(f,lift.shape.fingers[i]);
  }
  at('grasp',210);
  const partial=at('grasp',270);
  assert.deepEqual(at('lift',270).shape,partial.shape);
  const moved=at('lift',450,220,420);
  assert.equal(moved.limb.x,220);
  assert.equal(moved.size,1.2*lift.size);
  assert.deepEqual(moved.shape,lift.shape);
  assert.equal(gloveFrame(view,null),null);
  const next=at('touch',451,420);
  assert(!next.limb&&next.side===1);
  assert.equal(at('touch',452,588).side,-1);
});

test('Gant · la caresse suit le front de profil et reste sur le pelage au zoom',()=>{
  const head={x:390,y:265},crown={x:368,y:175,scale:350};
  const view={canvas:{clientWidth:820,clientHeight:610},project:p=>p,
    pose:{coat:{center:{toArray:()=>({x:365})},crown},geometries:[{body:2,a:head}]}};
  const frame=(pose,ms)=>gloveFrame(view,{body:2,scale:crown.scale,pose,...head},head,ms);
  const tap=frame('touch',0);
  assert.equal(tap.x,head.x);
  assert.equal(tap.y,head.y);
  frame('caress',30);
  assert.equal(frame('caress',210).y,crown.y);
  Object.assign(head,{x:520,y:235});
  Object.assign(crown,{x:448,y:149,scale:440});
  const stroke=frame('caress',250);
  assert.equal(stroke.x,crown.x);
  assert.equal(stroke.y,crown.y);
});
