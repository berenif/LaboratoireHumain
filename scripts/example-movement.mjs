// Deux cycles issus d’une simulation de référence, sans données humaines.
// Le même essai doit donner une erreur nulle lorsqu’il est apparié à lui-même.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {inspectTrial} from './inspect-movement.mjs';
import {readReport,sha} from './movement-report.mjs';
import {verifyCampaign} from './verify-movement.mjs';
import {evidenceDir} from './verify-movement-evidence.mjs';
import {replay} from './render-movement.mjs';
import {writeArtifact} from './write-movement-file.mjs';
import {MotionReference,skeleton} from '../web/dist/motion-reference.js';

const [out='outputs/exemples',dir=evidenceDir]=process.argv.slice(2);
const original=readReport(join(dir,'avant'));
verifyCampaign(original);
const gesture=id=>original.rows.find(r=>!r.assist&&r.id===id);
const lab=await balanceLab(),row=gesture('turns/3');
const poses=[],contacts=[],seen=new Set();
inspectTrial(lab,row,false,(p,m,tick)=>{
 if(contacts.length>=4)return;
 for(const {last} of m.feet){
  if(!last||seen.has(last))continue;
  seen.add(last);
  contacts.push({time:last.time,foot:last.foot});
 }
 const positions=p.data.qpos;
 poses.push({time:tick/800,angles:Object.fromEntries(p.joints.map(j=>[j.name,positions[j.q]]))});
});
assert.equal(contacts.length,4);
assert(contacts.every((c,i)=>i===0||c.foot!==contacts[i-1].foot&&c.time>contacts[i-1].time));
const samples=poses.filter(s=>s.time>=contacts[0].time&&s.time<=contacts.at(-1).time);
const metadata={id:'MuJoCo · turns/3 · simulation sans aide',source:'simulation',skeleton,
 angleUnit:'rad',timeUnit:'s',hz:800,revision:original.report.revision,trajectorySHA256:row.trajectorySHA256};
const text=JSON.stringify({metadata,contacts,samples})+'\n';
const reference=new MotionReference(JSON.parse(text));
const {movement,...plain}=measureGesture(lab,row.job,false,{trajectory:true,reference});
assert.equal(sha(JSON.stringify(plain)),row.observerOffSHA256);
const result=movement.reference;
assert(result.available&&!result.humanAvailable);
assert.equal(result.pairs.length,2);
assert.equal(Object.keys(result.jointRmseRad).length,21);
for(const key of ['rmseRad','meanAbsDurationDeltaS','meanAbsOppositeTimeDeltaS','meanAbsOppositePhaseDelta','meanAbsCoordinationDelta'])
 assert.equal(result[key],0,key);
writeArtifact(join(out,'simulation.reference.json'),text);
for(const [name,id] of [['debut','basic/10'],['double','turns/2'],['fin','turns/17'],['reference','turns/3']])
 writeArtifact(join(out,name+'.geste.json'),JSON.stringify(replay(gesture(id)))+'\n');
console.log(samples.length,'poses sur 21 axes · deux cycles appariés sans écart, référence humaine indisponible');
