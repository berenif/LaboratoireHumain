import assert from 'node:assert/strict';
import test,{before} from 'node:test';
import {readFileSync} from 'node:fs';
import {balanceLab} from '../scripts/check-balance.mjs';
import {checkMobile,checkPairs} from '../scripts/p2/check-mobile.mjs';
import {simulateTrial,directory} from '../scripts/p2/trial.mjs';
import {Physics} from '../web/dist/engine.js';
import {Balance} from '../web/dist/balance.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {GaitObserver} from '../web/dist/gait-analysis.js';
import {reuseViews,inspectContacts} from '../web/dist/wasm-views.js';
import {distribution,FrameBudget,PerformanceLog} from '../web/dist/mobile-performance.js';

const archive=name=>JSON.parse(readFileSync(directory+'/mobile/'+name+'.json'));

test('Les relevés rejettent la perte de temps de simulation ou la disparition d’une entrée',()=>{
  const r=archive('chromium-walk');
  checkMobile(r,'walk',3,true);
  r.frames[0].simS+=.00125;
  assert.throws(()=>checkMobile(r,'walk',3,true));
  const other=archive('webkit-rise');
  other.inputs.pop();
  assert.throws(()=>checkMobile(other,'rise',3,true));
  const held=archive('webkit-walk');
  held.inputs[1].type='pointermove';
  assert.throws(()=>checkMobile(held,'walk',3,true));
});

test('Le contrôle des paires refuse un changement du verdict physique ou du coût',()=>{
  const runs=archive('comparaison');
  checkPairs(runs);
  runs[3].summary.peakMM+=.01;
  assert.throws(()=>checkPairs(runs));
  const other=archive('comparaison');
  other[4].summary.loop.p95=0;
  assert.throws(()=>checkPairs(other));
});

test('La réduction de résolution est réversible et le travail entre images est borné',()=>{
  const budget=new FrameBudget();
  for(let i=0;i<5;i++)budget.sample(50,30);
  assert.equal(budget.tier,2);
  assert(budget.lastStep(48,22));
  assert(!budget.lastStep(24,22));
  assert(budget.lastStep(16,3,true));
  assert(budget.lastStep(8,12,true));
  for(let i=0;i<89;i++)budget.sample(16,6);
  assert.equal(budget.tier,2);
  for(let i=0;i<91;i++)budget.sample(16,6);
  assert.equal(budget.tier,0);
  assert(!budget.lastStep(2,1));
  assert(budget.lastStep(32,2));
  assert(budget.lastStep(12,21));
});

test('Les percentiles prennent le rang supérieur et les pauses sont exclues',()=>{
  assert.deepEqual(distribution([]),{n:0,p50:null,p95:null,p99:null,max:null});
  const data=Array.from({length:100},(_,i)=>100-i);
  assert.deepEqual(distribution(data),{n:100,p50:50,p95:95,p99:99,max:100});
  assert.equal(data[0],100);
  const log=new PerformanceLog(0);
  const touch={type:'pointerdown',pointerType:'touch',isTrusted:true,timeStamp:2};
  log.input(touch,5,0);
  log.input({...touch,type:'pointermove'},6,0);
  log.input({...touch,isTrusted:false},5,0);
  log.input({...touch,timeStamp:1.6e12+4},5,1.6e12);
  log.record(5,14,20,16,.02,1,1);
  log.input(touch,21,0);
  log.resume(1000);
  log.record(1004,1013,1020,16,.02,1,1);
  const r=log.report();
  assert.equal(r.wallS,.04);
  assert.equal(r.fps,50);
  assert.equal(r.hz,800);
  assert.equal(r.realTime,1);
  assert.equal(r.inputSubmissionMS.n,2);
  assert.equal(r.omittedInputs,1);
  assert.equal(r.inputSubmissionMS.p95,18);
  assert.equal(r.inputDispatchMS.p95,3);
  assert.equal(r.physicsMS.p99,9);
  assert.equal(r.renderMS.p99,7);
  assert.equal(r.loopMS.p99,16);
  assert(!JSON.stringify(r).includes('timeStamp'));
  for(let i=0;i<4100;i++)log.record(1021+i,1021+i,1021+i,1,1/800,0,1);
  const tail=log.report();
  assert.equal(tail.frames.length,4096);
  assert.equal(tail.omittedFrames,6);
  assert.equal(tail.omittedInputs,3);
  assert.equal(tail.inputSubmissionMS.n,0);
});

