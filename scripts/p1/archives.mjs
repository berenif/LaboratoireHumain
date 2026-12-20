// Exiger un clone complet uniquement pour refaire l'inventaire. La lecture
// portable des résultats conserve le périmètre et les empreintes des catalogues.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {existsSync,readFileSync} from 'node:fs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const base='docs/evidence/',here=base+'p1/';
const intake='71bf8bf1921e10b3c657ef7014461a8245bd165a';
const revision=JSON.parse(readFileSync(here+'plan.json')).source;
const scope=JSON.parse(readFileSync(here+'scope.json'));
const checkpoint='3bf174a791649512792b8dea38acbacb54094e509d75b526d26ea43dc1311304';
const closure=['newPredictiveSteps','complete400stepEvaluations','newRealTicks'];
const paths=[
  'web/proofs/pull-gravity-frame-001/final.json.gz',
  'web/proofs/pull-native-horizon-001-qualified/executed-sources.json',
  'web/proofs/pull-native-horizon-001-qualified/closure.json'
];
const git=(args,input)=>execFileSync('git',args,{input,stdio:[input?'pipe':'ignore','pipe','inherit'],maxBuffer:512*1024**2});
const lines=args=>git(args).toString().trim().split('\n').filter(Boolean);
const show=(path,at=revision)=>git(['cat-file','blob',at+':'+path]);
const hashPattern=/^[0-9a-f]{64}$/;
const distinct=list=>[...new Set(list)].sort();
const refs=distinct(Object.values({...scope.heads,...scope.pulls,...scope.tags}));
assert(refs.includes(revision)&&refs.every(id=>/^[0-9a-f]{40}$/.test(id)));

function allNames(){
  // Un même blob peut être publié sous plusieurs noms. rev-list --objects
  // seul ne restitue pas tous ces noms. Inclure les fusions et les racines.
  const data=git(['log','--root','-m','--raw','--no-abbrev','--no-renames','--format=','-z',...refs]).toString().split('\0');
  const names=new Map();
  assert.equal(data.pop(),'');
  for(let i=0;i<data.length;i+=2){
    const [,mode,,id,state]=data[i].split(' ');
    if(state==='D'||mode==='160000')continue;
    assert(/^[0-9a-f]{40}$/.test(id));
    if(!names.has(id))names.set(id,new Set());
    names.get(id).add(data[i+1]);
  }
  return names;
}

