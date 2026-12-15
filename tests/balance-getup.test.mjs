// Essais du relevage seul. Le départ est obtenu par une chute passive,
// sans lecture d'un état enregistré ni passage au scénario de démonstration.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {BalanceGetUp,loadLiveAssets} from '../web/mujoco/balance-getup.js';

const {mj,xml,assets}=await balanceLab();
const assetBase=new URL('../web/dist/getup-assets/',import.meta.url);
const files=['getup-v1.json','reference.json','student.bin'];

test('Le relevage en direct charge uniquement sa politique, sa référence et sa pose finale',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url.href);
    return new Response(await readFile(url));
  });
  const live=await loadLiveAssets({assetBase});
  assert.deepEqual(calls.sort(),files.map(file=>new URL(file,assetBase).href));
  assert.deepEqual(live.actor.dims,assets.actor.dims);
  assert.equal(live.reference.data.qpos.length,340);
  assert.deepEqual(live.terminal,assets.terminal);
});

for(const file of files){
  test('Le relevage refuse un fichier modifié, '+file,async t=>{
    t.mock.method(globalThis,'fetch',async url=>{
      const bytes=await readFile(url);
      if(url.href===new URL(file,assetBase).href)bytes[bytes.length-1]^=1;
      return new Response(bytes);
    });
    await assert.rejects(loadLiveAssets({assetBase}),{message:'Identité GetUp incorrecte : '+file});
  });
}

test('Le relevage signale la ressource absente',async t=>{
  t.mock.method(globalThis,'fetch',async url=>url.href===new URL('student.bin',assetBase).href
    ? new Response(null,{status:404}) : new Response(await readFile(url)));
  await assert.rejects(loadLiveAssets({assetBase}),{message:'Ressource GetUp indisponible : student.bin'});
});

test('Sans Web Crypto, le relevage signale le besoin de HTTPS avant tout téléchargement',async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  t.after(()=>Object.defineProperty(globalThis,'crypto',previous));
  Object.defineProperty(globalThis,'crypto',{value:{},configurable:true});
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail());
  await assert.rejects(loadLiveAssets({assetBase}),/HTTPS/);
  assert.equal(fetch.mock.callCount(),0);
});

for(const [name,force] of [
  ['vers l’avant',[350,0,0]], ['vers l’arrière',[-350,0,0]], ['sur le côté',[0,350,0]],
]){
  test('GetUp après une chute '+name,t=>{
    const p=new Physics(mj,xml),d=p.data;
    t.after(()=>p.dispose());
    p.push={body:1,remaining:.2,force};
    while(d.time<.55)p.step();
    const recovery=new BalanceGetUp(p,assets);
    let impact=false,active=0,standing=0;
    p.control=()=>{
      const q=d.qpos.slice(),v=d.qvel.slice();
      p.balance={saturated:[]};
      recovery.control();
      assert(q.every((x,i)=>x===d.qpos[i])&&v.every((x,i)=>x===d.qvel[i]));
      if(p.command.length){
        assert(impact);
        assert.equal(p.command.length,21);
        active++;
      }
    };
    for(let i=0;i<12/p.dt&&!recovery.done;i++){
      const loaded=p.reactions.supportedBodies.some(b=>b!==7&&b!==10);
      impact||=d.xpos[8]<.9&&loaded;
      const loads=p.reactions.normalLoads;
      standing=!loaded&&loads[7]>40&&loads[10]>40&&d.xpos[8]>1.4&&d.xmat[17]>.98?standing+1:0;
      p.step();
      assert(d.ctrl.every(x=>Math.abs(x)<=1));
      assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
      assert(d.qfrc_applied.every(x=>x===0)&&d.xfrc_applied.every(x=>x===0));
    }
    assert.equal(p.resets,1);
    assert(active>0&&recovery.done);
    assert(standing*p.dt>=.25);
  });
}

test('Une prise suspend le départ, puis une interruption permet un nouveau relevage',t=>{
  const p=new Physics(mj,xml),d=p.data;
  t.after(()=>p.dispose());
  p.push={body:1,remaining:.2,force:[350,0,0]};
  while(d.time<1.4)p.step();
  const recovery=new BalanceGetUp(p,assets);
  const grab=()=>p.beginGrab(1,p.worldPoint(1,[0,0,0]));
  p.control=()=>{
    p.balance={saturated:[]};
    recovery.control();
  };
  grab();
  for(let i=0;i<.4/p.dt;i++)p.step();
  assert.equal(recovery.attempts,0);
  p.release();
  while(!recovery.attempts&&d.time<4)p.step();
  assert.equal(recovery.attempts,1);
  for(let i=0;i<.5/p.dt;i++)p.step();
  grab();
  p.moveGrab([d.xpos[3],d.xpos[4],d.xpos[5]-1.5]);
  for(let i=0;i<2.5/p.dt;i++)p.step();
  assert(!recovery.done);
  p.release();
  for(let i=0;i<12/p.dt&&!recovery.done;i++)p.step();
  assert(recovery.attempts>=2&&recovery.done);
  assert.equal(p.resets,1);
});

test('Une poussée maintenue retarde le relevage et la reprise de l’équilibre',t=>{
  const p=new Physics(mj,xml),d=p.data;
  t.after(()=>p.dispose());
  p.push={body:1,remaining:.2,force:[350,0,0]};
  while(d.time<1.4)p.step();
  const recovery=new BalanceGetUp(p,assets);
  p.control=()=>{
    p.balance={saturated:[]};
    recovery.control();
  };
  const press=()=>{p.push={body:1,held:true,remaining:Infinity,force:[0,0,5]};};
  press();
  for(let i=0;i<.4/p.dt;i++)p.step();
  assert.equal(recovery.attempts,0);
  assert.match(recovery.phase,/poussée/);
  p.push=null;
  for(let i=0;i<12/p.dt&&recovery.stable*p.dt<.1;i++)p.step();
  assert(recovery.stable*p.dt>=.1&&!recovery.done);
  press();
  for(let i=0;i<.4/p.dt;i++)p.step();
  assert(!recovery.done);
  assert.equal(recovery.stable,0);
  assert.match(recovery.phase,/poussée/);
  p.push=null;
  for(let i=0;i<.25/p.dt;i++)p.step();
  assert(!recovery.done);
  for(let i=0;i<12/p.dt&&!recovery.done;i++)p.step();
  assert(recovery.done);
  assert.equal(p.resets,1);
});
