// Contrôle statique et local. N’importe ni navigateur ni moteur physique.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {posix as path,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const read = f => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
const json = f => JSON.parse(read(f));
const sha = b => createHash('sha256').update(b).digest('hex');
const digest = s => /^[0-9a-f]{64}$/.test(s);
function sourceFiles() {
  if (fs.existsSync('.git') || !fs.existsSync('SHA256SUMS')) {
    return new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {encoding:'utf8', maxBuffer:16e6}).split('\0').filter(f => f && fs.existsSync(f)));
  }
  // Dans l’archive distribuée, limiter le contrôle aux fichiers livrés et vérifier leurs octets.
  const files = new Set();
  for (const line of read('SHA256SUMS').trimEnd().split('\n')) {
    const hash = line.slice(0,64), file = line.slice(66);
    assert(digest(hash) && line.slice(64,66)==='  ' && !/[\\:]/.test(file) &&
      file.split('/').every(p=>p && p!=='.' && p!=='..'), 'Entrée SHA256SUMS invalide');
    assert(!files.has(file), 'Doublon dans SHA256SUMS '+file);
    assert.equal(sha(fs.readFileSync(file)), hash, 'Source modifiée '+file);
    files.add(file);
  }
  return files;
}
const tracked = sourceFiles();
const paths = new Set(['.']);
for (const f of tracked) {
  paths.add(f);
  for (let d=path.dirname(f); d!=='.'; d=path.dirname(d)) paths.add(d);
}
const docs = [...tracked].filter(f => f.endsWith('.md'));
const pkg = json('package.json');
const {R26,R28} = json('docs/evidence/registre.json');
const archive = json('docs/evidence/archives.json');
const active = new Set(['README.md','CONTRIBUTING.md','TODO.md','ASSET_CREDITS.md','scripts/README.md','docs/README.md','docs/status.md',
  'docs/reproduction.md','docs/evidence/README.md','web/mujoco/README.md','web/mujoco/local-getup/README.md',
  'docs/mujoco/architecture.md','docs/mujoco/mesures.md','docs/mujoco/roadmap.md',
  ...docs.filter(f=>/^docs\/(?:mujoco|evidence\/(?:mouvement|p1|p2))\//.test(f))]);
const errors = [];
const check = (condition, msg) => {if (!condition) errors.push(msg)};
for (const f of active) check(tracked.has(f), 'Guide absent '+f);
const slug = s => s.trim().toLowerCase().replace(/<[^>]*>/g,'').replace(/[^\p{L}\p{M}\p{N}\s_-]/gu,'').replace(/ /g,'-');
function scan(src) {
  const anchors = new Set(), urls = [];
  let fence;
  for (const [i,line] of src.split('\n').entries()) {
    if (fence) {
      if (line.trim().startsWith(fence)) fence=null;
      continue;
    }
    const start = /^\s*(`{3,}|~{3,})/.exec(line);
    if (start) {fence=start[1];continue}
    const title = /^#{1,6}\s+(.+)$/.exec(line);
    if (title) {
      const key = slug(title[1]);
      let count=0,name=key;
      while (anchors.has(name)) name=key+'-'+(++count);
      anchors.add(name);
    }
    for (const [,anchor] of line.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) anchors.add(anchor);
    for (const [,url] of line.matchAll(/\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g)) {
      if (!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) urls.push([i+1, url]);
    }
  }
  return {anchors,urls};
}
function commandErrors(src) {
  const problems=[];
  for (const [,cmd] of src.matchAll(/\bnpm\s+run\s+([\w:-]+)/g)) {
    if (!Object.hasOwn(pkg.scripts,cmd)) problems.push('script npm inconnu '+cmd);
  }
  for (const [,cmd] of src.matchAll(/\bnpm (start|test)\b/g))
    if (!Object.hasOwn(pkg.scripts,cmd)) problems.push('commande npm inconnue '+cmd);
  for (const [,f] of src.matchAll(/\b(?:node|python3?)(?: +-[\w=-]+)* +(scripts\/[\w./-]+\.(?:mjs|js|py))\b/g))
    if (!tracked.has(f)) problems.push('outil absent '+f);
  for (const [,f] of src.matchAll(/(?:^|\s)(tests\/[\w./-]+\.mjs)\b/g))
    if (!tracked.has(f)) problems.push('test absent '+f);
  for (const [id] of src.matchAll(/\bF\d\d\b/g))
    if (!Object.hasOwn(R26.cases,id)) problems.push('identifiant R26 inconnu '+id);
  for (const [,series,id] of src.matchAll(/\bR28\.series\.(\w+)\.cases\.(\w+)/g))
    if (!Object.hasOwn(R28.series[series]?.cases??{},id)) problems.push('clé R28 absente '+series+'/'+id);
  return problems;
}
// Vérifier aussi les commandes réellement exécutées. Un nom npm valide
// peut masquer une référence cassée après le déplacement d’un fichier.
for (const [name,command] of Object.entries(pkg.scripts)) {
  for (const msg of commandErrors(command)) errors.push('package.json — '+name+' — '+msg);
}
for (const file of tracked) {
  if (!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file)) continue;
  for (const msg of commandErrors(read(file))) errors.push(file+' — '+msg);
}
const index = new Map(docs.map(f=>[f,scan(read(f))]));
let links=0, legacy=0, external=0;
const seen=new Map();
for (const [f,doc] of index) {
  const live=active.has(f);
  if (live) for (const msg of commandErrors(read(f))) errors.push(f+' — '+msg);
  for (const [line,url] of doc.urls) {
    ++links;
    const [href,hash]=url.split('#');
    const rel=decodeURIComponent(href.split('?')[0]);
    const file=rel?path.normalize(rel.startsWith('/')?rel:path.join(path.dirname(f),rel)).replace(/\/$/,''):f;
    if (!paths.has(file)) {
      const old=archive.chemins[file];
      const outside=file.startsWith('../')&&file.slice(3);
      if (!live && old) {
        seen.set(file,(seen.get(file)??0)+1);
        check(seen.get(file)<=old.n, f+':'+line+' nouvelle occurrence '+url);
        legacy++;
      } else if (f.startsWith('docs/experiments/r28-') && outside &&
        (Object.hasOwn(archive.livraisonR28,outside)||Object.hasOwn(archive.livraisonR28,outside+'/'))) external++;
      else errors.push(f+':'+line+' cible absente '+url+' → '+file);
    } else if (hash && index.has(file)) {
      check(index.get(file).anchors.has(decodeURIComponent(hash)), f+':'+line+' ancre absente '+url);
    }
  }
}

const csv = read('docs/evidence/r26-sha256.csv').trim().split('\n').slice(1).map(l=>l.split(';'));
const manifests = new Map(csv.map(([p,,h])=>[p,h]));
check(manifests.size===407 && csv.length===407 && csv.every(([,n,h])=>Number(n)>0&&digest(h))
  && csv.reduce((n,[,size])=>n+Number(size),0)===210404336,'Manifeste R26 incomplet');
const [r26root,r28root,r29root] = process.argv.slice(2);
if (r26root) {
  for (const [file,size,hash] of csv) {
    const bytes=fs.readFileSync(join(r26root,file));
    check(bytes.length===Number(size)&&sha(bytes)===hash,'Preuve R26 altérée '+file);
  }
}
check(R26.engine===pkg.dependencies['@mujoco/mujoco'] && R28.engine===R26.engine,'Moteur divergent du registre');
for (const group of [R26,R28]) {
  check(tracked.has(group.protocol) && tracked.has(group.cmd.split(' ')[1]),group.protocol+' ou lecteur absent');
}
for (const f of ['web/mujoco/recovery.js','web/mujoco/engine.js','rust/crates/model/data/getup-humanoid.xml'])
  check(sha(fs.readFileSync(f))===R26.gitSHA256[f],'Référence R26 modifiée '+f);
for (const [file,a] of Object.entries(archive.chemins)) {
  if (a.classe==='compressé') check(sha(fs.readFileSync(a.fichier))===a.sha256,'Archive différente '+file);
  if (a.classe==='Git') check(digest(a.sha256)&&/^[\da-f]{40}$/.test(a.revision),'Référence illisible '+file);
}
const status=read('docs/status.md');
check(Object.keys(R26.cases).length===8,'Effectif R26');
for (let n=1;n<=8;n++) {
  const id='F0'+n,c=R26.cases[id],verdict=n===6?'INCONCLUSIVE':'PASS';
  check(c?.path===id+'/verdict.json' && c.sha256===manifests.get(c.path) && c.numeric===(n!==6)
    && c.verdict===verdict && status.split('\n').some(line=>line.startsWith('| '+id+' |')&&line.split('|')[3]?.trim()===verdict),
    'Référence ou verdict manquant '+id);
}
let cases=0;
for (const [name,s] of Object.entries(R28.series)) {
  const plan=json(s.plan);
  if (r28root) {
    const raw=fs.readFileSync(join(r28root,name,'registre.json'));
    check(sha(raw)===s.ledgerSHA256,'Journal R28 altéré '+name);
    assert.deepEqual(JSON.parse(raw).plan,plan);
  }
  check(sha(read(s.plan))===s.planSHA256 && plan.name===name && plan.cases.length===Object.keys(s.cases).length,
    'Plan incohérent '+name);
  for (const {id} of plan.cases) {
    const row=s.cases[id];
    check(digest(row?.[4]) && row.length===R28.columns.length,name+'/'+id+' sans preuve');
    if (r28root) {
      const raw=fs.readFileSync(join(r28root,name,id,'result.json'));
      const {report}=JSON.parse(raw);
      assert.deepEqual(row,[report.kind,report.physicalPassed,report.numeric.passed,report.verdict,sha(raw)],name+'/'+id);
    }
    ++cases;
  }
}
check(cases===283,'Effectif R28');
for (const id of ['P10hold','P10transfer','P10auto']) {
  check(status.includes('H/'+id) && R28.series.H.cases[id][4]===archive.livraisonR28['preuves/H/'+id+'/result.json'],
    'Comparaison R28 incomplète '+id);
}
const latest=json('docs/evidence/r29.json');
let verified=0;
function external29(file,hash) {
  check(digest(hash),'Empreinte invalide '+file);
  if (!r29root) return;
  const raw=fs.readFileSync(join(r29root,file));
  check(sha(raw)===hash,'Preuve R29 altérée '+file);
  verified++;
  return raw;
}
for (const [file,hash] of Object.entries(latest.source)) {
  if (file.startsWith('web/dist/')) external29('LaboratoireHumain/'+file,hash);
  else check(tracked.has(file)&&sha(fs.readFileSync(file))===hash,'Source R29 différente '+file);
}
for (const [file,hash] of Object.entries(latest.files)) external29(file,hash);
const ids=new Set();
for (const [name,n] of Object.entries({H:16,M:48,V:48,I:18,J:10})) {
  const parent=['I','J'].includes(name)?'frontiere/':'essais/';
  const group=latest.groups[name],f='docs/experiments/r29-'+name+'.json',plan=json(f);
  check(group.plan===sha(fs.readFileSync(f))&&plan.id===name&&plan.cases.length===n&&
    group.physical===plan.budget&&group.preparation===(plan.preparationBudget??0),'Plan R29 différent '+name);
  const bytes=external29(parent+name+'/registre.json',group.ledger);
  if (bytes) {
    const ledger=JSON.parse(bytes);
    assert.deepEqual(ledger.plan,plan);
    for(const [file,hash] of Object.entries(latest.source))
      check(ledger.sources[file]===hash,'Source divergente '+name+'/'+file);
  }
  for(const {id} of plan.cases) {
    const key=name+'/'+id,row=latest.results[key];
    ids.add(key);
    check(['PASS','FAIL','INCONCLUSIVE'].includes(row?.verdict),'Classe absente '+key);
    const raw=external29(parent+key+'/result.json',row.sha256);
    if(raw) {
      const {report:r}=JSON.parse(raw);
      assert.deepEqual(row,{verdict:r.verdict,kind:r.kind,fall:r.fall.observed,
        satMs:r.extrema.maxSaturationMs,sha256:sha(raw)},key);
    }
  }
}
check(ids.size===140&&Object.keys(latest.results).length===140,'Effectif R29');
const release=json('docs/evidence/r30-sources.json');
check(release.mujoco===pkg.dependencies['@mujoco/mujoco'],'Moteur R30 différent');
for(const [file,hash] of Object.entries(release.source)){
  if(file.startsWith('web/dist/'))continue; // Contrôle du paquet après construction.
  check(tracked.has(file)&&sha(fs.readFileSync(file))===hash,'Source R30 différente '+file);
}
let totals=0,observed=0;
for(const key of ['A','B','C']){
  const {steps,observations,evidence,digest:hash,reports}=release.series[key];
  totals+=steps;observed+=observations;
  check(tracked.has(evidence)&&sha(fs.readFileSync(evidence))===hash,'Lecture R30 différente '+key);
  const summary=json(evidence);
  check((summary.integrations??summary.totals.integrations)===steps,'Intégrations R30 '+key);
  check(Object.keys(reports).length===3,'Fichiers R30 '+key);
  for(const [file,meta] of Object.entries(reports)){
    check(tracked.has(file)&&sha(fs.readFileSync(file))===meta.sha256&&
      read(file).trimEnd().split('\n').length===meta.rows+1,'Journal R30 différent '+file);
  }
}
check(totals===1854304&&observed===1335904,'Effectifs R30');
assert.deepEqual(commandErrors('npm run introuvable && node scripts/absent.mjs && node --test tests/absent.test.mjs'),[
  'script npm inconnu introuvable','outil absent scripts/absent.mjs','test absent tests/absent.test.mjs'
]);
assert.equal(commandErrors('F99 R28.series.H.cases.aucun').length,2);
assert.deepEqual(scan('## Équilibre physique\n~~~sh\n[a](absent)\n~~~\n[b](b.md#test)'),
  {anchors:new Set(['équilibre-physique']),urls:[[5,'b.md#test']]});
console.log({guides:active.size,documents:docs.length,liens:links,absencesHistoriques:legacy,
  horsDepotR28:external,preuvesR26:csv.length,casR28:cases,casR29:ids.size,integrationsR30:totals,
  fichiersExternesVerifies:verified+(r26root?csv.length:0)+(r28root?cases+Object.keys(R28.series).length:0),erreurs:errors.length});
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode=1;
}
