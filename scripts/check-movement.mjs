// Après npm run build. Une paire de mesures par entrée avec --check-observer.
// Le verdict du geste reste celui de check-pad, y compris les chutes.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import {availableParallelism} from 'node:os';
import {parseArgs} from 'node:util';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {gestureJobs,provenance,sha,summarizeGestures,summary,writeReport} from './movement-report.mjs';

if(!isMainThread){
 const lab=await balanceLab();
 const {adaptiveRecovery}=workerData;
 for(const {index,id,assist,job} of workerData.batch){
  const {movement,...result}=measureGesture(lab,job,assist,{trajectory:true,diagnostics:true,adaptiveRecovery});
  let observerOffSHA256;
  if(workerData.check){
   const plain=measureGesture(lab,job,assist,{trajectory:true,adaptiveRecovery});
   assert.deepEqual(result,plain,'Observation intrusive · '+id);
   observerOffSHA256=sha(JSON.stringify(plain));
  }
  parentPort.postMessage({index,row:{id,assist,job,...result,movement,observerOffSHA256}});
 }
}else{
 const {values}=parseArgs({options:{
  series:{type:'string',default:'all'},workers:{type:'string',default:'4'},out:{type:'string'},
  direct:{type:'boolean'},'check-observer':{type:'boolean'},adaptive:{type:'boolean'},
 }});
 const {series,out}=values,check=!!values['check-observer'],adaptiveRecovery=!!values.adaptive;
 assert(out&&!existsSync(out+'.json')&&!existsSync(out+'.jsonl.gz'),'Préfixe de sortie --out absent ou déjà utilisé');
 const jobs=gestureJobs(series);
 const trials=(values.direct?[false]:[false,true]).flatMap(assist=>jobs.map(t=>({...t,assist})));
 const requested=Number(values.workers);
 assert(Number.isSafeInteger(requested)&&requested>0,'Nombre de travailleurs invalide');
 const n=Math.min(availableParallelism(),requested,trials.length);
 const manifest=provenance(await balanceLab(),trials,['scripts/check-movement.mjs']);
 const workers=[],batches=Array.from({length:n},()=>[]),rows=[];
 trials.forEach((job,index)=>batches[index%n].push({...job,index}));
 let count=0;
 try{
  await Promise.all(batches.map(async batch=>{
   const w=new Worker(new URL(import.meta.url),{workerData:{batch,check,adaptiveRecovery}});
   workers.push(w);
   w.on('message',({index,row})=>{
    assert(!rows[index]&&row.id===trials[index].id&&row.assist===trials[index].assist);
    rows[index]=row;
    if(++count%20===0)console.error(count+'/'+trials.length);
   });
   const [code]=await once(w,'exit');
   assert.equal(code,0);
  }));
 }finally{await Promise.all(workers.map(w=>w.terminate()))}
 assert.equal(count,trials.length);
 const results=summarizeGestures(rows);
 writeReport(out,{...manifest,series,directOnly:!!values.direct,adaptiveRecovery,observerPairs:check?count:0,results},rows);
 console.log(JSON.stringify({series,...summary(rows),observerPairs:check?count:0}));
}
