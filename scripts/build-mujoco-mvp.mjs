import {buildStudio,studio} from './studio-assets.mjs';
import {mkdir,copyFile,readFile,writeFile,link,rename,readdir} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
const out='web/dist';
const main=['index.html','app.js','engine.js','recovery.js','r28.js','r29.js','mvp.css','LICENSE-MuJoCo.txt'];
await mkdir(out+'/vendor',{recursive:true});
// Preserve retired scripts and styles outside the package on incremental builds.
// Never overwrite a modified asset or copy experimental modules into the release.
const active=new Set([...main,...studio]);
for(const entry of await readdir(out,{withFileTypes:true})){
 const name=entry.name;
 if(!entry.isFile()||active.has(name)||!/[.](js|css)$/.test(name))continue;
 const stale=out+'/'+name;
 const hash=createHash('sha256').update(await readFile(stale)).digest('hex');
 await mkdir('web/proofs/build-preserved',{recursive:true});
 await rename(stale,'web/proofs/build-preserved/'+name.replace(/([.][^.]+)$/,'-'+hash+'$1'));
}
for(const f of main)await copyFile('web/mujoco/'+f,out+'/'+f);
for(const f of ['mujoco.js','mujoco.wasm'])await copyFile('node_modules/@mujoco/mujoco/'+f,out+'/vendor/'+f);
// Only presentation includes/materials are removed. Body/joint/actuator,
// collision and passive parameters remain those of the preserved MJCF.
let xml=await readFile('rust/crates/model/data/getup-humanoid.xml','utf8');
xml=xml.replace(/<include\b[^>]*\/>/g,'').replace(/\s+material="[^"]*"/g,'');
await writeFile(out+'/humanoid.xml',xml);
await mkdir(out+'/local-getup',{recursive:true});
for(const f of ['cycle.js','continuation.js','slow.js'])await copyFile('web/mujoco/local-getup/'+f,out+'/local-getup/'+f);
await mkdir(out+'/getup-assets',{recursive:true});
// Immutable runtime inputs: hard links avoid duplicating the existing weights
// under the workspace disk cap. A normal tar/package includes their file bytes.
// Never overwrite a changed linked asset, which could mutate its source inode.
for(const [source,name] of [
 ['web/proofs/getup-weak-seed10/weak-final.json','weak-final.json'],
 ['web/proofs/getup-continuous-slow/reference.json','reference.json'],
 ['rust/crates/sim/data/getup-policy/student.bin','student.bin'],
 ['rust/crates/model/data/getup-v1.json','getup-v1.json'],
]){
 const destination=out+'/getup-assets/'+name;
 try{
  try{await link(source,destination);}
  catch(e){
   if(!['EPERM','EACCES','EXDEV','ENOTSUP'].includes(e.code))throw e;
   await copyFile(source,destination,constants.COPYFILE_EXCL);
  }
 }catch(e){
  if(e.code!=='EEXIST')throw e;
 }
 if(!(await readFile(source)).equals(await readFile(destination)))throw Error('Stale build asset; preserve and replace explicitly: '+destination);
}
await buildStudio(out);
console.log('MuJoCo + known-entry GetUp built: web/dist (same-origin assets, no runtime downloads)');