function scan(){
  assert.deepEqual(lines(['rev-parse','--is-shallow-repository']),['false'],'Historique tronqué');
  const names=allNames();
  const ids=distinct(lines(['rev-list','--objects','--no-object-names',...refs]));
  const hashes=new Map(),byName=new Map(),objects=[],candidates=[],zips=[];
  const keep=(id,bytes,format,paths)=>{
    const digest=sha(bytes),item={id,format,sha256:digest,bytes:bytes.length};
    objects.push(item);
    if(!hashes.has(digest))hashes.set(digest,[]);
    hashes.get(digest).push(item);
    if(format==='raw'){
      for(const path of paths){
        if(!byName.has(path))byName.set(path,[]);
        byName.get(path).push(item);
      }
    }
    const counters=closure.every(k=>bytes.includes(k));
    const sources=bytes.includes('"archive"')&&bytes.includes('"sha256"');
    const named=paths.some(p=>p.startsWith('web/proofs/pull-')||/\/(closure|executed-sources)\.json(?:\.gz)?$/.test(p));
    if(counters||sources||named){
      let json=null;
      try{json=JSON.parse(bytes)}catch{}
      const shape=!!json&&typeof json==='object'&&!Array.isArray(json);
      const plausibleClosure=shape&&closure.every((k,i)=>json[k]===[90,0,0][i]);
      const plausibleManifest=shape&&Object.keys(json).length>0&&Object.values(json)
        .every(x=>x&&typeof x.archive==='string'&&hashPattern.test(x.sha256));
      if(counters||named||plausibleManifest)candidates.push({...item,paths,counters,plausibleClosure,plausibleManifest});
    }
  };
  // Lire les octets Git, jamais les fins de ligne de la copie de travail.
  for(let i=0;i<ids.length;i+=200){
    const batch=ids.slice(i,i+200);
    const data=git(['cat-file','--batch'],batch.join('\n')+'\n');
    let pos=0;
    for(const id of batch){
      const end=data.indexOf(10,pos);
      assert(end>pos);
      const [object,type,size]=data.toString('utf8',pos,end).split(' ');
      assert.equal(object,id);
      assert(/^\d+$/.test(size));
      const bytes=data.subarray(end+1,end+1+Number(size));
      pos=end+2+Number(size);
      assert.equal(data[pos-1],10);
      if(type!=='blob')continue;
      assert(names.has(id),'Chemin du blob non récupéré '+id);
      const paths=distinct(names.get(id));
      keep(id,bytes,'raw',paths);
      if(bytes[0]===31&&bytes[1]===139)keep(id,gunzipSync(bytes),'gunzip',paths);
      if(bytes.subarray(0,4).equals(Buffer.from([80,75,3,4])))zips.push({id,paths});
    }
    assert.equal(pos,data.length);
  }
  const stats={commits:Number(lines(['rev-list','--count',...refs])[0]),objects:ids.length,
    blobs:objects.filter(o=>o.format==='raw').length,gzip:objects.filter(o=>o.format==='gunzip').length,
    zips,names:byName.size,indexSHA256:sha(JSON.stringify(objects))};
  return {stats,hashes,byName,candidates};
}

// Chaque réponse précise si le mot, le chemin ou les octets ont été retrouvés.
// En particulier, un objet décompressé ne valide pas l'archive correspondante.
export function match(index,expected,size){
  assert(hashPattern.test(expected));
  const hits=index.get(expected)??[];
  for(const entry of hits)if(size!=null)assert.equal(entry.bytes,size);
  return {expected,raw:hits.filter(o=>o.format==='raw').map(o=>o.id),
    inGzip:hits.filter(o=>o.format==='gunzip').map(o=>o.id)};
}
function batch(index,items){
  const found=[];
  for(const [path,expected,size] of items){
    const result=match(index,expected,size);
    if(result.raw.length||result.inGzip.length)found.push({path,...result});
  }
  return {count:items.length,distinct:distinct(items.map(x=>x[1])).length,
    entriesSHA256:sha(JSON.stringify(items)),found};
}

