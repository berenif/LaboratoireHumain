// Le mode par défaut ne modifie aucun fichier. --out produit une nouvelle
// lecture. Les journaux du simulateur et les BVH ont chacun leur racine.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {readReport} from '../movement-report.mjs';
import {plan,protocol,directory,read,sha} from './plan.mjs';
import {load,unique} from './read.mjs';
import {inventoryReport} from './inventory-report.mjs';
import {references} from './references.mjs';
import {similarity} from './compare.mjs';
import {testResults,fixedResults,padResults,recoveryResults,recovered,criteria} from './criteria.mjs';
import {terrainResults} from './terrain-report.mjs';
import {symmetryResults} from './symmetry-report.mjs';
import {secondResults} from './second-report.mjs';
import {flightResults} from './flight-report.mjs';
import {restartResults,historyResults} from './restart-report.mjs';
import {journals,verifyRepeat} from './repeat-report.mjs';

const published=['plan.json','scope.json','archives.json','history94.json','references-node22.json',
  'second-supplement.json','restart-supplement.json','running-labels.json','running-screen.json'];
const human=['references.json','run-candidates.json','cmu-development.json.gz','cmu-extension.json.gz'];

function cell(value){
  if(value==null)return '';
  assert(['string','number','boolean'].includes(typeof value));
  if(typeof value==='number')assert(Number.isFinite(value));
  const s=String(value);
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
}
export function csv(rows){
  assert(rows.length>0);
  const keys=unique(rows.flatMap(r=>Object.keys(r)));
  return keys.join(',')+'\n'+rows.map(r=>keys.map(k=>cell(r[k])).join(',')+'\n').join('');
}

// Une même commande peut donner plusieurs allures, références ou poses.
// Contrôler la clé telle qu’elle sera lue dans le CSV, après conversion en texte.
const tableKeys={
  physics:['id'],commands:['id','gait'],pairs:['sample','id','gait','foot','index','subject'],
  example:['controller','kind','key','start'],terrain:['id'],symmetry:['id','condition'],
  placements:['id','condition','rank'],second:['id','condition'],flights:['id','foot','lift'],
  restart:['id','condition']
};
export function tableCSV(name,rows){
  assert(Object.hasOwn(tableKeys,name),'Tableau inconnu · '+name);
  const seen=new Set();
  for(const row of rows){
    const values=tableKeys[name].map(k=>cell(row[k]));
    assert(!values.includes(''),'Clé de ligne incomplète · '+name);
    const key=values.join(',');
    assert(!seen.has(key),'Clé de ligne répétée · '+name+' · '+key);
    seen.add(key);
  }
  return csv(rows);
}

export function measurements(trials){
  const result=[];
  for(const t of trials){
    const {id,body,speedMS,forceN,disabledIdentical}=t;
    for(const gait of t.stats){
      const row={id,body,speedMS,forceN,disabledIdentical,...gait};
      for(const [i,mode] of t.verdicts.entries()){
        const {controller,phases,contacts,saturation,...values}=mode;
        for(const [k,v] of Object.entries(values))row[k+(i?'B':'A')]=v;
      }
      result.push(row);
    }
  }
  return result;
}

export function physics(rows){
  const pass=r=>r.recovery?recovered(r):r.ok??(r.walk&&r.stop);
  const details=(r,k)=>({
    ['walk'+k]:r.walk,['steady'+k]:r.steady,['nonfoot'+k]:r.nonfoot,
    ['steps'+k]:r.steps,['firstFoot'+k]:r.first,
    ['quietS'+k]:r.quietS,['lastLiftS'+k]:r.lastLift,
    ['driftM'+k]:r.drift,['postDriftM'+k]:r.postDrift,['excursionM'+k]:r.excursion,
    ['appliedTicks'+k]:r.applied,['peakMm'+k]:r.peak,['unavailableTicks'+k]:r.unavailable,
    ['recoveryQuietS'+k]:r.recovery?.quietS,['recoveryFalls'+k]:r.recovery?.falls,
    ['recoveryRises'+k]:r.recovery?.rises
  });
  return rows.map(({id,job,degrees,assist,result:[a,b,d]})=>({
    id,group:id.split('/')[0],degrees:job?.degrees??degrees,
    yawDeg:job?.degrees!=null?job.yaw:null,yawRad:assist!=null?job.yaw:null,
    forceN:job?.newtons??job?.force??protocol.getUp.newtons,seconds:job?.seconds??job?.duration??protocol.getUp.seconds,
    assist,from:job?.from,to:job?.to,delayS:job?.delay,turnS:job?.turn,
    preparationS:job?.start??2,initialN:job?.initial,rateHz:job?.rate,
    passA:pass(a),passB:pass(b),fallsA:a.falls,fallsB:b.falls,risesA:a.rises,risesB:b.rises,
    stopA:a.stop,stopB:b.stop,guidedTicks:b.active,ticksA:a.ticks,ticksB:b.ticks,
    requestedTicks:assist==null?null:Math.round(job.duration*plan.hz),
    appliedDeltaTicks:assist==null?null:b.applied-a.applied,
    ...details(a,'A'),...details(b,'B'),
    sameAB:a.trajectory===b.trajectory,disabledIdentical:a.trajectory===d.trajectory,
    trajectoryA:a.trajectory,trajectoryB:b.trajectory,trajectoryOff:d.trajectory
  }));
}

