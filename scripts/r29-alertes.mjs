// Diagnostic descriptif postérieur au gel. Ne recalcule et ne change aucun verdict.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const [root='..',out]=process.argv.slice(2);
const index=JSON.parse(fs.readFileSync('docs/evidence/r29.json'));
function bytes(file,hash){
  const b=fs.readFileSync(join(root,file));
  assert.equal(createHash('sha256').update(b).digest('hex'),hash,file);
  return b;
}
const audit=JSON.parse(bytes('Relecture.json',index.files['Relecture.json']));
const data=JSON.parse(bytes('Metriques.json',index.files['Metriques.json']));
const rows=[];
for (const {key,spec,summary:s,report:r} of data.results) {
  if (!index.results[key]||spec.policy!=='r29'||s['Sans préfixe au verdict']) continue;
  assert.equal(r.verdict,index.results[key].verdict);
  let outside=null,critical=null,window=null,run=0,n=0,stop=false,transfer=null;
  const fall=r.fall.fallenAt;
  for(let end=800;end<=4800;end+=800){
    const file=key+'/trace-'+end+'.json.gz';
    const block=JSON.parse(gunzipSync(bytes('essais/'+file,audit.files[file])));
    assert.equal(block.length,800);
    for(const {i,phase,abort,decision:d} of block) {
      if(abort||i>=(fall??4800))stop=true;
      if(stop||!d)continue;
      n++;
      if(phase==='Transfert')transfer??=i;
      if(d.outside)outside??=i;
      if(phase!=='Station'){run=0;continue}
      if(d.critical)critical??=i;
      run=d.critical?run+1:0;
      // Sous-ensemble de gardes du pas. Le secteur et la réponse mécanique restent à vérifier.
      if(run>=64&&d.best.post>0&&d.release>-.07&&!d.outside&&!d.ambiguous&&!d.best.collision)window??=i;
    }
  }
  const calmReject=r.verdict==='FAIL'&&!r.fall.observed&&!Object.keys(r.violations).length&&
    s['Calme final ms']>=2200&&s['DCM hors appuis ms']===0;
  rows.push({key,verdict:r.verdict,n,outside,fall,leadMs:outside!=null&&fall!=null?(fall-outside)*1.25:null,
    critical,window,transfer,calmReject,station:r.station.passed,trigger:r.trigger,dcmOutsideMs:s['DCM hors appuis ms']});
}
assert.equal(rows.length,71);
const count=f=>rows.filter(f).length;
const summary={runs:rows.length,falls:count(x=>x.fall!=null),warnings:count(x=>x.outside!=null),
  early:count(x=>x.leadMs>0),noDiagnostic:count(x=>!x.n),critical:count(x=>x.critical!=null),
  window:count(x=>x.window!=null),transfer:count(x=>x.transfer!=null),calmReject:count(x=>x.calmReject),
  stationRejected:count(x=>x.calmReject&&x.station),passOutsideDCM:count(x=>x.verdict==='PASS'&&x.dcmOutsideMs>0)};
console.log(summary);
console.table(rows.filter(x=>x.outside!=null||x.transfer!=null||x.window!=null));
if(out)fs.writeFileSync(out,JSON.stringify({summary,rows},null,2)+'\n',{flag:'wx'});
