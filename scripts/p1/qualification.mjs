import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {balanceLab} from '../check-balance.mjs';
import {provenance,fingerprint} from '../movement-report.mjs';
import {protocol,read,sha} from './plan.mjs';

export const command=read('package.json').scripts['test:balance'];
assert(command.startsWith('node --test '));
export const tests=command.slice('node --test '.length).split(' ');
assert(tests.every(s=>/^tests\/[a-z-]+\.test\.mjs$/.test(s)));
export const extra=[...tests,'scripts/p1/qualification.mjs','scripts/p1/test-guided.mjs','scripts/p1/test-resolution.mjs',
  'scripts/p1/plan.mjs','scripts/compare-balance-stops.mjs','scripts/balance-cases.mjs','scripts/verify-balance-evidence.mjs',
  'web/mujoco/balance-getup.js','web/mujoco/local-getup/slow.js',
  ...['walk-trial','terrain','terrain-walk','guided-balance','cmu-profile','coordination','gait-profile'].map(n=>'web/dist/'+n+'.js')];

// Conserver tous les intitulés, l'ordre et les verdicts. Le temps et les
// diagnostics de TAP ne font pas partie de la comparaison des deux suites.
export function parseTap(tap){
  const cases=Array.from(tap.matchAll(/^(not ok|ok) (\d+) - (.+)$/gm),([,status,id,name])=>({
    id:Number(id),name,passed:status==='ok'
  }));
  const counts=Object.fromEntries(Array.from(tap.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm),
    ([,key,value])=>[key,Number(value)]));
  assert.equal(counts.tests,protocol.require.balanceTests);
  assert.equal(counts.tests,cases.length);
  assert.equal(counts.pass,cases.filter(r=>r.passed).length);
  assert.equal(counts.fail,cases.filter(r=>!r.passed).length);
  for(const key of ['cancelled','skipped','todo'])assert.equal(counts[key],0,key);
  cases.forEach((test,i)=>assert.equal(test.id,i+1));
  assert.match(tap,new RegExp('^1\\.\\.'+counts.tests+'$','m'));
  return {counts,cases,sha256:fingerprint(cases)};
}

function run(args){
  const r=spawnSync(process.execPath,args,{encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:16*1024*1024});
  if(r.error)throw r.error;
  assert(r.signal==null);
  return r;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dir=process.argv[2];
  assert(dir,'node scripts/p1/qualification.mjs DOSSIER');
  mkdirSync(dir,{recursive:true});
  const file=join(dir,'qualification.json');
  assert(!existsSync(file));
  const info=provenance(await balanceLab(),tests,extra),suites=[];
  for(const controller of ['Balance','GuidedBalance']){
    const pre=controller==='Balance'?[]:['--import','./scripts/p1/test-guided.mjs'];
    const check=run([...pre,'--input-type=module','-e',
      "import {balanceLab} from './scripts/check-balance.mjs';console.log((await balanceLab()).Controller.name)"]);
    assert.equal(check.status,0);
    assert.equal(check.stdout.trim(),controller);
    console.error(controller,'début',new Date().toISOString());
    const args=[...pre,'--test','--test-concurrency=1','--test-reporter=tap',...tests];
    const {stdout,status}=run(args);
    writeFileSync(join(dir,controller+'.tap'),stdout,{flag:'wx'});
    const summary=parseTap(stdout);
    assert.equal(status,summary.counts.fail?1:0);
    suites.push({controller,args,status,...summary});
    console.error(controller,summary.counts,new Date().toISOString());
  }
  assert.deepEqual(...suites.map(s=>s.cases.map(t=>t.name)));
  for(const [name,digest] of Object.entries(info.sources))assert.equal(sha(readFileSync(name)),digest,name);
  writeFileSync(file,JSON.stringify({...info,command,suites},null,2)+'\n',{flag:'wx'});
}
