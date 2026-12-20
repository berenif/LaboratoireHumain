import assert from 'node:assert/strict';
import {fingerprint} from '../movement-report.mjs';
import {starts,extra} from './restart.mjs';
import {plan,directory,read,sha} from './plan.mjs';
import {versions,initial,command} from './history94.mjs';
import {force} from './world.mjs';
import {checkSteps} from './steps-report.mjs';
import {hashPattern,integer,groups,count,sum,distribution,checkSources,flag} from './read.mjs';
import {readFileSync} from 'node:fs';

const {restart:spec,hz}=plan;

function checkSchedule(job){
  const {ref,trials,additional,supplement,control}=job.result;
  assert.deepEqual(ref.schedule.map(s=>s.condition),spec.conditions);
  assert.deepEqual(ref.schedule.map(s=>s.tick),starts(ref));
  assert.deepEqual(ref.transfer,ref.command??ref.share);
  if(ref.command)assert(ref.command.transfer);
  if(ref.share)assert(Math.abs(ref.share.rightShare-ref.handoff.rightShare)>=.05);
  assert.deepEqual(additional.map(t=>t.condition),extra.conditions);
  for(const entry of additional){
    assert.equal(entry.tick,entry.state?.tick??null);
    if(entry.condition==='share')assert.deepEqual(entry.state,ref.share);
    else if(entry.state){
      const ticks=Number(entry.condition.slice(4));
      assert(extra.calmTicks.includes(ticks));
      assert(entry.state.stable>=ticks&&entry.tick>=spec.fallTicks+spec.restTicks);
    }
  }
  assert.equal(trials.length,ref.schedule.length);
  assert.equal(supplement.length,additional.length);
  if(control.steady){
    assert.equal(ref.quiet.tick,control.tick);
    const quiet=trials[0];
    assert.equal(quiet.walk,control.walk);
    assert.equal(quiet.stop,control.stop);
    assert.equal(quiet.falls.length,control.falls);
    assert.equal(quiet.handoffs.length,control.rises);
  }
  const simultaneous=new Map(),table=[];
  const schedule=[...ref.schedule,...additional];
  for(const [i,t] of [...trials,...supplement].entries()){
    const {condition,tick,prefix}=schedule[i];
    assert.equal(t.condition,condition);
    const at=t.at;
    assert.equal(at?.tick??null,tick);
    assert.match(t.trajectory,hashPattern);
    if(at){
      assert.match(prefix,hashPattern);
      assert.equal(at.prefix,prefix);
      if(simultaneous.has(tick))assert.equal(t.trajectory,simultaneous.get(tick));
      simultaneous.set(tick,t.trajectory);
      assert.equal(at.falls,count(t.falls,x=>x<tick));
      assert.equal(at.rises,count(t.handoffs,x=>x<=tick));
      assert.equal(at.attempts,count(t.attempts,a=>a.start<tick));
      assert.equal(t.handoffs[0],ref.handoff.tick);
      assert.deepEqual(t.applied,force(job.walk,spec.walkN));
      checkSteps(t,spec.walkTicks);
    }else{
      assert.equal(t.walk,null);
      assert.equal(t.stop,null);
    }
    const last=at?tick+spec.walkTicks+spec.restTicks:spec.limitTicks;
    for(const f of t.falls)integer(f,0,last-1);
    assert.deepEqual(t.handoffs,t.attempts.filter(a=>a.outcome==='handoff').map(a=>a.end));
    assert(t.handoffs.length<=t.falls.length);
    let next=0;
    for(const a of t.attempts){
      integer(a.start,next,last-1);
      assert(['open','aborted','handoff'].includes(a.outcome));
      assert.equal(a.end===null,a.outcome==='open');
      if(a.end!=null)integer(a.end,a.start+1,last);
      next=a.end??last;
    }
    table.push({id:job.id,fallDeg:job.fall,walkDeg:job.walk,condition,extra:i>=trials.length,
      handoffTick:ref.handoff?.tick??null,shareTick:ref.share?.tick??null,transferTick:ref.transfer?.tick??null,
      startTick:tick,prefix,afterHandoff:at?tick-ref.handoff.tick:null,leftN:at?.loads[1]??null,rightN:at?.loads[0]??null,
      rightShare:at?.rightShare??null,phase:at?.phase??null,initialAttempts:at?.attempts??null,
      attempts:t.attempts.length,aborted:count(t.attempts,a=>a.outcome==='aborted'),
      open:count(t.attempts,a=>a.outcome==='open'),handoffs:t.handoffs.length,falls:t.falls.length,
      repeated:at?t.falls.length-at.falls:null,firstRepeatTick:at?t.falls[at.falls]??null:null,
      placements:t.placements?.length??null,walk:t.walk,stop:t.stop,calmS:t.calm??null,progressM:t.progress??null,
      strict:at?t.walk&&t.stop:null});
  }
  return table;
}
function totals(rows){
  const launched=rows.filter(t=>t.startTick!=null);
  const total=k=>sum(rows.map(r=>r[k]));
  return {n:rows.length,started:launched.length,attempts:total('attempts'),aborted:total('aborted'),
    open:total('open'),handoffs:total('handoffs'),falls:total('falls'),
    retries:count(rows,t=>t.aborted>0),initialAttempts:sum(launched.map(t=>t.initialAttempts)),
    repeatFalls:sum(launched.map(t=>t.repeated)),fellAgain:count(launched,t=>t.repeated>0),
    walk:count(launched,t=>t.walk),stop:count(launched,t=>t.stop),strict:count(launched,t=>t.strict),
    afterHandoffTicks:distribution(launched.map(t=>t.afterHandoff)),
    failed:launched.filter(t=>!t.strict).map(t=>t.id)};
}

