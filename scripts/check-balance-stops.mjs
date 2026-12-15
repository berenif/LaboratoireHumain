// Après npm run build. Les JSON par essai vont sur stdout, le bilan sur stderr.
// node scripts/check-balance-stops.mjs --series=grid --workers=6
// node scripts/check-balance-stops.mjs --series=reserve --workers=6
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {availableParallelism} from 'node:os';
import {parseArgs} from 'node:util';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {balanceLab,simulate} from './check-balance.mjs';

function series(name){
  const indices=Array.from({length:360},(_,i)=>i);
  if(name==='reserve'){
    return indices.map(i=>({
      group:'reserve',degrees:i+.5,yaw:[0,37,90,180][i%4],
      newtons:35+5*(i%3),seconds:(3200+(137*i)%800)/800,
    }));
  }
  assert(name==='grid'||name==='anchors','--series=anchors|grid|reserve');
  const angles=name==='anchors'?[24,152,168]:indices;
  return [[35,5],[35,20],[45,5],[45,20]].flatMap(([newtons,seconds])=>
    angles.map(degrees=>({group:newtons+'N-'+seconds+'s',degrees,yaw:0,newtons,seconds})));
}

if(!isMainThread){
  const lab=await balanceLab();
  for(const {index,degrees,yaw,newtons,seconds} of workerData){
    const [result]=simulate(lab,[{degrees,newtons,seconds,sustained:true}],yaw);
    parentPort.postMessage({index,result});
  }
}else{
  const {values}=parseArgs({options:{
    series:{type:'string',default:'anchors'},workers:{type:'string',default:'4'},
  }});
  const jobs=series(values.series),requested=Number(values.workers);
  assert(Number.isSafeInteger(requested)&&requested>0,'--workers doit être un entier positif');
  const n=Math.min(availableParallelism(),requested,jobs.length);
  const workers=[],results=[],totals=new Map();
  let next=0;
  // Rétablir l’ordre des directions pour pouvoir comparer les empreintes,
  // quel que soit le nombre de cœurs. Conserver aussi les refus.
  function record({index,result}){
    assert.equal(result.degrees,jobs[index].degrees);
    assert(!results[index]&&index>=next);
    results[index]=result;
    while(results[next]){
      const job=jobs[next],r=results[next];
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
      const worker=new Worker(new URL(import.meta.url),{workerData:batch});
      workers.push(worker);
      worker.on('message',record);
      const [code]=await once(worker,'exit');
      assert.equal(code,0);
    }));
    assert.equal(next,jobs.length);
    for(const [group,{hash,...counts}] of totals)
      console.error(JSON.stringify({group,...counts,sha256:hash.digest('hex')}));
  }finally{
    await Promise.all(workers.map(worker=>worker.terminate()));
  }
}
