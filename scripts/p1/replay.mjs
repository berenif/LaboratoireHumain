// Recalculer une ou plusieurs entrées sans publier de nouveau journal.
// Un identifiant de paire renvoie à toutes ses conditions expérimentales.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {balanceLab} from '../check-balance.mjs';
import {fingerprint} from '../movement-report.mjs';
import {definition,load} from './read.mjs';
import {journals} from './repeat-report.mjs';

export async function selection(ids){
  assert(ids.length,'Usage · npm run replay:p1 -- long/4-5 [autres identifiants]');
  assert.equal(new Set(ids).size,ids.length,'Identifiant répété');
  const index=new Map();
  // Le diagnostic des séparations est rattaché à la même entrée que « second ».
  for(const name of journals.filter(k=>k!=='flights')){
    const {jobs,measure}=await definition(name);
    for(const [i,job] of jobs.entries()){
      assert(!index.has(job.id),'Identifiant ambigu · '+job.id);
      index.set(job.id,{name,i,job,measure});
    }
  }
  return ids.map(id=>{
    assert(index.has(id),'Identifiant P1 inconnu · '+id);
    return index.get(id);
  });
}

export async function replay(ids,report=()=>{}){
  const trials=await selection(ids),lab=await balanceLab();
  const series=new Map(),receipts=[];
  for(const {name,i,job,measure} of trials){
    if(!series.has(name))series.set(name,await load(name));
    const expected=series.get(name)[i];
    const result=await measure(lab,job);
    const sha256=fingerprint([{...job,result}]);
    assert.equal(sha256,fingerprint([expected]),'Relecture différente · '+job.id);
    const receipt={name,id:job.id,sha256};
    receipts.push(receipt);
    report(receipt);
  }
  return receipts;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  await replay(process.argv.slice(2),({name,id,sha256})=>
    console.log('Ligne reproduite à l’identique ·',name,'·',id,'· SHA-256',sha256));
}
