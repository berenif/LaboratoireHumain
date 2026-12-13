// Contre-lecture de r28-lab sans intégration et sans chargement du contrôleur.
// node scripts/r28-review.mjs ../preuves B C D E F GL GR
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {review} from './reprise-verdict.mjs';
import {verifySources} from './reprise-evidence.mjs';
import {reviewPhysical} from './r28-verdict.mjs';

const [root='../preuves',...series]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=f=>readFileSync(f),json=f=>JSON.parse(read(f));
const canon=x=>JSON.parse(JSON.stringify(x));
const f64=a=>Buffer.from(Float64Array.from(a).buffer);
const unpack=f=>JSON.parse(gunzipSync(read(f)));
const hz=800,h=1/hz,origin=8000,end=4800,eps=128*Number.EPSILON;
const zeros=[0,0,0];
const source=sha(read(new URL(import.meta.url)));
const location=join(root,'prefix'),path=f=>join(location,f);
const cp=unpack(path('checkpoint-8000.json.gz'));
const prefixSHA=sha(read(path('checkpoint-8000.json.gz')));
assert(cp.steps===origin&&cp.config.spec===16383&&cp.config.tolerance===1e-14);
assert(cp.grab===null&&cp.controller.phase==='Station');
assert.equal(cp.config.engine,'3.17.0');
verifySources(cp.config.sources);
const reference=review(location);
assert(reference.passed&&reference.numeric.passed);
assert.deepEqual(reference,json(path('verdict.json')));
const initial=[];
for(let i=800;i<=origin;i+=800)initial.push(...unpack(path('trace-'+i+'.json.gz')));
assert.equal(initial.length,origin);
const prefix={7:initial,10:initial.map(r=>({...r,L:r.F,F:r.L,foot:r.free,free:r.foot}))};
const out=join(root,'relecture');mkdirSync(out,{recursive:true});

function block(n){return 'trace-'+n+'.json.gz'}
function traces(dir,hashes){
  const rows=[];
  for(let n=800;n<=end;n+=800){
    const name=block(n),b=read(join(dir,name));
    hashes[name]=sha(b);
    rows.push(...JSON.parse(gunzipSync(b)));
    assert.equal(rows.length,n);
  }
  return rows;
}

// Les historiques réfléchis contiennent des -0 IEEE 754. La sérialisation
// JSON les écrit 0. On reconstruit donc les signes depuis la source et la
// main déclarée avant de vérifier l'empreinte binaire de l'entrée.
const histories=new Map();
function prescribed(dir,spec){
  const {history,historySHA,hand='L',release=3.8}=spec;
  assert(/^[\w-]+\/[\w-]+$/.test(history));
  if(!histories.has(history)){
    const where=join(root,history),original=json(join(where,'result.json'));
    const forces=traces(where,{}).map(r=>r.force);
    assert.equal(sha(f64(forces.flat())),original.metrics.forceSHA);
    histories.set(history,{spec:original.spec,forces});
  }
  const old=histories.get(history);
  assert.equal(old.spec.release??3.8,release);
  const mirror=hand!==(old.spec.hand??'L');
  const forces=old.forces.map(([x,y,z])=>[x,mirror?-y:y,z]);
  assert.equal(sha(f64(forces.flat())),historySHA,'historique reconstruit');
  assert.deepEqual(canon(forces),unpack(join(dir,'input.json.gz')),'entrée enregistrée');
  return forces;
}

