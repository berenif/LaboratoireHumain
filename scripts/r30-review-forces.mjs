// Vérifier les fichiers de C sans charger MuJoCo. La bande contient
// Fx, Fy, Fz en Float64 little-endian à partir de la prise, sans l'après.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {checkTrace} from './r30-review.mjs';

const [dir,out]=process.argv.slice(2);
assert(dir,'Indiquer le répertoire du calcul C.');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=f=>readFileSync(join(dir,f)),json=f=>JSON.parse(read(f+'.json'));
const {records,total,sources}=json('results'),plan=json('plan');
assert.deepEqual(plan.sources,sources);
assert.deepEqual(plan.plans,[[3,15,1.4,2.6],[15,27,1,2.4],[31,33,.5,2.2],[37,33,.5,3],[39,33,.5,3.8]]);
assert.deepEqual(plan.commands,['hold','transfer','step','auto','R30','place']);
assert.equal(records.length,20);
const refs=JSON.parse(readFileSync('docs/evidence/r30-A.json')).measures;
const rows=read('summary.csv').toString('utf8').trimEnd().split('\n');
assert.equal(rows.length,121);
let integrations=0,row=1;
const traces=[],expected=[];
for(const [n,cm,ramp,hold] of plan.plans)for(const hand of [16,13])for(const source of ['R29','R30'])
 expected.push({id:'A'+String(n+(hand===13?1:0)).padStart(2,'0'),hand,cm,ramp,hold,source});
assert.deepEqual(records.map(x=>x.job),expected);
for(const {job,original,runs} of records){
 const {id,source}=job,base=id+'-'+source;
 const tape=gunzipSync(read(base+'-forces.f64le.gz'));
 assert.equal(tape.byteLength,24*original.releaseAt);
 const force=sha(tape),ref=refs.find(r=>r.id===base);
 assert.equal(sha(tape),original.force);
 assert.equal(ref.trajectory,original.trajectory);
 assert.equal(ref.final,original.final);
 assert.deepEqual(runs.map(r=>r.job.policy),plan.commands);
 const donor=runs[source==='R29'?2:4];
 assert.deepEqual(original,donor);
 assert.equal(runs[4].release,runs[5].release);
 const results=[];
 for(const r of [original,...runs]){
  const name=base+'-'+(r===original?'source':r.job.policy);
  assert.deepEqual(r,json(name));
  assert.deepEqual(r.job,{...job,policy:r.job.policy,prep:2});
  assert.equal(r.start,original.start);assert.equal(r.force,force);
  // Les dix cas de C ont une cible strictement parallèle à +X.
  const bytes=read(name+'.csv.gz'),check=checkTrace(bytes,{...r,job:{...r.job,angle:0}});
  const csv=gunzipSync(bytes).toString('utf8').split('\n');
  for(let i=0;i<original.releaseAt;i++){
   const k=i*24;
   const norm=Math.hypot(tape.readDoubleLE(k),tape.readDoubleLE(k+8),tape.readDoubleLE(k+16));
   assert.equal(norm,Number(csv[i+1].split(',')[11]));
  }
  integrations+=r.numeric.checked;
  if(r===original){assert.equal(check.raw,ref.raw);continue}
  const f=r.flights.find(x=>x.peakMM>=8);
  assert.equal(rows[row++],[id,source,r.job.policy,+r.recovered,r.numeric.rejected,r.quietMS,r.fall,
    r.cut?.i,r.other?.i,r.saturationMS,r.overrunDeg,r.driftMM,r.peakGroundN,
    f?.peakMM,f?.advanceMM,r.changed].join(','));
  results.push({command:r.job.policy,separations:r.flights.length,recovered:r.recovered,
    refusals:r.numeric.rejected,raw:check.raw,trajectory:r.trajectory});
 }
 traces.push({id:base,force,start:original.start,releaseR30:runs[4].release,results});
}
assert.equal(integrations,total);assert.equal(total,873600);
const stats=Object.fromEntries(plan.commands.map((command,i)=>{
 const rows=records.map(r=>r.runs[i]);
 return [command,{recovered:rows.filter(r=>r.recovered).length,falls:rows.filter(r=>r.fall).length,
  separated:rows.filter(r=>r.flights.length).length,inconclusive:rows.filter(r=>!r.conclusive).length}];
}));
const paired=Object.fromEntries([0,1,2,3,5].map(i=>{
 const counts={gain:0,loss:0,tie:0,inconclusive:0};
 for(const {runs} of records){
  const [a,b]=[runs[i],runs[4]];
  counts[!a.conclusive||!b.conclusive?'inconclusive':a.recovered===b.recovered?'tie':b.recovered?'gain':'loss']++;
 }
 return [plan.commands[i],counts];
}));
const report={integrations,summary:sha(read('summary.csv')),stats,paired,traces};
if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({stats,paired}));
