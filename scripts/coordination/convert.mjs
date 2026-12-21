// Exécuter depuis la racine après la construction de web/dist.
// Le générateur écrit dans un nouveau dossier, jamais dans le paquet livré.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {parseBVH,sha,evidence,selection,identify,separate,protocol,protocolSHA256} from './bvh.mjs';
import {humanoid} from './kinematics.mjs';
import {convert,bank} from './cycles.mjs';
import {profile,moduleText} from './profile.mjs';

const plan=JSON.parse(readFileSync('docs/evidence/p1/plan.json'));
const json=data=>JSON.stringify(data,null,2)+'\n';
const read=(root,r)=>readFileSync(join(root,r.path));
const ordered=values=>Array.from(new Set(values)).sort((a,b)=>a-b);
export function independent(primary,extra){
  // Conserver les deux groupes intacts. Écarter du complément toute
  // composante reliée à un sujet de développement, même indirectement.
  const trained=primary.filter(r=>r.split==='development').map(r=>r.subject);
  const links=separate([...primary,...extra],trained).slice(primary.length);
  return links.map(({split,...entry})=>({...entry,
    split:split==='duplicate'?'duplicate':split==='validation'?'linked-development':'validation'}));
}

function matchingBytes(path,data){
  const digest=sha(data);
  assert.equal(digest,sha(readFileSync(path)),path);
  return digest;
}
function encode(target,split,cycles){
  const text=JSON.stringify(bank(target,split,cycles))+'\n';
  const gzip=gzipSync(text,{level:9});
  return {gzip,bankSHA256:sha(gzip),decodedSHA256:sha(text)};
}
async function rebuild(root,out,{rows,supplement}){
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim();
  const revision=git('rev-parse','HEAD');
  assert.equal(revision,protocol.cmu.revision,'Révision CMU');
  const tracked=new Map(git('ls-tree','-r','HEAD','data').split('\n').map(line=>{
    const [info,path]=line.split('\t');
    return [path,info.split(' ')[2]];
  }));
  const paths=[...rows,...supplement].map(e=>e.path);
  const local=git('hash-object','--no-filters',...paths).split('\n');
  for(const [i,path] of paths.entries())assert.equal(local[i],tracked.get(path),path);
  const id=entry=>identify(root,entry);
  mkdirSync(out);
  const write=(name,content)=>writeFileSync(join(out,name),content,{flag:'wx'});
  const primary=separate(rows.map(id),protocol.cmu.validationSubjects);
  const manifest=json({protocolSHA256,revision,rows:primary});
  const manifestSHA256=matchingBytes(evidence+'/cmu-manifest.json',manifest);
  write('cmu-manifest.json',manifest);

  const target=await humanoid(),reports={},develop=[];
  let fitted;
  const transform=(entry,extension)=>{
    const bvh=parseBVH(read(root,entry));
    assert.equal(bvh.sha256,entry.sha256,entry.id);
    return convert(bvh,entry,target,extension);
  };
  for(const split of ['development','validation']){
    const items=primary.filter(row=>row.split===split);
    const summary=[],cycles=[],noFlat=[];
    for(const entry of items){
      const result=transform(entry);
      summary.push(result.summary);
      cycles.push(...result.cycles);
      if(result.flat.includes(0))noFlat.push(entry.id);
      if(split==='development')develop.push(...result.details);
    }
    const {gzip,bankSHA256,decodedSHA256}=encode(target,split,cycles);
    if(split==='development')fitted=profile(target,develop);
    const text=json({split,bankSHA256,cycles:cycles.length,summary,profile:split==='development'?fitted.id:undefined});
    const summarySHA256=matchingBytes(evidence+'/'+split+'.json',text);
    if(split==='validation')matchingBytes('web/mujoco/cmu-validation.json.gz',gzip);
    write(split+'.json',text);
    write('cmu-'+split+'.json.gz',gzip);
    reports[split]={recordings:items.length,subjects:ordered(items.map(c=>c.subject)),
      cycles:cycles.length,walk:cycles.filter(c=>c.gait==='walk').length,run:cycles.filter(c=>c.gait==='run').length,
      noFlat,summarySHA256,bankSHA256,decodedSHA256};
  }
  const source=moduleText(fitted),profileSHA256=matchingBytes('web/mujoco/cmu-profile.js',source);
  write('cmu-profile.js',source);

  const additional=independent(primary,supplement.map(id));
  const candidates=[],accepted=[];
  for(const entry of additional){
    if(entry.split!=='validation'){candidates.push(entry);continue}
    const {summary,cycles,audit,flat}=transform(entry,plan.coordination.extension);
    candidates.push({...entry,summary,flat,audit});
    accepted.push(...cycles);
  }
  const audit=json({protocolSHA256,revision,criteria:plan.coordination.extension,rows:candidates});
  const extension=encode(target,'validation',accepted);
  write('run-candidates.json',audit);
  write('cmu-extension.json.gz',extension.gzip);

  const sources=Object.fromEntries(['docs/evidence/p1/plan.json','rust/crates/model/data/getup-humanoid.xml',
    'web/dist/humanoid.xml','web/dist/vendor/mujoco.js','web/dist/vendor/mujoco.wasm','web/dist/engine.js',
    'web/dist/motion-reference.js',...['bvh','kinematics','cycles','profile','convert'].map(f=>'scripts/coordination/'+f+'.mjs')]
    .map(file=>[file,sha(readFileSync(file))]));
  const report={protocolSHA256,revision,node:process.version,zlib:process.versions.zlib,sources,
    manifestSHA256,candidates:primary.length,duplicates:primary.filter(r=>r.split==='duplicate').length,
    ...reports,profile:fitted.id,profileSHA256,
    extension:{candidates:additional.length,independent:additional.filter(r=>r.split==='validation').length,
      cycles:accepted.length,subjects:ordered(accepted.map(c=>c.subject)),auditSHA256:sha(audit),
      bankSHA256:extension.bankSHA256,decodedSHA256:extension.decodedSHA256}};
  write('references.json',json(report));
  console.log(json(report));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values,positionals:[root,out]}=parseArgs({allowPositionals:true,options:{paths:{type:'boolean'}}});
  assert(root&&(out||values.paths),'node scripts/coordination/convert.mjs RACINE_CMU DOSSIER_NEUF | --paths');
  const input=selection(root,new RegExp(plan.coordination.additionalCMU,'i'));
  if(values.paths){
    console.log(['/*','!/*/',...[...input.rows,...input.supplement].map(e=>'/'+e.path)].join('\n'));
  }else await rebuild(root,out,input);
}
