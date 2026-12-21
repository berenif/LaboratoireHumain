// Diagnostic de tous les arrêts manqués sans chute en mode direct.
// La série principale conserve la signature et le verdict, pas la décomposition
// de la dérive. Rejouer A et contrôler son identité avec les trois signatures.
import assert from 'node:assert/strict';
import {balanceLab} from '../check-balance.mjs';
import {measureGesture} from '../check-pad.mjs';
import {balanceCriteria} from '../../web/dist/balance-meter.js';
import {readReport,fingerprint} from '../movement-report.mjs';
import {protocol} from './plan.mjs';
import {load} from './read.mjs';

const rows=await load('pad');
const archive=new Map(readReport('docs/evidence/mouvement/validation-apres').rows.map(t=>[t.id,t]));
const lab=await balanceLab();
for(const {id,job,assist,result} of rows){
  if(assist)continue;
  const [a,b,d]=result;
  assert.deepEqual(a,b,id);
  assert.deepEqual(a,d,id);
  if(a.stop||a.fall)continue;
  const r=measureGesture(lab,job,false,{adaptiveRecovery:protocol.adaptiveRecovery,trajectory:true});
  const m=r.measurement;
  assert.equal(r.trajectorySHA256,a.trajectory,id);
  assert.equal(m.stop,a.stop,id);
  assert.equal(m.fall,a.fall,id);
  assert.equal(m.peak,a.peak,id);
  if(archive.has(id))assert.equal(fingerprint([m]),fingerprint([archive.get(id).measurement]),id);
  const checks=balanceCriteria(m).stop;
  const failed=Object.keys(checks).filter(k=>!checks[k]);
  assert(failed.length>0,id);
  console.log(JSON.stringify({id,failed,driftMm:m.drift*1000,postDriftMm:m.postDrift*1000,
    excursionMm:m.excursion*1000,calmS:m.calm,lastLiftS:m.lastLift,trajectory:r.trajectorySHA256}));
}
