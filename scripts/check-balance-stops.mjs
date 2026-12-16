// Après npm run build. Les JSON par essai vont sur stdout, le bilan sur stderr.
// node scripts/check-balance-stops.mjs --series=grid --workers=6
// node scripts/check-balance-stops.mjs --series=long --workers=6 --slip-out=long-slip.jsonl
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openSync,closeSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {availableParallelism} from 'node:os';
import {parseArgs} from 'node:util';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {cases} from './balance-cases.mjs';
import {SlipMeter} from './balance-slip.mjs';
import {balanceLab,simulate} from './check-balance.mjs';

if(!isMainThread){
  const lab=await balanceLab();
  for(const {index,degrees,yaw,newtons,seconds} of workerData.batch){
    const observer=workerData.slip?new SlipMeter(Math.round(800*seconds)):null;
    const [result]=simulate(lab,[{degrees,newtons,seconds,sustained:true,observer}],yaw,
      {adaptiveRecovery:workerData.adaptive});
    parentPort.postMessage({index,result,slip:observer?.result()});
  }
}else{
  const {values}=parseArgs({options:{
    series:{type:'string',default:'anchors'},workers:{type:'string',default:'4'},
    'slip-out':{type:'string'},round:{type:'string',default:'0'},list:{type:'boolean'},adaptive:{type:'boolean'},
  }});
  const jobs=cases(values.series,Number(values.round)),requested=Number(values.workers);
  assert(Number.isSafeInteger(requested)&&requested>0,'--workers doit être un entier positif');
  if(values.list){
    for(const job of jobs)console.log(JSON.stringify(job));
    process.exitCode=0;
  }else await run(jobs,requested,values['slip-out'],!!values.adaptive);
}

async function run(jobs,requested,path,adaptive){
  const n=Math.min(availableParallelism(),requested,jobs.length);
  const workers=[],results=[],totals=new Map();
  const fd=path===undefined?null:openSync(path,'wx');
  let next=0;
  // Rétablir l’ordre des directions pour pouvoir comparer les empreintes,
  // quel que soit le nombre de cœurs. Conserver aussi les refus.
  function record({index,result,slip}){
    assert.equal(result.degrees,jobs[index].degrees);
    assert(!results[index]&&index>=next);
    results[index]={result,slip};
    while(results[next]){
      const job=jobs[next],{result:r,slip}=results[next];
      if(fd!==null)writeFileSync(fd,JSON.stringify({...job,slip})+'\n');
      results[next++]=null;
      if(!totals.has(job.group))totals.set(job.group,{
        trials:0,walks:0,stops:0,falls:0,hash:createHash('sha256'),
      });
      const total=totals.get(job.group);
      total.trials++;
      total.walks+=Number(r.walking.continuous);
      total.stops+=Number(r.stop.ok);
      total.falls+=Number(r.fall);
      total.hash.update(JSON.stringify(r)+'\n');
      console.log(JSON.stringify({...job,result:r}));
      if(!r.walking.continuous||!r.stop.ok)process.exitCode=1;
    }
  }
  try{
    const batches=Array.from({length:n},()=>[]);
    jobs.forEach((job,index)=>batches[index%n].push({...job,index}));
    await Promise.all(batches.map(async batch=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{batch,slip:fd!==null,adaptive}});
      workers.push(worker);
      worker.on('message',record);
      const [code]=await once(worker,'exit');
      assert.equal(code,0);
    }));
    assert.equal(next,jobs.length);
    for(const [group,{hash,...counts}] of totals)
      console.error(JSON.stringify({group,...counts,sha256:hash.digest('hex')}));
  }finally{
    if(fd!==null)closeSync(fd);
    await Promise.all(workers.map(worker=>worker.terminate()));
  }
}
