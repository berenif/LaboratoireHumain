import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {projectQP,solveInverse} from '../web/mujoco/r28-inverse.js';

const row=(u,v,b)=>({row:Float64Array.of(u,v),limit:b});
const eye=()=>Float64Array.of(1,0,0,1);
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,`${x} ≠ ${y}`);

test('projection sur un bord puis retrait de la première borne active',()=>{
  // La première ligne a le plus grand écart brut mais ne lie pas la solution.
  const q=projectQP(eye(),Float64Array.of(3,3),[row(20,0,40),row(1,1,1)],0);
  assert(q.ok);
  near(q.x[0],.5);near(q.x[1],.5);
  assert.equal(q.active.length,1);
});

test('égalité de base, tâche pondérée, saturation et contraintes incompatibles',()=>{
  const q=projectQP(Float64Array.of(2,0,1,3),Float64Array.of(5,1),[row(1,1,2),row(1,0,1.5)],1);
  assert(q.ok);
  near(q.x[0],1.5);near(q.x[1],.5);
  const bad=projectQP(eye(),Float64Array.of(0,0),[row(1,0,1),row(1,0,0)],1);
  assert.equal(bad.ok,false);
});

test('MuJoCo, pose statique R26, efforts de main virtuels, zéro intégration',async()=>{
  const mj=await load();
  const p=new Physics(mj,readFileSync(new URL('../web/dist/humanoid.xml',import.meta.url),'utf8'));
  const {model:m,data:d}=p;
  const B=new mj.DoubleBuffer(27);
  try{
    // Positions du checkpoint F04 à 10 s dans une instance isolée et immobile.
    // Elles ne servent jamais d'initialisation aux campagnes physiques.
    const pose=[
      -.06901901793791017,1.1029822945226131e-16,1.2651398875324376,
      .9988696354952624,-8.722262450393894e-18,.047533685798214244,-7.650865247476535e-19,
      -8.367848087282592e-16,-.08669390055658159,-3.029046038508291e-16,
      -.00003558163153490437,-.000037408495888953935,-.2919570982188223,-.3780420794615267,
      -.08860783738079446,.00004025730617165964,-.00003558163153581177,-.000037408495890768876,
      -.2919570982188231,-.37804207946152457,-.08860783738079159,-.00004025730617183258,
      9.717772254560781e-7,-.000008835826919172713,-.21999665148513667,
      -9.71777225460502e-7,.000008835826919174347,-.2199966514851367
    ];
    mj.mj_setState(m,d,pose,mj.mjtState.mjSTATE_QPOS.value);
    p.forward();
    assert.equal(d.ncon,8);
    const H=new Float64Array(729),rhs=new Float64Array(27);
    for(let i=0;i<27;i++)H[28*i]=1;
    p.beginGrab(16,p.worldPoint(16,[0,0,0]));
    for(const force of [[0,0,0],[75,0,0]]){
      const q=solveInverse(p,{H,rhs},force,{phase:'Station',support:null},{full:0});
      assert(q.ok&&q.residual<1e-8);
      assert.equal(p.command.length,21);
      for(const j of p.joints){
        const command=p.command[j.a];
        assert(Math.abs(d.ctrl[j.a])<=1);
        near(command.requested,command.applied);
        near(command.applied,j.gear*d.ctrl[j.a]);
        assert.equal(q.active.includes(j.name),Math.abs(d.ctrl[j.a])===1);
      }
      if(force[0])assert.deepEqual(q.active,['right_ankle_y','left_ankle_y']);
      else near(q.normalLoads[7],q.normalLoads[10]);
      for(const body of [7,10]){
        const [fx,fy,fz]=q.forces[body];
        assert(Math.hypot(fx,fy)<=fz);
        near(fz,q.normalLoads[body]);
      }
      // Relecture indépendante du bilan de translation par mj_mulM.
      mj.mj_mulM(m,d,B,q.acc);
      for(let k=0;k<3;k++){
        near(B.GetView()[k]+d.qfrc_bias[k]-d.qfrc_passive[k],
          q.forces[7][k]+q.forces[10][k]+force[k]);
      }
      assert.deepEqual([...d.qpos],pose);
      assert(d.qvel.every(v=>v===0)&&d.qfrc_applied.every(v=>v===0)&&d.xfrc_applied.every(v=>v===0));
      assert.equal(p.steps,0);
    }
  }finally{B.delete();p.dispose();}
});
