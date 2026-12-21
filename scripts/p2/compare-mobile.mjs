// Même sonde autour de la boucle publique des deux constructions.
// L'atelier d'origine ne possède pas d'export de coût de boucle.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {mobilePage} from './browser.mjs';
import {distribution} from '../../web/dist/mobile-performance.js';

function init(){
  const schedule=window.requestAnimationFrame.bind(window);
  const timer=window.setTimeout.bind(window);
  const frames=[],pending=[],latencies=[];
  window.probe={frames,latencies};
  let active=false,last,between=0;
  window.setTimeout=(fn,...args)=>timer(fn.name!=='catchUp'?fn:(...params)=>{
    const t=performance.now();
    fn(...params);
    if(active)between+=performance.now()-t;
  },...args);
  document.addEventListener('click',e=>{
    if(e.target.closest('#walk-start')){active=true;last=performance.now()}
  },true);
  for(const type of ['pointerdown','pointerup'])document.addEventListener(type,e=>{
    if(active&&e.target.id==='simulation')pending.push(e.timeStamp);
  },{capture:true,passive:true});
  window.requestAnimationFrame=fn=>schedule(fn.name!=='tick'?fn:async time=>{
    const start=performance.now();
    await fn(time);
    if(!active)return;
    const end=performance.now();
    frames.push({interval:end-last,cost:end-start+between,between});
    between=0;
    for(const stamp of pending)latencies.push(end-stamp);
    pending.length=0;
    last=end;
    active=document.body.classList.contains('running');
  });
}

const {values}=parseArgs({options:{
  dist:{type:'string',default:'web/dist'},out:{type:'string'},dpr:{type:'string',default:'3'},
  browser:{type:'string',default:'chromium'}
}});
const dpr=+values.dpr;
const ui=await mobilePage({engine:values.browser,dist:values.dist,init,dpr});
const {page,open,taps,finish}=ui;
try{
  await open('#marche=152/0/45/4000');
  await taps('#walk-start');
  await page.waitForFunction(()=>window.__lhMujoco.state.time>=2.5,null,{timeout:120000,polling:250});
  for(let i=0;i<6;i++)await page.touchscreen.tap(66,195+4*i);
  const state=await finish();
  const {frames,latencies}=await page.evaluate(()=>window.probe);
  assert(frames.length>10&&latencies.length===12);
  assert.equal(state.steps,8800);
  assert(state.measurement.walk&&state.measurement.stop&&!state.measurement.fall);
  const wallS=frames.reduce((s,f)=>s+f.interval,0)/1000;
  const summary={engine:values.browser,version:ui.version,renderer:state.renderer,width:390,height:844,dpr,
    count:frames.length,wallS,realTime:state.time/wallS,fps:frames.length/wallS,
    interval:distribution(frames.map(f=>f.interval)),loop:distribution(frames.map(f=>f.cost)),
    latency:distribution(latencies),peakMM:state.measurement.peak,steps:state.steps};
  console.log(summary);
  if(values.out)writeFileSync(values.out,JSON.stringify({summary,frames,latencies},null,2)+'\n',{flag:'wx'});
}finally{await ui.close()}
