import test from 'node:test';
import assert from 'node:assert/strict';
import {readReport,fingerprint} from '../scripts/movement-report.mjs';
import {directory,plan} from '../scripts/p1/plan.mjs';
import {replay,selection} from '../scripts/p1/replay.mjs';
import {travel,jobs as terrainJobs} from '../scripts/p1/terrain.mjs';
import {terrainRow,terrainResults} from '../scripts/p1/terrain-report.mjs';
import {reflect,quaternion,jobs as symmetryJobs} from '../scripts/p1/symmetry.mjs';
import {pairedPlacements,placements} from '../scripts/p1/symmetry-report.mjs';
import {jobs as secondJobs} from '../scripts/p1/second.mjs';
import {checkHistory} from '../scripts/p1/second-report.mjs';
import {jobs as restartJobs,starts} from '../scripts/p1/restart.mjs';

test('La grille garde les témoins et toutes les conditions distinctes',()=>{
  const all=[terrainJobs(),symmetryJobs(),secondJobs(),restartJobs()];
  assert.deepEqual(all.map(a=>a.length),[434,180,64,16]);
  for(const rows of all)assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.equal(terrainJobs().filter(t=>t.boundary).length,2);
  assert.equal(secondJobs().filter(t=>t.degrees===180&&t.newtons===100&&t.ticks===160).length,1);
});

test('La relecture ciblée sépare une poussée de la paire longue et conserve l’ordre demandé',async()=>{
  const ids=['long/4-5','long/4','validation/176','getUp/0','example','boundary/0','second/180-100-160','restart/94-0'];
  const selected=await selection(ids);
  assert.deepEqual(selected.map(t=>t.name),['symmetry','fixed','pad','getUp','similarity','terrain','second','restart']);
  assert.deepEqual(selected.map(t=>t.job.id),ids);
  await assert.rejects(selection([]),/Usage/);
  await assert.rejects(selection(['long/4','long/4']),/répété/);
  await assert.rejects(selection(['long/4','long/4-6']),/inconnu/);
});

test('MuJoCo reproduit la ligne du choc à 24 cm avec le disque depuis la commande publiée',async()=>{
  const id='boundary/0';
  const expected=readReport(directory+'/terrain').rows.find(t=>t.id===id);
  assert.deepEqual(await replay([id]),[{name:'terrain',id,sha256:fingerprint([expected])}]);
});

const identity=[1,0,0,0,1,0,0,0,1];
const origin={x:[0,0,0],r:identity};
const close=(actual,expected)=>assert(Math.abs(actual-expected)<1e-12);

test('La glisse suit un point matériel même si le pied pivote autour de lui',()=>{
  const after={x:[.2,-.2,0],r:[0,-1,0,1,0,0,0,0,1]};
  const result=travel(origin,after,{point:[.2,0,0],normal:[0,0,1]});
  close(result.horizontal,0);
  close(result.tangent,0);
});
test('Pente · séparer enfoncement, glissement et déplacement horizontal',()=>{
  for(const a of [-9,-5,5,9].map(v=>v*Math.PI/180)){
    const c=Math.cos(a),s=Math.sin(a),normal=[-s,0,c],point=[1,2,3];
    for(const n of [normal,normal.map(x=>-x)]){
      const slide=travel(origin,{...origin,x:[c,0,s]},{point,normal:n});
      close(slide.horizontal,c);
      close(slide.tangent,1);
      const vertical=travel(origin,{...origin,x:normal},{point,normal:n});
      close(vertical.horizontal,Math.abs(s));
      close(vertical.tangent,0);
    }
  }
});
test('Chaque essai compte une seule fois les chutes et les arrêts',()=>{
  const {rows}=readReport(directory+'/terrain');
  const {overview,table}=terrainResults(rows);
  const {total:t}=overview;
  assert.equal(t.n,t.started+t.setup);
  assert.equal(t.setup,54);
  assert.equal(Object.keys(overview.starts).length,6);
  assert.equal(t.targetAndStop,68);
  assert.equal(t.guided,0);
  assert(overview.controls.every(r=>r.limit));
  assert(table.filter(t=>t.setup).every(t=>!t.appliedTicks&&!t.fall&&!t.stopped));
  const invalid=structuredClone(rows[0]);
  invalid.result.feet[0].tangent.peakMm=invalid.result.feet[0].tangent.totalMm+10;
  assert.throws(()=>terrainRow(invalid));
});

test('Le miroir conserve le cap du corps, inverse la composante latérale et est involutif',()=>{
  for(const yaw of [0,37,90,180]){
    const a=yaw*Math.PI/180,axis=[Math.cos(a),Math.sin(a),0],left=[-axis[1],axis[0],0];
    reflect(axis,yaw).forEach((v,i)=>close(v,axis[i]));
    reflect(left,yaw).forEach((v,i)=>close(v,-left[i]));
    const q=[.5,-.5,.5,.5],v=[.1,.2,-.3];
    quaternion(quaternion(q,yaw),yaw).forEach((x,i)=>close(x,q[i]));
    reflect(reflect(v,yaw),yaw).forEach((x,i)=>close(x,v[i]));
  }
});

test('Les poses de rang différent ne sont pas réalignées quand il manque un pas',()=>{
  const foot=(foot,touch)=>({foot,touch,lift:touch-90,loaded:touch+40});
  const a={peak:7,placements:[foot(7,150),foot(10,300),foot(7,450)]};
  const b={peak:9,placements:[foot(10,150),foot(10,450)]};
  const {summary}=pairedPlacements(a,b);
  assert.deepEqual([summary.missing,summary.sideMismatch,summary.equalTouch,summary.maxTouch],[1,1,1,150]);
  assert.equal(summary.peakDeltaMm,2);
  const all=placements([{id:'long/0-1',result:[{condition:'original',...a},{condition:'mirror',...b}]}]);
  assert.deepEqual(all.map(t=>[t.condition,t.rank,t.touch]),[
    ['original',1,150],['original',2,300],['original',3,450],['mirror',1,150],['mirror',2,450]
  ]);
});

test('Le maintien et le deuxième pas doivent partager la première réception',()=>{
  const gate={prefix:'b'.repeat(64),launches:1},trajectory='a'.repeat(64);
  const arm=condition=>({condition,trajectory,gate:{...gate},launches:[{tick:5}]});
  const row={result:{free:arm('unmodified'),hold:arm('hold'),only:arm('only'),control:trajectory,marks:{},onlyMarks:{}}};
  checkHistory(row);
  row.result.hold.gate.prefix='c'.repeat(64);
  assert.throws(()=>checkHistory(row));
});

test('La reprise absente ou hors budget ne crée jamais de date de départ',()=>{
  assert(starts({}).every(t=>t===null));
  const ref={quiet:{tick:5200},handoff:{tick:3000},transfer:{tick:3400}};
  assert.deepEqual(starts(ref),[5200,3800,3560,3440,3400,3000]);
  ref.transfer.tick=plan.restart.limitTicks-1;
  assert.deepEqual(starts(ref).slice(1,4),[null,null,null]);
});
