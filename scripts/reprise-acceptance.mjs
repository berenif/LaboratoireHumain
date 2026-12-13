// Offline cross-review only. Run after collecting the F series, browser and resume.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {review} from './reprise-verdict.mjs';
import {checkBundle} from './reprise-evidence.mjs';
import {originalWriter} from './reprise-sources.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
export function meetsContract(id,r){
  if(!/^F0[1-8]$/.test(id)||r?.objectiveMet!==true||r?.issues?.length!==0||r.limits?.length!==0||
    !Array.isArray(r.issues)||!Array.isArray(r.limits)||r.release?.passed!==true||r.release.peakN!==0||
    r.numeric?.passed!==true||r.numeric.failed!==0||r.mode!=='recovery'||r.live!==12800||r.predictions!==0)return false;
  const n=Number(id[2]);
  if(r.amp!==[0,.05,.15,.25,.25,1.8,.25,.25][n-1]||r.side!==(n===5?'R':'L')
    ||r.release.at!==[null,3040,3040,3040,3040,3040,1280,1760][n-1])return false;
  if(id==='F06')return r.verdict==='FALL_OBSERVED'&&r.passed===false&&r.fall?.observed===true;
  return r.verdict==='PASS'&&r.passed===true&&r.fall?.observed===false&&r.final?.passed===true;
}

export function checkReplay(root){
  const read=f=>fs.readFileSync(join(root,f));
  const json=f=>JSON.parse(read(f));
  const ledger=json('F04-reprise/ledger.json'),summary=json('F04-reprise/summary.json');
  assert(ledger.complete===true&&ledger.live===3200&&ledger.predictions===0&&ledger.cap===12800
    &&typeof ledger.resume==='string'&&ledger.resume.length>0&&ledger.error===undefined);
  assert.deepEqual(ledger.config,json('F04/ledger.json').config);
  assert.equal(ledger.resumeSHA,sha(read('F04/checkpoint-9600.json.gz')));
  checkBundle(join(root,'F04-reprise'),ledger);
  assert(summary.partial===true&&summary.qualified===false&&summary.live===3200&&summary.predictions===0);
  assert.equal(summary.finalSHA,json('F04/summary.json').finalSHA);
  for(const n of [10400,11200,12000,12800]){
    for(const pattern of ['trace-','checkpoint-']){
      const name='/'+pattern+n+'.json.gz';
      assert(read('F04'+name).equals(read('F04-reprise'+name)),name);
    }
  }
}

export function checkBrowser(browser,native){
  assert(browser.passed===true&&browser.predictions===0);
  assert.deepEqual(browser.errors,[]);
  assert.deepEqual(browser.runs.map(r=>r.kind),['calibre','souris']);
  for(const r of browser.runs){
    assert(r.fallen===false&&r.phases.includes('Avancée')&&Number.isFinite(r.finalSpeed)&&r.finalSpeed>=0
      &&r.finalSpeed<.03&&Number.isFinite(r.peakSampledN)&&r.peakSampledN>8);
    assert(r.finalQ.length===28&&r.finalV.length===27&&[...r.finalQ,...r.finalV].every(Number.isFinite));
  }
  const calibrated=browser.runs[0];
  assert.equal(calibrated.live,12800);
  [...calibrated.finalQ,...calibrated.finalV].forEach((value,i)=>assert.equal(value,native.readDoubleLE(8*(1+i))));
}

export function acceptance(root){
  const read=f=>fs.readFileSync(join(root,f));
  const json=f=>JSON.parse(read(f));
  const rows=[];
  let passed=true;
  const meta=json('F04/ledger.json').config;
  for(let i=1;i<=8;i++){
    const id='F0'+i,result=review(join(root,id)),c=json(id+'/ledger.json').config;
    assert.deepEqual(result,json(id+'/verdict.json'));
    assert.deepEqual(c.sources,meta.sources);
    assert.equal(c.node,meta.node);
    if(!meetsContract(id,result))passed=false;
    rows.push({id,verdict:result.verdict,fall:result.fall.observed,numericFailures:result.numeric.failed});
  }
  const file=read('navigateur/browser.json');
  if(meta.sources['scripts/reprise-run.mjs']===originalWriter)
    assert.equal(sha(file),'747c429b856d400df6c01b0346d91e3ad1ba857ef380113268e1a2c3e5f7d1ca');
  const checkpoint=JSON.parse(gunzipSync(read('F04/checkpoint-12800.json.gz')));
  checkBrowser(JSON.parse(file),Buffer.from(checkpoint.native,'base64'));
  checkReplay(root);
  return {passed,rows,exactReplay:true,browserMatches:true,newSteps:0};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {
    const report=acceptance(process.argv[2]||'../preuves');
    console.log(JSON.stringify(report,null,2));
    if(!report.passed)process.exitCode=1;
  }catch(error){
    console.log(JSON.stringify({passed:false,verdict:'INCONCLUSIVE',error:String(error),newSteps:0},null,2));
    process.exitCode=1;
  }
}
