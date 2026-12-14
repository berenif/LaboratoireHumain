import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {Duel,Flight,grade,missions,HoldTest,readReplay,replayHash} from '../web/dist/duel.js';
import {PREPARE,LIMIT,OBSERVE} from '../web/dist/challenge.js';
import load from '../web/dist/vendor/mujoco.js';

const mj=await load(),xml=read('web/dist/humanoid.xml','utf8');
const hash=b=>createHash('sha256').update(b).digest('hex');
const evidence=s=>JSON.parse(read('docs/evidence/r30-'+s+'.json'));

test('liens de relecture bornés à une manche, sans état ni score importés',()=>{
 for(const side of ['left','right'])for(const cm of [15,27,33]){
  for(const tick of [PREPARE+1,3337,3360,PREPARE+LIMIT]){
   const hash=replayHash({done:true,side,cm,release:{tick},points:100});
   assert.deepEqual(readReplay(hash),{side,cm,tick});
  }
 }
 assert.throws(()=>replayHash({done:false}));
 for(const value of ['#duel','#duel/r30/G/30/3360','#duel/r30/X/15/1601','#duel/R31/D/33/3360',
   ...['0','1600','5201','9999','1e03','01601','NaN','-3000','3360/100','3360?record=1'].map(x=>'#duel/r30/G/33/'+x)])
  assert.equal(readReplay(value),null);
});

test('moteur et commandes gelés, bilans et témoins traçables',()=>{
 assert.equal(mj.mj_versionString(),'3.17.0');
 for(const [file,digest] of Object.entries(evidence('sources').source)){
  if(file.startsWith('web/dist/'))assert.equal(hash(read(file)),digest,file);
 }
 for(const [name,sha] of Object.entries({
  engine:'8e6f0383161a0506f510b236b1d1e262be8efef327710d3d6ea441aea02d7d40',
  recovery:'a5d5b9f55d69f01203b27206558343baee51536825afac9c8ad7d8477865ada2',
  r29:'d4a22584eedf4ce57823b86e328542e40a2cf24f8601451dbcb374b9217d3f77',
  r30:'840ab88e83c0e5c3911cdba28b1d374b8646a7e87e5facf615bf6439f625ffe7'
 }))for(const dir of ['mujoco','dist'])assert.equal(hash(read('web/'+dir+'/'+name+'.js')),sha);
 for(const set of ['A','B','C'])assert.equal(evidence(set).summary,hash(read('docs/experiments/r30-'+set+'.csv')));
 const b=evidence('B').totals,c=evidence('C');
 assert.deepEqual([b.R29,b.R30,b.gains.length,b.losses.length,b.inconclusive],[12,32,19,0,['B17']]);
 assert.equal(c.integrations,873600);
 assert.deepEqual(c.stats.hold,{recovered:20,falls:0,separated:0,inconclusive:0});
 assert.deepEqual(c.stats.auto,c.stats.hold);
 assert.equal(c.traces.length,20);
 for(const row of c.traces){
  const donor=row.results[row.id.endsWith('R29')?2:4];
  assert.equal(donor.trajectory,evidence('A').measures.find(r=>r.id===row.id).trajectory);
 }
});

test('la garde et la charge doivent coïncider pendant 40 intervalles',()=>{
 const g=new Flight();
 let i=PREPARE-50;
 const next=(z,load,other=300)=>g.observe(i,[{z,x:.001*i++},{z:-.001,x:0}],[load,other]);
 for(let k=0;k<50;k++)next(.01,0);
 assert.equal(g.lift,null);
 for(const [z,load,other] of [[0,0,350],[.01,1,350],[.01,0,29]]){
  for(let n=0;n<39;n++)next(.01,0);
  next(z,load,other);
  assert(!g.air);
 }
 const start=i;
 for(let n=0;n<40;n++)next(.001,0,30);
 assert(g.air);assert.equal(g.lift,start+40);assert.equal(g.foot,10);
 assert(Math.abs(g.advance-39)<1e-8);
 next(.0001,1);
 assert(!g.air);assert.equal(g.touch,start+40);
 for(let n=0;n<41;n++)next(.02,0);
 assert(!g.air);assert(Math.abs(g.advance-39)<1e-8);
 for(let n=0;n<39;n++)next(0,200);
 assert.equal(g.charge,null);next(0,200);assert.equal(g.charge,i);
});

test('tolérance inclusive, réception nécessaire et aucun point pour le seul échec de R29',()=>{
 const score=(n,flags={},ok=true)=>grade(missions[33],{mm:n,air:true,...flags},ok);
 assert.equal(score(30).points,100);
 for(const n of [26,34])assert.equal(score(n).points,50);
 assert.equal(score(34.0001).reason,'miss');
 assert.equal(score(null,{air:false}).reason,'early');
 assert.equal(score(30,{air:false,touched:true}).reason,'late');
 assert.equal(score(30,{},false).reason,'unstable');
 assert.equal(score(30,{auto:true}).points,0);
 assert.equal(score(NaN).points,0);
 assert.throws(()=>new Duel(mj,xml,'left',31));
 assert.throws(()=>new Duel(mj,xml,'invalid',33));
});

