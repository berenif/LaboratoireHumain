import test from 'node:test';
import assert from 'node:assert/strict';
import {assessStep,stableTail,transferWindow} from '../scripts/reprise-verdict.mjs';

// Synthetic scalar fixtures only. No engine and no integration.
function fixture(){
  return Array.from({length:1201},(_,i)=>({
    phase:i<100?'Station':i<300?'Transfert':i<400?'Flexion':i<600?'Avancée':i<720?'Pose':i<1200?'Retour':'Station',
    L:200, F:i<240?200:i<320?14:i<680?0:31,
    clear:i>=360&&i<400?.008:i>=320&&i<680?.001:-.001,
    free:[i<500?0:.03,0,0]
  }));
}

test('one continuous swing including exactly 75 ms unloading and 50 ms clearance and landing',()=>{
  const rows=fixture();
  const step=assessStep(rows,100);
  assert(step.passed);
  assert.deepEqual([step.unloadMs,step.clearMs,step.receptionMs,step.advanceMM],[75,50,50,30]);
  assert.deepEqual([step.takeoff,step.contact,step.returnMs],[320,680,600]);
  for(const [i,key,value] of [[240,'F',15],[240,'L',100],[360,'F',1],[360,'clear',.0079999],[680,'F',30],[1199,'phase','Station']]){
    const invalid=fixture(); invalid[i][key]=value;
    if(key!=='phase')assert.equal(assessStep(invalid,100).passed,false);
    else assert.equal(assessStep(invalid,100).returnMs,598.75);
  }
});

test('interrupted flight, sliding after touchdown, backward placement, disjoint phase or late return fail',()=>{
  for(const mutate of [
    rows=>{for(let i=299;i<320;i++){rows[i].F=0;rows[i].clear=.000001}},
    rows=>{rows[510].F=1},
    rows=>{rows[510].clear=0},
    rows=>{for(let i=500;i<680;i++)rows[i].free[0]=0},
    rows=>{rows[679].free[0]=-.03},
    rows=>{rows[412].phase='Station'},
    rows=>{rows.splice(1200,0,{...rows[1199]})}
  ]){
    const rows=fixture();mutate(rows);
    assert.equal(assessStep(rows,100).passed,false);
  }
});

test('mirrored transfer uses a moving support origin and two preceding 40-sample load windows',()=>{
  for(const sign of [-1,1]){
    const rows=Array.from({length:441},(_,i)=>({
      L:i>=400&&i<440?220:200,F:180,yaw:0,omega:.2,tilt:.1,
      c:[0,i===440?sign*.005:0,1],foot:[0,0,0],v:[0,0,0],fv:[0,0]
    }));
    const g=transferWindow(rows,40,sign);
    assert(g.terminal&&g.mm===5&&g.relMM===5&&g.N0===200&&g.N===220);
    rows[440].foot[1]=sign*.001;
    assert(!transferWindow(rows,40,sign).terminal);
    rows[440].foot[1]=0;
    rows[440].fv[1]=sign*.001;
    assert(!transferWindow(rows,40,sign).terminal);
    rows[440].fv[1]=0;
    for(let i=400;i<440;i++)rows[i].L=200;
    assert(!transferWindow(rows,40,sign).terminal);
  }
});

test('the last full second has strict support, speed and tilt checks after release',()=>{
  const rows=Array.from({length:3840},()=>({L:100,F:100,tilt:0,v:[0,0,0]}));
  assert.equal(stableTail(rows),800);
  for(const [key,value] of [['L',30],['F',30],['tilt',.2],['v',[.03,0,0]]]){
    const old=rows[3040][key];rows[3040][key]=value;
    assert.equal(stableTail(rows),799);
    rows[3040][key]=old;
  }
});
