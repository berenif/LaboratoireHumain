import assert from 'node:assert/strict';
import {plan,read,directory} from './plan.mjs';
import {checkSources,unique,count,integer,hashPattern,sum} from './read.mjs';
import {recoverable} from './restore.mjs';

export function inventoryReport(){
  const data=read(directory+'/archives.json'),scope=read(directory+'/scope.json');
  const {revision,sources,stats,catalog,manifests,archives,external,algebra,pull,candidates}=data;
  checkSources(sources);
  assert.equal(revision,plan.source);
  assert.equal(scope.heads['refs/heads/main'],revision);
  for(const name of ['heads','pulls','tags'])for(const id of Object.values(scope[name]))assert.match(id,/^[a-f0-9]{40}$/);
  const old=read('docs/evidence/archives.json');
  assert.equal(catalog.revision,old.revision);
  const items=Object.values(old.chemins);
  assert.equal(catalog.occurrences,sum(items.map(r=>r.n)));
  assert.equal(sum(Object.values(catalog.classes)),items.length);
  for(const [name,n] of Object.entries(catalog.classes))assert.equal(count(items,r=>r.classe===name),n);
  assert.equal(catalog.resolved.length,count(items,r=>r.sha256));
  for(const r of catalog.resolved){
    const src=old.chemins[r.path];
    assert.equal(r.name,src.fichier??r.path);
    assert.equal(r.revision,src.revision??plan.source);
    assert.equal(r.sha256,src.sha256);
    integer(r.bytes,1);
    if(src.fichier)assert.match(r.contentsSHA256,hashPattern);
  }
  assert.equal(unique(catalog.resolved.map(r=>r.path)).length,catalog.resolved.length);
  for(const m of manifests)assert.match(m.sha256,hashPattern);
  for(const a of archives){
    assert(manifests.some(r=>r.id===a.manifest));
    assert.match(a.expected,hashPattern);
    if(a.present||a.sameName||a.intake)assert(a.raw.length);
  }
  const excluded=read('docs/evidence/publication-2026-10-17-raw-manifest.json').excludedFiles;
  for(const entry of excluded.filter(x=>x.path.endsWith('.gz'))){
    assert(archives.some(x=>x.excluded&&x.path===entry.path&&x.expected===entry.sha256&&x.bytes===entry.bytes));
  }
  const counts=entries=>({n:entries.length,distinct:unique(entries.map(r=>r.path)).length,
    found:count(entries,x=>x.raw.length),inGzip:count(entries,x=>x.inGzip.length)});
  const expected=read('docs/experiments/pull-horizon-contract-pure.json').sourceSHA256;
  assert.equal(algebra.checks.length,Object.keys(expected).length);
  for(const a of algebra.checks)for(const key of ['expected','main','repair'])assert.equal(a[key],expected[a.path]);
  assert.equal(pull[0].expected,'3bf174a791649512792b8dea38acbacb54094e509d75b526d26ea43dc1311304');
  assert.equal(pull.length,3);
  for(const a of pull)assert.equal(a.available,!!a.expected&&(a.raw.length>0||a.local===a.expected));
  const files=recoverable(data);
  return {revision,heads:Object.keys(scope.heads).length,tags:Object.keys(scope.tags).length,pulls:Object.keys(scope.pulls).length,
    ...stats,classes:catalog.classes,occurrences:catalog.occurrences,verified:catalog.resolved.length,
    pathOnly:catalog.pathsOnly.length,manifestVersions:manifests.length,atIntake:count(manifests,m=>m.intake),
    included:counts(archives.filter(a=>!a.excluded)),excluded:counts(archives.filter(a=>a.excluded)),
    external:Object.fromEntries(Object.entries(external).map(([k,group])=>[k,{n:group.count,found:group.found.length,
      rawDistinct:unique(group.found.flatMap(t=>t.raw)).length}])),
    repairHashes:algebra.checks.length,intakeDifferences:count(algebra.checks,a=>a.intake!==a.expected),
    recoverable:files.length,distinctBlobs:unique(files.map(r=>r.blob)).length,
    counterNames:count(candidates,r=>r.counters),plausible:count(candidates,r=>r.plausibleClosure||r.plausibleManifest),
    pull:pull.map(t=>({path:t.path,expected:t.expected,available:t.available}))};
}
