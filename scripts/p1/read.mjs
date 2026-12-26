import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {balanceLab} from '../check-balance.mjs';
import {checkStudyFile,checkStudySources} from '../study-sources.mjs';
import {readReport,provenance,fingerprint,mean} from '../movement-report.mjs';
import {fixedJobs,padJobs,protocol,plan,sha,directory} from './plan.mjs';

export const hashPattern=/^[\da-f]{64}$/;
export const sum=values=>values.reduce((a,b)=>a+b,0);
export const count=(rows,predicate)=>rows.filter(predicate).length;
export const unique=items=>Array.from(new Set(items));
export const numbers=items=>unique(items).sort((a,b)=>a-b);
export function groups(rows,key,compute){
  const all=Map.groupBy(rows,key);
  return Object.fromEntries([...all].map(([key,part])=>[key,compute(part)]));
}
export function distribution(items){
  const a=items.filter(Number.isFinite).sort((a,b)=>a-b);
  const mid=Math.floor(a.length/2);
  return {n:a.length,min:a[0]??null,median:a.length%2?a[mid]:a.length?(a[mid-1]+a[mid])/2:null,
    mean:mean(a),max:a.at(-1)??null};
}
export function integer(n,lo=0,hi=Number.MAX_SAFE_INTEGER){
  assert(Number.isSafeInteger(n)&&n>=lo&&n<=hi,'Compteur hors limites · '+n);
}
export function magnitude(x){assert(Number.isFinite(x)&&x>=0,'Mesure négative ou non finie · '+x)}
export function flag(x){assert.equal(typeof x,'boolean')}
export function checkSources(sources){
  for(const [name,hash] of Object.entries(sources)){
    assert(/^(?:package-lock\.json|(?:web|docs|scripts|tests|rust)\/[a-zA-Z0-9._/-]+)$/.test(name)&&!name.includes('..'));
    checkStudyFile(name,sha(readFileSync(name)),hash);
  }
}
let engine;
export async function checkProvenance(report,inputs,extra){
  engine??=await balanceLab();
  const expected=provenance(engine,inputs,extra);
  checkStudySources(expected.sources,report.sources);
  assert.equal(report.sourcesSHA256,sha(JSON.stringify(report.sources)),'Empreinte des sources');
  for(const field of ['inputsSHA256','physics'])assert.deepEqual(report[field],expected[field],field);
  assert(report.revision===null||/^[\da-f]{40}$/.test(report.revision));
  assert(report.platform&&report.arch&&report.node);
}
const common=['scripts/p1/run.mjs','scripts/p1/plan.mjs','scripts/p1/measure.mjs',
  'scripts/balance-cases.mjs','docs/evidence/p1/plan.json',
  'docs/evidence/coordination/protocol.json','docs/evidence/coordination/steering-protocol.json',
  ...['guided-balance','cmu-profile','coordination','gait-profile','terrain','terrain-walk']
    .map(f=>'web/dist/'+f+'.js')];
const builtins={fixed:fixedJobs,pad:padJobs,
  getUp:()=>protocol.getUp.degrees.map(degrees=>({id:'getUp/'+degrees,degrees}))};

export function checkRows(rows,jobs){
  assert.equal(rows.length,jobs.length,'Journal incomplet');
  assert.equal(unique(jobs.map(x=>x.id)).length,jobs.length,'Identifiants non uniques');
  for(const [i,row] of rows.entries()){
    const {result,...input}=row;
    assert.deepEqual(input,jobs[i],'Entrée déplacée ou modifiée · '+jobs[i].id);
    assert(result&&typeof result==='object','Résultat absent · '+input.id);
  }
}

export async function definition(name){
  const extra=common.slice();
  if(Object.hasOwn(builtins,name)){
    const measurements=await import('./measure.mjs');
    return {jobs:builtins[name](),measure:measurements[name],extra};
  }
  assert(['second','terrain','restart','similarity','symmetry'].includes(name));
  const mod=await import('./'+name+'.mjs');
  extra.push('scripts/p1/'+name+'.mjs',...mod.files);
  return {jobs:mod.jobs(),measure:mod.measure,extra};
}

export async function load(name,dir=directory){
  const {jobs,extra}=await definition(name);
  const {report,rows}=readReport(dir+'/'+name);
  assert.equal(report.name,name);
  assert.equal(report.plan,plan.id);
  assert.equal(report.complete,true,'Sous-ensemble de diagnostic');
  assert.equal(report.records.file,name+'.jsonl.gz');
  assert.equal(report.records.sha256,fingerprint(rows),'Journal JSONL non canonique');
  checkRows(rows,jobs);
  await checkProvenance(report,jobs,extra);
  return rows;
}

// Un échec scientifique est un résultat valide du lecteur. Une preuve absente
// reste indéterminée, même lorsque les essais disponibles réussissent tous.
export function rule(actual,op,expected){
  const absent=actual==null||expected==null;
  assert(['=','<','<=','>=','>'].includes(op));
  if(!absent){
    if(op==='='&&typeof expected==='boolean')flag(actual);
    else assert(Number.isFinite(actual)&&Number.isFinite(expected));
  }
  const pass=absent?null:op==='='?actual===expected:op==='<'?actual<expected:
    op==='<='?actual<=expected:op==='>'?actual>expected:actual>=expected;
  return {actual:actual??null,op,expected:expected??null,pass};
}
export function decisions(criteria){
  const values=Object.values(criteria).map(r=>r.pass);
  assert(values.length&&values.every(x=>x===true||x===false||x===null));
  return values.includes(false)?'failed':values.includes(null)?'unavailable':'passed';
}
