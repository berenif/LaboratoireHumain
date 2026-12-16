// Comparer les sorties brutes de la révision de départ aux deux archives.
// La relecture compacte reconstruit les mêmes octets à partir de V1 et
// des paires de marche, sans avoir besoin du répertoire de travail initial.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {fingerprints} from './verify-balance-evidence.mjs';
import {padSeries} from './pad-cases.mjs';
import {cases} from './balance-cases.mjs';
import {gestureJobs,legacyRow,revision,physicsConfig,sha,fingerprint,jsonLines} from './movement-report.mjs';

const archive=file=>JSON.parse(read(new URL('../docs/evidence/'+file+'.json',import.meta.url)));
const walks=['grid','reserve','long'];
const suffix=assist=>assist?'assist':'direct';
const highlights=gestureJobs('highlights');
const load=(root,file)=>import(pathToFileURL(resolve(root,'scripts',file+'.mjs')).href);

function originalResults(get){
 const disc=archive('gestes-disque'),balance=archive('balance-360');
 const initial=get('first-eight');
 assert.deepEqual(initial.map(r=>r.job),highlights.map(t=>t.job));
 assert.deepEqual(initial.map(r=>r.ok),[false,true,true,false,false,true,false,false]);
 const firstEight={measurements:fingerprint(initial),inputs:fingerprint(initial.map(t=>t.job)),
  results:initial.map(({job,applied,measurement,ok},i)=>({id:highlights[i].id,
   delayS:job.delay,angleDeg:job.to,applied,fall:measurement.fall,ok}))};
 const groups={};
 for(const assist of [false,true]){
  const queries=disc[assist?'aide':'direct'].series;
  const group=groups[suffix(assist)]={};
  for(const series of padSeries){
   const rows=get(series+'-'+suffix(assist));
   const jobs=rows.map(t=>t.job),ref=queries[series];
   assert.deepEqual(jobs,gestureJobs(series).map(t=>t.job));
   assert(rows.every(t=>t.assist===assist));
   assert.equal(fingerprint(jobs),ref.inputs);
   assert.equal(fingerprint(rows),ref.measurements);
   if(!assist&&series==='turns')assert.deepEqual(rows.filter((r,i)=>highlights.some(t=>t.id==='turns/'+i)),initial);
   group[series]={trials:rows.length,passed:rows.filter(t=>t.ok).length,falls:rows.filter(t=>t.measurement.fall).length,
    inputs:ref.inputs,measurements:ref.measurements};
  }
 }
 const stops={};
 for(const series of walks){
  const rows=get('stops-'+series),jobs=rows.map(({result,...job})=>job),ref=balance.series[series];
  assert.deepEqual(jobs,cases(series));
  assert(rows.every(({result:r})=>r.walking.continuous&&r.stop.ok&&!r.fall));
  assert.equal(fingerprint(jobs),ref.casesSHA256);
  assert.equal(fingerprint(rows),ref.candidate.sha256.physics);
  stops[series]={trials:rows.length,inputs:ref.casesSHA256,measurements:ref.candidate.sha256.physics};
 }
 return {firstEight,...groups,stops};
}

export function verifyOrigin(origin,before,walking){
 const initial=walking.report.before;
 assert.equal(origin.revision,initial.revision);
 assert.equal(origin.sourcesSHA256,sha(JSON.stringify(origin.sources)));
 for(const [file,hash] of Object.entries(initial.sources))assert.equal(origin.sources[file],hash,file);
 for(const file of ['scripts/pad-cases.mjs','web/dist/push-pad.js'])
  assert.equal(origin.sources[file],before.report.sources[file],file);
 assert.deepEqual(origin.physics,before.report.physics);
 const groups=new Map([['first-eight',[]]]);
 for(const r of before.rows){
  const key=r.id.split('/')[0]+'-'+suffix(r.assist);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(legacyRow(r));
  if(!r.assist&&highlights.some(t=>t.id===r.id))groups.get('first-eight').push(legacyRow(r));
 }
 let i=0;
 for(const name of walks){
  const n=cases(name).length;
  groups.set('stops-'+name,walking.rows.slice(i,i+n).map(r=>({...r.job,result:r.before})));
  i+=n;
 }
 assert.equal(i,walking.rows.length);
 assert.deepEqual(originalResults(key=>groups.get(key)),origin.results);
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const {values:v}=parseArgs({options:{reference:{type:'string'},runs:{type:'string'},out:{type:'string'},highlights:{type:'boolean'}}});
 assert(v.reference,'Indiquer le répertoire construit du contrôleur de départ');
 const {balanceLab}=await load(v.reference,'check-balance');
 const lab=await balanceLab();
 if(v.highlights){
  const {measureGesture}=await load(v.reference,'check-pad');
  const {padCases}=await load(v.reference,'pad-cases');
  for(const {id,job} of highlights){
   assert.deepEqual(job,padCases('turns')[Number(id.split('/')[1])]);
   console.log(JSON.stringify({assist:false,job,...measureGesture(lab,job,false)}));
  }
 }else{
  assert(v.runs&&v.out,'Indiquer les journaux initiaux et le fichier de sortie');
  const sources=fingerprints(v.reference);
  for(const name of ['scripts/check-pad.mjs','scripts/pad-cases.mjs','web/dist/balance-meter.js','web/dist/push-pad.js'])
   sources[name]=sha(read(join(v.reference,name)));
  const results=originalResults(name=>{
   const text=read(join(v.runs,name+'.out'),'utf8');
   const rows=text.trimEnd().split(/\r?\n/).map(line=>JSON.parse(line));
   assert.equal(sha(text),sha(jsonLines(rows)),'Sortie brute différente · '+name);
   return rows;
  });
  const report={revision:revision(v.reference),physics:physicsConfig(lab),node:process.version,platform:process.platform,
   arch:process.arch,sources,sourcesSHA256:sha(JSON.stringify(sources)),results};
  assert.match(report.revision,/^[0-9a-f]{40}$/);
  writeFileSync(v.out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(report.revision,results.firstEight.measurements);
 }
}