export function restartResults(rows){
  const old=rows.map(({result:{control,ref,trials},...job})=>({...job,result:{control,ref,trials}}));
  const primarySHA256=fingerprint(old);
  assert.equal(primarySHA256,extra.primaryRecordsSHA256,'La reprise des 16 séquences initiales a divergé');
  assert.equal(rows.length,extra.primaryCount);
  const table=rows.flatMap(checkSchedule);
  const overview={primarySHA256,inputs:rows.length,commands:count(rows,t=>t.result.ref.command),
    shareBeforeCommand:count(rows,t=>t.result.ref.share?.tick<t.result.ref.command?.tick),
    at94:groups(table.filter(t=>t.fallDeg===94),r=>r.condition,totals),
    byCondition:groups(table,r=>r.condition,totals),hz};
  return {overview,table};
}

// Le clone de CI n’a pas à importer les modules historiques. Confronter les
// reçus à la série principale et aux octets du paquet actuel.
export function historyResults(rows,file=directory+'/history94.json'){
  const record=read(file);
  assert.deepEqual(record.command,command);
  assert.deepEqual(record.rows.map(t=>t.revision),versions);
  assert.equal(fingerprint(record.rows.slice(4)),initial);
  checkSources(record.sources);
  const last=record.rows.at(-1);
  checkSources(last.modules);
  for(const [key,digest] of Object.entries(last.modules)){
    if(key.startsWith('web/'))assert.equal(sha(readFileSync(key.replace('web/mujoco/','web/dist/'))),digest);
  }
  for(const t of record.rows){
    for(const digest of [t.trajectory,t.result,...Object.values(t.modules)])assert.match(digest,hashPattern);
    for(const name of ['scripts/check-balance.mjs','web/mujoco/balance.js','web/mujoco/balance-getup.js']){
      assert(Object.hasOwn(t.modules,name));
    }
    integer(t.falls,1);
    integer(t.rises,0,t.falls);
    assert.equal(t.rises,count(t.events,a=>a.outcome==='handoff'));
    flag(t.steady);
    let at=0;
    for(const a of t.events){
      integer(a.start,at);
      integer(a.end,a.start+1,Math.round(t.elapsed*hz));
      integer(a.frame);
      flag(a.mirror);
      assert(['handoff','aborted'].includes(a.outcome));
      at=a.end;
    }
  }
  const cases=rows.filter(t=>t.fall===command.degrees);
  assert.equal(cases.length,spec.angles.length);
  for(const t of cases){
    const quiet=t.result.trials.find(v=>v.condition==='quiet');
    assert.equal(quiet.at.prefix,last.trajectory);
    assert.equal(quiet.at.tick,Math.round(last.elapsed*hz));
    assert.deepEqual(quiet.attempts.slice(0,quiet.at.attempts),last.events);
    assert.equal(quiet.at.falls,last.falls);
    assert.equal(quiet.at.rises,last.rises);
  }
  return record.rows.map(({revision,events,falls,rises,steady,elapsed,trajectory})=>
    ({revision,falls,attempts:events.length,aborted:count(events,a=>a.outcome==='aborted'),rises,
      steady,elapsed,sameTrajectory:trajectory===last.trajectory}));
}
