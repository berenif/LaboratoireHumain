// Diagnostic de provenance. Seuls les modules du banc et du contrôleur
// des révisions énumérées sont repris. Aucun changement de branche.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {plan,sha} from './plan.mjs';
import {fingerprint} from '../movement-report.mjs';
import {trace} from './measure.mjs';

export const versions=[
  'b9745a255073a5271bf64796bbe18d51a4661681',
  '2942724dac261a9c1c7d7ed5c750665f9780ff42',
  '1fb3f71cf036b05a1762f4e44cfaa78cfd54844a',
  'e08a206b63f75dcbb77cae4efa4c19b9df0e1811',
  '78f37a6cd94649b8ad7daec32ed71c85a1b801c3',
  '0d5bc30b4158cd51bde4418f73afa92db874ea07',
  'a2228fff92d629ef72b66308985fe1f9ccfae082',
  '0e60fc9aa6103e175b3b0a5a12deec8d43ad0e2a',
  '22bbd5a93800f88b260672558b8e70e0638080b3',
  'b616c34af73be313c9e2ff414af367633675ded7',
  'b3f76388e959d49e2ae2d7ed6b187397f64584d4',
  'e8ce5f6a98fced269247fb87c0c8957579a3023d',
  plan.source
];
export const initial='2400443ca2b30cd92050462c1cb2e32c4f8f302472213a67b83ba902b6cb4df2';
export const command={degrees:94,newtons:120,seconds:.4};
const shared=['package-lock.json','web/dist/vendor/mujoco.js','web/dist/vendor/mujoco.wasm','web/dist/humanoid.xml',
  'web/dist/getup-assets/student.bin','web/dist/getup-assets/reference.json','web/dist/getup-assets/getup-v1.json',
  'scripts/p1/plan.mjs','scripts/p1/history94.mjs','scripts/p1/measure.mjs','docs/evidence/p1/plan.json'];
const git=(...args)=>execFileSync('git',args,{maxBuffer:16*1024**2,stdio:['ignore','pipe','inherit']});
const original=(id,path)=>git('show',id+':'+path);
function write(path,content){
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,content,{flag:'wx'});
}

async function replay(base,revision){
  const files=git('ls-tree','-r','--name-only',revision,'--','web/mujoco').toString().trim().split('\n');
  const required=['engine','balance','balance-dynamics','balance-getup','r28','r28-inverse','r29',
    'movement-state','turn-recovery','terrain','terrain-walk','pull-gait','plantar-motion','recovery','local-getup/slow'];
  const names=['scripts/check-balance.mjs','scripts/r30-observer.mjs','scripts/reprise-numeric.mjs',
    ...required.map(x=>'web/mujoco/'+x+'.js').filter(x=>files.includes(x))];
  const modules={},root=join(base,revision);
  for(const name of names){
    const bytes=original(revision,name);
    modules[name]=sha(bytes);
    write(join(root,name.replace('web/mujoco/','web/dist/')),bytes);
  }
  write(join(root,'package.json'),'{"type":"module"}\n');
  assert.equal(sha(original(revision,'package-lock.json')),sha(readFileSync('package-lock.json')));
  const xml=original(revision,'rust/crates/model/data/getup-humanoid.xml').toString()
    .replace(/<include\b[^>]*\/>/g,'').replace(/\s+material="[^"]*"/g,'');
  assert.equal(xml,readFileSync('web/dist/humanoid.xml','utf8'));
  for(const [name,path] of [['student.bin','rust/crates/sim/data/getup-policy/student.bin'],
    ['reference.json','web/proofs/getup-continuous-slow/reference.json'],['getup-v1.json','rust/crates/model/data/getup-v1.json']]){
    assert.equal(sha(original(revision,path)),sha(readFileSync('web/dist/getup-assets/'+name)));
  }
  for(const file of shared.filter(name=>name.startsWith('web/')))write(join(root,file),readFileSync(file));
  const {balanceLab,simulate}=await import(pathToFileURL(join(root,'scripts/check-balance.mjs')).href);
  const lab=await balanceLab(),hash=createHash('sha256');
  const events=[];
  let ticks=0,attempts=0,frame=null;
  class Observed extends lab.Controller {
    step(inspect){
      super.step(inspect);
      trace(hash,this.p.data);
      const tick=ticks++-2*plan.hz;
      const next=this.getup?.frame??null;
      if(next!=null&&frame==null){
        attempts++;
        events.push({start:tick,frame:next,mirror:this.getup.mirror});
      }
      if(this.getup)assert.equal(this.getup.attempts,attempts);
      else attempts=0;
      if(next==null&&frame!=null){
        const a=events.at(-1);
        a.end=tick+1;
        a.outcome=this.getup?'aborted':'handoff';
      }
      frame=next;
    }
  }
  const [result]=simulate({...lab,Controller:Observed},[command]);
  const {falls,rises,steady,elapsed}=result;
  assert.equal(Math.round(elapsed*plan.hz),ticks-2*plan.hz);
  assert.equal(events.filter(a=>a.outcome==='handoff').length,rises);
  console.error(revision.slice(0,7),falls,events.length,rises,steady);
  return {revision,modules,events,falls,rises,steady,elapsed,trajectory:hash.digest('hex'),result:sha(JSON.stringify(result))};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dir=process.argv[2];
  assert(dir&&process.argv.length===3,'node scripts/p1/history94.mjs NOUVEAU_DOSSIER');
  mkdirSync(dir);
  const sources=Object.fromEntries(shared.map(f=>[f,sha(readFileSync(f))]));
  const rows=[];
  for(const version of versions)rows.push(await replay(dir,version));
  assert.equal(fingerprint(rows.slice(4)),initial);
  write(join(dir,'history94.json'),JSON.stringify({command,node:process.version,sources,rows},null,2)+'\n');
}
