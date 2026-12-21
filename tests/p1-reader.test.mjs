import test from 'node:test';
import assert from 'node:assert/strict';
import {read,plan,protocol,fixedJobs,padJobs,directory} from '../scripts/p1/plan.mjs';
import {checkRows,rule,decisions,load} from '../scripts/p1/read.mjs';
import {match} from '../scripts/p1/archives.mjs';
import {recoverable} from '../scripts/p1/restore.mjs';
import {gaitCriteria,ranges} from '../scripts/p1/compare.mjs';
import {assistedTiming,checkStop,recoveryResults} from '../scripts/p1/criteria.mjs';
import {parseTap} from '../scripts/p1/qualification.mjs';
import {Flights} from '../scripts/p1/flights.mjs';
import {refusals} from '../scripts/p1/flight-report.mjs';
import {physics,csv,tableCSV} from '../scripts/p1/verify.mjs';
import {differences} from '../scripts/p1/repeat-report.mjs';
import {checkPairs,pairErrors,checkMeans,cohorts} from '../scripts/p1/pair-audit.mjs';

test('La campagne rejette sous-ensemble, permutation, doublon et changement de consigne',()=>{
  const fixed=fixedJobs(),pad=padJobs();
  assert.equal(fixed.length,2160);
  assert.equal(pad.length,1054);
  assert.equal(pad.filter(x=>x.assist).length,376);
  assert.equal(new Set(pad.map(t=>t.id)).size,pad.length);
  const jobs=fixed.slice(0,2);
  const rows=jobs.map(r=>({...r,result:[]}));
  checkRows(rows,jobs);
  assert.throws(()=>checkRows(rows.slice(1),jobs));
  assert.throws(()=>checkRows([rows[1],rows[0]],jobs));
  assert.throws(()=>checkRows([rows[0],rows[0]],jobs));
  const copy=structuredClone(rows);
  copy[1].job.seconds+=1/plan.hz;
  assert.throws(()=>checkRows(copy,jobs));
});

test('À geste identique, la durée de poussée assistée peut changer avec le contrôleur',()=>{
  const rows=[[91,95],[80,80],[90,84],[100,91]].map(([a,b],id)=>({
    id:String(id),job:{duration:100/plan.hz},assist:true,result:[{applied:a},{applied:b}]
  }));
  const s=assistedTiming(rows);
  assert.deepEqual([s.requestedTicks,s.appliedTicksA,s.appliedTicksB],[400,361,350]);
  assert.deepEqual([s.shorter,s.same,s.longer],[2,1,1]);
  assert.deepEqual([s.deltaTicks.median,s.absoluteTicks.median,s.largest],[-3,5,'3']);
  rows[2].result[1].applied=101;
  assert.throws(()=>assistedTiming(rows),/hors limites/);
});

test('La répétition distingue provenance, lignes, compression, tests et produits',()=>{
  const primary={
    metadata:{pad:{node:'v24.22.3',revision:'a',inputsSHA256:'entrées',sourcesSHA256:'sources'}},
    data:{pad:{count:1054,sha256:'lignes'}},gzip:{pad:'archive'},
    tests:{Balance:{counts:{pass:133},sha256:'tests'}},products:{'physics.csv':'table'}
  };
  const repeat=structuredClone(primary);
  repeat.metadata.pad.node='v22.13.0';
  repeat.metadata.pad.revision='b';
  const identical={metadata:[],data:[],gzip:[],tests:[],products:[]};
  assert.deepEqual(differences(primary,repeat),identical);
  repeat.gzip.pad='autre compression';
  assert.deepEqual(differences(primary,repeat),{...identical,gzip:['pad']});
  repeat.metadata.pad.inputsSHA256='autres entrées';
  repeat.data.pad.count--;
  repeat.tests.Balance.counts.pass--;
  repeat.products['physics.csv']='autre table';
  assert.deepEqual(differences(primary,repeat),{
    metadata:['pad'],data:['pad'],gzip:['pad'],tests:['Balance'],products:['physics.csv']
  });
  delete repeat.gzip.pad;
  assert.throws(()=>differences(primary,repeat));
});

