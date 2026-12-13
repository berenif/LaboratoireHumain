import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Challenge,PREPARE,LIMIT,HZ,OBSERVE,gameCue} from '../web/dist/challenge.js';
import {Physics,add,mul} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import load from '../web/dist/vendor/mujoco.js';

const mj=await load();
const xml=readFileSync('web/dist/humanoid.xml','utf8');

test('ni un contact bref ni un pied simplement déchargé ne suffisent',()=>{
 const g=new Challenge('right',0);
 const v=Array(6).fill(0);
 const frame=(load,z)=>g.advance(350,load,0,z,false,v,0);
 assert.equal(g.drop(),false);
 for(let n=0;n<PREPARE;++n)frame(30,0);
 for(let n=0;n<160;++n)frame(0,-.001);
 assert.equal(g.lift,null);
 for(let n=0;n<39;++n)frame(0,.01);
 assert.equal(g.lift,null);frame(0,.01);
 assert.equal(g.foot,7);assert.equal(g.lift,2.25);
 g.delta=.034;
 for(let n=0;n<39;++n)frame(40,0);
 assert.equal(g.land,null);frame(40,0);
 assert.equal(g.land,2.3);assert.equal(g.distributed,null);
 for(let n=0;n<40;++n)frame(150,0);
 assert.equal(g.distributed,2.35);
 assert.equal(g.drop(),true);assert.equal(g.drop(),false);
 assert.equal(gameCue(g,g.release)[0],'Lâcher');
 assert.equal(gameCue(g,g.release+.02)[0],'Main lâchée');
 for(let n=0;n<OBSERVE-1;++n)frame(150,0);
 assert(!g.done);frame(20,0);
 assert.equal(g.outcome,'unsteady');
});

function simulate(side,reach,hold){
 const p=new Physics(mj,xml);
 p.setMode('balance');
 const c=new Decision(p,{action:'step'}),g=new Challenge(side,p.steps,false,reach);
 const s=g.spring;
 try{
  for(let n=0;n<PREPARE+LIMIT+OBSERVE&&!g.done;n++){
   const k=n-PREPARE;
   if(k===Math.round(hold*HZ))assert(g.drop());
   g.prepare(p);
   if(k===0){s.point=p.worldPoint(s.body,[0,0,0]);p.beginGrab(s.body,s.point)}
   if(k>=0&&k<s.release){
    const u=Math.min(1,k/s.ramp);
    p.moveGrab(add(s.point,mul(s.axis,s.distance*(u*u*u*(10+u*(6*u-15))))));
   }
   if(k===s.release)p.release();
   c.step();g.observe(p);
  }
  assert(g.done&&!p.grab);
  assert.equal(p.steps,PREPARE+s.release+OBSERVE);
  return g.snapshot();
 }finally{c.dispose();p.dispose()}
}

for(const [reach,land] of [[15,5.24125],[27,4.87125],[33,4.66125]])for(const side of ['left','right']){
 test('Retour sur deux pieds · '+side+' · '+reach+' cm',()=>{
  const r=simulate(side,reach,3.8);
  console.log(JSON.stringify(r));
  assert.equal(r.outcome,'win');
  assert.equal(r.foot,side==='left'?10:7);
  assert(r.travel>=.03&&r.touch>r.lift&&r.land>r.touch);
  assert(Math.abs(r.land-land)<.005);
  assert(r.distributed>r.land&&r.settled&&!r.assisted&&!r.auto);
 });
}
for(const [hold,outcome] of [[1,'early'],[2.2,'fall'],[3,'fall'],[Infinity,'timeout']]){
 test('Lâcher à '+hold+' s · '+outcome,()=>{
  const r=simulate('left',33,hold);
  console.log(JSON.stringify(r));
  assert.equal(r.outcome,outcome);
  if(hold===3)assert(r.land<r.release&&r.fell);
  if(hold===Infinity)assert(r.auto);
 });
}
