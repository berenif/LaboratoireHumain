// Re-reading a historical run requires the actual archived records. The
// fingerprint is independent of the directory name and of verdict.json.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {verifySources as verifyBytes,originalWriter} from './reprise-sources.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
// Git can convert line endings on checkout. For auxiliary text files only,
// reconstruct candidate byte sequences explicitly. The source ledger and
// the reference physics, controller, numerical audit and writer stay exact.
export function verifySources(sources){
  if(sources?.['scripts/reprise-run.mjs']===originalWriter)return verifyBytes(sources);
  const copy={...sources};
  for(const name of ['reprise-sources','pull-step-restoration','pull-horizon-contract','pull-direct-qr','pull-stance-geometry']){
    const f='scripts/'+name+'.mjs',bytes=fs.readFileSync(new URL('../'+f,import.meta.url));
    const lf=bytes.toString('utf8').replaceAll('\r\n','\n');
    const forms=[lf,lf.replaceAll('\n','\r\n')];
    if(name==='reprise-sources')forms.push(lf.replace(/\n$/,'\r\n'));
    if(forms.some(s=>sha(s)===copy[f]))copy[f]=sha(bytes);
  }
  return verifyBytes(copy);
}
// From the verified 407-entry manifest of 2026-12-13. SHA256(JSON([name, SHA256]...))
// sorted by filename. The browser has its own check in reprise-acceptance.
const original=new Set([
  'fe2492b7ba8126141c8c268e09eefcd108a77e912f606d8b95cc41520d3c719d',
  '05b2cb08e433c3301cd37598d99132f3bfdffaf1def15f11a14bf859e096eba8',
  'dece5f5fbcb9d0aa30b68c86fd5b0a47f000a5a861aa294a4a2172d4e24f4288',
  '52e33b99979c69106af4e3812c6b2c16acd7eabdd9b7f1bfc032196becef3e6a',
  '452da83930468859ee53d79f3fcce31e34bd8d7ec603a4c38fafe27bbcf7cb9f',
  '0735e981663a9f76bd245da0e43bd5b46df8aa4471a3877209075bfe1dce6ea4',
  '5728d5b92d65292f77c55ccad545bbea59d12222cea84b34d5753ee2824f9451',
  '7a63c4cae6a352106ab23c3fd43d561428b959bfbcf1ca5446dd7d7258e07174',
  'a3fd51de2da84929bbe2e42d0bba80e93f527bfc138f72869af2efe0dac6a033'
]);

export const ends=[800,1600,2400,3200,4000,4800,5600,6400,7200,8000,8240,8800,9600,10400,11200,12000,12800];
export function checkBundle(dir,ledger) {
  const historical=verifySources(ledger.config.sources);
  const names=['controller.js','samples.json','summary.json'];
  const suffix=ledger.resume!==null;
  for(const n of ends)if(!suffix||n>9600)names.push('trace-'+n+'.json.gz','checkpoint-'+n+'.json.gz');
  if(fs.existsSync(join(dir,'numeric-fault.json.gz'))){
    names.push('numeric-fault.json.gz');
    if(historical)names.push('exact.json','impact.json');
  }
  if(historical)names.push('ledger.json');
  const files=names.sort().map(f=>[f,sha(fs.readFileSync(join(dir,f)))]);
  if(historical)assert(original.has(sha(JSON.stringify(files))),'unrecognized or corrupt historical R26 evidence');
  else assert.deepEqual(ledger.files,Object.fromEntries(files),'missing or corrupt R26 evidence');
  return historical;
}
