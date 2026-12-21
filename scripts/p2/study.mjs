import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {walks,pulls,plan} from './trial.mjs';
import {requireReference,fit,qualify} from './learn.mjs';

export async function run(jobs){
  const n=Math.min(3,availableParallelism(),jobs.length);
  const results=[],entries=Array.from(jobs.entries());
  let done=0;
  await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{
      workerData:entries.filter(([j])=>j%n===i)
    });
    worker.on('message',([index,result])=>{
      results[index]=result;
      if(++done%6===0||done===jobs.length)console.log(done+'/'+jobs.length);
    });
    worker.once('error',reject);
    worker.once('exit',code=>code===0?resolve():reject(Error('Arrêt du banc P2 · '+code)));
  })));
  return results;
}

export async function train(reference,save){
  requireReference(reference);
  const jobs=walks('training');
  const gains=plan.v4.gains;
  const rows=await run(gains.flatMap(gain=>jobs.map(settings=>({settings,gain}))));
  const training=Object.fromEntries(gains.map((g,i)=>[g,rows.slice(i*jobs.length,(i+1)*jobs.length)]));
  const model=fit(reference,training);
  save('training',training);
  save('model',model);
  console.log('Gain figé',model.gain);
  if(!model.gain)return;
  const reserved=walks('validation');
  const trials=await run([0,model.gain].flatMap(gain=>reserved.map(settings=>({settings,gain}))));
  const validation={base:trials.slice(0,reserved.length),candidate:trials.slice(reserved.length)};
  save('validation',validation);
  console.log(qualify('validation',validation.base,validation.candidate));
}

export function writer(folder){
  if(existsSync(join(folder,'reference.json')))throw Error('Choisir un nouveau répertoire pour la répétition');
  mkdirSync(folder,{recursive:true});
  return (key,data)=>writeFileSync(join(folder,key+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
}

export async function compareBodies(reference,save){
  requireReference(reference);
  const ids=plan.walk.bodies.slice(1),jobs=walks('reference');
  const rows=await run(ids.flatMap(body=>jobs.map(settings=>({settings,body}))));
  const groups=Object.fromEntries(ids.map((id,i)=>[id,rows.slice(i*jobs.length,(i+1)*jobs.length)]));
  save('bodies',groups);
}

export async function compareHands(split,save){
  const rows=await run(pulls(split).map(settings=>({settings})));
  save('hands-'+split,rows);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const save=writer(process.argv[2]??'outputs/p2-study');
  const reference=await run(walks('reference').map(settings=>({settings})));
  save('reference',reference);
  await train(reference,save);
  await compareBodies(reference,save);
  await compareHands('development',save);
  await compareHands('validation',save);
}
