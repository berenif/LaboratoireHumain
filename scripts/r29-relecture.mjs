// Relecture des suffixes R29. Aucun import du banc ni des commandes R26–R29.
// Cinématique de copies des mesures, aucune intégration ou résolution de force.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,basename} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {reviewPhysical,detectResponse} from './r28-verdict.mjs';
import load from '../web/dist/vendor/mujoco.js';

const [root,out,...series]=process.argv.slice(2);
const safe=s=>/^[a-zA-Z0-9_-]+$/.test(s);
const verify=series[0]==='--verify';
if(verify)series.shift();
assert(root&&out&&(verify===fs.existsSync(out))&&series.length&&series.every(safe)&&new Set(series).size===series.length,
  'Usage: node scripts/r29-relecture.mjs ../essais ../Relecture.json H M V (sortie neuve)');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=f=>fs.readFileSync(f);
const report={integrations:0,version:1,scriptSHA:sha(read(new URL(import.meta.url))),files:{},series:{},
  counts:{cases:0,transformed:0,pass:0,fail:0,inconclusive:0,additional:0,falseDouble:0,blindDifferences:0}};
function data(key){
  const b=read(join(root,key));
  report.files[key]=sha(b);
  return key.endsWith('.gz')?JSON.parse(gunzipSync(b)):JSON.parse(b);
}
const cp=data('prefix/checkpoint-8000.json.gz');
assert.equal(cp.steps,8000);assert.equal(cp.grab,null);assert.equal(cp.config.spec,16383);
assert.equal(cp.controller.phase,'Station');
const prefix=[];
for(let n=800;n<=8000;n+=800)prefix.push(...data('prefix/trace-'+n+'.json.gz'));
assert.equal(prefix.length,8000);
assert.equal(sha(cp.native),'6426ba1e75c3acd3e86cebc790116a3e282bb4d5f0364d776a10ee5b796a6884');
assert.equal(sha(JSON.stringify(prefix)),'a1cfb4f468d0041d247254802d203e701c1225c8d6efac543995aa5377572c8d');
const pins=new Map(read('docs/evidence/r26-sha256.csv').toString().split(/\r?\n/).map(x=>{
  const [f,,h]=x.split(';');return [f,h];
}));
report.originalGzip=Object.entries(report.files).filter(([f])=>!f.includes('checkpoint'))
  .every(([f,h])=>h===pins.get(f.replace('prefix/','F04/')));
const priors={7:prefix,10:prefix.map(r=>({...r,L:r.F,F:r.L,foot:r.free,free:r.foot}))};
const required=['web/mujoco/r29.js','web/mujoco/r28.js','web/mujoco/recovery.js','web/dist/engine.js',
  'web/dist/humanoid.xml','web/dist/vendor/mujoco.js','web/dist/vendor/mujoco.wasm',
  'scripts/reprise-numeric.mjs','scripts/r28-verdict.mjs','scripts/reprise-verdict.mjs'];
