import {parentPort,workerData} from 'node:worker_threads';
import assert from 'node:assert/strict';
import {balanceLab} from '../check-balance.mjs';
import {plan,sha,simulateTrial} from './trial.mjs';
import {AdaptiveBalance} from '../../web/dist/adaptive-balance.js';
import {bodyXML,morphology} from '../../web/dist/morphology.js';
import {HandTrial} from '../../web/dist/hand-trial.js';

const lab=await balanceLab();
assert.equal(sha(lab.xml),plan.modelSHA256);
for(const [index,job] of workerData){
  const {settings,gain=0,body}=job;
  const {intent}=settings;
  const env=body?{mj:lab.mj,xml:bodyXML(lab.xml,body),body:morphology(body)}:
    gain||intent?{...lab,Controller:AdaptiveBalance,options:{armGain:gain,intent}}:lab;
  const result=simulateTrial(env,settings,intent?(p,s)=>new HandTrial(p,s):null);
  parentPort.postMessage([index,{settings,...result}]);
}
