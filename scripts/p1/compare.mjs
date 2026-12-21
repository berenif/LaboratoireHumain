import assert from 'node:assert/strict';
import {CycleErrors,pairedCycles} from '../../web/dist/gait-analysis.js';
import {cmuProfile} from '../../web/dist/cmu-profile.js';
import {mean} from '../movement-report.mjs';
import {plan,protocol,sha} from './plan.mjs';
import {checkPairs,pairErrors,checkMeans,cohorts} from './pair-audit.mjs';
import {groups,rule,decisions,sum,count,numbers,integer,hashPattern,flag,magnitude,distribution} from './read.mjs';

const {similarity:spec,require:threshold,hz}=protocol;
const names=['Balance','GuidedBalance','disabled'];
const fields=['strideTimeAsymmetry','strideLengthAsymmetry','rmsJerkRadS3','peakSlipMm','saturationTicks','selfContactTicks'];
const value=(r,key)=>r.quality[key]??r.physical[key];
const cycleID=c=>[c.id,c.foot,c.start].join('/');

// Intervalles absolus, fin exclue. Deux moteurs en butée au même instant
// ne représentent qu'un seul intervalle saturé dans le bilan physique.
export function ranges(log,onset,end){
  const flags=new Uint8Array(end),perKey={};
  for(const [key,intervals] of Object.entries(log)){
    assert(intervals.length);
    let last=onset-1,n=0;
    for(const entry of intervals){
      assert.equal(entry.length,2);
      const [a,b]=entry;
      integer(a,last+1,end-1);
      integer(b,a+1,end);
      flags.fill(1,a,b);
      n+=b-a;
      last=b;
    }
    perKey[key]=n;
  }
  return {flags,perKey,ticks:sum(flags)};
}
function window(flags,from,to){
  const values=flags.subarray(from,to),first=values.indexOf(1),last=values.lastIndexOf(1);
  return {ticks:sum(values),first:first<0?null:first+from,last:last<0?null:last+from};
}

export function timeline(r,tape){
  const {onset,end,changes}=tape;
  const contact=ranges(r.contacts,onset,end),sat=ranges(r.saturation,onset,end);
  const together=contact.flags.map((v,i)=>v&&sat.flags[i]);
  assert.equal(contact.ticks,r.physical.selfContactTicks);
  assert.equal(sat.ticks,r.physical.saturationTicks);
  assert.equal(sat.ticks/(end-onset),r.physical.saturationFraction);
  const joints=r.physical.joints;
  for(const k of Object.keys(sat.perKey))assert(Object.hasOwn(joints,k));
  for(const [joint,measures] of Object.entries(joints)){
    assert.equal(sat.perKey[joint]??0,measures.saturationTicks);
  }
  for(const key of Object.keys(contact.perKey)){
    const [a,b]=key.split('-').map(Number);
    integer(a,1,16);integer(b,a+1,16);
    assert(r.physical.peakContactN[key]>.1);
  }
  const spans=changes.filter(c=>c.tick>=onset);
  const phases=spans.map(({tick,kind,vector},i)=>{
    const to=spans[i+1]?.tick??end;
    return {from:tick,to,kind,vector,contact:window(contact.flags,tick,to),saturation:window(sat.flags,tick,to),
      overlapTicks:sum(together.subarray(tick,to))};
  });
  assert.equal(sum(phases.map(p=>p.contact.ticks)),contact.ticks);
  assert.equal(sum(phases.map(p=>p.saturation.ticks)),sat.ticks);
  return {phases,overlapTicks:sum(together),contacts:contact.perKey,saturation:sat.perKey};
}

function checkCycles(cycles,r,tape){
  assert.equal(sha(JSON.stringify(cycles)),r.cyclesSHA256);
  const axes=[...cmuProfile.target.axes,'shoulderYaw','pelvisYaw'];
  const last={left:-1,right:-1};
  for(const c of cycles){
    assert(['left','right'].includes(c.foot));
    assert(c.start>last[c.foot]&&c.start>=0&&c.duration>0);
    assert(c.start+c.duration<=(tape.end-tape.onset)/hz-spec.afterReleaseS+1e-10);
    assert(c.phase==null||c.phase>0&&c.phase<1);
    magnitude(c.speedMS);
    magnitude(c.flightS);
    assert(c.flightS<=c.duration+1e-10);
    assert.equal(c.gait,c.flightS>=spec.minFlightS?'run':'walk');
    for(const axis of axes){
      const samples=c.angles[axis];
      assert.equal(samples.length,101);
      assert(samples.every(Number.isFinite));
    }
    last[c.foot]=c.start;
  }
}