test('Les entrées hors horloge ou en surnombre restent comptées dans les omissions',()=>{
  const log=new PerformanceLog(0);
  const event={type:'pointerdown',isTrusted:true,timeStamp:1,pointerType:'touch'};
  for(let i=0;i<257;i++)log.input(event,2,0);
  log.input({...event,timeStamp:20},2,0);
  log.record(3,5,8,2,.0025,1,1);
  const r=log.report();
  assert.equal(r.omittedInputs,2);
  assert.equal(r.inputSubmissionMS.n,256);
  assert.equal(r.inputSubmissionMS.max,7);
});

test('Le temps de travail entre images entre une seule fois dans la boucle',()=>{
  const log=new PerformanceLog(0);
  log.record(20,25,30,16,.02,2,1,7);
  log.record(40,45,50,12,.015,2,1);
  const r=log.report();
  assert.equal(r.loopMS.max,17);
  assert.equal(r.physicsMS.max,12);
  assert.equal(r.renderMS.max,5);
  assert.equal(r.wallS,.05);
  assert.equal(r.hz,560);
});

test('Les vues suivent une extension de mémoire et une affectation Embind',()=>{
  const memory=new WebAssembly.Memory({initial:1});
  class Data {
    get qpos(){return new Float64Array(memory.buffer,8,2)}
    set qpos(values){this.qpos.set(values)}
  }
  const {data}=reuseViews({model:{},data:new Data()});
  data.qpos=[3,4];
  const old=data.qpos;
  assert.equal(data.qpos,old);
  memory.grow(1);
  assert.equal(old.byteLength,0);
  assert.deepEqual([...data.qpos],[3,4]);
  assert.notEqual(data.qpos,old);
  data.qpos=[5,6];
  assert.deepEqual([...data.qpos],[5,6]);
});

let lab;
before(async()=>{lab=await balanceLab()});
test('Les vues fixes redonnent les commandes, les poses, les vitesses et le bilan signés',()=>{
  const [{settings,...expected}]=JSON.parse(readFileSync(directory+'/reference.json'));
  class Fast extends Balance {
    constructor(p,o){super(reuseViews(p),o)}
  }
  assert.deepEqual(simulateTrial({...lab,Controller:Fast},settings),expected);
});

test('Réinitialisation, pas variable et partage des contacts sans partage du bilan',()=>{
  const p=reuseViews(new Physics(lab.mj,lab.xml));
  const q=p.data.qpos,init=q.slice();
  assert.equal(p.data.qpos,q);
  p.model.opt.timestep=.002;
  assert.equal(p.dt,.002);
  p.model.opt.timestep=.00125;
  p.setMode('balance');
  const controller=new Balance(p,{adaptiveRecovery:true});
  try{
    for(let i=0;i<880;i++)controller.step();
    p.push={body:1,held:true,remaining:Infinity,force:[45,0,0]};
    const a=new BalanceMeter(p),b=new BalanceMeter(p);
    const movement=new GaitObserver(p,{controller});
    for(let i=0;i<800;i++){
      a.before(p);
      b.before(p);
      movement.before(p,controller,p.push.force);
      controller.step(()=>{
        a.inspect(p);
        inspectContacts(p,movement,b);
        for(let j=0;j<2;j++){
          assert.deepEqual(a.feet[j].contacts,b.feet[j].contacts);
          assert.notEqual(b.feet[j].contacts,movement.feet[j].contacts);
        }
      });
      a.after(p,controller);
      b.after(p,controller);
      movement.after(p,controller);
    }
    assert.deepEqual(a.snapshot(),b.snapshot());
    assert.notDeepEqual(q,init);
    p.reset();
    assert.deepEqual(p.data.qpos,init);
    assert.deepEqual(q,init);
  }finally{controller.dispose();p.dispose()}
});
