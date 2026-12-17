// Rejouer les huit virages sans passer l’option à Balance, puis avec false.
// Le banc ordinaire choisit toujours explicitement son contrôleur.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {fixedDynamics} from './compare-movement-stops.mjs';
import {fingerprint,gestureJobs,physicsConfig,readReport,sha} from './movement-report.mjs';

const root=new URL('../',import.meta.url);
const file='web/dist/balance.js';
const jobs=gestureJobs('highlights');

function record(result){
 return {ok:result.ok,fall:result.measurement.fall,applied:result.applied,
  trajectorySHA256:result.trajectorySHA256,resultSHA256:result.observerOffSHA256??sha(JSON.stringify(result))};
}

export function verifyActivation(report,before,after){
 assert.equal(report.measuredRevision,after.report.revision);
 assert.equal(report.measuredControllerSHA256,after.report.sources[file]);
 assert.match(report.controllerSHA256,/^[a-f0-9]{64}$/);
 assert.equal(report.inputsSHA256,fingerprint(jobs));
 assert.deepEqual(report.physics,after.report.physics);
 const expected=jobs.map(({id,job})=>{
  const reference=data=>{
   const row=data.rows.find(r=>r.id===id&&!r.assist);
   assert.deepEqual(row.job,job);
   assert(row.observerOffSHA256);
   return record(row);
  };
  return {id,job,default:reference(after),disabled:reference(before)};
 });
 assert.deepEqual(report.results,expected,'Le contrôleur par défaut ou le témoin diverge des mesures publiées');
}

// Relier le contrôleur du relief à la version activée, sans réécrire
// les empreintes des campagnes qui ont précédé ces changements.
export function terrainBuild(results,activation){
 const paths=['balance','balance-dynamics','pull-gait','terrain','terrain-walk'].map(name=>'web/dist/'+name+'.js');
 const sources=Object.fromEntries(paths.map(path=>[path,sha(read(new URL(path,root)))]));
 const dynamics=read(new URL('web/dist/balance-dynamics.js',root),'utf8');
 return {previousControllerSHA256:activation.controllerSHA256,flatTrials:2*results.length,
  resultsSHA256:fingerprint(results),sources,fixedDynamicsSHA256:fixedDynamics(dynamics)};
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const dir=fileURLToPath(new URL('docs/evidence/mouvement/',root));
 const before=readReport(join(dir,'avant')),after=readReport(join(dir,'apres'));
 const lab=await balanceLab();
 class WithoutOption extends lab.Controller{
  constructor(p,{adaptiveRecovery,...options}){super(p,options)}
 }
 const automatic={...lab,Controller:WithoutOption};
 const results=jobs.map(({id,job})=>({
  id,job,default:record(measureGesture(automatic,job,false,{trajectory:true})),
  disabled:record(measureGesture(lab,job,false,{trajectory:true,adaptiveRecovery:false})),
 }));
 const report={measuredRevision:after.report.revision,measuredControllerSHA256:after.report.sources[file],
  controllerSHA256:sha(read(new URL(file,root))),node:process.version,platform:process.platform,arch:process.arch,
  physics:physicsConfig(lab),inputsSHA256:fingerprint(jobs),results};
 verifyActivation(report,before,after);
 if(process.argv.includes('--terrain')){
  const activation=JSON.parse(read(join(dir,'activation.json')));
  verifyActivation(activation,before,after);
  console.log(JSON.stringify(terrainBuild(results,activation),null,2));
 }else console.log(JSON.stringify(report,null,2));
}
