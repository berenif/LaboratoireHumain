// Une répétition technique ne double aucun effectif. Conserver séparément
// l’identité du calcul, celle des lignes et celle du conteneur gzip.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {directory,read,sha} from './plan.mjs';
import {writeArtifact} from '../write-movement-file.mjs';

export const journals=['fixed','pad','getUp','similarity','terrain','symmetry','second','flights','restart'];
export function receipt(dir,files){
  const metadata={},data={},gzip={},tests={};
  const source=(k,r)=>{
    const {node,platform,arch,revision,inputsSHA256,sourcesSHA256}=r;
    metadata[k]={node,platform,arch,revision,inputsSHA256,sourcesSHA256};
  };
  for(const name of journals){
    const r=read(join(dir,name+'.json'));
    source(name,r);
    data[name]={count:r.records.count,sha256:r.records.sha256};
    gzip[name]=sha(readFileSync(join(dir,r.records.file)));
  }
  const q=read(join(dir,'qualification.json'));
  source('qualification',q);
  for(const t of q.suites)tests[t.controller]={counts:t.counts,sha256:t.sha256};
  const products=Object.fromEntries(Object.entries(files).filter(([k])=>k==='results.json'||k.endsWith('.csv'))
    .map(([k,value])=>[k,sha(value)]));
  return {metadata,data,gzip,tests,products};
}

export function differences(a,b){
  const delta={};
  for(const key of ['metadata','data','gzip','tests','products']){
    assert.deepEqual(Object.keys(a[key]),Object.keys(b[key]));
    delta[key]=Object.keys(a[key]).filter(k=>{
      if(key!=='metadata')return JSON.stringify(a[key][k])!==JSON.stringify(b[key][k]);
      return ['sourcesSHA256','inputsSHA256'].some(name=>a[key][k][name]!==b[key][k][name]);
    });
  }
  return delta;
}

export function verifyRepeat(proof,files){
  const {primary,repeat,delta}=proof;
  assert.deepEqual(primary,receipt(directory,files));
  assert.deepEqual(delta,differences(primary,repeat));
  for(const [run,expected] of [[primary,'v24.22.3'],[repeat,'v22.13.0']]){
    for(const value of Object.values(run.metadata)){
      assert.equal(value.node,expected);
      assert.equal(value.arch,'x64');
      assert.equal(value.platform,'linux');
    }
  }
  for(const key of ['metadata','data','tests','products']){
    assert.deepEqual(delta[key],[],'Répétition divergente · '+key);
  }
  return delta;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv.length===4,'node scripts/p1/repetition.mjs DOSSIER_DE_REPRISE SORTIE.json');
  const {collect}=await import('./verify.mjs');
  const dir=process.argv[2];
  const primary=receipt(directory,(await collect(directory,directory,false)).files);
  const repeat=receipt(dir,(await collect(dir,directory,false)).files);
  const delta=differences(primary,repeat);
  writeArtifact(process.argv[3],JSON.stringify({primary,repeat,delta},null,2)+'\n');
  console.log('Différences de la répétition',delta);
}
