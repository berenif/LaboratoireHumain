// Built handlers and real local MuJoCo assets. No animation frame is executed.
// The ground reactions below are synthetic UI cases, not simulation results.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import { Physics } from '../web/dist/engine.js';

const root=new URL('../web/dist/', import.meta.url);
const html=await readFile(new URL('index.html',root),'utf8');

test('interactive session on the packaged app, zero integrated steps',async t=>{
  const win=new JSDOM(html,{url:'http://127.0.0.1/'}).window;
  t.after(()=>win.close());
  const doc=win.document,el=id=>doc.getElementById(id);
  const ids=[...doc.querySelectorAll('[id]')].map(e=>e.id);
  assert.equal(new Set(ids).size,ids.length,'duplicate ID');
  // Seul le dessin est neutralisé. Garder les vrais contrôles, événements et données MuJoCo.
  let painted;
  const context=new Proxy({
    measureText:()=>({width:75}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData:image=>{painted=image}
  },
   {get:(target,k)=>target[k]??(()=>{})});
  win.HTMLCanvasElement.prototype.getContext=function(type){return type==='2d'?context:null};
  win.HTMLDialogElement.prototype.close=function(){this.open=false};
  Object.defineProperties(el('simulation'),{clientWidth:{value:950},clientHeight:{value:620}});
  doc.fonts={ready:Promise.resolve()};
  const globals={window:win,document:doc,location:win.location,Option:win.Option,devicePixelRatio:1,innerWidth:1280,innerHeight:800,
    ResizeObserver:class {observe(){}},matchMedia:()=>({matches:false,addEventListener(){}}),requestAnimationFrame:()=>0};
  for(const [name,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  let missingAsset=false;
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input,root);
    assert(url.href.startsWith(root.href));
    if(missingAsset&&url.pathname.endsWith('/student.bin'))return new Response(null,{status:404});
    return new Response(await readFile(url));
  });
  // Switching from free play to the calibrated balance trial replaces the world.
  const snapshots=t.mock.method(Physics.prototype,'state');
  await import('../web/dist/app.js');
  const state=()=>win.__lhMujoco.state;
  assert(!state().failed,el('error').textContent);
  assert.equal(state().body,'compact');
  assert.equal(state().renderer,'Canvas 2D');
  assert(painted?.data.some((value,i)=>i%4===3&&value>0),'Le rendu de secours dessine le personnage');
  const reset=()=>el('reset').onclick();
  const start=()=>el('getup-start').onclick();
  const mode=()=>el('mode').onchange();

  await t.test('free play, the calibrated mobile walk and a reset keep their own bodies',async()=>{
    assert.equal(state().controller,'Équilibre compact');
    el('perf-walk').onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(state().body,'reference');
    assert(el('toast').hidden,el('toast').textContent);
    assert(!state().paused&&!state().failed);
    reset();
    assert.equal(state().body,'compact');
    for(const body of ['reference','compact']){
      el('live-body').value=body;
      el('live-body').onchange();
      assert.equal(state().body,body);
      assert.equal(state().steps,0);
    }
  });

  await t.test('a mode is not evidence of support, loads use the anatomical sides',()=>{
    el('mode').value='balance';mode();
    assert.equal(state().body,'reference');
    const physics=snapshots.mock.calls.at(-1).this;
    assert.equal(physics.names[7],'right_foot');
    assert.equal(physics.names[10],'left_foot');
    assert(el('loads').hidden);
    for(const [loads,label,left,right] of [
      [{7:4,10:250},'Deux pieds','250 N','4 N'],
      [{7:2.99,10:3},'Pied gauche','3 N','< 3 N'],
      [{7:155.7},'Pied droit','0 N','156 N'],
      [{},'Pieds déchargés','0 N','0 N'],
      [{7:11,10:22,1:3},'Autre appui','22 N','11 N']
    ]){
      physics.reactions={atTime:1,normalLoads:Object.freeze(loads)};
      mode();
      assert(!el('loads').hidden);
      assert.equal(el('support').textContent,label);
      assert.equal(el('left-load').textContent,left);
      assert.equal(el('right-load').textContent,right);
    }
    physics.reactions={atTime:1,normalLoads:{7:NaN}};mode();
    assert(el('loads').hidden);
    reset();
    assert(el('loads').hidden);
    assert.equal(state().steps,0);
  });

  await t.test('asset error requires an explicit reset, then retry is available',async()=>{
    missingAsset=true;
    await start();
    assert(state().failed&&state().paused);
    assert(el('getup-start').disabled);
    assert(!el('error').hidden);
    reset();missingAsset=false;
    assert(!el('getup-start').disabled&&el('error').hidden);
    assert.equal(state().time,0);
  });

  await t.test('reset clears the old report and allows a second start, never auto-starts',async()=>{
    for(let i=0;i<2;i++){
      const load=start();
      assert(el('getup-start').disabled&&el('reset').disabled);
      await load;
      assert(!state().failed,el('error').textContent);
      assert.equal(state().getup.phase,'passive-fall');
      assert(!el('getup-result').hidden&&el('getup-start').disabled);
      assert.equal(state().steps,0);
      reset();
      assert(state().paused&&state().getup===null);
      assert.equal(state().mode,'balance');
      assert.equal(state().time,0);
      assert.equal(state().steps,0);
      assert(!el('getup-start').disabled&&el('getup-continue').disabled);
      for(const id of ['getup-previous','getup-result']){
        assert(el(id).hidden);
        assert.equal(el(id).textContent,'');
      }
    }
  });

  await t.test('instrumented runs retain their one-shot lock',async()=>{
    let starts=0;
    win.__lhGetupAudit=({kind})=>{if(kind==='start')starts++;};
    await start();reset();await start();
    assert.equal(starts,1);
    assert(el('getup-start').disabled);
    assert(state().paused&&state().steps===0);
  });
});
