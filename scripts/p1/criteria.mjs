import assert from 'node:assert/strict';
import {readReport,fingerprint} from '../movement-report.mjs';
import {protocol,steering,plan,sha,directory,read} from './plan.mjs';
import {command,extra,tests} from './qualification.mjs';
import {checkProvenance,rule,decisions,groups,sum,count,flag,integer,magnitude,hashPattern,distribution} from './read.mjs';

const {hz,require:primary}=protocol;
const {require:pad}=steering;
const history='docs/evidence/mouvement/';
const controllers=plan.coordination.controllers;

export async function testResults(dir=directory){
  const report=read(dir+'/qualification.json');
  assert.equal(report.command,command);
  await checkProvenance(report,tests,extra);
  assert.deepEqual(report.suites.map(s=>s.controller),controllers.slice(0,2));
  assert.deepEqual(...report.suites.map(s=>s.cases.map(t=>t.name)));
  return Object.fromEntries(report.suites.map(({controller,cases,args,status,counts,sha256},i)=>{
    assert.deepEqual(args,[...i?['--import','./scripts/p1/test-guided.mjs']:[],
      '--test','--test-concurrency=1','--test-reporter=tap',...tests]);
    assert.equal(fingerprint(cases),sha256);
    for(const [j,test] of cases.entries()){
      assert.equal(test.id,j+1);
      assert(test.name.length>0);
      flag(test.passed);
    }
    const fail=count(cases,t=>!t.passed);
    assert.deepEqual(counts,{tests:cases.length,pass:cases.length-fail,fail,cancelled:0,skipped:0,todo:0});
    assert.equal(status,fail?1:0);
    return [controller,{...counts,failed:cases.filter(t=>!t.passed).map(t=>t.name),sha256}];
  }));
}

export function checkStop(r){
  for(const key of ['steady','nonfoot','getup','fall','stop'])flag(r[key]);
  for(const key of ['drift','postDrift','excursion'])magnitude(r[key]);
  for(const key of ['falls','rises','steps'])integer(r[key]);
  assert(r.rises<=r.falls);
  assert.match(r.result,hashPattern);
  if(r.steps)assert([7,10].includes(r.first));
  else assert.equal(r.first,null);
  assert.equal(r.steady,r.quietS!=null);
  if(r.quietS!=null)magnitude(r.quietS);
  const passed=r.steady&&!r.fall&&!r.getup&&!r.nonfoot&&r.excursion<=.35&&
    r.drift<=.05&&r.postDrift<=.05&&(r.lastLift==null||r.lastLift<=1.5);
  assert.equal(r.stop,passed,'Verdict d’arrêt incompatible avec les mesures');
}

function checkResults(rows,validate){
  for(const row of rows){
    assert.equal(row.result.length,3);
    for(const [i,r] of row.result.entries()){
      assert.match(r.trajectory,hashPattern);
      integer(r.ticks,1);
      integer(r.active,0,i===1?r.ticks:0);
      validate(row,r);
    }
  }
}

function comparisons(rows,pass){
  const byMode=Object.fromEntries(controllers.map((name,i)=>{
    const trials=rows.map(t=>t.result[i]);
    return [name,{passed:count(trials,pass),stopped:count(trials,t=>t.stop),fell:count(trials,t=>t.recovery?.fall||t.fall),
      falls:sum(trials.map(t=>t.falls)),rises:sum(trials.map(t=>t.rises)),
      active:count(trials,t=>t.active>0),activeTicks:sum(trials.map(t=>t.active)),ticks:sum(trials.map(t=>t.ticks)),
      trajectoriesSHA256:fingerprint(trials.map(t=>t.trajectory))}];
  }));
  const ids=f=>rows.filter(r=>f(...r.result)).map(r=>r.id);
  return {n:rows.length,...byMode,
    identical:count(rows,r=>r.result[0].trajectory===r.result[1].trajectory),
    baselineRejected:ids(a=>!pass(a)),guidedRejected:ids((a,b)=>!pass(b)),
    lost:ids((a,b)=>pass(a)&&!pass(b)),gained:ids((a,b)=>!pass(a)&&pass(b)),
    newFalls:ids((a,b)=>b.falls>a.falls||b.fall&&!a.fall),
    disabledDifferent:ids((a,b,d)=>a.trajectory!==d.trajectory||JSON.stringify(a)!==JSON.stringify(d))};
}

export function fixedResults(rows,prior=readReport(history+'marches').rows){
  assert.equal(rows.length,prior.length);
  checkResults(rows,({job},r)=>{
    checkStop(r);
    flag(r.walk);
    const expected=Math.round((job.seconds+6)*hz);
    if(!r.getup)assert.equal(r.ticks,expected);
    else integer(r.ticks,expected);
  });
  const strict=r=>r.walk&&r.stop;
  const differences=[];
  for(const [i,row] of rows.entries()){
    assert.deepEqual(row.job,prior[i].job);
    if(row.result[0].result!==sha(JSON.stringify(prior[i].before)))differences.push(row.id);
  }
  return {...comparisons(rows,strict),archiveDifferences:differences,
    series:groups(rows,r=>r.job.group,part=>comparisons(part,strict))};
}