function archiveEntries(o,manifest,rows,excluded=false){
  if(!o||typeof o!=='object')return;
  if(typeof o.path==='string'&&/\.(?:gz|tgz|zip|xz|7z|rar|tar|bz2|zst|npz)$/i.test(o.path)){
    rows.push({manifest,path:o.path.replace(/^\/workspace\/LaboratoireHumain\//,''),excluded,
      expected:o.sha256,bytes:o.bytes??null});
  }
  for(const [key,value] of Object.entries(o))archiveEntries(value,manifest,rows,excluded||key==='excludedFiles');
}

export function inventory(){
  const {stats,hashes,byName,candidates}=scan();
  const sources=Object.fromEntries(['scripts/p1/archives.mjs',here+'plan.json',here+'scope.json'].map(f=>[f,sha(readFileSync(f))]));
  const read=file=>{
    const bytes=show(file);
    sources[file]=sha(bytes);
    return bytes;
  };
  const json=f=>JSON.parse(read(f));
  const tree=at=>new Map(lines(['ls-tree','-r',at]).map(row=>{
    const [info,path]=row.split('\t');
    return [path,info.split(' ')[2]];
  }));
  const files=tree(revision),prior=tree(intake);
  const catalog=json(base+'archives.json');
  const classes={},resolved=[],pathsOnly=[];
  let occurrences=0;
  for(const [path,v] of Object.entries(catalog.chemins)){
    classes[v.classe]=(classes[v.classe]??0)+1;
    occurrences+=v.n;
    if(v.sha256){
      const at=v.revision??revision,name=v.fichier??path,raw=show(name,at);
      const blob=lines(['rev-parse',at+':'+name])[0];
      assert.equal(sha(raw),v.sha256,path);
      assert(match(hashes,v.sha256).raw.includes(blob));
      resolved.push({path,name,revision:at,blob,sha256:v.sha256,bytes:raw.length,
        contentsSHA256:name.endsWith('.gz')?sha(gunzipSync(raw)):null});
    }else if(byName.has(path))pathsOnly.push({path,versions:byName.get(path)});
  }
  // Inspecter chaque version de manifeste, y compris celles retirées du
  // dernier arbre. Distinguer une correspondance à un autre chemin.
  const entries=[],manifests=[];
  for(const path of distinct(byName.keys()).filter(f=>/manifest[^/]*\.json$/i.test(f))){
    for(const {id,sha256} of byName.get(path)){
      const manifest={path,id,sha256,current:files.get(path)===id,intake:prior.get(path)===id};
      manifests.push(manifest);
      const data=git(['cat-file','blob',id]);
      assert.equal(sha(data),sha256);
      archiveEntries(JSON.parse(data),id,entries);
    }
  }
  const archives=entries.map(({expected,...x})=>{
    const found=match(hashes,expected,x.bytes);
    const sameName=byName.get(x.path)?.some(b=>found.raw.includes(b.id))??false;
    return {...x,present:found.raw.includes(files.get(x.path)),intake:found.raw.includes(prior.get(x.path)),
      sameName,...found};
  });
  const external={};
  external.R26=batch(hashes,read(base+'r26-sha256.csv').toString().trim().split(/\r?\n/).slice(1)
    .map(line=>{const [f,n,h]=line.split(';');return [f,h,Number(n)]}));
  const {R28}=json(base+'registre.json');
  external.R28=batch(hashes,Object.entries(R28.series).flatMap(([g,s])=>[
    [g+'/registre.json',s.ledgerSHA256],...Object.entries(s.cases).map(([id,row])=>[g+'/'+id+'/result.json',row[4]])]));
  external.delivery28=batch(hashes,Object.entries(catalog.livraisonR28).filter(([,h])=>h!=='dossier'));
  const r29=json(base+'r29.json');
  external.R29=batch(hashes,[...Object.entries(r29.files),
    ...Object.entries(r29.groups).map(([g,s])=>[g+'/registre.json',s.ledger]),
    ...Object.entries(r29.results).map(([key,row])=>[key+'/result.json',row.sha256])]);
  external.built29=batch(hashes,Object.entries(r29.source).filter(([f])=>f.startsWith('web/dist/')));
  const repair='4f02fe27ae6c093191354912b6e104932b1ae3ed',main='6746d862d44f3379a041f855c8debf16bce18db2';
  const checks=Object.entries(json('docs/experiments/pull-horizon-contract-pure.json').sourceSHA256).map(([path,expected])=>{
    const results={};
    for(const [name,id] of Object.entries({repair,main,intake}))results[name]=sha(show(path,id));
    assert.equal(results.main,expected);
    assert.equal(results.repair,expected);
    return {path,expected,...results};
  });
  const pull=paths.map((path,i)=>{
    const expected=i===0?checkpoint:null;
    const evidence=expected?match(hashes,expected):{expected,raw:[],inGzip:[]};
    const local=existsSync(path)?sha(readFileSync(path)):null;
    const available=!!expected&&(evidence.raw.length>0||local===expected);
    return {path,...evidence,local,byName:byName.get(path)??[],available};
  });
  return {revision,sources,stats,catalog:{revision:catalog.revision,occurrences,classes,resolved,pathsOnly},
    manifests,archives,external,algebra:{repair,main,intake,checks},pull,candidates};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(inventory(),null,2));
