import test from 'node:test';
import assert from 'node:assert/strict';
import {fit,qualify,requireReference} from '../scripts/p2/learn.mjs';
import {readFileSync} from 'node:fs';
import {readStudy,verifiedStudy,verify,checkTransfer} from '../scripts/p2/verify.mjs';
import {directory,plan,walks,pulls} from '../scripts/p2/trial.mjs';

test('La campagne conserve les échecs et sépare développement et validation',()=>{
  const {summary,hands,base,validation,gain,worseSlip,reduction}=verifiedStudy();
  assert.deepEqual(summary.map(r=>r.successes),[12,9,11,10,12,12,10]);
  assert.equal(summary.reduce((n,r)=>n+r.falls,0),5);
  assert.equal(summary.reduce((n,r)=>n+r.total,0),84);
  assert.equal(walks('training').length*plan.v4.gains.length,60);
  assert.equal(gain,.25);
  assert.equal(validation.successes,24);
  assert.equal(base.successes,24);
  assert(reduction>.03&&reduction<.031);
  assert.equal(worseSlip,8);
  assert.equal(hands.development.length,24);
  assert.equal(hands.validation.length,48);
  for(const rows of Object.values(hands)){
    assert(rows.every(r=>r.passed));
    for(const r of rows.filter(r=>r.settings.intent==='auto'))
      assert(r.actions.reach&&r.actions.follow);
  }
  const known=new Set(pulls('development').map(s=>JSON.stringify(s)));
  assert(!pulls('validation').some(s=>known.has(JSON.stringify(s))));
});

test('Le complément croise seulement les deux forces de l’atelier et les six variantes',()=>{
  const data=readStudy();
  const series=JSON.parse(readFileSync(directory+'/transfer.json'));
  const groups=checkTransfer(data,series);
  assert.equal(Object.values(groups).flat().length,144);
  assert(Object.values(groups).flat().every(r=>r.stop&&!r.fall&&!r.other));
  assert.deepEqual(Object.values(groups).map(rows=>rows.filter(r=>r.passed).length),
    [20,22,24,24,24,24]);
  for(const rows of Object.values(groups)){
    assert.deepEqual(rows.map(r=>r.settings),pulls('development'));
    assert.equal(rows.length,24);
  }
  // Le même geste sur un autre corps ne constitue pas un témoin valide.
  const mixed={...series,short:series.tall};
  assert.throws(()=>checkTransfer(data,mixed));
  series.light.pop();
  assert.throws(()=>checkTransfer(data,series));
});

test('Les réserves ne participent pas à la sélection et toute régression bloquante donne zéro',()=>{
  const {reference,training,model,validation:{base,candidate}}=readStudy();
  assert.deepEqual(fit(reference,training),model);
  for(const gain of plan.v4.gains)if(gain)training[gain][0].stop=false;
  assert.equal(fit(reference,training).gain,0);
  reference[0].walk=false;
  assert.throws(()=>requireReference(reference));
  assert.throws(()=>fit(reference,training));
  for(const fault of [
    r=>r.peakMM=100,r=>r.armEffort=1,r=>r.saturation=1,r=>r.walk=false,r=>r.stop=false,r=>r.fall=true
  ]){
    const changed=structuredClone(candidate);
    fault(changed[0]);
    assert(!qualify('validation',base,changed).passed);
  }
});

test('Rejet d’une entrée, d’une mesure ou d’une empreinte incohérente',()=>{
  const data=readStudy();
  for(const change of [
    d=>d.reference.pop(),
    d=>d.bodies.arms[0].forceHash='x'.repeat(64),
    d=>d.training[.25][1].settings.degrees+=1,
    d=>d.training[.1][0].maxSlewRadS=.51,
    d=>d.model.gain=.4,
    d=>d.validation.candidate[0].start='0'.repeat(64),
    d=>d.validation.candidate[1].forceHash='1'.repeat(64),
    d=>d.validation.candidate[3].maxArmRad=.051,
    d=>d.validation.base[1].peakMM=NaN,
    d=>d.validation.candidate[0].walking.advancing=0,
    d=>d['hands-validation'][0].maxError=1e-8,
    d=>d['hands-validation'][1].actions.follow++,
    d=>d['hands-validation'][2].reachM=null,
    d=>d['hands-development'][0].stop=false
  ]){
    const damaged=structuredClone(data);
    change(damaged);
    assert.throws(()=>verify(damaged));
  }
});