function inspect(row){
  const {result,tape}=row;
  assert.equal(result.length,3);
  const spans=[];
  for(const [i,r] of result.entries()){
    assert.match(r.trajectory,hashPattern);
    assert.equal(r.controller,i===0?'Balance':'GuidedBalance');
    assert.equal(r.profile,i===1?cmuProfile.id:null);
    assert.equal(r.coordination.fallback,i===2?'disabled':null);
    assert.equal(r.complete,true);
    assert.equal(r.ticks,tape.end);
    integer(r.coordination.activeTicks,0,r.ticks-tape.onset);
    if(i!==1)assert.equal(r.coordination.activeTicks,0);
    assert.equal(r.behaviour.releaseS,(tape.end-tape.onset)/hz-spec.afterReleaseS);
    integer(r.behaviour.falls);
    assert.equal(r.behaviour.firstFallS==null,r.behaviour.falls===0);
    for(const v of Object.values(r.stop.checks))flag(v);
    assert.equal(r.stop.passed,Object.values(r.stop.checks).every(Boolean));
    for(const [key,v,threshold] of [['drift',r.stop.driftM,.05],['postDrift',r.stop.postDriftM,.05],
      ['excursion',r.behaviour.excursionM,.35]]){
      magnitude(v);
      assert.equal(r.stop.checks[key],v<=threshold);
    }
    magnitude(r.behaviour.calmS);
    assert.equal(r.stop.checks.calm,r.behaviour.calmS>=1);
    for(const k of fields)if(value(r,k)!=null)magnitude(value(r,k));
    checkCycles(i===2&&!r.cycles?result[0].cycles:r.cycles,r,tape);
    spans.push(timeline(r,tape));
  }
  return spans;
}

export function gaitCriteria(first,second){
  const coverage={
    subjects:rule(first.subjects,'>=',spec.minSubjects),
    humanCycles:rule(first.humanCycles,'>=',spec.minHumanCycles),
    pairedCycles:rule(first.pairedCycles,'>=',spec.minPairedCycles)
  };
  const metrics={rmseRatio:rule(first.rmseRad>0&&second.rmseRad!=null?second.rmseRad/first.rmseRad:null,'<=',threshold.maximumRmseRatio)};
  for(const key of threshold.strictlyImprove)metrics[key]=rule(second[key],'<',first[key]);
  for(const key of threshold.noIncrease)metrics[key]=rule(second[key],'<=',first[key]);
  return {coverage,metrics,decision:decisions(coverage)==='passed'?decisions(metrics):'insufficient'};
}

const trialMeans=selected=>Object.fromEntries(fields.map(key=>{
  const values=selected.map(r=>value(r,key));
  // Ne pas accorder une réussite à un sous-ensemble silencieusement réduit.
  return [key,values.every(Number.isFinite)?mean(values):null];
}));

export function compare(bank,rows,gait,links){
  const firstLink=links?.length;
  const meters=[new CycleErrors(bank.axes),new CycleErrors(bank.axes)];
  const references=new Set(),subjects=[],included=[],speeds=[[],[]],referenceSpeeds=[];
  for(const {id,result:[a,b]} of rows){
    const paired=pairedCycles(bank,a.cycles,b.cycles,gait);
    if(links)checkPairs(bank,a.cycles,b.cycles,gait,paired);
    if(paired.length)included.push({id,result:[a,b]});
    for(const {index,foot,x,y,humans} of paired){
      const seen=new Set();
      for(const h of humans){
        assert(!seen.has(h.subject));
        seen.add(h.subject);
        references.add(cycleID(h));
        subjects.push(h.subject);
        referenceSpeeds.push(h.speedMS);
        const delta=Math.max(Math.abs(h.speedMS-x.speedMS),Math.abs(h.speedMS-y.speedMS));
        assert(delta<=spec.speedToleranceMS);
        links?.push({id,gait,foot,index,startA:x.start,startB:y.start,speedA:x.speedMS,speedB:y.speedMS,
          subject:h.subject,record:h.id,start:h.start,speedMS:h.speedMS,maxDeltaMS:delta,
          ...pairErrors(bank.axes,x,y,h)});
      }
      meters[0].add(x,humans);
      meters[1].add(y,humans);
      speeds[0].push(x.speedMS);
      speeds[1].push(y.speedMS);
    }
  }
  const [first,second]=meters.map((errors,i)=>({...errors.snapshot(),speedMS:distribution(speeds[i]),
    ...trialMeans(included.map(row=>row.result[i]))}));
  for(const key of ['subjects','humanCycles','pairedCycles','pairs','sufficient'])assert.equal(first[key],second[key]);
  assert.equal(first.humanCycles,references.size);
  assert.equal(first.subjects,numbers(subjects).length);
  if(links)checkMeans(links.slice(firstLink),first,second);
  return {gait,ids:included.map(x=>x.id),subjects:numbers(subjects),humanSpeedMS:distribution(referenceSpeeds),
    first,second,...gaitCriteria(first,second)};
}

