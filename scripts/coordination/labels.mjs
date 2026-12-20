// Recherche distincte après la première sélection. Garder les groupes et
// le code de conversion déjà signés. Les seules nouvelles entrées sont
// les descriptions où une minuscule précède une majuscule.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {parseBVH,identify,selection,evidence,protocolSHA256} from './bvh.mjs';
import {independent} from './convert.mjs';
import {humanoid} from './kinematics.mjs';
import {convert,bank} from './cycles.mjs';
import {directory,read,sha,plan,protocol} from '../p1/plan.mjs';
import {writeArtifact} from '../write-movement-file.mjs';

const file=directory+'/running-labels.json',prior=directory+'/run-candidates.json';
export const labels=read(file);
const matches=new RegExp(plan.coordination.additionalCMU,'i');
const separateWords=new RegExp(labels.separator,'g');
export const newLabel=text=>!matches.test(text)&&matches.test(text.replace(separateWords,'$1 $2'));

export function candidates(root){
  const {rows,supplement}=selection(root,/./);
  const old=supplement.filter(t=>matches.test(t.description));
  const extra=supplement.filter(t=>newLabel(t.description));
  assert.deepEqual(extra.map(t=>t.id),labels.additional);
  assert(extra.every(t=>t.gait==='run'));
  return {all:[...rows,...old,...extra],extra};
}

export const metadata=({summary,flat,audit,split,duplicateOf,...entry})=>entry;
export function assign(extra){
  assert.equal(sha(readFileSync(directory+'/plan.json')),labels.planSHA256);
  assert.equal(sha(readFileSync(prior)),labels.priorAuditSHA256);
  const primary=read(evidence+'/cmu-manifest.json').rows;
  const previous=read(prior).rows;
  const assigned=independent(primary,[...previous,...extra].map(metadata));
  const clean=({summary,flat,audit,...entry})=>entry;
  assert.deepEqual(assigned.slice(0,previous.length),previous.map(clean),'Nouveau lien vers le développement');
  return assigned.slice(previous.length);
}

async function screen(root,entries){
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  assert.equal(revision,protocol.cmu.revision);
  const target=await humanoid();
  const rows=assign(entries.map(t=>identify(root,t))),accepted=[];
  for(const entry of rows){
    const original=git('rev-parse','HEAD:'+entry.path);
    assert.equal(git('hash-object','--no-filters',entry.path),original,entry.id);
    if(entry.split!=='validation')continue;
    const bvh=parseBVH(readFileSync(join(root,entry.path)));
    assert.equal(bvh.sha256,entry.sha256);
    const {summary,flat,audit,cycles}=convert(bvh,entry,target,plan.coordination.extension);
    Object.assign(entry,{summary,flat,audit});
    accepted.push(...cycles);
  }
  const sources=Object.fromEntries([file,prior,'scripts/coordination/labels.mjs',
    ...Object.keys(read(directory+'/references.json').sources)].map(k=>[k,sha(readFileSync(k))]));
  return {id:labels.id,protocolSHA256,revision,sources,criteria:plan.coordination.extension,
    rows,bank:bank(target,'validation',accepted)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values,positionals:[root,out]}=parseArgs({allowPositionals:true,options:{paths:{type:'boolean'}}});
  assert(root&&(out||values.paths),'node scripts/coordination/labels.mjs RACINE_CMU SORTIE.json | --paths');
  const {all,extra}=candidates(root);
  if(values.paths)console.log(['/*','!/*/',...all.map(e=>'/'+e.path)].join('\n'));
  else{
    const report=await screen(root,extra);
    writeArtifact(out,JSON.stringify(report,null,2)+'\n');
    console.log('Prises',extra.length,'· cycles conservés',report.bank.cycles.length);
  }
}
