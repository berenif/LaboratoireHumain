// Recalculate each verdict, then compare every trace and integration checkpoint.
// The browser qualification is a separate, mandatory acceptance command.
import fs from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {review} from './reprise-verdict.mjs';
import {checkReplay} from './reprise-acceptance.mjs';
import {ends} from './reprise-evidence.mjs';

const [fresh,archive]=process.argv.slice(2);
assert(fresh,'Usage: node scripts/reprise-compare.mjs NEW_DIRECTORY [HISTORICAL_DIRECTORY]');
const report={comparedToArchive:!!archive,physical:0,predictions:0,newIntegrationsHere:0,rows:[]};
for(const id of ['F01','F02','F03','F04','F05','F06','F07','F08','F04-reprise']){
  const dir=join(fresh,id),suffix=id==='F04-reprise';
  const json=f=>JSON.parse(fs.readFileSync(join(dir,f)));
  const ledger=json('ledger.json'),summary=json('summary.json');
  const row={id,live:ledger.live,finalSHA:summary.finalSHA,identicalIntervals:0,identicalNative:0};
  report.physical+=ledger.live;
  report.predictions+=ledger.predictions;
  if(!suffix){
    const result=review(dir);
    row.verdict=result.verdict;
    const dest=join(dir,'verdict.json');
    if(fs.existsSync(dest))assert.deepEqual(JSON.parse(fs.readFileSync(dest)),result);
    else fs.writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    if(archive){
      const witness=review(join(archive,id));
      assert.deepEqual(witness,JSON.parse(fs.readFileSync(join(archive,id,'verdict.json'))));
      row.sameVerdict=JSON.stringify(witness)===JSON.stringify(result);
    }
  }
  if(archive){
    const unpack=(base,file)=>gunzipSync(fs.readFileSync(join(base,id,file)));
    for(const n of ends){
      if(suffix&&n<=9600)continue;
      const name='trace-'+n+'.json.gz',cp='checkpoint-'+n+'.json.gz';
      const original=unpack(archive,name),sample=unpack(fresh,name);
      if(original.equals(sample))row.identicalIntervals+=JSON.parse(original).length;
      else (row.differentTraces??=[]).push(n);
      const native=base=>JSON.parse(unpack(base,cp)).native;
      if(native(archive)===native(fresh))row.identicalNative++;
      else (row.differentStates??=[]).push(n);
    }
  }
  report.rows.push(row);
}
checkReplay(fresh);
report.exactReplay=true;
if(archive)report.repeated=report.rows.every(r=>r.identicalIntervals===r.live&&r.sameVerdict!==false&&
  r.identicalNative===(r.id==='F04-reprise'?4:17));
console.log(JSON.stringify(report,null,2));
if(report.repeated===false)process.exitCode=1;