export async function collect(logs=directory,cmu=directory,repeat=logs===directory&&cmu===directory){
  const banks=await references(cmu);
  const comparison=similarity(await load('similarity',logs),banks);
  const tests=await testResults(logs);
  const prior=readReport('docs/evidence/mouvement/marches').rows;
  const fixed=await load('fixed',logs),pad=await load('pad',logs),getUp=await load('getUp',logs);
  const terrain=terrainResults(await load('terrain',logs));
  const symmetry=await symmetryResults(await load('symmetry',logs),prior);
  const secondRows=await load('second',logs),second=secondResults(secondRows);
  const flights=await flightResults(secondRows,logs);
  const recoveryRows=await load('restart',logs),restart=restartResults(recoveryRows);
  restart.overview.history94=historyResults(recoveryRows);
  const data={tests,fixed:fixedResults(fixed,prior),turns:padResults(pad),recovery:recoveryResults(getUp),
    similarity:comparison.overview};
  const results={id:plan.id,criteria:criteria(data),references:banks.stats,...data,terrain:terrain.overview,
    symmetry:symmetry.overview,second:second.overview,flights:flights.overview,restart:restart.overview,archives:inventoryReport()};
  const tables={terrain:terrain.table,symmetry:symmetry.table,placements:symmetry.placements,second:second.table,flights:flights.table,restart:restart.table,
    pairs:comparison.links,example:comparison.events,commands:measurements(comparison.overview.trials),
    physics:physics([...fixed,...pad,...getUp])};
  const files={
    'results.json':JSON.stringify(results,null,2)+'\n',
    ...Object.fromEntries(Object.entries(tables).map(([k,rows])=>[k+'.csv',tableCSV(k,rows)]))
  };
  const input=(folder,name)=>[name,sha(readFileSync(join(folder,name)))];
  const hashes=Object.fromEntries([
    ...published.map(f=>input(directory,f)),...human.map(f=>input(cmu,f)),
    input(logs,'qualification.json'),...journals.flatMap(n=>[input(logs,n+'.json'),input(logs,n+'.jsonl.gz')]),
    ...Object.entries(files).map(([name,value])=>[name,sha(value)])
  ]);
  if(repeat){
    verifyRepeat(read(directory+'/repetition.json'),files);
    hashes['repetition.json']=input(directory,'repetition.json')[1];
  }
  files['hashes.json']=JSON.stringify(hashes,null,2)+'\n';
  return {results,files,tables};
}

export function checkPublished(files){
  for(const [name,value] of Object.entries(files)){
    assert.equal(sha(readFileSync(join(directory,name))),sha(value),'Résultat publié différent · '+name);
  }
  assert.deepEqual(read(directory+'/hashes.json'),JSON.parse(files['hashes.json']));
}

export function printVerdicts(r){
  const lines=group=>Object.entries(group).map(([k,v])=>k+' '+(v.pass==null?'?':v.pass?'OK':'ÉCHEC')).join(' · ');
  for(const [category,rules] of Object.entries({primary:r.criteria.checks,steering:r.criteria.supplemental,assisted:r.criteria.aid})){
    console.log(category,lines(rules));
  }
  for(const [k,g] of Object.entries(r.similarity.primary)){
    console.log(k,g.decision,lines(g.coverage),lines(g.metrics));
  }
  console.log('Promotion du profil',r.criteria.promote?'oui':'non');
  console.log('Terrains',r.terrain.total.n,'+ témoins',r.terrain.controls.length,'· symétrie',r.symmetry.n,
    '· second pas',r.second.inputs,'· reprise',r.restart.inputs);
  console.log('Archives vérifiées',r.archives.recoverable,'· pièces de traction indisponibles',
    r.archives.pull.filter(p=>!p.available).length);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values:{out,logs,cmu}}=parseArgs({options:{
    out:{type:'string'},logs:{type:'string',default:directory},cmu:{type:'string',default:directory}
  }});
  const {results,files}=await collect(logs,cmu);
  if(out){
    mkdirSync(out);
    for(const [name,value] of Object.entries(files))writeFileSync(join(out,name),value,{flag:'wx'});
    console.log('Nouvelle lecture',out);
  }else{
    checkPublished(files);
    console.log('P1 · journaux, sources, résultats et tableaux vérifiés');
  }
  printVerdicts(results);
}
