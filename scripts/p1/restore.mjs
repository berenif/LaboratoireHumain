// Extraction facultative des seuls octets identifiés. Ne jamais reconstituer
// les trois pièces de traction à partir de journaux voisins.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

export function recoverable({catalog,archives,external}){
  const files=new Map();
  function add(path,blob,expected){
    assert(/^[a-f0-9]{40}$/.test(blob)&&/^[a-f0-9]{64}$/.test(expected));
    assert(!/[:\\\0]/.test(path)&&path.split('/').every(k=>k&&k!=='.'&&k!=='..'));
    const record={path,blob,expected};
    if(files.has(path))assert.deepEqual(files.get(path),record);
    files.set(path,record);
  }
  for(const x of catalog.resolved)add('catalogue/'+x.name,x.blob,x.sha256);
  for(const row of archives)if(row.raw.length&&!row.excluded)add('manifestes/'+row.path,row.raw[0],row.expected);
  for(const [group,part] of Object.entries(external))for(const row of part.found){
    if(row.raw.length)add(group+'/'+row.path,row.raw[0],row.expected);
  }
  return [...files.values()];
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dir=process.argv[2];
  assert(dir,'node scripts/p1/restore.mjs DOSSIER_NEUF');
  const files=recoverable(JSON.parse(readFileSync('docs/evidence/p1/archives.json')));
  mkdirSync(dir);
  for(const {path,blob,expected} of files){
    const raw=execFileSync('git',['cat-file','blob',blob],{maxBuffer:256*1024**2,stdio:['ignore','pipe','inherit']});
    assert.equal(createHash('sha256').update(raw).digest('hex'),expected,path);
    if(path.endsWith('.gz'))gunzipSync(raw);
    mkdirSync(dirname(join(dir,path)),{recursive:true});
    writeFileSync(join(dir,path),raw,{flag:'wx'});
  }
  writeFileSync(join(dir,'SHA256SUMS'),files.map(r=>r.expected+'  '+r.path+'\n').join(''),{flag:'wx'});
  console.log(files.length+' fichiers vérifiés dans '+dir);
}
