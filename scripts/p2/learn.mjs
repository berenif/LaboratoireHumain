import assert from 'node:assert/strict';
import {plan,walks} from './trial.mjs';

const mean=(rows,name)=>rows.reduce((s,r)=>s+r[name],0)/rows.length;
const success=r=>r.ready&&r.walk&&r.stop&&!r.fall&&!r.other;

export function requireReference(rows){
  assert.deepEqual(rows.map(r=>r.settings),walks('reference'));
  assert(rows.every(r=>success(r)&&r.maxError===0&&r.activeTicks===0),
    'Marche ou arrêt du témoin non validé, apprentissage bloqué');
}

export function score(rows){
  return {
    successes:rows.filter(success).length,
    effort:mean(rows,'armEffort'),saturation:mean(rows,'saturation'),
    meanSlip:mean(rows,'peakMM'),worstSlip:Math.max(...rows.map(r=>r.peakMM)),
    activeTicks:rows.reduce((s,r)=>s+r.activeTicks,0)
  };
}

export function qualify(split,base,candidate){
  const rules=plan.v4;
  assert.deepEqual(base.map(r=>r.settings),walks(split));
  assert.equal(base.length,candidate.length);
  for(const [i,row] of base.entries()){
    const b=candidate[i];
    assert.deepEqual(row.settings,b.settings);
    assert.equal(row.start,b.start,'Pose ou vitesse initiale différente');
    assert.equal(row.forceHash,b.forceHash,'Effort reçu différent');
    assert.equal(row.maxError,0);
    assert.equal(b.maxError,0);
    assert.equal(row.activeTicks,0);
  }
  const a=score(base),b=score(candidate);
  const checks={
    reference:a.successes===base.length,all:b.successes===base.length,
    effort:b.effort<=a.effort*(1-rules.minEffortReduction),
    meanSlip:b.meanSlip<=a.meanSlip*rules.maxMeanSlipRatio,
    worstSlip:b.worstSlip<=a.worstSlip*rules.maxWorstSlipRatio,
    saturation:b.saturation<=a.saturation+rules.maxSaturationIncrease
  };
  return {checks,passed:Object.values(checks).every(Boolean),...b};
}

// Recherche discrète hors ligne. Cette fonction ne reçoit jamais les
// trajectoires de validation. Les coûts sont calculés avant arrondi.
export function fit(reference,training){
  requireReference(reference);
  const baseline=training[0];
  const scores=plan.v4.gains.map(gain=>({gain,...qualify('training',baseline,training[gain])}));
  const best=scores.filter(r=>r.passed).sort((a,b)=>a.effort-b.effort||a.gain-b.gain)[0];
  return {gain:best?.gain??0,scores};
}
