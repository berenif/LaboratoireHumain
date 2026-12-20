// Exécuter depuis la racine après npm run build. Une ligne complète par entrée.
// Reprise dans le même dossier seulement avec les mêmes entrées et sources.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,existsSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {once} from 'node:events';
import {parseArgs} from 'node:util';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {balanceLab} from '../check-balance.mjs';
import {provenance,writeReport,fingerprint} from '../movement-report.mjs';
import {plan,protocol,fixedJobs,padJobs,read,sha} from './plan.mjs';

const common=['scripts/p1/run.mjs','scripts/p1/plan.mjs','scripts/p1/measure.mjs',
  'scripts/balance-cases.mjs','docs/evidence/p1/plan.json',
  'docs/evidence/coordination/protocol.json','docs/evidence/coordination/steering-protocol.json',
  ...['guided-balance','cmu-profile','coordination','gait-profile','terrain','terrain-walk']
    .map(f=>'web/dist/'+f+'.js')];

async function suite(name){
  if(['fixed','pad','getUp'].includes(name)){
    const jobs=name==='fixed'?fixedJobs():name==='pad'?padJobs():protocol.getUp.degrees.map(degrees=>({id:'getUp/'+degrees,degrees}));
    return {jobs,measure:(await import('./measure.mjs'))[name],files:[]};
  }
  assert(['terrain','symmetry','second','restart','similarity'].includes(name),'Série P1 inconnue');
  const mod=await import('./'+name+'.mjs');
  return {jobs:mod.jobs(),measure:mod.measure,files:['scripts/p1/'+name+'.mjs',...mod.files??[]]};
}

function save(path,data){
  const tmp=path+'.tmp';
  writeFileSync(tmp,JSON.stringify(data)+'\n');
  renameSync(tmp,path);
}

if(!isMainThread){
  const {name,indices,folder}=workerData;
  const {jobs,measure}=await suite(name);
  const lab=await balanceLab();
  for(const i of indices){
    const job=jobs[i],result=await measure(lab,job);
    const row={...job,result};
    const payload=JSON.stringify(row,(_,x)=>{
      assert(typeof x!=='number'||Number.isFinite(x),'Mesure non finie · '+job.id);
      return x;
    });
    save(join(folder,i+'.json'),{sha256:sha(payload),row});
    parentPort.postMessage(i);
  }
}else{
  const {positionals:[name,out],values}=parseArgs({allowPositionals:true,options:{
    workers:{type:'string',default:'4'},resume:{type:'boolean'},limit:{type:'string'}}});
  assert(name&&out,'node scripts/p1/run.mjs SÉRIE DOSSIER [--workers=4] [--resume] [--limit=2]');
  const {jobs,files}=await suite(name);
  const limit=Number(values.limit??jobs.length);
  assert(Number.isSafeInteger(limit)&&limit>0&&limit<=jobs.length);
  const n=Math.min(availableParallelism(),Number(values.workers),limit);
  assert(Number.isSafeInteger(n)&&n>0);
  const folder=join(out,name+'.parts'),prefix=join(out,name);
  mkdirSync(out,{recursive:true});
  assert(!existsSync(prefix+'.json')&&!existsSync(prefix+'.jsonl.gz'),'Journal déjà publié');
  const manifest=join(folder,'sources.json'),inputs=jobs.slice(0,limit);
  const info={name,plan:plan.id,complete:limit===jobs.length,...provenance(await balanceLab(),inputs,common.concat(files))};
  const {revision,...signature}=info;
  if(values.resume){
    const {revision:initial,...prior}=read(manifest);
    assert.deepEqual(signature,prior,'Entrées ou sources modifiées');
    info.revision=initial;
  }else{
    mkdirSync(folder);
    save(manifest,info);
  }
  const path=i=>join(folder,i+'.json');
  const check=i=>{
    const {sha256,row}=read(path(i)),{result,...job}=row;
    assert.equal(sha(JSON.stringify(row)),sha256);
    assert.deepEqual(job,inputs[i]);
    return row;
  };
  const batches=Array.from({length:n},()=>[]),pool=[];
  let todo=0;
  for(let i=0;i<limit;i++){
    if(existsSync(path(i)))check(i);
    else batches[todo++%n].push(i);
  }
  let count=limit-todo;
  console.error(name,count+'/'+limit,new Date().toISOString());
  try{
    await Promise.all(batches.filter(a=>a.length).map(async indices=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{name,indices,folder}});
      pool.push(w);
      w.on('message',()=>{if(++count%20===0)console.error(name,count+'/'+limit,new Date().toISOString())});
      const [code]=await once(w,'exit');
      assert.equal(code,0);
    }));
  }finally{await Promise.all(pool.map(w=>w.terminate()))}
  assert.equal(count,limit);
  assert.equal(fingerprint(inputs),info.inputsSHA256);
  for(const [file,hash] of Object.entries(info.sources))assert.equal(sha(readFileSync(file)),hash,file);
  writeReport(prefix,info,inputs.map((_,i)=>check(i)));
  console.error(name,'terminé',count,new Date().toISOString());
}
