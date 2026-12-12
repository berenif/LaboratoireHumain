// Offline cross-review only. Run after collecting the F series, browser and resume.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {review} from './reprise-verdict.mjs';
const root=process.argv[2]||'../preuves';
const read=file=>fs.readFileSync(join(root,file));
const json=file=>JSON.parse(read(file));
const rows=[];
for(let i=1;i<=8;i++){
 const id='F0'+i, result=review(join(root,id));
 assert.deepEqual(result,json(id+'/verdict.json'));
 const meta=json(id+'/ledger.json').config;
 for(const [f,digest] of Object.entries(meta.sources))
   assert.equal(createHash('sha256').update(fs.readFileSync(f)).digest('hex'),digest,f);
 assert.equal(meta.tolerance,1e-14);
 assert.equal(result.amp,[0,.05,.15,.25,.25,1.8,.25,.25][i-1]);
 assert.equal(result.side,i===5?'R':'L');
 assert.equal(result.release.at,[null,3040,3040,3040,3040,3040,1280,1760][i-1]);
 rows.push({id,verdict:result.verdict,fall:result.fall.observed,numericFailures:result.numeric.failed});
}
const browser=json('navigateur/browser.json');
assert(browser.passed&&browser.errors.length===0);
const checkpoint=JSON.parse(gunzipSync(read('F04/checkpoint-12800.json.gz')));
const native=Buffer.from(checkpoint.native,'base64');
const calibrated=browser.runs[0];
assert.equal(calibrated.live,12800);
assert.equal(calibrated.finalQ.length,28);assert.equal(calibrated.finalV.length,27);
[...calibrated.finalQ,...calibrated.finalV].forEach((value,i)=>assert.equal(value,native.readDoubleLE(8*(1+i))));
assert.equal(json('F04-reprise/summary.json').live,3200);
assert.equal(json('F04-reprise/summary.json').finalSHA,json('F04/summary.json').finalSHA);
for(const n of [10400,11200,12000,12800]){
 const name='/trace-'+n+'.json.gz';
 assert(read('F04'+name).equals(read('F04-reprise'+name)));
}
const passed=rows.every(r=>r.id==='F06'?r.fall&&!r.numericFailures:r.verdict==='PASS');
console.log(JSON.stringify({passed,rows,exactReplay:true,browserMatches:true,newSteps:0},null,2));
if(!passed)process.exitCode=1;
