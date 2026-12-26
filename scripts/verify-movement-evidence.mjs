// Relire l’ensemble des paires publiées, sans lancer de physique.
import assert from 'node:assert/strict';
import {existsSync,readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkStudyFile} from './study-sources.mjs';
import {readReport,gestureJobs,sha} from './movement-report.mjs';
import {verifyCampaign} from './verify-movement.mjs';
import {compareCampaigns} from './compare-movement.mjs';
import {fixedDynamics,verifyStops} from './compare-movement-stops.mjs';
import {verifyGuard} from './check-landing-guard.mjs';
import {verifyOrigin} from './check-movement-origin.mjs';
import {terrainBuild,verifyActivation} from './check-movement-default.mjs';
import {verifyPeriods} from './inspect-movement.mjs';
import {artifacts,verifyArtifacts} from './summarize-movement.mjs';

export const evidenceDir=fileURLToPath(new URL('../docs/evidence/mouvement/',import.meta.url));

export function verifyEvidence(dir=evidenceDir,checkBuild=false){
 const get=name=>readReport(join(dir,name));
 const json=name=>JSON.parse(read(join(dir,name+'.json')));
 const before=get('avant'),after=get('apres'),off=get('temoin');
 const validation=get('validation-avant'),adaptive=get('validation-apres'),walks=get('marches');
 const regression=compareCampaigns(before,after);
 const guard=json('frontiere');
 verifyGuard(before,after,guard);
 assert.deepEqual(regression,json('comparaison'));
 assert.equal(regression.series,'all');
 assert(Object.values(regression.criteria).every(Boolean),'Critères du disque non atteints');
 const grid=compareCampaigns(validation,adaptive);
 assert.deepEqual(grid,json('validation'));
 assert.equal(grid.series,'validation');
 assert(validation.report.directOnly&&adaptive.report.directOnly);
 const periods=get('periodes');
 const inspected=verifyPeriods(validation,adaptive,periods);
 verifyArtifacts(dir,artifacts(before,after,validation,adaptive,periods));
 const stop=verifyStops(walks);
 verifyOrigin(json('origine'),before,walks);
 assert.equal(stop.passed,2160);
 assert.equal(stop.identical,2160);
 for(const group of Object.values(stop.series)){
  assert.equal(group.afterSHA256,group.beforeSHA256);
  assert.equal(group.matchesArchiveContacts,true);
 }
 for(const path of ['web/dist/balance.js','web/dist/balance-dynamics.js']){
  assert.equal(walks.report.before.sources[path],before.report.sources[path]);
  assert.equal(walks.report.after.sources[path],after.report.sources[path]);
 }
 assert.equal(walks.report.after.revision,after.report.revision);
 assert.deepEqual(walks.report.physics,after.report.physics);
 // La version publiée a inversé la valeur par défaut après les campagnes.
 // Son journal relie les deux empreintes du contrôleur par 16 simulations.
 const activation=existsSync(join(dir,'activation.json'))?json('activation'):null;
 if(activation)verifyActivation(activation,before,after);
 if(checkBuild){
  const root=new URL('../',import.meta.url);
  const terrain=existsSync(join(dir,'terrain.json'))?json('terrain'):null;
  if(terrain){
   assert(activation,'Journal d’activation manquant');
   assert.deepEqual(terrainBuild(activation.results,activation),terrain,'Construction ou relecture du relief différente');
  }
  for(const source of [after.report,walks.report.after,guard,periods.report]){
   for(const [path,digest] of Object.entries(source.sources)){
    const updated=activation&&path==='web/dist/balance.js';
    if(updated)assert.equal(digest,activation.measuredControllerSHA256);
    if(terrain?.sources[path])assert.equal(digest,after.report.sources[path]);
    const expected=terrain?.sources[path]??(updated?activation.controllerSHA256:digest);
    checkStudyFile(path,sha(read(new URL(path,root))),expected);
   }
  }
  const code=read(new URL('web/dist/balance-dynamics.js',root),'utf8');
  assert.deepEqual(fixedDynamics(code),terrain?.fixedDynamicsSHA256??walks.report.after.fixedDynamicsSHA256);
 }

 // La désactivation explicite doit préserver les 560 trajectoires de V1.
 verifyCampaign(off);
 assert.equal(off.report.adaptiveRecovery,false);
 assert.equal(off.report.inputsSHA256,before.report.inputsSHA256);
 for(const [i,t] of off.rows.entries()){
  const {observerOffSHA256,...v1}=before.rows[i];
  assert.deepEqual(t,v1,'Trajectoire du témoin modifiée · '+t.id);
 }
 for(const trial of [after,off,validation,adaptive]){
  assert.match(trial.report.revision,/^[0-9a-f]{40}$/);
  assert.equal(trial.report.sourcesSHA256,after.report.sourcesSHA256);
  assert.equal(trial.report.revision,after.report.revision);
  assert.deepEqual(trial.report.physics,after.report.physics);
 }
 // Les huit entrées communes sont aussi des répétitions physiques. Les
 // comparer à l’octet près, puis les exclure du résultat inédit.
 const highlights=gestureJobs('highlights');
 const outcomes=[];
 for(const [original,sweep] of [[before,validation],[after,adaptive]]){
  assert.equal(sweep.report.observerPairs,582);
  outcomes.push(highlights.map(({id,job})=>{
   const full=original.rows.find(t=>t.id===id&&!t.assist);
   const item=sweep.rows.find(t=>JSON.stringify(t.job)===JSON.stringify(job));
   assert(item&&full);
   assert.deepEqual({...item,id},full,'Répétition divergente · '+id);
   return full.ok;
  }));
 }
 assert.deepEqual(outcomes[0],[false,true,true,false,false,true,false,false]);
 return {direct:regression.direct.after,assisted:regression.assisted.after,
  turnsAndMirrors:regression.turnsAndMirrors.after,highlights:outcomes,walking:stop.passed,
  validation:grid.direct.after,unseen:grid.unseen.after,unseenLost:grid.unseen.lost.length,
  guardPairs:guard.results.length,inspected,
  observerPairs:[before,after,validation,adaptive].reduce((n,t)=>n+t.report.observerPairs,guard.results.length)};
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const args=process.argv.slice(2);
 console.log(JSON.stringify(verifyEvidence(args.find(arg=>arg!=='--check-build'),args.includes('--check-build'))));
}
