// npm run build && node --test tests/pull-gait.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {Balance} from '../web/dist/balance.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {PullDrive} from '../web/dist/pull-gait.js';
import {sole} from '../web/dist/recovery.js';

const {mj,xml}=await balanceLab();
const hz=800;

test('La prise libre distingue un petit geste, une traction verticale et une allure plafonnée',()=>{
  let point=[0,0,1];
  const p={dt:1/hz,grab:{},data:{time:2,subtree_com:[0,0,0,0,0,.8],subtree_linvel:new Float64Array(6)},
    worldPoint:()=>point,moveGrab(target){this.grab.target=target}};
  const drive=new PullDrive(p,point);
  function drag(x,y,z=0){
    drive.point=[x,y,1+z];
    drive.step(p);
    return p.grab.pace;
  }
  assert.equal(drag(.07,0),undefined);
  assert(p.grab.target[0]>0&&p.grab.target[0]<.07);
  assert.equal(drag(.1,0,.3),undefined);
  assert.equal(p.grab.target[2],1.3);
  const speeds=[.08,.12,.20,.30,.40,.50].map(x=>drag(x,0)[0]);
  assert(speeds[0]>0&&speeds.every((v,i)=>!i||v>speeds[i-1]));
  assert.equal(drag(2,0)[0],speeds.at(-1));
  assert.equal(drag(0,-.5)[1],-speeds.at(-1));
  point=[8,-3,1];
  assert.deepEqual(drag(0,0),[0,0]);
  assert.deepEqual(p.grab.target,point,'Le ressort ne ramène pas le corps au point de départ');
});

// La phase affichée et les consignes du contrôleur ne prouvent ni vitesse,
// ni alternance, ni vol. Mesurer séparément la progression et les contacts.
function trial(body,start,gestures){
  const p=new Physics(mj,xml);
  p.setMode('balance');
  const c=new Balance(p),resets=p.resets;
  try{
    for(let i=0;i<start*hz;i++)c.step();
    const point=p.worldPoint(body,[0,0,0]);
    p.beginGrab(body,point);
    const drive=new PullDrive(p,point),meter=new BalanceMeter(p);
    function tick(){
      if(p.grab)drive.step(p);
      meter.before(p);
      c.step(()=>meter.inspect(p));
      meter.after(p,c);
      assert(!p.fallen&&!p.push,'Perte d’équilibre à '+p.data.time+' s');
      assert(p.lastForce<=180+1e-8);
      assert(p.data.ctrl.every(u=>Math.abs(u)<=1));
      assert(p.data.qfrc_applied.every(x=>x===0));
      assert(p.data.xfrc_applied.every((x,i)=>x===0||p.grab&&Math.floor(i/6)===body));
    }
    const samples=[];
    for(const [distance,seconds,angle=0] of gestures){
      const x=Math.cos(angle),y=Math.sin(angle);
      drive.point=[point[0]+distance*x,point[1]+distance*y,point[2]];
      let from,steps,air=0,flights=0,lift=0,phase;
      const supports=[];
      const duration=Math.round(seconds*hz);
      for(let i=0;i<duration;i++){
        if(i===duration-2*hz){from=c.state.com;steps=meter.steps}
        tick();
        if(!from)continue;
        const loads=p.reactions.normalLoads;
        const r=sole(p,7),l=sole(p,10);
        lift=Math.max(lift,r,l);
        const clear=r>0&&l>0&&(loads[7]??0)<1&&(loads[10]??0)<1;
        air=clear?air+1:0;
        if(air===.02*hz)flights++;
        if(air>=.02*hz)phase=c.state.phase;
        for(const id of [7,10]){
          if(loads[id]>30&&!(loads[17-id]>1)&&supports.at(-1)!==id)supports.push(id);
        }
      }
      const [a,b]=c.state.com;
      samples.push({speed:((a-from[0])*x+(b-from[1])*y)/2,steps:meter.steps-steps,lift,flights,supports,phase});
    }
    p.release();
    for(let i=0;i<4*hz;i++)tick();
    const m=meter.snapshot();
    assert(m.complete&&m.pull&&!m.fall&&!m.other&&m.calm>=1,JSON.stringify(m));
    assert(m.pull.flights>=samples.reduce((sum,s)=>sum+s.flights,0));
    assert(m.pull.peakSpeed>=Math.max(...samples.map(s=>s.speed)));
    assert.equal(m.solver.unavailable,0);
    assert.equal(p.lastForce,0);
    assert.equal(p.resets,resets);
    assert(!c.memory.gait);
    return samples;
  }finally{c.dispose();p.dispose()}
}

function running(r){
  const detail=JSON.stringify(r);
  assert(r.speed>1.1&&r.steps>=5,detail);
  assert(r.flights>=4&&r.supports.length>=5,detail);
  assert.equal(r.phase,'Course');
}

test('Sans lâcher la main, accélérer de la marche à la course puis revenir au calme',()=>{
  const [slow,walk,run,ease,stop]=trial(16,2,[[.12,4],[.24,4],[.5,4],[.18,4],[0,4]]);
  assert(slow.speed>.1&&walk.speed>slow.speed+.2&&run.speed>walk.speed+.3);
  assert.equal(slow.flights+walk.flights,0);
  assert(run.lift>walk.lift+.02&&run.steps>slow.steps);
  running(run);
  assert(ease.speed<walk.speed&&ease.speed>slow.speed&&ease.flights===0);
  assert(Math.abs(stop.speed)<.03);
});

test('Depuis la pose initiale, tourner avec la main droite, courir et freiner au lâcher',()=>{
  const [run]=trial(13,0,[[.55,7,.94-Math.PI]]);
  running(run);
});

test('Un demi-tour à la prise fait freiner puis repartir en sens inverse',()=>{
  const [out,back]=trial(16,2,[[.5,3.6],[.5,6.5,Math.PI]]);
  running(out);
  running(back);
});

test('Un quart de tour en pleine course permet de rattraper la dérive latérale',()=>{
  const heading=.94-Math.PI;
  const [,turn]=trial(13,2,[[.5,4.14,heading],[.5,5,heading+Math.PI/2]]);
  running(turn);
});
