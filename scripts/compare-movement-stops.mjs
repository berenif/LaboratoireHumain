// Journaux du banc prescrit. L’option --adaptive ne modifie aucun champ
// historique. Conserver les lignes entières pour recomposer chaque empreinte.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {cases} from './balance-cases.mjs';
import {balanceLab} from './check-balance.mjs';
import {checkTrial,groups,fingerprints} from './verify-balance-evidence.mjs';
import {fingerprint,physicsConfig,readReport,revision,sha,writeReport} from './movement-report.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const archive=JSON.parse(read(join(root,'docs/evidence/balance-360.json')));
const sets=['grid','reserve','long'];

function readRuns(dir,extension='out'){
 return sets.flatMap(name=>read(join(dir,'stops-'+name+'.'+extension),'utf8').trimEnd().split(/\r?\n/).map(line=>JSON.parse(line)));
}

export function pairedStops(before,after,contacts){
 assert.equal(before.length,after.length,'Nombre de marches différent');
 if(contacts)assert.equal(contacts.length,before.length,'Nombre de relevés de contact différent');
 return before.map(({result,...job},i)=>{
  const {result:other,...input}=after[i];
  assert.deepEqual(input,job,'Marche non appariée · '+i);
  const same=JSON.stringify(result)===JSON.stringify(other);
  const row={job,before:result,identical:same,...(same?{}:{after:other})};
  if(contacts){
   const {slip,...command}=contacts[i];
   assert.deepEqual(command,job,'Contact non apparié · '+i);
   row.slip=slip;
  }
  return row;
 });
}

export function stopResults(rows){
 const results={trials:rows.length,passed:0,identical:0,requestedTicks:0,series:{}};
 let index=0;
 for(const name of sets){
  const before=[],after=[],contacts=[],jobs=cases(name),inputsSHA256=fingerprint(jobs);
  assert.equal(archive.series[name].casesSHA256,inputsSHA256);
  for(const job of jobs){
   const row=rows[index++];
   assert.deepEqual(row?.job,job,'Entrée inattendue · '+name+' · '+index);
   assert.equal(typeof row.identical,'boolean');
   assert.equal(row.identical,row.after===undefined);
   const a=row.before,b=row.identical?a:row.after;
   for(const r of [a,b]){
    assert.equal(r.degrees,job.degrees);
    assert(Math.abs(r.walking.meanN-job.newtons)<1e-7&&Math.abs(r.walking.peakN-job.newtons)<1e-7);
   }
   before.push({...job,result:a});
   after.push({...job,result:b});
   if(row.slip){
    checkTrial(job,b,row.slip);
    contacts.push({...job,slip:row.slip});
   }
   results.identical+=Number(row.identical);
   results.passed+=Number(b.walking.continuous&&b.stop.ok&&!b.fall);
   results.requestedTicks+=Math.round(job.seconds*800);
  }
  const reference=archive.series[name].candidate.sha256;
  const group=results.series[name]={inputsSHA256,before:groups(before),after:groups(after),
   beforeSHA256:fingerprint(before),afterSHA256:fingerprint(after)};
  assert.equal(group.beforeSHA256,reference.physics,'Journal initial différent · '+name);
  if(contacts.length){
   assert.equal(contacts.length,jobs.length);
   group.contactsSHA256=fingerprint(contacts);
   group.matchesArchiveContacts=group.contactsSHA256===reference.contact;
  }
  assert.deepEqual(group.before,archive.series[name].groups.candidate,
   'Le contrôleur de départ ne reproduit pas les mesures archivées · '+name);
 }
 assert.equal(index,rows.length);
 return results;
}

function source(dir,adaptiveRecovery){
 const sources=fingerprints(dir);
 const dynamics=read(join(dir,'web/dist/balance-dynamics.js'),'utf8');
 return {revision:revision(dir),adaptiveRecovery,sourcesSHA256:sha(JSON.stringify(sources)),sources,
  fixedDynamicsSHA256:fixedDynamics(dynamics)};
}

// Dans ce fichier, seules les préférences de posture sont réglables.
// Épingler aussi les tâches des appuis et le problème contraint, depuis
// les variables de base flottante jusqu’à la saturation des 21 commandes.
export function fixedDynamics(code){
 const begin=code.indexOf('    const torso=orientation(1);');
 const end=code.indexOf('    const n=N+6*stance.length;');
 assert(begin>0&&end>begin,'Limites de la tâche de posture introuvables');
 return {support:sha(code.slice(0,begin)),constraints:sha(code.slice(end))};
}

export function verifyStops({report,rows}){
 assert.equal(report.before.adaptiveRecovery,false);
 assert.equal(report.after.adaptiveRecovery,true);
 for(const entry of [report.before,report.after]){
  assert.match(entry.revision,/^[0-9a-f]{40}$/);
  assert.equal(entry.sourcesSHA256,sha(JSON.stringify(entry.sources)));
  for(const field of ['support','constraints'])assert.match(entry.fixedDynamicsSHA256[field],/^[0-9a-f]{64}$/);
 }
 assert.deepEqual(report.before.fixedDynamicsSHA256,report.after.fixedDynamicsSHA256,'Calcul des appuis ou contraintes modifiés');
 for(const [file,hash] of Object.entries(report.before.sources)){
  if(!['web/dist/balance.js','web/dist/balance-dynamics.js','scripts/check-balance-stops.mjs','scripts/check-balance.mjs'].includes(file))
   assert.equal(report.after.sources[file],hash,file);
 }
 assert.equal(report.physics.hz,800);
 assert.equal(report.physics.version,'3.17.0');
 assert.equal(report.inputsSHA256,fingerprint(rows.map(r=>r.job)));
 const result=stopResults(rows);
 assert.deepEqual(result,report.results);
 return result;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const {values:v}=parseArgs({options:Object.fromEntries(['reference','before','after','contacts','out','check'].map(k=>[k,{type:'string'}]))});
 if(!v.check){
  assert(v.reference&&v.before&&v.after&&v.out,'Préciser --reference, --before, --after et --out, ou --check');
  const rows=pairedStops(readRuns(v.before),readRuns(v.after),v.contacts&&readRuns(v.contacts,'slip'));
  const report={before:source(v.reference,false),after:source(root,true),node:process.version,
   platform:process.platform,arch:process.arch,physics:physicsConfig(await balanceLab()),
   inputsSHA256:fingerprint(rows.map(r=>r.job)),results:stopResults(rows)};
  verifyStops({report,rows});
  writeReport(v.out,report,rows);
 }
 const {series,...summary}=verifyStops(readReport(v.check??v.out));
 const contacts=Object.values(series).map(s=>s.matchesArchiveContacts);
 console.log(JSON.stringify({...summary,contacts}));
 if(summary.passed!==summary.trials)process.exitCode=1;
}