const mj=await load(),m=mj.MjModel.from_xml_string(read('web/dist/humanoid.xml').toString()),d=new mj.MjData(m);
assert.equal(mj.mj_versionString(),'3.17.0');
const J=new mj.DoubleBuffer(81),R=new mj.DoubleBuffer(81);
const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const close=(v,w)=>Number.isFinite(v)&&Math.abs(v-w)<1e-10;
const same=(v,w)=>finite(v,w.length)&&v.every((x,k)=>close(x,w[k]));
const feet=[7,10];
// Géométrie vérifiée depuis les poses enregistrées. Les huit centres de
// calottes sont reconstruits sans utiliser le calcul de garde du contrôleur.
function pose(r,hand){
  assert(finite(r.q,28)&&finite(r.dq,27)&&finite(r.energy,2));
  assert(close(Math.hypot(...r.q.slice(3,7)),1));
  d.qpos.set(r.q);d.qvel.set(r.dq);
  mj.mj_fwdPosition(m,d);mj.mj_comVel(m,d);mj.mj_subtreeVel(m,d);
  assert(same(r.c,d.subtree_com.subarray(3,6))&&same(r.v,d.subtree_linvel.subarray(3,6))
    &&same(r.H,d.subtree_angmom.subarray(3,6)),'centre ou moment '+r.i);
  const x=d.xpos,U=d.xmat;
  assert(same(r.point,x.subarray(3*hand,3*hand+3)),'point de prise');
  assert(close(r.pelvis,Math.acos(Math.max(-1,Math.min(1,U[44])))));
  if(r.points){
    const cs=d.contact,remaining=[...r.points];
    try{
      for(let i=0;i<d.ncon;i++){
        const c=cs.get(i);
        try{
          const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
          if(a*b)continue;
          const pos=c.pos,k=remaining.findIndex(pt=>pt.body===a+b&&same(pt.position,pos));
          if(k>=0)remaining.splice(k,1);
        }finally{c.delete()}
      }
    }finally{cs.delete()}
    assert(!remaining.length,'contact enregistré sans correspondance géométrique à '+r.i);
  }
  for(const b of feet){
    const s=r.side[b],k=b*9,sign=b===7?-1:1;
    assert(same(s.pos,x.subarray(3*b,3*b+3))&&close(s.yaw,Math.atan2(U[k+3],U[k])));
    const ends=[[-.07,0],[-.07,.02],[.14,.04],[.14,-.02]];
    const gap=Math.min(...ends.map(([a,y])=>s.pos[2]+a*U[k+6]+sign*y*U[k+7]))-.027;
    assert(close(s.clear,gap),'garde '+b+' à '+r.i);
    mj.mj_jacBody(m,d,J,R,b);
    for(const [buf,v] of [[J,s.vel],[R,s.w]]){
      const A=buf.GetView();
      for(let j=0;j<3;j++){
        let n=0;for(let i=0;i<27;i++)n+=A[27*j+i]*r.dq[i];
        assert(close(v[j],n),'vitesse pied');
      }
    }
  }
}
function observe(rows,step,fall){
  const flights=[],unloadedDouble=[];
  for(const b of feet){
    let active=null,low=null;
    for(const row of rows){
      const i=row.i,s=row.side[b],load=row.loads[b]??0,off=load<1&&s.clear>0;
      if(off){
        if(!active){
          active={body:b,from:i,to:i+1,maxMM:0,doubleMs:0,travelMM:0};
          flights.push(active);
        }
        active.to=i+1;active.maxMM=Math.max(active.maxMM,s.clear*1000);
        const a=rows[active.from].side[b].pos;
        active.travelMM=Math.max(active.travelMM,1000*Math.hypot(s.pos[0]-a[0],s.pos[1]-a[1]));
        if(row.phase==='Double appui')active.doubleMs+=1.25;
      }else active=null;
      if(row.phase==='Double appui'&&load<1){
        if(!low){low={body:b,from:i,to:i+1,ms:0,separatedMs:0};unloadedDouble.push(low)}
        low.to=i+1;low.ms+=1.25;if(off)low.separatedMs+=1.25;
      }else low=null;
    }
  }
  flights.sort((a,b)=>a.from-b.from);
  for(const x of flights){
    x.ms=1.25*(x.to-x.from);
    x.when=fall.fallenAt!=null&&x.from>=fall.fallenAt?'après chute':
      step.takeoff==null?'sans pas significatif':x.to<=step.takeoff?'avant':
      x.from>=step.contact?'après':x.body===step.body&&x.from===step.takeoff?'principal':'simultané';
  }
  return {flights,unloadedDouble,additional:flights.filter(x=>['avant','après','simultané'].includes(x.when)).length};
}