function input(rows,dir,spec,releaseAt){
  const {cm,force,deg=0,ramp=.5,pulse}=spec;
  assert(!!cm!==!!force);
  const prescribedForces=spec.history?prescribed(dir,spec):null;
  const angle=deg/(180/Math.PI),direction=[Math.cos(angle),Math.sin(angle),0];
  const smooth=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(6*u-15));
  const held=rows[0].point;
  const actual=createHash('sha256'),expected=createHash('sha256');
  for(const [i,r] of rows.entries()){
    assert.equal(i,r.i);
    actual.update(f64(r.force));
    let target=null,wanted=zeros;
    if(i<releaseAt){
      const u=smooth(i/(hz*ramp));
      if(prescribedForces)wanted=prescribedForces[i];
      else if(force){
        let size=force*u;
        if(pulse){
          const [peak,onset,duration,off]=pulse;
          size+=peak*(smooth((i/hz-onset)/duration)-smooth((i/hz-off)/duration));
        }
        wanted=direction.map(x=>x*size);
      }else{
        target=held.map((x,j)=>x+direction[j]*(cm/100*u));
        const prev=i?rows[i-1].point:held;
        const raw=r.point.map((x,j)=>120*(target[j]-x)-12*((x-prev[j])*hz));
        const norm=Math.hypot(...raw);
        wanted=norm>180?raw.map(x=>x*(180/norm)):raw;
      }
    }
    if(!target)assert.equal(r.target,null);
    else assert(target.every((x,j)=>r.target[j]===x),'cible à '+i);
    assert(wanted.every((x,j)=>r.force[j]===x),'traction à '+i);
    // Addition dans un accumulateur de force initialement à +0.
    expected.update(f64(wanted.map(x=>0+x)));
  }
  const forceSHA=actual.digest('hex');
  assert.equal(forceSHA,expected.digest('hex'));
  return forceSHA;
}

// L'audit Euler enregistré reste celui de l'intégration. Refaire ici
// indépendamment la continuité d'orientation depuis la vitesse post-pas.
function orientation(before,after){
  const [a,b,c]=after.dq.slice(3,6),[w,x,y,z]=before.q.slice(3,7);
  const speed=Math.hypot(a,b,c),angle=speed*h/2;
  const f=speed?Math.sin(angle)/speed:h/2;
  const u=Math.cos(angle),p=f*a,q=f*b,r=f*c;
  const next=[w*u-x*p-y*q-z*r,w*p+x*u+y*r-z*q,w*q-x*r+y*u+z*p,w*r+x*q-y*p+z*u];
  return Math.max(...next.map((v,j)=>Math.abs(v-after.q[j+3])),
    Math.abs(Math.hypot(...after.q.slice(3,7))-1));
}