for(const [hand,id] of [['left','A31'],['right','A32']])test('mêmes poses et moteurs que '+id+' à chaque intervalle',()=>{
 const g=new Duel(mj,xml,hand,33),cut=3360;
 try{
  const sum=g.lanes.map(()=>createHash('sha256'));
  assert.equal(g.drop(),false);assert.throws(()=>g.series('traction_N'));
  assert.throws(()=>new HoldTest(mj,xml,g));
  assert.notEqual(g.lanes[0].p.data,g.lanes[1].p.data);
  while(!g.done){
   const n=g.tick;
   if(n===PREPARE)assert.equal(g.drop(),false);
   if(n===cut){
    assert.equal(g.rate,.25);assert(g.drop());assert(!g.drop());
    assert(g.release.air);assert.equal(g.release.tick,cut);
    assert(g.release.forces[0]>g.release.forces[1]+4);
    assert(g.lanes.every(l=>!l.p.grab));
   }
   g.step();
   for(const [k,lane] of g.lanes.entries()){
    const p=lane.p,d=p.data;
    assert.equal(p.steps,n+1);assert.equal(p.resets,1);
    assert(d.qfrc_applied.every(x=>x===0));
    assert(d.xfrc_applied.every((x,j)=>x===0||
     (n>=PREPARE&&n<cut&&Math.floor(j/6)===g.hand)));
    sum[k].update(d.qpos).update(d.qvel).update(d.ctrl);
   }
  }
  assert.equal(g.tick,cut+OBSERVE);
  assert.equal(g.result.reason,'hit');
  assert.deepEqual(g.result.recovered,[false,true]);
  const final=g.snapshot();
  for(let k=0;k<2;k++){
   const ref=evidence('A').measures.find(m=>m.id===id+'-R'+(29+k));
   assert.equal(sum[k].digest('hex'),ref.trajectory);
   assert.equal(hash(Float64Array.from(final.lanes[k].pose)),ref.final);
   const values=g.series('traction_N')[k];
   assert.equal(values[cut-PREPARE-1],g.release.forces[k]);
   assert(values.subarray(cut-PREPARE).every(v=>v===0));
   values.fill(1000);
  }
  assert(g.series('traction_N')[0][0]!==1000);
  assert.throws(()=>g.series('missing'));
  assert.equal(g.at(cut).tick,cut);
  assert.equal(g.at(cut).lanes[1].mm,g.release.mm);
  assert.equal(g.at(-1).tick,0);assert.equal(g.at(1e6).tick,g.tick);
  assert(g.frames.every((f,k,a)=>!k||f.tick>a[k-1].tick));
  g.step();assert(!g.drop());
  assert.deepEqual(g.snapshot(),final);
  const rows=g.csv().trimEnd().split('\r\n'),head=rows.shift().split(';');
  assert.equal(rows.length,g.tick);
  assert.equal(rows.filter(row=>row.split(';')[7]==='1').length,1);
  assert.equal(rows[cut-1].split(';')[7],'1');
  for(const name of ['R29_traction_N','R30_traction_N'])assert.equal(rows[cut].split(';')[head.indexOf(name)],'0');
  const control=new HoldTest(mj,xml,g);
  try{
   const paths=control.lanes.map(()=>createHash('sha256'));
   assert.throws(()=>control.results());
   while(!control.done){
    control.step();
    control.lanes.forEach(({p:{data:d}},k)=>paths[k].update(d.qpos).update(d.qvel).update(d.ctrl));
   }
   const trials=control.results();
   assert.deepEqual(trials.map(t=>[t.recovered,t.separated]),[[true,0],[true,0]]);
   for(let k=0;k<2;k++){
    const ref=evidence('C').traces.find(t=>t.id===id+'-R'+(29+k));
    assert.equal(paths[k].digest('hex'),ref.results[0].trajectory);
   }
   assert(g.csv(trials).includes('maintien_effort_R30_traction_x_N'));
   assert.deepEqual(g.snapshot(),final);
  }finally{control.dispose()}
 }finally{g.dispose()}
});

test('lâcher hors échantillon, relecture exacte et coupure automatique',()=>{
 for(const manual of [true,false]){
  const g=new Duel(mj,xml,'right',manual?27:15);
  try{
   const cut=PREPARE+(manual?1:LIMIT);
   while(g.tick<cut)g.step();
   if(manual)assert(g.drop());
   assert.equal(g.release.auto,!manual);
   assert.equal(g.at(cut).tick,cut);
   assert(g.at(cut).lanes.every(l=>l.target!==null));
   assert(g.lanes.every(l=>!l.p.grab));
   while(!g.done)g.step();
   assert.equal(g.tick,cut+OBSERVE);
   assert.equal(g.result.points,0);
   assert.equal(g.result.reason,manual?'early':'timeout');
   assert.deepEqual(readReplay(replayHash(g)),{side:'right',cm:manual?27:15,tick:cut});
   assert.equal(g.at(g.tick).tick,g.tick);
  }finally{g.dispose()}
 }
});
