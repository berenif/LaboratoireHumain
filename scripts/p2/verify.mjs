// Recalcul du bilan à partir des mesures non arrondies. Une répétition
// fournie en argument doit aussi reproduire les empreintes des signaux.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkStudySources} from '../study-sources.mjs';
import {directory,plan,walks,pulls,sha} from './trial.mjs';
import {requireReference,fit,qualify,score} from './learn.mjs';
import {mobileEvidence} from './check-mobile.mjs';
import {bodies} from '../../web/dist/morphology.js';
import {intentionalSuccess} from '../../web/dist/hand-trial.js';
import {balanceCriteria} from '../../web/dist/balance-meter.js';
import {approvedArmGain,maxResidual,slew} from '../../web/dist/arm-correction.js';

const keys=['reference','bodies','training','model','validation','hands-development','hands-validation'];
const paths=[
  'package-lock.json','web/dist/vendor/mujoco.js','web/dist/vendor/mujoco.wasm','web/dist/humanoid.xml',
  ...['engine','recovery','balance','balance-dynamics','balance-meter','plantar-motion',
    'movement-state','turn-recovery','terrain','terrain-walk','pull-gait','walk-trial','r28-inverse',
    'morphology','arm-correction','adaptive-balance','hand-trial','hand-intent'].map(n=>'web/dist/'+n+'.js'),
  'scripts/check-balance.mjs',
  ...['trial','worker','study','learn'].map(n=>'scripts/p2/'+n+'.mjs'),
  ...['protocol',...keys].map(n=>directory+'/'+n+'.json'),
  'scripts/p2/transfer.mjs',directory+'/transfer.json'
];
export const signatures=()=>Object.fromEntries(paths.map(path=>[path,sha(readFileSync(path))]));
const read=(dir,key)=>JSON.parse(readFileSync(join(dir,key+'.json')));
export const readStudy=(dir=directory)=>Object.fromEntries(keys.map(k=>[k,read(dir,k)]));
const all=flags=>Object.values(flags).every(Boolean);
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;

function check(row,gain=0){
  for(const key of ['start','forceHash','trace'])assert.match(row[key],/^[0-9a-f]{64}$/);
  for(const key of ['walk','stop','fall','other'])assert.equal(typeof row[key],'boolean');
  for(const key of ['steps','unavailable','activeTicks','rejected'])
    assert(Number.isSafeInteger(row[key])&&row[key]>=0,key);
  const {walking}=row;
  for(const n of [row.progressM,row.driftM,row.postDriftM,row.excursionM,row.peakMM,row.quietS,
    row.armEffort,row.maxError,row.maxArmRad,row.maxSlewRadS,walking.left,walking.right,walking.maxGap])
    assert(Number.isFinite(n));
  assert.equal(row.ready,true);
  assert(unit(row.saturation)&&unit(row.armEffort/6)&&unit(row.quietS/4));
  assert(row.peakMM>=0&&row.maxError>=0);
  assert(row.lastLiftS===null||Number.isFinite(row.lastLiftS));
  const {walk,stop}=balanceCriteria({...row,progress:row.progressM,calm:row.quietS,
    drift:row.driftM,postDrift:row.postDriftM,excursion:row.excursionM,lastLift:row.lastLiftS});
  assert.equal(row.walk,all(walk));
  assert.equal(row.stop,all(stop));
  assert.deepEqual(row.failed,Object.keys({...walk,...stop}).filter(k=>!(walk[k]??stop[k])));
  assert(row.maxArmRad>=0&&row.maxArmRad<=plan.v4.maxRad);
  assert(row.maxSlewRadS>=0&&row.maxSlewRadS<=plan.v4.slewRadS+1e-12);
  if(gain){
    assert(row.activeTicks>0&&row.activeTicks<=Math.round(row.settings.seconds*plan.hz));
    assert(row.maxArmRad>0&&row.maxSlewRadS>0);
  }else assert.equal(row.activeTicks+row.maxArmRad+row.maxSlewRadS+row.rejected,0);
}

