import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Balance} from '../web/dist/balance.js';
import {Recorder} from '../web/dist/recorder.js';
import {orientStart} from '../web/dist/walk-trial.js';
import {MovementObserver} from '../web/dist/movement-observer.js';
import {makeTerrain,flat,heightAt,terrainXML,terrainClearance,observeTerrain} from '../web/dist/terrain.js';

const mj=await load(),xml=readFileSync('web/dist/humanoid.xml','utf8');
const near=(a,b,tol=1e-9)=>assert(Math.abs(a-b)<tol,a+' ≠ '+b);

test('Le sol normal conserve le modèle de référence et les réglages sont bornés',()=>{
  assert.equal(terrainXML(xml,flat),xml);
  assert.throws(()=>makeTerrain('slope',13));
  assert.throws(()=>makeTerrain('stairs',.5));
  assert.throws(()=>makeTerrain('flat',0,'inconnu'));
  assert.throws(()=>terrainXML('<mujoco/>',makeTerrain('beam')));
});

test('Le frottement change au contact réel sans modifier la compliance',()=>{
  let reference;
  for(const [surface,mu] of [['normal',1],['slick',.25],['ice',.05]]){
    const p=new Physics(mj,terrainXML(xml,makeTerrain('flat',0,surface)));
    try{
      p.data.qpos[2]-=terrainClearance(p,7)+.001;
      p.forward();
      const contacts=p.data.contact,c=contacts.get(0);
      try{
        assert.deepEqual([...c.friction],[mu,mu,.005,.0001,.0001]);
        const solver=[...c.solref,...c.solimp];
        reference??=solver;
        assert.deepEqual(solver,reference);
      }finally{c.delete();contacts.delete()}
    }finally{p.dispose()}
  }
});

test('Les marches, la poutre, les dalles et les haies portent le pied aux hauteurs annoncées',()=>{
  for(const [id,value,x,y,z] of [
    ['stairs',8,.38,0,.08],['stairs',8,1.67,0,.40],
    ['beam',32,0,0,0],['beam',32,0,-.4,-.16],
    ['stones',10,.54,0,0],['stones',25,.32,0,-.12],
    ['hurdles',18,.45,0,.18],['hurdles',18,.8,0,0]
  ]){
    const terrain=makeTerrain(id,value);
    near(heightAt(terrain,x,y),z);
    const p=new Physics(mj,terrainXML(xml,terrain));
    try{
      assert.equal(p.model.body_geomnum[0],terrain.blocks.length+1);
      assert.equal(p.geometries().length,19);
      if(id==='stones')orientStart(p,90);
      // Placer le talon droit 1 mm dans le support ou au fond du creux.
      const {b:heel,radius}=p.geometries().find(g=>g.body===7);
      p.data.qpos[0]+=x-heel[0];
      p.data.qpos[1]+=y-heel[1];
      p.data.qpos[2]+=z+radius-heel[2]-.001;
      p.forward();
      near(terrainClearance(p,7),-.001);
    }finally{p.dispose()}
  }
});

test('Un pied qui effleure une marche à la consigne de virage reste au sol',()=>{
  const terrain=makeTerrain('stairs',8);
  const p=new Physics(mj,terrainXML(xml,terrain));
  p.terrain=terrain;
  try{
    p.data.qpos[0]=.45;
    p.data.qpos[2]-=p.footClearance(7)-.079;
    p.forward();
    assert(p.footClearance(7)>0&&terrainClearance(p,7)<0);
    const observer=observeTerrain(p,new MovementObserver(p));
    observer.before(p,null,[35,0,0]);
    observer.before(p,null,[0,35,0]);
    assert.deepEqual(observer.change.inFlight,[]);
  }finally{p.dispose()}
});

for(const angle of [4,-4])test('Appuis, garde et relecture sur une pente de '+angle+'°',()=>{
  const terrain=makeTerrain('slope',angle),radians=angle*Math.PI/180;
  const p=new Physics(mj,terrainXML(xml,terrain)),rec=new Recorder();
  p.terrain=terrain;
  p.setMode('balance');
  const controller=new Balance(p);
  try{
    const start=rec.capture(p,'omni',controller);
    near(heightAt(terrain,1,0),Math.tan(radians));
    near(heightAt(terrain,0,1),terrain.base);
    const gaps=start.geometries.filter(g=>g.body===7).flatMap(g=>[g.a,g.b].map(
      ([x,,z])=>z*Math.cos(radians)-x*Math.sin(radians)-g.radius));
    near(start.rightClear,Math.min(...gaps));
    for(let i=0;i<1599;i++)controller.step();
    controller.step(()=>rec.inspect(p));
    const frame=rec.capture(p,'omni',controller);
    assert(!frame.fallen&&frame.left>100&&frame.right>100);
    assert(frame.points.length>=2);
    for(const [x,,z] of [...frame.points,frame.cop])near(z,x*Math.tan(radians),.002);
    for(const gap of [frame.leftClear,frame.rightClear])near(gap,0,.004);
    assert.equal(rec.at(0).terrain,terrain);
    assert.equal(rec.at(2).terrain,terrain);
    assert(rec.csv().includes(';"slope";"'+terrain.setting+'";"normal"'));
  }finally{controller.dispose();p.dispose()}
});
