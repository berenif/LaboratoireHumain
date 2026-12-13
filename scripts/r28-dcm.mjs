// Lecture de trajectoires déjà mesurées. Aucun moteur ni contrôleur importé.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

const [input='../preuves/B',output='../preuves/dcm-B']=process.argv.slice(2);
const digest=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync(join(input,'registre.json'));
const ledger=JSON.parse(bytes);
const hz=800,g=9.81,weightN=400.67984818;
const horizons=[40,80,160],landmarks=['half','beforeRelease','release','plus100'];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const mul=(a,s)=>[a[0]*s,a[1]*s];
const norm=v=>Math.hypot(...v);
const mm=v=>mul(v,1000);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

// Distance signée à la frontière. Un segment ou un seul point a une marge
// au mieux nulle. L'absence de contact ne peut pas produire un succès.
function hull(points){
  const half=path=>{
    const out=[];
    for(const p of path){
      while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();
      out.push(p);
    }
    return out.slice(0,-1);
  };
  const path=points.map(p=>p.position.slice(0,2)).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
    .filter((p,i,v)=>!i||p[0]!==v[i-1][0]||p[1]!==v[i-1][1]);
  return path.length<3?path:half(path).concat(half(path.reverse()));
}
function margin(path,q){
  if(!path.length)return null;
  if(path.length===1)return -norm(sub(q,path[0]))*1000;
  let d=Infinity,inside=path.length>2;
  for(let k=0;k<path.length;k++){
    const a=path[k],b=path[(k+1)%path.length],u=sub(q,a),e=sub(b,a);
    if(cross(a,b,q)<0)inside=false;
    const t=Math.max(0,Math.min(1,dot(u,e)/dot(e,e)));
    d=Math.min(d,norm(sub(u,mul(e,t))));
  }
  return (inside?1:-1)*d*1000;
}
const square=hull([[0,0],[1,1],[0,1],[1,0],[.5,.5]].map(position=>({position})));
assert.equal(margin(square,[.25,.25]),250);
assert.equal(margin(square,[1.5,.5]),-500);
assert.equal(margin([[0,0],[1,0]],[.5,.1]),-100);

function state(r){
  const {c,v,force,point}=r;
  assert(c[2]>0&&[c,v,force,point].every(a=>a.length===3&&a.every(Number.isFinite)));
  const omega=Math.sqrt(g/c[2]),xi=plus(c,mul(v,1/omega));
  const beta=mul(sub(mul(force,point[2]),mul(sub(point,c),force[2])),1/weightN);
  const feet=r.points.filter(p=>p.body===7||p.body===10);
  const load=feet.reduce((s,p)=>s+p.load,0);
  const cop=load>1?[0,1].map(j=>feet.reduce((s,p)=>s+p.position[j]*p.load,0)/load):null;
  const nonfoot=r.points.some(p=>p.body!==7&&p.body!==10&&p.load>.1);
  return {omega,xi,beta,cop,nonfoot,feet};
}

function snapshot(r,s){
  const polygon=hull(s.feet.filter(p=>p.load>.1)),required=plus(s.xi,s.beta);
  const loads=[r.loads[7]??0,r.loads[10]??0];
  return {i:r.i,t:r.i/hz,loads,both:loads.every(f=>f>30),xiMM:mm(s.xi),betaMM:mm(s.beta),
    requiredMM:mm(required),copMM:s.cop&&mm(s.cop),hullMM:polygon.map(mm),
    marginMM:margin(polygon,required),withoutMM:margin(polygon,s.xi),
    validContact:!!s.cop&&!s.nonfoot};
}

function stats(values){
  const sorted=values.sort((a,b)=>a-b),n=values.length;
  const mean=f=>values.reduce((s,v)=>s+f(v),0)/n;
  return {mean:mean(v=>v),rms:Math.sqrt(mean(v=>v*v)),p95:sorted[Math.ceil(.95*n)-1],max:sorted.at(-1)};
}
function summaries(bins){
  return Object.fromEntries(Object.entries(bins).map(([k,b])=>[k,{
    n:b.hold.length,hold:stats(b.hold),cop:stats(b.cop),moment:stats(b.moment),
    betterThanHold:b.betterThanHold,betterThanCop:b.betterThanCop
  }]));
}
const pooled={},windows={valid:0,badAudit:0,noCOP:0,nonfoot:0};
function record(bins,key,hold,cop,moment){
  const b=bins[key]??={hold:[],cop:[],moment:[],betterThanHold:0,betterThanCop:0};
  b.hold.push(hold);b.cop.push(cop);b.moment.push(moment);
  if(moment<hold)b.betterThanHold++;
  if(moment<cop)b.betterThanCop++;
}

