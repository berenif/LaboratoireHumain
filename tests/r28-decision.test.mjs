import test from 'node:test';
import assert from 'node:assert/strict';
import {assess} from '../web/mujoco/r28.js';

const sample={c:[-.03,0,.84],v:[.02,0,0],feet:[[0,-.09,0],[0,.09,0]],forward:[1,0],
 loads:{7:200,10:200},f:[30,0,0],point:[.35,.2,1.25],weight:400,limit:20,
 contacts:[[-.07,-.09],[.14,-.09],[-.07,.09],[.14,.09]]};
const near=(x,y)=>assert(Math.abs(x-y)<1e-12);

test('moment de traction, signe vertical et marge de couple',()=>{
 const d=assess(sample);
 near(d.beta[0],.09375);
 near(d.capture[0],-.03+.02*Math.sqrt(.84/9.81)+.09375);
 near(d.geometric,.14-d.x);
 assert(assess({...sample,f:[30,0,10]}).mx<d.mx);
 assert(assess({...sample,f:[15,0,0]}).reserve>d.reserve);
});
test('les deux porteurs sont évalués, sans utiliser le numéro du bras',()=>{
 const d=assess(sample);
 assert.equal(d.choices.length,2);
 assert.equal(d.best.b,7);
 assert.equal(assess({...sample,point:[.35,-.2,1.25]}).best.b,10);
 assert.equal(assess({...sample,f:[30,16,0]}).best.b,10);
});
test('le choix dans le plan est covariant sous un quart de tour et une translation',()=>{
 const rotate=([x,y,...rest])=>[-y,x,...rest];
 const point=([x,y,...rest])=>[.4-y,x-.7,...rest];
 const d=assess(sample),q=assess({...sample,point:point(sample.point),forward:rotate(sample.forward),
   f:rotate(sample.f),feet:sample.feet.map(point),contacts:sample.contacts.map(point),c:point(sample.c),v:rotate(sample.v)});
 for(const k of ['mx','my','x','y','yaw','geometric','reserve'])near(d[k],q[k]);
 assert.equal(d.best.b,q.best.b);
 near(d.best.travel,q.best.travel);
});
