// Après relecture des CSV originaux. Une ligne par séparation continue.
// Les intervalles sont indexés depuis la prise, hors préparation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const [a,b,c,dir]=process.argv.slice(2);
assert(dir,'Fournir les trois dossiers A, B, C et une destination neuve.');
mkdirSync(dir);
const sha=data=>createHash('sha256').update(data).digest('hex');
for(const [set,source] of [['A',a],['B',b],['C',c]]){
 const check=JSON.parse(readFileSync('docs/evidence/r30-'+set+'.json'));
 const input=JSON.parse(readFileSync(join(source,'results.json')));
 assert.equal(sha(readFileSync(join(source,'summary.csv'))),check.summary);
 const rows=input.results??input.records.flatMap(record=>record.runs);
 const events=['id,source,commande,refus_numeriques,pied,debut_i,fin_exclue_i,garde_max_mm,avance_mm,distance_mm,charge_bilaterale_i'];
 const loads=['id,source,commande,refus_numeriques,debut_i,fin_exclue_i'];
 const index=check.measures??check.traces.flatMap(x=>x.results);
 assert.deepEqual(rows.map(r=>r.trajectory),index.map(r=>r.trajectory));
 for(const r of rows){
  const prefix=[r.job.id,r.job.source??'ressort',r.job.policy,r.numeric.rejected];
  for(const f of r.flights)events.push([...prefix,f.body===10?'G':'D',f.start,f.end,f.peakMM,f.advanceMM,f.travelMM,f.bothAt].join(','));
  for(const l of r.loads)loads.push([...prefix,l.start,l.end].join(','));
 }
 for(const [name,lines] of [['vols',events],['charges',loads]]){
  const file='r30-'+set+'-'+name+'.csv',raw=lines.join('\n')+'\n';
  writeFileSync(join(dir,file),raw,{flag:'wx'});
  console.log(file,lines.length-1,sha(raw));
 }
}
