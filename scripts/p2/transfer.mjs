// Complément exploratoire après les trois études du protocole.
// Garder le réglage de V5 identique quel que soit le corps.
import assert from 'node:assert/strict';
import {balanceLab} from '../check-balance.mjs';
import {plan,sha,pulls,simulateTrial} from './trial.mjs';
import {writer} from './study.mjs';
import {bodyXML,morphology} from '../../web/dist/morphology.js';
import {AdaptiveBalance} from '../../web/dist/adaptive-balance.js';
import {HandTrial} from '../../web/dist/hand-trial.js';

const save=writer(process.argv[2]??'outputs/p2-transfer');
const {mj,xml}=await balanceLab();
assert.equal(sha(xml),plan.modelSHA256);
const series={};
for(const id of plan.walk.bodies.slice(1)){
  const body=morphology(id);
  const model=bodyXML(xml,id);
  const rows=[];
  for(const settings of pulls('development')){
    const env={mj,xml:model,body,Controller:AdaptiveBalance,options:{intent:settings.intent}};
    rows.push({settings,...simulateTrial(env,settings,(p,s)=>new HandTrial(p,s))});
  }
  series[id]=rows;
  console.log(id,rows.length,'essais terminés');
}
save('transfer',series);