function checkHands(rows,split,start){
  const intents=plan.v5.intentions;
  assert.deepEqual(rows.map(r=>r.settings),pulls(split));
  const results=[];
  for(const row of rows){
    check(row);
    const {settings:{intent,ticks},actions}=row;
    assert.equal(row.start,start);
    assert(row.maxError<=plan.v5.maxForceErrorN);
    for(const n of [row.dropM,row.reachM,row.radiusM])assert(Number.isFinite(n));
    assert(row.radiusM>=0);
    for(const [key,n] of Object.entries(actions)){
      assert(key!=='auto'&&intents.includes(key));
      assert(Number.isSafeInteger(n)&&n>0);
    }
    assert.equal(Object.values(actions).reduce((a,b)=>a+b,0),ticks);
    const extra={
      resist:row.steps===0&&row.radiusM<=plan.v5.resistRadiusM,
      follow:row.walk,reach:row.reachM>=plan.v5.reachM,
      crouch:row.dropM>=plan.v5.crouchM,recover:true,auto:true
    };
    const passed=row.stop&&extra[intent];
    assert.equal(passed,intentionalSuccess(intent,row));
    results.push({...row,passed});
  }
  return results;
}

export function verify(data){
  const {reference,bodies:variants,training,model,validation:{base,candidate}}=data;
  const ids=bodies.map(b=>b.id);
  assert.deepEqual(ids,plan.walk.bodies);
  assert.deepEqual(Object.keys(variants),ids.slice(1));
  assert.deepEqual(Object.keys(training),plan.v4.gains.map(String));
  assert.equal(maxResidual,plan.v4.maxRad);
  assert.equal(slew,plan.v4.slewRadS);
  const courses=['reference','training','validation'].flatMap(walks);
  assert.equal(new Set(courses.map(s=>s.degrees)).size,courses.length);
  requireReference(reference);
  const groups={reference,...variants};
  for(const rows of Object.values(groups)){
    assert.equal(rows.length,reference.length);
    for(const [i,row] of rows.entries()){
      check(row);
      assert.deepEqual(row.settings,reference[i].settings);
      assert.equal(row.forceHash,reference[i].forceHash);
      assert.equal(row.maxError,0);
    }
  }
  for(const gain of plan.v4.gains)for(const row of training[gain])check(row,gain);
  assert.deepEqual(model,fit(reference,training));
  for(const row of base)check(row);
  for(const row of candidate)check(row,model.gain);
  const validation=qualify('validation',base,candidate);
  assert.equal(approvedArmGain,validation.passed?model.gain:0);
  const a=score(base);
  const hands={};
  for(const split of ['development','validation'])
    hands[split]=checkHands(data['hands-'+split],split,reference[0].start);
  const summary=Object.entries(groups).map(([id,rows])=>({
    id,...score(rows),total:rows.length,falls:rows.filter(r=>r.fall).length,
    walking:rows.filter(r=>r.walk).length,stops:rows.filter(r=>r.stop).length
  }));
  return {summary,hands,base:a,validation,gain:approvedArmGain,
    reduction:1-validation.effort/a.effort,
    worseSlip:base.filter((r,i)=>candidate[i].peakMM>r.peakMM).length};
}

// Garder le complément sur les six autres corps à part. Il ne participe
// ni à la sélection du gain ni aux 48 cas de validation du corps original.
export function checkTransfer(data,series){
  const ids=plan.walk.bodies.slice(1);
  assert.deepEqual(Object.keys(series),ids);
  return Object.fromEntries(ids.map(id=>{
    const start=data.bodies[id].find(r=>r.settings.yaw===0).start;
    return [id,checkHands(series[id],'development',start)];
  }));
}

export function verifiedStudy(){
  assert.equal(sha(readFileSync('web/dist/humanoid.xml')),plan.modelSHA256);
  const manifest=read(directory,'manifest');
  checkStudySources(signatures(),manifest.sha256);
  const data=readStudy();
  return {data,...verify(data),mobile:mobileEvidence(directory),
    transfer:checkTransfer(data,read(directory,'transfer'))};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {data,summary,hands,validation,reduction,worseSlip,gain,mobile,transfer}=verifiedStudy();
  if(process.argv[2]==='--transfer'){
    const repeat=read(process.argv[3],'transfer');
    assert.deepEqual(repeat,read(directory,'transfer'),'Les tractions sur les variantes diffèrent');
  }else if(process.argv[2])assert.deepEqual(readStudy(process.argv[2]),data,'Les trajectoires diffèrent');
  console.table(summary.map(({id,walking,stops,successes,total,falls})=>({id,walking,stops,successes,total,falls})));
  console.log('V4 · gain',gain,'· baisse du coût',100*reduction,'% · pics en hausse',worseSlip,validation);
  for(const [split,rows] of Object.entries(hands))
    console.log('V5 ·',split,rows.filter(r=>r.passed).length+'/'+rows.length);
  for(const [id,rows] of Object.entries(transfer))
    console.log('V5 · transfert ·',id,rows.filter(r=>r.passed).length+'/'+rows.length);
  console.log('Mobile ·',mobile.pairs.length,'marches et',mobile.samples.length,'relevés hors ligne');
}
