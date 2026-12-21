import assert from 'node:assert/strict';
import {balanceCriteria} from '../../web/dist/balance-meter.js';
import {plan} from './plan.mjs';
import {hashPattern,integer,flag,magnitude} from './read.mjs';

export const feet=[7,10];
const {hz}=plan;
export function checkSteps(r,duration){
  assert.match(r.trajectory,hashPattern);
  assert.equal(r.ticks,duration+4*hz);
  for(const field of ['calm','drift','postDrift','excursion','peak'])magnitude(r[field]);
  for(const field of ['stop','walk','fall','other'])flag(r[field]);
  if(r.calm>=1)assert(Math.abs(4-r.calm-r.quiet)<1e-10&&r.quiet!=null);
  else assert.equal(r.quiet,null);
  assert(feet.includes(r.peakFoot));
  assert.deepEqual(r.checks,balanceCriteria(r));
  for(const category of ['walk','stop']){
    const checks=Object.values(r.checks[category]);
    checks.forEach(flag);
    assert.equal(r[category],checks.every(Boolean),category);
  }
  let loaded=-1;
  for(const step of r.placements){
    const {foot,lift,touch,advance,travel}=step;
    assert(feet.includes(foot));
    integer(lift,0,r.ticks-1);
    integer(touch,lift+40,r.ticks-1);
    integer(step.loaded,Math.max(loaded,touch+40),r.ticks);
    loaded=step.loaded;
    assert(travel>=.03&&Math.abs(advance)<=travel+1e-10);
  }
  const last=r.placements.at(-1);
  assert.equal(r.lastLift,last?(last.lift-duration)/hz:null);
  const partial=r.placements.filter(s=>s.lift<duration);
  assert.equal(r.walking.alternating,partial.length>=2&&partial.every((s,i)=>i===0||s.foot!==partial[i-1].foot));
  const times=[0,...partial.filter(s=>s.advance>=.02).map(s=>s.lift),duration];
  assert.equal(r.walking.advancing,times.length-2);
  assert.equal(r.walking.maxGap,Math.max(...times.slice(1).map((t,i)=>t-times[i]))/hz);
  for(const v of Object.values(r.solver))integer(v,0,r.ticks);
}