// mjSTATE_INTEGRATION du modèle fixé par le SHA du XML, 233 doubles.
// Temps, qpos, qvel, warmstart, ctrl, qfrc_applied, xfrc_applied.
function checkpoint(raw,k,spec,rows,terminal,releaseAt){
  const current=rows[k]??terminal,prev=k?rows[k-1]:initial.at(-1),body=spec.hand==='R'?13:16;
  const saved=JSON.parse(gunzipSync(raw));
  assert.equal(saved.steps,origin+k);
  assert.deepEqual(saved.spec,spec);assert.equal(saved.code,cp.config.spec);
  const buf=Buffer.from(saved.native,'base64');
  assert.equal(buf.length,233*8);
  const state=Array.from({length:233},(_,j)=>buf.readDoubleLE(8*j)||0);
  assert(Array.from({length:233},(_,j)=>buf.readDoubleLE(8*j)).every(Number.isFinite));
  assert.equal(state[0],current.t);
  assert.equal(state[0],prev.t+h);
  assert.deepEqual(state.slice(1,29),current.q);
  assert.deepEqual(state.slice(29,56),current.dq);
  assert.deepEqual(state.slice(83,104),prev.ctrl);
  assert(state.slice(104,131).every(x=>x===0));
  for(let j=131;j<233;j++){
    const offset=j-131-body*6;
    assert.equal(state[j],offset>=0&&offset<6?prev.external[offset]:0);
  }
  if(k===0){
    for(const key of ['native','controller','previousCom','reactions','fallen','grab'])
      assert.deepEqual(saved[key],cp[key],key+' au préfixe');
  }else{
    assert.equal(saved.controller.phase,prev.phase);
    assert.equal(saved.fallen,prev.fallen);
    assert.equal(saved.reactions.atTime,prev.t);
    assert.deepEqual(saved.reactions.normalLoads,prev.loads);
    if(k<=releaseAt){
      assert.equal(saved.grab.body,body);
      assert.deepEqual(saved.grab.local,zeros);
      assert.deepEqual(saved.grab.previous,prev.point);
      assert.deepEqual(saved.grab.target,spec.force?rows[0].point:prev.target);
    }else assert.equal(saved.grab,null);
  }
  return sha(saved.native);
}
function examine(dir,run){
  const {id,spec,report}=run;
  assert(/^[\w-]+$/.test(id)&&spec.id===id);
  assert(run.complete&&run.physical===end);
  assert.deepEqual(json(join(dir,'result.json')),run);
  const hashes={},rows=traces(dir,hashes),terminal=json(join(dir,'terminal.json'));
  const releaseAt=Math.round((spec.release??3.8)*hz);
  const forceSHA=input(rows,dir,spec,releaseAt);
  assert.equal(forceSHA,run.metrics.forceSHA);
  let finalSHA;
  for(let k=0;k<=end;k+=800){
    const name='checkpoint-'+k+'.json.gz',b=read(join(dir,name));
    hashes[name]=sha(b);
    finalSHA=checkpoint(b,k,spec,rows,terminal,releaseAt);
  }
  assert.equal(finalSHA,run.finalSHA);
  const {support}=report;
  const events=[];
  let firstStop=null,qp=null,error=0;
  for(const [i,r] of rows.entries()){
    error=Math.max(error,orientation(r,rows[i+1]??terminal));
    const a=r.side[support],b=r.side[17-support];
    Object.assign(r,{foot:a.pos,free:b.pos,fv:a.vel.slice(0,2),yaw:a.yaw,clear:b.clear,
      L:r.loads[support]??0,F:r.loads[17-support]??0});
    if(!r.requested.length)firstStop??={i,reason:r.abort||r.phase};
    if(r.qp&&!r.qp.ok)qp??=i;
    if(r.phase!==events.at(-1)?.phase)events.push({i,phase:r.phase});
  }
  assert(error<=eps,'quaternion');
  assert.deepEqual(events,run.events);
  assert.deepEqual(firstStop,run.firstStop);assert.equal(qp,run.firstQPfailure);
  const checked=reviewPhysical(prefix[support].concat(rows),{support,releaseAt,terminal});
  assert.deepEqual(canon(checked),report);
  assert.equal(run.pass,checked.passed&&qp===null);
  return {id,consistent:true,pass:run.pass,verdict:checked.verdict,
    numericFailures:checked.numeric.failed,forceSHA,historySHA:spec.historySHA,
    checkpoints:7,finalSHA,maxQuaternionError:error,hashes};
}

for(const name of series.length?series:['B','C','D','E','F','GL','GR']){
  assert(/^[\w-]+$/.test(name));
  const dir=join(root,name),b=read(join(dir,'registre.json')),ledger=JSON.parse(b);
  const manifest='docs/experiments/r28-'+name+'.json';
  if(existsSync(manifest))assert.deepEqual(ledger.plan,json(manifest));
  assert.equal(ledger.prefixSHA,prefixSHA);assert.equal(ledger.engine,'3.17.0');
  assert.equal(ledger.predictions,0);
  assert.equal(ledger.physical,ledger.results.reduce((n,r)=>n+r.physical,0));
  assert(ledger.physical<=ledger.plan.maxLive);
  assert.deepEqual(ledger.results.map(r=>r.spec),ledger.plan.cases,'série incomplète '+name);
  for(const [file,hash] of Object.entries(ledger.sourceSHA)){
    const archived=join(dir,'sources',basename(file));
    assert.equal(sha(read(existsSync(archived)?archived:file)),hash,file);
  }
  const report={name,readerSHA:source,ledgerSHA:sha(b),prefixSHA,initialRows:origin,
    live:0,predictedSubsteps:0,reviewedSuffixRows:ledger.physical,results:[],consistent:true};
  for(const run of ledger.results){
    try{report.results.push(examine(join(dir,run.id),run))}
    catch(e){
      const error=e.message.slice(0,600),where=e.stack.split('\n').find(s=>s.includes('r28-review.mjs:'));
      console.error(name,run.id,error,where);
      report.results.push({id:run.id,consistent:false,error,where});
      report.consistent=false;process.exitCode=1;
    }
  }
  writeFileSync(join(out,name+'.json'),JSON.stringify(report,null,2)+'\n');
  console.log(name,report.results.filter(r=>r.consistent).length,'/',report.results.length,
    'cohérents, dont',report.results.filter(r=>r.pass).length,'essais acceptés');
}
