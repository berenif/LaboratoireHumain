import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pushVector} from '../web/dist/push-pad.js';
import {fingerprint,gestureJobs} from '../scripts/movement-report.mjs';
import {pairedMetrics,response} from '../scripts/compare-movement.mjs';
import {fixedDynamics,pairedStops} from '../scripts/compare-movement-stops.mjs';
import {guardRecord,verifyGuardRecord} from '../scripts/check-landing-guard.mjs';
import {replay} from '../scripts/render-movement.mjs';
import {timing,correctiveSequence,periodSheet} from '../scripts/summarize-movement.mjs';
import {PadGesture} from '../web/dist/walk-trial.js';

test('Une pose et un appui stable doivent être confirmés avant la coupure',()=>{
 const tick=200,release=2600;
 const event={tick,placements:[{time:2592/800},{time:2593/800}]};
 assert.deepEqual(timing(event,release),{stableTiming:'unobserved',stepsDuring:1});
 for(const [t,stableTiming] of [[2560,'during'],[2561,'overlap'],[2599,'overlap'],[2600,'atRelease'],[2601,'afterRelease']]){
  const turn={...event,stableSupportS:(t-tick)/800};
  assert.deepEqual(timing(turn,release),{stableTiming,stepsDuring:1});
 }
 assert.deepEqual(timing({tick,stableSupportS:0,placements:[null,null]},release),{stableTiming:'during',stepsDuring:0});
});

test('Les changements de cible d’un pas ne multiplient pas les commandes comptées',()=>{
 const base={active:true,swingFoot:'left',loadsN:{left:10,right:300},residualM:[.003,.004]};
 const decisions=[[0,0],[1,10],[1,20],[2,30],[2,40]].map(([steps,tick])=>({...base,steps,tick}));
 decisions.push({active:false,steps:0,tick:50});
 const row={movement:{decisions}};
 assert.deepEqual(correctiveSequence(row),[10,30].map(tick=>({tick,foot:'left',loadN:10,residualMm:5})));
 assert.deepEqual(correctiveSequence({movement:{}}),[]);
});

test('Les colonnes par période distinguent axe sans saturation et mesure absente',()=>{
 const a={id:'validation/0',ok:true,job:gestureJobs('validation')[0].job,trajectorySHA256:'a',
  movement:{physical:{joints:{left_knee:{},right_knee:{}}},turns:[{support:'left',phase:'early'}]}};
 const b={...a,ok:false,trajectorySHA256:'b'};
 const window={fromTick:-80,toTick:0,saturationTicks:20,motors:{left_knee:20},armLegCorrelation:null};
 const second={...window,fromTick:0,toTick:200,armLegCorrelation:0};
 const side={windows:[window,second]};
 const periods={rows:[{id:a.id,before:side,after:{windows:[window,{...second,motors:{right_knee:20}}]}}]};
 const print=()=>periodSheet({rows:[a]},{rows:[b]},periods);
 const [headers,...records]=print().trimEnd().split('\n').map(line=>line.split(','));
 const [first,next]=records.map(values=>Object.fromEntries(headers.map((k,i)=>[k,values[i]])));
 assert.deepEqual([first.status,first.fromMs,first.toMs,first.ticks],['lost','-100','0','80']);
 assert.deepEqual([first.initial_saturationFraction,next.initial_saturationFraction],['0.25','0.1']);
 assert.deepEqual([first.initial_armLegCorrelation,next.initial_armLegCorrelation],['','0']);
 assert.deepEqual([next.initial_saturationTicks_left_knee,next.adaptive_saturationTicks_left_knee],['20','0']);
 assert.equal(next.adaptive_saturationTicks_right_knee,'20');
 periods.rows[0].after.windows[1].toTick++;
 assert.throws(print);
});

test('La comparaison des marges conserve l’entrée et signe la sortie sans observateur après relecture',()=>{
 const trial={...gestureJobs('highlights')[0],assist:false};
 const plain={ok:true,trajectorySHA256:'a'.repeat(64),measurement:{progress:undefined,fall:false}};
 const observed={...plain,movement:{complete:true,behaviour:{force:{continuous:true,maxErrorN:0}}}};
 const record=JSON.parse(JSON.stringify(guardRecord(trial,observed,plain)));
 verifyGuardRecord(record,trial);
 assert.deepEqual(record.job,trial.job);
 assert.throws(()=>verifyGuardRecord({...record,job:undefined},trial));
 assert.throws(()=>verifyGuardRecord({...record,assist:true},trial));
 assert.throws(()=>verifyGuardRecord({...record,ok:false},trial));
 assert.throws(()=>guardRecord(trial,observed,{...plain,trajectorySHA256:'b'.repeat(64)}));
});

test('La grille réservée couvre les 97 délais par direction et intensité, avec huit recoupements explicites',()=>{
 const jobs=gestureJobs('validation');
 const known=new Set(gestureJobs('all').map(t=>JSON.stringify(t.job)));
 const overlap=jobs.filter(t=>known.has(JSON.stringify(t.job))).map(t=>t.job);
 assert.deepEqual(overlap,gestureJobs('highlights').map(t=>t.job));
 assert.equal(jobs.length,582);
 for(const force of [35,40,45])for(const to of [90,-90]){
  const ticks=jobs.filter(t=>t.job.force===force&&t.job.to===to).map(({job})=>{
   assert.equal(job.turn,0);
   assert.equal(job.duration,job.delay+3);
   const tick=Math.round(job.delay*800);
   assert.equal(job.delay,tick/800);
   return tick;
  });
  assert.deepEqual(ticks,Array.from({length:97},(_,i)=>80+20*i));
 }
 assert.equal(fingerprint(jobs),'5051368ffb29177b07dcd9d24f9feadab9997740d359c3d4ebfdc2f91a42463f');
});