test('Couverture avant métriques · seuil inclusif, amélioration stricte et valeur absente',()=>{
  const a={subjects:3,humanCycles:10,pairedCycles:10,rmseRad:1};
  const b={rmseRad:.9};
  for(const key of protocol.require.strictlyImprove){a[key]=1;b[key]=.9}
  for(const key of protocol.require.noIncrease){a[key]=1;b[key]=1}
  assert.equal(gaitCriteria(a,b).decision,'passed');
  for(const key of ['subjects','humanCycles','pairedCycles']){
    assert.equal(gaitCriteria({...a,[key]:a[key]-1},b).decision,'insufficient');
  }
  for(const key of protocol.require.strictlyImprove){
    assert.equal(gaitCriteria(a,{...b,[key]:1}).decision,'failed');
  }
  for(const key of protocol.require.noIncrease){
    assert.equal(gaitCriteria(a,{...b,[key]:1+Number.EPSILON}).decision,'failed');
  }
  assert.equal(gaitCriteria(a,{...b,rmseRad:null}).decision,'unavailable');
  assert.equal(decisions({x:rule(null,'=',16)}),'unavailable');
  assert.throws(()=>rule(NaN,'<=',1));
});

test('Contact ou saturation · l’union exclut les doubles comptes et les bornes supérieures',()=>{
  const r=ranges({a:[[2,5],[6,9]],b:[[3,5],[7,10]]},2,10);
  assert.equal(r.ticks,7);
  assert.deepEqual(r.perKey,{a:6,b:5});
  assert.deepEqual([...r.flags],[0,0,1,1,1,0,1,1,1,1]);
  for(const a of [[[2,2]],[[1,4]],[[5,11]],[[2,4],[3,6]],[[3.5,4]]]){
    assert.throws(()=>ranges({a},2,10));
  }
});

test('Le contre-calcul garde le rang avant exclusion et la référence la plus proche des deux vitesses',()=>{
  const x={start:1.5,speedMS:1,phase:.5,gait:'run',foot:'left'},y={...x,speedMS:1.1};
  const a=[{...x,start:1.4},x],b=[{...y,start:1.4},y];
  const best={...x,subject:3,speedMS:1.05},other={...best,speedMS:1.08};
  const bank={cycles:[other,best,{...best,subject:4,speedMS:.89},{...best,subject:5,foot:'right'}]};
  const observed={foot:'left',index:1,x,y,humans:[best]};
  checkPairs(bank,a,b,'run',[observed]);
  for(const broken of [[],[observed,observed],[{...observed,index:0}],[{...observed,humans:[other]}]]){
    assert.throws(()=>checkPairs(bank,a,b,'run',broken));
  }
  checkPairs(bank,a,[b[0],{...y,phase:null}],'run',[]);
  const one={id:'a',gait:'run',record:'one',foot:'left',subject:3,index:1,start:0};
  const two={...one,record:'two'};
  assert.deepEqual(cohorts([one],[two],[two]).map(t=>[t.sample,t.inPooled]),[['primary',false],['supplement',true]]);
  assert.throws(()=>cohorts([one],[],[two]));
});

test('Les erreurs publiées recomposent une moyenne quadratique et les écarts de corrélation',()=>{
  const series=Array.from({length:101},(_,i)=>i/100),zero=series.map(()=>0);
  const c={duration:1,angles:{right_hip_y:series,left_hip_y:zero,right_shoulder2:series,
    left_shoulder2:zero,shoulderYaw:series,pelvisYaw:series}};
  const b={duration:1.5,angles:{...c.angles,right_hip_y:series.map(t=>t+2),pelvisYaw:series.map(t=>-t)}};
  const axes=['right_hip_y'],same=pairErrors(axes,c,c,c),different=pairErrors(axes,c,b,c);
  const first={pairs:2,rmseRad:0,durationErrorS:0,armLegError:0,shoulderPelvisError:0};
  const second={...first,rmseRad:Math.SQRT2,durationErrorS:.25,shoulderPelvisError:1};
  checkMeans([same,different],first,second);
  assert.throws(()=>checkMeans([same,different],first,{...second,rmseRad:1}));
});

test('Les 133 verdicts TAP exigent une exécution par test, sans exclusion',()=>{
  const jobs=Array.from({length:133},(_,i)=>'ok '+(i+1)+' - essai '+i);
  const full=[...jobs,'1..133','# tests 133','# pass 133','# fail 0','# cancelled 0','# skipped 0','# todo 0'].join('\n');
  assert.equal(parseTap(full).cases.length,133);
  for(const broken of [full.replace('ok 5 -','ok 4 -'),full.replace('skipped 0','skipped 1'),full.slice(19)]){
    assert.throws(()=>parseTap(broken));
  }
});

test('La relecture ne transforme pas un retour au calme après chute en arrêt strict',()=>{
  const r={steady:true,nonfoot:false,getup:false,fall:false,stop:true,drift:.05,postDrift:.05,excursion:.35,
    steps:2,first:10,lastLift:1.5,quietS:3,falls:0,rises:0,result:'a'.repeat(64)};
  checkStop(r);
  for(const damage of [{fall:true},{lastLift:1.51},{drift:.0501},{quietS:null},{getup:true},{first:8}]){
    assert.throws(()=>checkStop({...r,...damage}));
  }
});