function summary(rows){
  const [first,second]=[0,1].map(i=>{
    const tests=rows.map(x=>x.result[i]);
    return {falls:sum(tests.map(t=>t.behaviour.falls)),passedStops:count(tests,t=>t.stop.passed),
      active:count(tests,t=>t.coordination.activeTicks>0),activeTicks:sum(tests.map(t=>t.coordination.activeTicks)),
      ...trialMeans(tests)};
  });
  const ids=predicate=>rows.filter(r=>predicate(...r.result)).map(r=>r.id);
  const changes=Object.fromEntries(fields.map(k=>{
    const valid=(a,b)=>[a,b].every(t=>Number.isFinite(value(t,k)));
    return [k,{increase:ids((a,b)=>valid(a,b)&&value(b,k)>value(a,k)),
      decrease:ids((a,b)=>valid(a,b)&&value(b,k)<value(a,k)),missing:ids((a,b)=>!valid(a,b))}];
  }));
  return {trials:rows.length,first,second,changes,
    newFalls:ids((a,b)=>b.behaviour.falls>a.behaviour.falls),
    lostStops:ids((a,b)=>a.stop.passed&&!b.stop.passed),
    gainedStops:ids((a,b)=>!a.stop.passed&&b.stop.passed),
    disabledDifferent:ids((a,b,d)=>a.trajectory!==d.trajectory||a.cyclesSHA256!==d.cyclesSHA256)};
}
function trialData(row,bank,spans){
  const {id,body,speedMS,forceN,result:[a,b,d]}=row;
  const verdicts=[a,b].map((r,i)=>({controller:names[i],trajectory:r.trajectory,activeTicks:r.coordination.activeTicks,
    falls:r.behaviour.falls,stop:r.stop.passed,excursionM:r.behaviour.excursionM,calmS:r.behaviour.calmS,
    driftM:r.stop.driftM,postDriftM:r.stop.postDriftM,
    rejected:Object.entries(r.stop.checks).filter(([,v])=>!v).map(([k])=>k).join('+'),
    ...trialMeans([r]),...spans[i]}));
  const stats=['walk','run'].map(gait=>{
    const {first,second}=compare(bank,[row],gait);
    return {gait,n:first.pairedCycles,subjects:first.subjects,humanCycles:first.humanCycles,sufficient:first.sufficient,
      rmseRadA:first.rmseRad,rmseRadB:second.rmseRad};
  });
  return {id,body,speedMS,forceN,verdicts,stats,disabledIdentical:d.trajectory===a.trajectory};
}

export function similarity(rows,{validation,extension,labels}){
  const series=id=>id.split('/')[0];
  const direct=rows.filter(t=>['pull','push'].includes(series(t.id)));
  const transitions=rows.filter(t=>series(t.id)==='transition');
  const example=rows.find(t=>t.id==='example');
  const pulls=rows.filter(t=>series(t.id)==='pull');
  assert.equal(direct.length,30);
  assert.equal(transitions.length,4);
  const trials=rows.map(r=>trialData(r,validation,inspect(r)));
  const links=[],additional=[],pooled=[];
  const primary=Object.fromEntries(threshold.sufficientCoverage.map(g=>[g,compare(validation,direct,g,links)]));
  const combined={...validation,cycles:validation.cycles.concat(extension.cycles)};
  const supplement={only:compare(extension,direct,'run',additional),pooled:compare(combined,direct,'run',pooled)};
  supplement.labelsOnly=compare(labels,direct,'run',[]);
  supplement.withLabels=compare({...combined,cycles:combined.cycles.concat(labels.cycles)},direct,'run',[]);
  if(!labels.cycles.length)assert.deepEqual(supplement.withLabels,supplement.pooled);
  const overview={primary,supplement,commands:summary(direct),transitions:summary(transitions),
    pulls:groups(pulls,t=>t.body,g=>({...summary(g),walk:compare(validation,g,'walk'),run:compare(validation,g,'run')})),
    example:{...summary([example]),walk:compare(validation,[example],'walk'),run:compare(validation,[example],'run')},
    trials};
  const events=[];
  for(const [i,r] of example.result.slice(0,2).entries())for(const kind of ['contacts','saturation']){
    for(const [key,intervals] of Object.entries(r[kind]))for(const [start,end] of intervals){
      events.push({controller:names[i],kind,key,start,end,fromS:(start-example.tape.onset)/hz,toS:(end-example.tape.onset)/hz});
    }
  }
  events.sort((a,b)=>a.start-b.start||a.end-b.end);
  return {overview,links:cohorts(links,additional,pooled),events};
}
