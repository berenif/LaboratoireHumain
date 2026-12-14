// Relecture sans MuJoCo, sans importer le contrôleur ni son observateur.
// Les CSV commencent à la prise. Les vérifications d'Euler pendant la
// préparation et les dépassements articulaires restent dans les JSON d'origine.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex');
const plans={
 A:'12da1e81e9a29ee5ef92b8f3814c7e948b65cf6cf06cbaf2ce890032e9b92b1e',
 B:'d7b02f23fee59d9e5b0a83f182ee2c471e1cf185e233da102064f9d0f2e5533a'
};
const round=x=>Math.round(x*1e5)/1e5;
const columns='i,gauche_N,droite_N,garde_G_m,garde_D_m,Gx_m,Gy_m,Gz_m,Dx_m,Dy_m,Dz_m,traction_N,inclinaison_rad,vitesse_m_s,saturation_intervalles,pression_x_m,pression_y_m,consigne_x_m,consigne_y_m,Hx,Hy,Hz,autre_corps,chute,phase';

export function checkTrace(bytes,result){
 const {job,releaseAt,intervals,numeric}=result;
 assert.equal(sha(bytes),result.trace);
 const raw=gunzipSync(bytes),lines=raw.toString('utf8').trimEnd().split('\n');
 assert.equal(lines.shift(),columns);
 assert.equal(lines.length,intervals);
 assert.equal(releaseAt,Math.round(job.hold*800));
 assert.equal(intervals,releaseAt+2400);
 assert.equal(numeric.checked,intervals+800*job.prep);
 assert.equal(result.conclusive,numeric.rejected===0);
 const theta=job.angle*Math.PI/180*(job.hand===16?1:-1);
 let fall=null,other=null,quiet=0,sat=0,peak=0,force=0,integral=0,angle=0;
 let pressure=0,samples=0,above=0,cutForce,afterDrop=0;
 const loads=[],phases=[],flights=[],open=[null,null];
 for(let i=0;i<lines.length;i++){
  const cells=lines[i].split(',');
  assert.equal(cells.length,25);
  const phase=cells.pop();
  if(phases.at(-1)?.name!==phase)phases.push({i,name:phase});
  for(let n=0;n<cells.length;n++){
   if(n>=15&&n<=18&&cells[n]==='')continue;
   assert(cells[n]!==''&&Number.isFinite(+cells[n]),'Cellule non finie '+i+'/'+n);
  }
  const a=cells.map(Number);
  assert.equal(a[0],i);
  assert(a[1]>=0&&a[2]>=0&&a[11]>=0&&a[11]<=180.00001);
  if(i>=releaseAt)assert.equal(a[11],0);
  if(i===releaseAt-1)cutForce=a[11];
  peak=Math.max(peak,a[1],a[2]);
  force=Math.max(force,a[11]);integral+=a[11]/800;
  angle=Math.max(angle,a[12]);sat=Math.max(sat,a[14]);
  if(cells.slice(15,19).every(x=>x!=='')){
   pressure+=1000*Math.hypot(a[15]-a[17],a[16]-a[18]);samples++;
  }
  if(a[23]&&fall==null)fall=i+1;
  if(a[22]!==0&&other==null)other={i,body:a[22]};
  const both=Math.min(a[1],a[2])>30;
  quiet=both&&i>=releaseAt&&a[12]<.2&&a[13]<.03?quiet+1:0;
  if(both){
   above++;
   if(above===40)loads.push({start:i-39,end:i+1});
   else if(above>40)loads.at(-1).end++;
  }else above=0;
  for(const k of [1,0]){
   if(a[k+1]>=1||a[k+3]<=0){open[k]=null;continue}
   const x=a[5+3*k],y=a[6+3*k];
   if(!open[k]){
    open[k]={body:k?7:10,start:i,x,y,peakMM:0};
    flights.push(open[k]);
   }
   const f=open[k],dx=x-f.x,dy=y-f.y;
   f.peakMM=Math.max(f.peakMM,a[k+3]*1000);
   f.end=i+1;
   f.advanceMM=round(1000*(dx*Math.cos(theta)+dy*Math.sin(theta)));
   f.travelMM=round(1000*Math.hypot(dx,dy));
  }
 }
 for(const f of flights){
  delete f.x;delete f.y;f.peakMM=round(f.peakMM);
  const load=loads.find(r=>r.end>=f.end+40);
  f.bothAt=load?Math.max(f.end,load.start)+40:null;
 }
 assert.deepEqual(flights,result.flights);
 assert.deepEqual(loads,result.loads);
 assert.deepEqual(phases,result.phases);
 assert.equal(phases.filter(p=>p.i<releaseAt).at(-1).name,result.phase);
 assert.equal(fall,result.fall);assert.deepEqual(other,result.other);
 assert.equal(quiet*1.25,result.quietMS);
 assert.equal(round(force),result.peakForceN);assert.equal(round(integral),result.integralNormNS);
 assert.equal(round(angle*180/Math.PI),result.tiltDeg);assert.equal(1.25*sat,result.saturationMS);
 assert.equal(samples,result.pressureSamples);
 assert.equal(samples?round(pressure/samples):null,result.pressureMAEMM);
 if(!other)assert.equal(round(peak),result.peakGroundN);
 const recovered=quiet>=800&&!fall&&!other&&!result.cut;
 assert.equal(recovered,result.recovered);
 const first=flights.find(f=>f.peakMM>=8);
 if(first?.bothAt!=null)afterDrop=flights.filter(f=>f.start>=first.bothAt).length;
 return {raw:sha(raw),forceAtReleaseN:round(cutForce),postLoadFlights:first?.bothAt==null?null:afterDrop};
}