function review(folder,entry,spec){
  const {id}=spec;
  assert(safe(id)&&entry.complete===true&&entry.physical===4800&&entry.id===id);
  const base=folder+'/'+id+'/';
  const initial=data(base+'initial.json'),terminal=data(base+'terminal.json'),record=data(base+'result.json');
  assert.deepEqual(initial.spec,spec);assert.deepEqual(entry.spec,spec);assert.deepEqual(record,entry);
  assert.equal(sha(initial.native),entry.initialSHA);
  assert.equal(initial.code,cp.config.spec);
  const transformed=!!(spec.dy||spec.dx||spec.yaw||spec.mu||spec.preload);
  if(!transformed)assert.equal(initial.native,cp.native,'état initial '+base);
  const bytes=Buffer.from(initial.native,'base64'),native=Array.from(new Float64Array(bytes.buffer,bytes.byteOffset,bytes.length/8));
  assert(native.length===233&&native.every(Number.isFinite));
  if(spec.preload){
    const prep=data(base+'preload.json.gz');
    assert.equal(prep.length,120);
    const start=Buffer.from(cp.native,'base64'),x=Array.from(new Float64Array(start.buffer,start.byteOffset,233));
    assert.deepEqual(prep[0].pre.qpos,x.slice(1,29));assert.deepEqual(prep[0].pre.qvel,x.slice(29,56));
    assert.equal(prep[0].pre.time,x[0]);
    for(let i=0;i<prep.length;i++){
      const {pre,check,external,ctrl}=prep[i];
      assert.equal(check.passed,true,'précharge non auditée');
      assert(finite(external,102)&&external.every((v,k)=>v===(k===7?spec.preload:0)));
      assert(finite(ctrl,21)&&ctrl.every(u=>Math.abs(u)<=1));
      const next=prep[i+1]?.pre??{time:native[0],qpos:native.slice(1,29),qvel:native.slice(29,56)};
      assert.equal(pre.time+1/800,next.time);
      for(let j=0;j<28;j++)if(j<3||j>=7)
        assert.equal(pre.qpos[j]+next.qvel[j<3?j:j-1]*(1/800),next.qpos[j],'continuité de précharge');
    }
  }
  const rows=[];
  for(let n=800;n<=4800;n+=800){
    const part=data(base+'trace-'+n+'.json.gz');assert.equal(part.length,800);rows.push(...part);
  }
  assert.equal(rows[0].t,native[0]);
  assert.deepEqual(rows[0].q,native.slice(1,29));assert.deepEqual(rows[0].dq,native.slice(29,56));
  assert.equal(terminal.i,4800);assert.equal(terminal.t,rows.at(-1).t+1/800);
  const hand=spec.hand==='R'?13:16;
  pose(terminal,hand);
  const events=[];
  for(const r of rows){
    pose(r,hand);
    assert(typeof r.phase==='string');
    if(events.at(-1)?.phase!==r.phase)events.push({i:r.i,phase:r.phase});
    const loads={};
    for(const p of r.points){
      assert(Number.isInteger(p.body)&&p.body>0&&p.body<=16&&p.dim===3&&finite(p.position,3));
      assert(same(p.normal,[0,0,1])&&finite(p.friction,5));
      assert(p.friction[0]===(spec.mu??1)&&p.friction[1]===p.friction[0]);
      loads[p.body]=(loads[p.body]??0)+p.load;
    }
    for(const b of new Set([...Object.keys(loads),...Object.keys(r.loads)]))
      assert.equal(r.loads[b]??0,loads[b]??0,'effort au sol '+base+r.i);
    r.loads=loads;
  }
  assert.deepEqual(events,entry.events);
  const forceSHA=()=>sha(Buffer.from(Float64Array.from(rows.flatMap(r=>r.force)).buffer));
  if(forceSHA()!==entry.forceSHA&&spec.force){
    // JSON perd le signe de zéro dans une composante imposée négative.
    const a=((spec.yaw||0)+(spec.deg||0))*Math.PI/180;
    for(const r of rows)if(r.i<Math.round(800*(spec.release??3.8))){
      for(const [i,t] of [Math.cos(a),Math.sin(a)].entries())if(r.force[i]===0&&t<0)r.force[i]=-0;
    }
  }
  assert.equal(forceSHA(),entry.forceSHA,'histoire de force '+base);
  // L'orientation de la traction, le seuil de réponse et les charges suffisent.
  const trigger=detectResponse(rows),start=Math.max(0,trigger)+360;
  const support=rows.slice(start,start+40).reduce((v,r)=>v+(r.loads[7]??0)-(r.loads[10]??0),0)>=0?7:10;
  const inferred=rows.findLastIndex(r=>r.force.some(x=>x!==0))+1;
  const declared=Math.round(800*(spec.release??3.8));
  assert(inferred<=declared&&declared<4800,'force non déclarée après lâcher');
  const align=r=>{
    const f=r.side[support],g=r.side[17-support];
    return {...r,foot:f.pos,free:g.pos,fv:f.vel.slice(0,2),yaw:f.yaw,clear:g.clear,
      L:r.loads?.[support]??0,F:r.loads?.[17-support]??0};
  };
  const study=(transformed?[]:priors[support]).concat(rows.map(align));
  const judge=releaseAt=>reviewPhysical(study,{releaseAt,support,terminal:align(terminal)});
  const blind=judge(inferred),planned=inferred===declared?blind:judge(declared);
  const normalize=x=>JSON.parse(JSON.stringify(x));
  assert.deepEqual(normalize(planned),entry.report,'verdict enregistré différent '+base);
  assert.equal(entry.transformed,transformed,'contrat de préfixe '+base);
  assert(!planned.issues.length,'intégrité '+base+planned.issues);
  assert(!transformed||!planned.passed);
  const changed=blind.verdict!==planned.verdict||blind.kind!==planned.kind;
  const physical=observe(rows,{...blind.step,body:17-support},blind.fall);
  const c=report.counts;c.cases++;
  if(transformed)c.transformed++;
  else c[blind.verdict.toLowerCase()]++;
  if(changed)c.blindDifferences++;
  if(physical.additional)c.additional++;
  if(physical.unloadedDouble.length)c.falseDouble++;
  const noInput=!spec.cm&&!spec.force&&inferred===0;
  return {id,support,trigger,initialSHA:entry.initialSHA,transformed,noInput,
    qualifiable:!transformed&&blind.numeric.passed&&(inferred===declared||noInput),
    declared,inferred,changed,recorded:planned.verdict,blind:blind.verdict,kind:blind.kind,
    numeric:blind.numeric,fall:blind.fall,...physical};
}

