// Lecture seule, à exécuter depuis la racine du dépôt. Aucune intégration.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {existsSync} from 'node:fs';

const git = (args, input) => execFileSync('git', args, {input, maxBuffer: 512 * 1024 ** 2});
const lines = (...args) => git(args).toString().trim().split('\n').filter(Boolean);
const digest = data => createHash('sha256').update(data).digest('hex');
const revision = '3cfbd673976e5dcc4d566e846cef44e351a8c673';
const main = '6746d862d44f3379a041f855c8debf16bce18db2';
const repair = '4f02fe27ae6c093191354912b6e104932b1ae3ed';
const checkpoint = '3bf174a791649512792b8dea38acbacb54094e509d75b526d26ea43dc1311304';
const paths = [
  'web/proofs/pull-gravity-frame-001/final.json.gz',
  'web/proofs/pull-native-horizon-001-qualified/executed-sources.json',
  'web/proofs/pull-native-horizon-001-qualified/closure.json'
];
const objects = lines('rev-list', '--objects', revision, '--remotes=origin');
const names = new Map(objects.map(line => [line.slice(0,40), line.slice(41)]));
const batch = git(['cat-file','--batch'], Array.from(names.keys()).join('\n')+'\n');
const byHash = new Map();
const closures = [], manifests = [];
let blobs=0, gzip=0, zip=0;
for(let pos=0; pos<batch.length;){
  const end = batch.indexOf(10,pos);
  const [id,kind,length] = batch.toString('utf8',pos,end).split(' ');
  if(end < 0 || !Number.isInteger(Number(length))) throw Error('Objet Git inaccessible');
  const bytes = batch.subarray(end+1,end+1+Number(length));
  pos = end+2+Number(length);
  if(kind !== 'blob') continue;
  blobs++;
  byHash.set(digest(bytes),id);
  if(bytes[0]===31 && bytes[1]===139) gzip++;
  if(bytes[0]===80 && bytes[1]===75) zip++;
  if(['complete400stepEvaluations','newPredictiveSteps','newRealTicks'].every(k => bytes.includes(k))) closures.push(names.get(id));
  if(['"archive"','"sha256"','pull-native-horizon'].every(k => bytes.includes(k))) manifests.push(names.get(id));
}
const files = lines('ls-tree','-r','--name-only',revision);
const fileAt = (path,ref=revision) => git(['show',ref+':'+path]);
const json = path => JSON.parse(fileAt(path));
const manifestFiles = files.filter(p => /manifest[^/]*\.json$/i.test(p));
const references = [];
function walk(o, manifest, excluded=false) {
  if(!o || typeof o!=='object') return;
  if(o.path && /\.(?:gz|tgz|zip|xz|7z|rar|tar|bz2|zst|npz)$/i.test(o.path)){
    const path = o.path.replace(/^\/workspace\/LaboratoireHumain\//,'');
    const present = files.includes(path);
    const hashMatch = byHash.get(o.sha256);
    const bytes = present ? fileAt(path) : hashMatch ? git(['cat-file','blob',hashMatch]) : undefined;
    const sha256 = bytes ? digest(bytes) : null;
    if(bytes && path.endsWith('.gz')) gunzipSync(bytes);
    references.push({manifest,path,excluded,present,expected:o.sha256,sha256,hashMatch:hashMatch ?? null,
      valid: bytes ? sha256===o.sha256 && (o.bytes==null || bytes.length===o.bytes) : null});
  }
  for(const [key,value] of Object.entries(o)) walk(value,manifest,excluded || key==='excludedFiles');
}
for(const m of manifestFiles) walk(json(m),m);
const sourceHashes = Object.entries(json('docs/experiments/pull-horizon-contract-pure.json').sourceSHA256).map(([path,expected]) => ({
  path,expected,repair:digest(fileAt(path,repair)),main:digest(fileAt(path,main)),patched:digest(fileAt(path,revision))
}));
const summarize = rows => ({
  references:rows.length, distinctPaths:new Set(rows.map(r => r.path)).size, present:rows.filter(r=>r.present).length,
  availableInGit:rows.filter(r=>r.hashMatch).length, valid:rows.filter(r=>r.valid).length,
  hashMismatch:rows.filter(r=>r.valid===false).length
});
console.log(JSON.stringify({
  revision,main,repair,shallow:lines('rev-parse','--is-shallow-repository')[0]==='true',
  remoteBranches:lines('for-each-ref','--format=%(refname)','refs/remotes/origin').filter(r=>!r.endsWith('/HEAD')).length,
  remoteCommits:Number(lines('rev-list','--count','--remotes=origin')[0]),
  commitsIncludingPatch:Number(lines('rev-list','--count',revision,'--remotes=origin')[0]),
  blobs,gzip,zip,checkpoint,checkpointBlob:byHash.get(checkpoint)??null,
  paths:paths.map(path=>({path,worktree:existsSync(path),revision:files.includes(path)})),
  pullObjects:objects.filter(o=>o.includes('web/proofs/pull-')),closures,manifests,
  manifestFiles:manifestFiles.length,
  included:summarize(references.filter(r=>!r.excluded)),excluded:summarize(references.filter(r=>r.excluded)),
  sourceHashes,references
},null,2));
