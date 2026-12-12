import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import {readGroundReactions} from '../scripts/pull-native-horizon.mjs';
import {nonplantarMargin} from '../scripts/pull-horizon-contract.mjs';
import {nativeState} from '../scripts/pull-step-restoration.mjs';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';

test('individual loads, world signs, self-contact and handle cleanup',()=>{
 const rows=[[0,1,50],[1,0,20],[0,2,.08],[0,2,.08],[1,2,70],[0,3,0]];
 let deleted=0,freed=false;
 const buffer=new Float64Array(6);
 const p={
  model:{geom_bodyid:[0,7,1,10]},
  data:{ncon:rows.length,contact:{get(i){
   return {geom1:rows[i][0],geom2:rows[i][1],pos:[0,0,0],dim:3,
    frame:[0,0,1,1,0,0,0,1,0],friction:[1,1,0,0,0],delete(){deleted++;}};
  },delete(){freed=true;}}},
  mj:{mj_contactForce(m,d,i){assert.notEqual(i,4);buffer.set([rows[i][2],2,-3]);}},
  contactBuffer:{GetView:()=>buffer}
 };
 const r=readGroundReactions(p,8.5);
 assert.equal(r.atTime,8.5);
 assert.deepEqual(r.normalLoads,{7:70,1:.16,10:0});
 assert.deepEqual(r.supportedBodies,[7]);
 assert.equal(r.points.length,4);
 assert.deepEqual(r.points[0].forceWorld,[2,-3,50]);
 assert.deepEqual(r.points[1].forceWorld,[-2,3,-20]);
 assert.equal(nonplantarMargin(r.points).violated,false);
 assert.equal(deleted,rows.length);
 assert(freed);
 freed=false;
 p.mj.mj_contactForce=()=>{throw Error('test failure');};
 assert.throws(()=>readGroundReactions(p,9),/test failure/);
 assert.equal(deleted,rows.length+1);
 assert(freed);
});

test('static MuJoCo contacts agree with the release reader, zero steps',async()=>{
 // Isolated fixture, unrelated to any archived trajectory. Lower the model
 // slightly to create foot contacts, then solve at this pose without stepping.
 assert(!existsSync(new URL('../web/dist/pull-step.js',import.meta.url)));
 const mj=await load();
 const xml=readFileSync(new URL('../web/dist/humanoid.xml',import.meta.url),'utf8');
 const p=new Physics(mj,xml);
 try{
  p.data.qpos[2]-=Math.max(p.footClearance(7),p.footClearance(10))+.001;
  p.forward();
  const before=nativeState(p,16383);
  p.readReactions();
  const {points,...totals}=readGroundReactions(p,p.data.time);
  assert.deepEqual(totals,p.reactions);
  assert(points.length>=2);
  assert(points.every(pt=>[7,10].includes(pt.body)&&pt.load>0&&pt.forceWorld.every(Number.isFinite)));
  for(const id of [7,10]){
   const foot=points.filter(pt=>pt.body===id);
   assert(foot.length);
   assert.equal(foot.reduce((a,pt)=>a+pt.forceWorld[2],0),totals.normalLoads[id]);
  }
  assert.deepEqual(nativeState(p,16383),before);
  assert.equal(p.steps,0);
 }finally{p.dispose();}
});