function readCase(run){
  const {id,spec,report,firstStop}=run;
  assert(/^[a-zA-Z0-9_-]+$/.test(id));
  const frames=[],hashes={};
  for(let end=800;end<=4800;end+=800){
    const file='trace-'+end+'.json.gz',compressed=readFileSync(join(input,id,file));
    hashes[file]=digest(compressed);
    frames.push(...JSON.parse(gunzipSync(compressed)));
    assert.equal(frames.length,end);
  }
  const stop=firstStop?.i??frames.length,release=Math.round((spec.release??3.8)*hz);
  const states=[],bad=[0],other=[0];
  for(let i=0;i<stop;i++){
    const r=frames[i];assert.equal(i,r.i);
    if(i>=release)assert.equal(norm(r.force),0);
    const s=state(r);states.push(s);
    bad.push(bad[i]+(r.check?.passed===true?0:1));
    other.push(other[i]+Number(s.nonfoot));
  }
  const samples={};
  for(const [name,i] of Object.entries({half:400,beforeRelease:release-1,release,plus100:release+80,last:stop-1})){
    samples[name]=states[i]?snapshot(frames[i],states[i]):null;
  }
  const bins={},anchors=[];
  for(const n of horizons){
    const duration=n/hz,ms=duration*1000;
    for(let i=0;i+n<stop;i++){
      const end=i+n;
      if(bad[end]!==bad[i]){windows.badAudit++;continue}
      if(other[end]!==other[i]){windows.nonfoot++;continue}
      const {xi,beta,cop,omega}=states[i];
      if(!cop){windows.noCOP++;continue}
      windows.valid++;
      const actual=mm(sub(states[end].xi,xi));
      const scale=1000*Math.expm1(omega*duration);
      const noMoment=mul(sub(xi,cop),scale);
      const moment=mul(sub(plus(xi,beta),cop),scale);
      const errors=[norm(actual),norm(sub(noMoment,actual)),norm(sub(moment,actual))];
      const groups=[end<=release?'before':i<release?'cross':'after'];
      if(i>=release&&i<release+160)groups.push('earlyAfter');
      for(const group of groups){
        const key=group+'-'+ms;
        record(bins,key,...errors);record(pooled,key,...errors);
      }
      if([400,release-n/2,release,release+80].includes(i))
        anchors.push({i,ms,actual,noMoment,moment});
    }
  }
  return {id,spec,hashes,pass:run.pass,qualifiedNumerics:report.numeric.passed,
    finalQuiet:report.final.passed,fallen:report.fall.observed,stop,release,
    samples,anchors,errorsMM:summaries(bins)};
}

const completed=ledger.results.filter(r=>r.complete);
assert(completed.length>0);
const results=completed.map(readCase);
function signs(rows,name){
  const counts={insidePass:0,insideFail:0,outsidePass:0,outsideFail:0,
    stopped:0,noContact:0,uncertified:0};
  for(const r of rows){
    const s=r.samples[name];
    if(!s)counts.stopped++;
    else if(!s.validContact||s.marginMM==null)counts.noContact++;
    else if(!r.qualifiedNumerics)counts.uncertified++;
    else counts[(s.marginMM>=0?'inside':'outside')+(r.pass?'Pass':'Fail')]++;
  }
  return counts;
}
const station=results.filter(r=>r.spec.policy==='station'&&!r.spec.inverse);
const classification=Object.fromEntries(landmarks.map(k=>[k,signs(station,k)]));
const errorsMM=summaries(pooled);
const report={readerSHA:digest(readFileSync(new URL(import.meta.url))),sourceSHA:digest(bytes),
  live:0,predictedSubsteps:0,windows,hz,g,weightN,completed:completed.length,
  planned:ledger.plan.cases.length,skipped:ledger.results.filter(r=>!r.complete).map(r=>r.id),
  errorsMM,stationOnly:{ids:station.map(x=>x.id),classification},results};
mkdirSync(output);
writeFileSync(join(output,'dcm.json'),JSON.stringify(report,null,2)+'\n');
const csv=[['id','policy','pass','numerics','stop_s','mark','t_s','right_N','left_N',
  'xi_x_mm','xi_y_mm','beta_x_mm','beta_y_mm','without_mm','margin_mm','valid_contact']];
for(const r of results)for(const k of [...landmarks,'last']){
  const s=r.samples[k];
  csv.push([r.id,r.spec.policy,r.pass,r.qualifiedNumerics,r.stop/hz,k,s?.t,
    ...(s?.loads??[null,null]),...(s?.xiMM??[null,null]),...(s?.betaMM??[null,null]),s?.withoutMM,s?.marginMM,s?.validContact]);
}
writeFileSync(join(output,'marges.csv'),csv.map(row=>row.join(',')).join('\n')+'\n');
console.log(results.length,'trajectoires',windows);
console.table(Object.entries(errorsMM).map(([key,b])=>({key,n:b.n,
  hold:b.hold.mean,cop:b.cop.mean,moment:b.moment.mean,p95:b.moment.p95})));
console.table(classification);
