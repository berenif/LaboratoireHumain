import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceBall} from '../web/dist/presence-ball.js';
import {sphereContacts} from '../web/dist/presence-collision.js';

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
