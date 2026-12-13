// Reproduce only R26. No reuse of an old checkpoint or old browser report.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';

const base=process.argv[2];
assert(base,'Usage: node scripts/reprise-series.mjs NEW_DIRECTORY');
fs.mkdirSync(base);
function run(id,amp,side,release,resume='-') {
  const dir=join(base,id);
  const r=spawnSync(process.execPath,['scripts/reprise-run.mjs',dir,'recovery',String(amp),side,
    '10','6',resume,String(release)],{encoding:'utf8'});
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr);
  const s=JSON.parse(r.stdout);
  console.log(id,s.live,s.finalSHA,s.failures);
}
for(const [i,amp] of [0,.05,.15,.25,.25,1.8,.25,.25].entries()){
  run('F0'+(i+1),amp,i===4?'R':'L',i===6?1.6:i===7?2.2:3.8);
}
run('F04-reprise',.25,'L',3.8,join(base,'F04','checkpoint-9600.json.gz'));