// L'assistance réagit au mouvement. Les deux mondes reçoivent la même
// consigne, mais peuvent suspendre la poussée pendant des durées différentes.
export function assistedTiming(rows){
  assert(rows.length>0&&rows.every(t=>t.assist));
  const requested=rows.map(t=>Math.round(t.job.duration*hz));
  const active=mode=>rows.map((t,i)=>{
    const n=t.result[mode].applied;
    integer(n,1,requested[i]);
    return n;
  });
  const a=active(0),b=active(1);
  const delta=b.map((value,i)=>value-a[i]);
  const abs=delta.map(Math.abs);
  return {n:rows.length,requestedTicks:sum(requested),appliedTicksA:sum(a),appliedTicksB:sum(b),
    shorter:count(delta,d=>d<0),same:count(delta,d=>d===0),longer:count(delta,d=>d>0),
    deltaTicks:distribution(delta),absoluteTicks:distribution(abs),
    largest:rows[abs.indexOf(Math.max(...abs))].id};
}

export function padResults(rows,prior=[
  ...readReport(history+'validation-apres').rows,...readReport(steering.assistedHistory.baseline).rows.filter(r=>r.assist)
]){
  checkResults(rows,({job,assist},r)=>{
    for(const key of ['ok','fall','stop'])flag(r[key]);
    for(const key of ['falls','rises','unavailable'])integer(r[key]);
    assert(r.rises<=r.falls);
    magnitude(r.peak);
    const ticks=Math.round(job.duration*hz);
    assert.equal(r.ticks,Math.round(job.start*hz)+ticks+4*hz);
    integer(r.applied,1,ticks);
    if(!assist)assert.equal(r.applied,ticks);
    if(r.ok)assert(r.stop&&!r.falls&&!r.rises&&!r.unavailable);
  });
  const group=r=>r.id.startsWith('fresh-')?r.id.split('/')[0]:r.assist?'history':'validation';
  const differences=[];
  assert.equal(prior.length,rows.filter(r=>!group(r).startsWith('fresh-')).length);
  for(const [i,{id,job,assist,trajectorySHA256,ok}] of prior.entries()){
    const current=rows[i];
    assert.deepEqual({id:current.id,job:current.job,assist:current.assist},{id,job,assist});
    if(current.result[0].trajectory!==trajectorySHA256||current.result[0].ok!==ok)differences.push(id);
  }
  const series=groups(rows,group,part=>comparisons(part,r=>r.ok));
  assert.deepEqual(Object.keys(series),plan.coordination.pad);
  const direct=rows.filter(r=>!r.assist);
  const assisted=rows.filter(r=>r.assist);
  return {series,archiveDifferences:differences,timing:groups(assisted,group,assistedTiming),direct:comparisons(direct,r=>r.ok),
    assisted:comparisons(assisted,r=>r.ok),all:comparisons(rows,r=>r.ok)};
}

export function recovered({recovery:f,falls,rises,walk,stop}){
  return f.fall&&f.getup&&f.steady&&f.falls===1&&f.rises===1&&falls===1&&rises===1&&walk&&stop;
}

export function recoveryResults(rows){
  checkResults(rows,(_,r)=>{
    checkStop(r);
    checkStop(r.recovery);
    flag(r.walk);
    assert.equal(r.recovery.walk,null);
    assert(r.falls>=r.recovery.falls&&r.rises>=r.recovery.rises);
  });
  return comparisons(rows,recovered);
}

export function criteria({tests,fixed,turns,recovery,similarity}){
  const {commands,transitions,example}=similarity;
  const {history,validation,'fresh-direct':direct,'fresh-assisted':assisted}=turns.series;
  const disabled=[fixed,turns.all,recovery,commands,transitions,example].every(x=>!x.disabledDifferent.length);
  const checks={
    balanceTests:rule(tests.GuidedBalance.pass,'=',primary.balanceTests),
    strictWalkAndStop:rule(fixed.GuidedBalance.passed,'=',primary.strictWalkAndStop),
    newTurnFalls:rule(validation.newFalls.length,'=',primary.newTurnFalls),
    lostTurnPasses:rule(validation.lost.length,'=',primary.lostTurnPasses),
    newTransitionFalls:rule(transitions.newFalls.length,'=',primary.newTransitionFalls),
    disabledIdentical:rule(disabled,'=',primary.disabledIdentical)
  };
  const supplemental={
    balanceTestsA:rule(tests.Balance.pass,'=',pad.balanceTestsEach),
    balanceTestsB:rule(tests.GuidedBalance.pass,'=',pad.balanceTestsEach),
    previousTrialsIdentical:rule(null,'=',pad.previousTrialsIdentical),
    previousGetUpsIdentical:rule(null,'=',pad.previousGetUpsIdentical),
    previousFixedPushesIdentical:rule(null,'=',pad.previousFixedPushesIdentical),
    validation:rule(validation.identical,'=',pad.preserveBaselineDirect.validation),
    diagnostic:rule(null,'=',pad.preserveBaselineDirect.diagnostic),
    replication:rule(null,'=',pad.preserveBaselineDirect.replication),
    fresh:rule(direct.identical,'=',pad.preserveBaselineDirect.fresh),
    directInactive:rule(turns.direct.GuidedBalance.activeTicks,'=',0),
    preservePullTurns:rule(null,'=',pad.preservePullTurns)
  };
  const aid={
    assistedHistory:rule(history.GuidedBalance.passed,'=',steering.assistedHistory.requirePass),
    assistedFreshNewFalls:rule(assisted.newFalls.length,'=',pad.assistedFreshNewFalls),
    assistedFreshLostPasses:rule(assisted.lost.length,'=',pad.assistedFreshLostPasses),
    active:rule(turns.assisted.GuidedBalance.active,'>',0)
  };
  const gates={physical:decisions(checks),pad:decisions(supplemental),assisted:decisions(aid),
    ...Object.fromEntries(primary.sufficientCoverage.map(g=>[g,similarity.primary[g].decision]))};
  return {checks,supplemental,aid,gates,promote:Object.values(gates).every(x=>x==='passed')};
}