function row(id,stableSupportS,corr,peakSlipMm){
 return {id,movement:{
  physical:{peakSlipMm,loadedSlipMm:{left:1,right:2},saturationFraction:.02,minMarginRad:.1,limitTicks:0},
  quality:{armLegCorrelation:corr,rmsJerkRadS3:20},behaviour:{quietAfterS:1},
  turnCount:1,turns:[{tick:120,stableSupportS,requestedN:[40,0,0]}],
 }};
}
test('Les écarts ne portent que sur les paires renseignées des deux côtés',()=>{
 const pairs=[
  {a:row('a',null,.2,6),b:row('a',.6,.8,4)},
  {a:row('b',.75,null,3),b:row('b',.5,.4,4)},
  {a:row('c',.2,.3,2),b:row('c',null,null,2)},
 ];
 const result=pairedMetrics(pairs);
 assert.equal(result.stableSupportS.availableBefore,2);
 assert.equal(result.stableSupportS.availableAfter,2);
 assert.equal(result.stableSupportS.pairs,1);
 assert.equal(result.stableSupportS.meanDelta,-.25);
 assert.equal(result.armLegCorrelation.pairs,1);
 assert.equal(result.armLegCorrelation.meanBefore,.2);
 assert.equal(result.peakSlipMm.medianDelta,0);
 assert.equal(result.peakSlipMm.largestIncrease.id,'b');
 assert.equal(result.peakSlipMm.largestDecrease.id,'a');
 assert.equal(pairedMetrics([]).stableSupportS.medianDelta,null);
 pairs[0].b.movement.turns[0].tick++;
 assert.throws(()=>pairedMetrics(pairs));
});

test('Les marches identiques se relisent sans perte, les différences conservent les deux lignes',()=>{
 const a={degrees:12,seconds:4,result:{fall:false}},b={...a,result:{fall:true}};
 assert.deepEqual(pairedStops([a],[a]),[{job:{degrees:12,seconds:4},before:a.result,identical:true}]);
 assert.deepEqual(pairedStops([a],[b]),[{job:{degrees:12,seconds:4},before:a.result,identical:false,after:b.result}]);
 assert.throws(()=>pairedStops([a],[]));
 assert.throws(()=>pairedStops([a],[{...b,seconds:5}]));
 const contact={degrees:12,seconds:4,slip:{score:8}};
 assert.deepEqual(pairedStops([a],[a],[contact])[0].slip,contact.slip);
 assert.throws(()=>pairedStops([a],[a],[{...contact,degrees:13}]));
});

test('Distinguer une consigne de pas, une réorientation et une trajectoire identique',()=>{
 const decisions=[];
 const a={trajectorySHA256:'a'},b={trajectorySHA256:'a',movement:{decisions}};
 const type=()=>response({a,b});
 assert.equal(type(),'unchanged');
 b.trajectorySHA256='b';
 assert.equal(type(),'ordinaryWalk');
 decisions.push({active:true});
 assert.equal(type(),'transfer');
 decisions.push({redirectM:[0,.1]});
 assert.equal(type(),'redirect');
 decisions.push({steps:1});
 assert.equal(type(),'correctiveStep');
 decisions.push({steps:2,lateral:true});
 assert.equal(type(),'lateral');
});

test('Un geste exporté depuis le rapport retrouve les deux vecteurs et les bornes exactes',()=>{
 const previousN=[45,0,0],requestedN=[2.7554552980815448e-15,-45,0];
 const row={job:{start:2},assist:false,movement:{behaviour:{force:{requestedTicks:2600}},turnCount:1,
  turns:[{tick:200,previousN,requestedN}]}};
 const gesture=PadGesture.parse(JSON.stringify(replay(row)));
 assert.equal(gesture.startTick,1600);
 assert.equal(gesture.ticks,2600);
 assert.deepEqual(gesture.changes,[{tick:0,force:previousN},{tick:200,force:requestedN}]);
 assert.throws(()=>replay({...row,assist:true}));
});

test('Le virage de 45 N proposé dans l’atelier rejoue exactement la première demande du banc',()=>{
 const [{job}]=gestureJobs('highlights');
 const given=PadGesture.parse(readFileSync(new URL('../web/dist/virage-45.geste.json',import.meta.url),'utf8'));
 const gesture=new PadGesture(job.start*800),r=.13+.69*job.force/45;
 for(let i=0;i<job.duration*800;i++){
  const a=(i<job.delay*800?job.from:job.to)*Math.PI/180;
  gesture.sample(pushVector(r*Math.cos(a),r*Math.sin(a),job.yaw));
 }
 assert(given.matches(gesture));
});

test('Les empreintes des appuis et des contraintes excluent uniquement les préférences de posture',()=>{
 const code=readFileSync(new URL('../web/dist/balance-dynamics.js',import.meta.url),'utf8');
 const hash=fixedDynamics(code);
 assert.notEqual(fixedDynamics(code.replace('this.stride(ref,stance)','this.stride(ref,[])')).support,hash.support);
 assert.notEqual(fixedDynamics(code.replace('limit:j.gear-bias','limit:2*j.gear-bias')).constraints,hash.constraints);
 assert.deepEqual(fixedDynamics(code.replace('posture.twist','0')),hash);
 assert.throws(()=>fixedDynamics(''));
});
