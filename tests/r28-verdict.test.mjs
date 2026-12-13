import test from 'node:test';
import assert from 'node:assert/strict';
import {detectResponse,physicalStep,physicalTransfer,reviewPhysical} from '../scripts/r28-verdict.mjs';

// Tableaux synthétiques servant uniquement au test du lecteur.
test('réponse horizontale indépendante du sens, de la main et du nom des phases',()=>{
  for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const sample=(f,v,d=0)=>({c:[x*d,y*d,1],v:[x*v,y*v,0],force:[x*f,y*f,0]});
    const rows=[sample(0,0),sample(8,.03),sample(9,-.03),sample(9,0,.009)];
    assert.equal(detectResponse(rows),3);
    rows[3]=sample(9,0,0);
    assert.equal(detectResponse(rows),-1);
  }
});

function transfer(sign){
  return Array.from({length:441},(_,k)=>{
    const u=Math.max(0,k-40)/400;
    const velocity=sign*(u<.75?u*.020:.015-(u-.75)*.02);
    return {c:[0,sign*.005*u,1],v:[0,velocity,0],foot:[0,0,0],fv:[0,0],
      yaw:0,omega:.2,tilt:.1,L:k>=400?220:200,F:180};
  });
}
test('report de charge et freinage mesurés dans les deux repères, en miroir',()=>{
  for(const sign of [-1,1]){
    const rows=transfer(sign);
    const r=physicalTransfer(rows,40,sign);
    assert(r.passed&&r.world.drop>.004&&r.relative.drop>.004);
    assert.equal(r.N0,200);assert.equal(r.N,220);
    assert(physicalTransfer(rows.slice(30),10,sign,rows.slice(0,30)).passed);
    rows.at(-1).foot[1]=sign*.001;
    assert(!physicalTransfer(rows,40,sign).passed);
    rows.at(-1).foot[1]=0;
    for(let k=400;k<440;k++)rows[k].L=200;
    assert(!physicalTransfer(rows,40,sign).passed);
  }
});
test('un signe terminal favorable et une pointe isolée ne prouvent pas le freinage',()=>{
  const rows=transfer(1);
  for(const [k,r] of rows.entries())r.v[1]=.01*k/440;
  assert.equal(physicalTransfer(rows,40,1).passed,false);
  rows[200].v[1]=.02;
  assert.equal(physicalTransfer(rows,40,1).passed,false);
  rows[40].v[1]=-.003;
  assert.equal(physicalTransfer(rows,40,1).passed,true);
  for(const [k,r] of rows.entries())r.fv[1]=r.v[1]-.01*k/440;
  assert.equal(physicalTransfer(rows,40,1).passed,false);
});

function swing(){
  return Array.from({length:1201},(_,k)=>({
    L:200,F:k<240?200:k<300?14:k<680?0:31,force:[0,12,0],
    clear:k>=360&&k<400?.008:k>=300&&k<680?.001:-.001,
    free:[0,k<500?0:.03,0]
  }));
}
test('décharge, garde et réception aux seuils, avance projetée sur la force réelle',()=>{
  const rows=swing(),step=physicalStep(rows,100,900);
  assert(step.passed);
  assert.deepEqual([step.unloadMs,step.clearMs,step.receptionMs,step.advanceMM],[75,50,50,30]);
  assert.deepEqual([step.takeoff,step.contact,step.cleared,step.moved,step.landed],[300,680,400,501,720]);
  for(const [i,key,value] of [[240,'F',15],[240,'L',100],[360,'F',1],[360,'clear',.0079999],
    [510,'F',1],[510,'clear',0],[679,'free',[0,-.03,0]],[100,'force',[12,0,0]]]){
    const invalid=swing();invalid[i][key]=value;
    assert.equal(physicalStep(invalid,100,900).passed,false);
  }
  for(const r of rows.slice(680))r.F=30;
  assert.equal(physicalStep(rows,100,900).passed,false);
});
test('glissement après contact, microvol anticipé et échéance de retour dépassée',()=>{
  const slide=swing();
  for(let k=500;k<680;k++)slide[k].free[1]=0;
  assert(!physicalStep(slide,100,900).passed);
  const premature=swing();premature[230].F=0;premature[230].clear=.000001;
  assert(!physicalStep(premature,100,900).passed);
  const slow=swing();slow[680].F=30;
  assert(!physicalStep(slow,100,900).passed);
});

// Aucune vérification numérique fournie. Ces lignes ne peuvent donc
// produire un PASS même si tous les contrôles physiques sont satisfaits.
function stance(){
  const zeros=n=>Array(n).fill(0);
  const q=zeros(28);q[2]=q[3]=1;
  const pose={q,dq:zeros(27),c:[0,0,1],v:zeros(3),foot:[0,-.1,0],free:[0,.1,0],tilt:0};
  const points=[7,10].map(body=>({body,load:200,forceWorld:[0,0,200],friction:[1]}));
  const common={...pose,L:200,F:200,yaw:0,omega:0,fv:zeros(2),clear:-.001,force:zeros(3),
    unassisted:true,external:zeros(6),ctrl:zeros(21),torque:zeros(27),points};
  let t=0;
  const rows=Array.from({length:2800},(_,k)=>{
    const row={...common,i:k-1600,t};t+=1/800;return row;
  });
  return {rows,review:()=>reviewPhysical(rows,{support:7,releaseAt:400,terminal:pose})};
}
test('station avec maintien des charges, sans audit complet, aucune qualification implicite',()=>{
  const {rows,review}=stance();
  const r=review();
  assert(r.physicalPassed&&r.station.passed&&!r.passed);
  assert.equal(r.kind,'station');assert.equal(r.verdict,'INCONCLUSIVE');
  rows[2000].v=[.03,0,0];
  assert.equal(review().final.stableMs,998.75);
  rows[2000].v=[0,0,0];rows[2000].free=[.025,.1,0];
  assert(!review().physicalPassed);
});
test('saturation de moteurs alternés, friction, couple et lâcher contrôlés par intervalle',()=>{
  const {rows,review}=stance();
  for(const [i,r] of rows.slice(1600,1800).entries()){
    r.ctrl=r.ctrl.slice();r.ctrl[i%2]=1;
    r.torque=r.torque.slice();r.torque[7-i%2]=40;
  }
  const r=review();
  assert.deepEqual(r.issues,[]);
  assert.equal(r.violations.saturation,200);
  assert.equal(r.extrema.maxSaturationMs,250);
  rows[2000].points=[{...rows[2000].points[0],forceWorld:[201,0,200]},rows[2000].points[1]];
  rows[2000].force=[1,0,0];rows[2000].external=[1,0,0,0,0,0];
  rows[1600].torque[7]=41;
  const s=review();
  assert.equal(s.violations.friction,400);
  assert(s.issues.includes('motor cap or mapping'));assert(!s.release.passed);
  rows[1900].i++;
  assert.throws(review,/reordered sample/);
});