test('La pose indépendante conserve les refus simultanés et les bornes des trois seuils',()=>{
  const f=new Flights(7);
  for(let i=0;i<40;i++)f.sample(i,[i?0.03:0,0,0],.008,.99,1.01);
  for(let i=40;i<80;i++)f.sample(i,[0,0,0],0,30.01,0);
  const [a]=f.events;
  assert.deepEqual([a.lift,a.high,a.touch,a.reload,a.reloaded],[0,40,40,40,80]);
  assert.deepEqual(refusals(a),[]);
  for(let i=80;i<120;i++)f.sample(i,[0,0,0],i===99?.007:.008,0,1);
  for(let i=120;i<160;i++)f.sample(i,[1,0,0],0,i===120?30:31,100);
  const b=f.events[1];
  assert.equal(b.high,20);
  assert.equal(b.reload,39);
  assert.deepEqual(refusals(b),['clearance','support','travel','reload']);
});

test('Les tableaux distinguent une chute voulue, une rechute et les unités du cap',()=>{
  const a={falls:1,rises:1,walk:true,stop:true,recovery:{fall:true,getup:true,steady:true,falls:1,rises:1}};
  const [getUp,fixed,pad]=physics([{id:'getUp/0',degrees:0,result:[a,{...a,falls:2},a]},
    {...fixedJobs()[0],result:[a,a,a]},{...padJobs()[0],result:[a,a,a].map(t=>({...t,applied:2480}))}]);
  assert.equal(getUp.passA,true);
  assert.equal(getUp.passB,false);
  assert.equal(getUp.recoveryFallsA,1);
  assert.equal(getUp.fallsB,2);
  assert.deepEqual([getUp.requestedTicks,fixed.requestedTicks,pad.requestedTicks,pad.appliedDeltaTicks],[null,null,2480,0]);
  assert.deepEqual([fixed.yawDeg,fixed.yawRad,pad.yawDeg,pad.yawRad],[0,null,null,0]);
  assert.equal(csv([{a:null,b:'test,"1"'},{b:false,c:2}]),'a,b,c\n,"test,""1""",\n,false,2\n');
});

test('Les clés CSV distinguent les sujets et refusent les doublons après conversion en texte',()=>{
  const row={sample:'primary',id:'pull/1/0.4',gait:'walk',foot:'left',index:0,subject:26};
  const pairs=[row,{...row,subject:32}];
  assert.equal(tableCSV('pairs',pairs),csv(pairs));
  assert.throws(()=>tableCSV('pairs',[...pairs,{...row,subject:'26'}]),/répétée/);
  for(const subject of [null,undefined,'']){
    assert.throws(()=>tableCSV('pairs',[{...row,subject}]),/incomplète/);
  }
});

test('Les quatre chutes imposées restent comptées quand la marche suivante réussit',async()=>{
  const rows=await load('getUp');
  const stats=recoveryResults(rows);
  assert.deepEqual(stats.disabledDifferent,[]);
  for(const name of plan.coordination.controllers){
    const r=stats[name];
    assert.deepEqual([r.fell,r.falls,r.rises,r.passed],[4,4,4,4]);
  }
  const extra=rows[0].result[1];
  extra.falls++;
  extra.rises++;
  const damaged=recoveryResults(rows);
  assert.equal(damaged.GuidedBalance.passed,3);
  assert.deepEqual(damaged.newFalls,[rows[0].id]);
  assert.deepEqual(damaged.lost,[rows[0].id]);
});

test('Seuls les blobs identifiés sont récupérables, dans le répertoire demandé',()=>{
  const inventory=read(directory+'/archives.json');
  const files=recoverable(inventory);
  assert.equal(files.length,30);
  assert.equal(new Set(files.map(x=>x.path)).size,30);
  assert(!files.some(f=>f.path.includes('web/proofs/pull-')));
  assert.equal(inventory.pull.length,3);
  assert(inventory.pull.every(x=>!x.available));
  const example=inventory.catalog.resolved[0];
  const hashes=new Map([[example.sha256,[{format:'gunzip',id:example.blob,bytes:example.bytes}]]]);
  assert.deepEqual(match(hashes,example.sha256).raw,[]);
  assert.throws(()=>match(hashes,example.sha256,example.bytes+1));
  example.name='../hors-dossier';
  assert.throws(()=>recoverable(inventory));
});