export function review(dir){
 const read=name=>readFileSync(join(dir,name));
 const json=name=>JSON.parse(read(name+'.json'));
 const {set,jobs,sources}=json('plan'),{stats,results,sources:identities}=json('results');
 assert(['A','B'].includes(set));assert.equal(sha(JSON.stringify(jobs)),plans[set]);
 assert.deepEqual(sources,identities);
 assert.deepEqual(jobs,results.map(r=>r.job));
 const rows=read('summary.csv').toString('utf8').trimEnd().split('\n');
 assert.equal(rows.length,results.length+1);
 const totals={pairs:results.length/2,integrations:0,refused:0,R29:0,R30:0,gains:[],losses:[],inconclusive:[]};
 const measures=[];
 for(let n=0;n<results.length;n++){
  const r=results[n],j=r.job,id=j.id+'-'+j.policy;
  assert.deepEqual(json(id),r);
  const audit=checkTrace(read(id+'.csv.gz'),r);
  const f=r.flights.find(f=>f.peakMM>=8);
  assert.equal(rows[n+1],[j.id,j.cm,j.ramp,j.angle,j.hold,j.prep,j.hand===16?'G':'D',j.policy,
   +r.recovered,r.quietMS,r.fall,r.cut?.i,r.other?.i,r.numeric.rejected,r.peakGroundN,
   r.peakForceN,r.integralNormNS,r.saturationMS,r.overrunDeg,r.driftMM,r.pressureMAEMM,
   r.flights.length,f?.start,f?.advanceMM,f?.end,f?.bothAt].join(','));
  totals.integrations+=r.numeric.checked;totals.refused+=r.numeric.rejected;
  totals[j.policy]+=+r.recovered;
  measures.push({id,...audit,trajectory:r.trajectory,final:r.final});
  if(n%2){
   const ref=results[n-1];
   assert.equal(ref.start,r.start);
   if(ref.numeric.rejected+r.numeric.rejected)totals.inconclusive.push(j.id);
   else if(ref.recovered!==r.recovered)totals[r.recovered?'gains':'losses'].push(j.id);
  }
 }
 assert.deepEqual(totals,stats);
 return {set,plan:plans[set],summary:sha(read('summary.csv')),totals,measures};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [, ,dir,out]=process.argv;
 assert(dir,'Indiquer le répertoire de la série à relire.');
 const audit=review(dir);
 if(out)writeFileSync(out,JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(audit.totals));
}