try{
  for(const name of series){
    const l=data(name+'/registre.json'),cases=l.plan.cases;
    assert.deepEqual(l.plan,JSON.parse(read('docs/experiments/r29-'+name+'.json')));
    assert.equal(l.plan.id,name);assert.equal(l.engine,'3.17.0');assert.equal(l.prefixSHA,report.files['prefix/checkpoint-8000.json.gz']);
    assert.equal(l.results.length,cases.length);assert.equal(l.physical,4800*cases.length);
    assert.equal(l.preparation??0,120*cases.filter(x=>x.preload).length);
    assert(cases.length&&new Set(cases.map(s=>s.id)).size===cases.length&&l.physical<=l.plan.budget);
    const frozen={};
    for(const f of required){
      assert(/^[a-f0-9]{64}$/.test(l.sources[f]),f);
      frozen[f]=l.sources[f];
      if(!f.endsWith('r29.js'))assert.equal(sha(read(f)),frozen[f],f);
    }
    for(const [f,h] of Object.entries(l.sources))if(/\.m?js$/.test(f)){
      assert.equal(sha(read(join(root,name,'sources',basename(f)))),h,f);
    }
    if(['H','M','V'].includes(name))assert.equal(frozen['web/mujoco/r29.js'],
      'd4a22584eedf4ce57823b86e328542e40a2cf24f8601451dbcb374b9217d3f77','gel R29 H');
    report.frozen??=frozen;
    assert.deepEqual(frozen,report.frozen,'commande ou lecteur différent '+name);
    const summary=report.series[name]={cases:[],benchSHA:l.sources['scripts/r29-lab.mjs']};
    for(const [i,spec] of cases.entries())summary.cases.push(review(name,l.results[i],spec));
    console.log(name,summary.cases.length,report.counts);
  }
  report.commandMatchesWorkingTree=sha(read('web/mujoco/r29.js'))===report.frozen['web/mujoco/r29.js'];
  if(verify)assert.deepEqual(JSON.parse(JSON.stringify(report)),JSON.parse(read(out)),'rapport ou pièces altérés');
  else fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}finally{J.delete();R.delete();d.delete();m.delete()}
