// Real pointer events and read-only public diagnostics, never a physics call.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const out=process.argv[2], mode=process.argv[3]||'recovery';
const staticOnly=process.argv[4]==='--static';
const withTrial=process.argv[4]==='--with-trial';
if(!out)throw Error('Indiquer un nouveau répertoire de résultats.');
assert(['r28','recovery'].includes(mode)&&(!process.argv[4]||staticOnly||withTrial));
fs.mkdirSync(out);
const sha=b=>createHash('sha256').update(b).digest('hex');
// Native F04 checkpoint-12800, little endian, after time, 28 qpos and 27 qvel.
const F04='28ea94ff58045dc6599c189cf8949038d50b59705eacbc43969e897e5e2cb52d';
const viewport={width:1440,height:960};
const report={mode,staticOnly,withTrial,viewport,at:new Date(),node:process.version,predictions:0,files:{},errors:[],
  requests:[],pointer:[],runs:[]};
for(const file of ['scripts/r28-browser.mjs',...fs.readdirSync('web/dist')
  .filter(x=>/\.(js|html|xml)$/.test(x)).map(x=>'web/dist/'+x)])report.files[file]=sha(fs.readFileSync(file));
const save=()=>fs.writeFileSync(out+'/browser.json',JSON.stringify(report,null,2));
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0'],{stdio:['ignore','pipe','inherit']});
let browser,page;
const state=()=>page.evaluate(()=>window.__lhMujoco.state);
const photo=name=>page.screenshot({path:out+'/'+name+'.png'});
const wait=t=>page.waitForFunction(t=>{const s=window.__lhMujoco.state;return s.time>=t||s.failed},t,{timeout:120000});
const reset=async()=>{
  await page.click('#reset');
  await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('.scroll').scrollTo(0,0)});
  await page.waitForTimeout(100);
  const s=await state();
  assert(s.time===0&&s.paused&&!s.grab&&s.force===0&&!s.failed);
  assert(await page.isEnabled('#trial'));
};
async function observe(){
  const s=await state();
  await page.evaluate(()=>{
    const frames=window.monitor=[];
    let lastStats='';
    function sample(){
      if(window.monitor!==frames)return;
      const s=window.__lhMujoco.state;
      if(s.steps!==frames.at(-1)?.step){
        const stats=JSON.stringify(s.perf);
        const feet=[7,10].map(id=>{
          const parts=s.geometries.filter(x=>x.body===id);
          const z=Math.min(...parts.map(x=>Math.min(x.a[2],x.b[2])-x.radius));
          const x=parts.reduce((sum,g)=>sum+(g.a[0]+g.b[0])/2,0)/parts.length;
          return {id,x,z};
        });
        frames.push({step:s.steps,t:s.time,wall:performance.now(),phase:s.recovery?.phase,
          feet,decision:s.recovery?.decision,grab:s.grab,force:s.force,loads:s.reactions.normalLoads,velocity:s.recovery?.velocity,
          com:s.recovery?.com,tilt:s.balance?.tilt,stats:stats===lastStats?null:s.perf});
        lastStats=stats;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  return s.steps;
}
async function finish(kind,start){
  await page.waitForTimeout(80);
  const s=await state(),frames=await page.evaluate(()=>{const f=window.monitor;window.monitor=null;return f});
  fs.writeFileSync(out+'/'+kind+'-frames.json.gz',gzipSync(JSON.stringify(frames)));
  // Use only pairs of active frames. The first sample may precede the click.
  const i=frames.findIndex(x=>x.step>start),a=frames[i],b=frames.at(-1);
  const wall=(b.wall-a.wall)/1000,stats=frames.slice(i).map(x=>x.stats).filter(Boolean);
  const tail=frames.filter(x=>x.step>b.step-800);
  const run={kind,live:s.steps-start,time:s.time,wall,firstStep:a.step,lastStep:b.step,
    fps:(frames.length-1-i)/wall,hz:(b.step-a.step)/wall,ratio:(b.t-a.t)/wall,
    physicsMsPerFrame:stats.reduce((t,x)=>t+x.physicsMsPerFrame,0)/stats.length,
    peakSampledN:Math.max(...frames.map(x=>x.force)),phases:[...new Set(frames.map(x=>x.phase))],
    decisions:[...new Set(frames.map(x=>x.decision).filter(Boolean))],
    finalSpeed:Math.hypot(...s.recovery.velocity),finalLoads:s.reactions.normalLoads,
    calmSampled:tail.length>0&&tail.every(x=>x.loads[7]>30&&x.loads[10]>30&&x.tilt<.2&&Math.hypot(...x.velocity)<.03),
    fallen:s.fallen,poseSha256:sha(Buffer.from(Float64Array.from([...s.qpos,...s.qvel]).buffer)),qpos:s.qpos,qvel:s.qvel};
  report.runs.push(run);
  save();
  console.log(kind,run.live,run.fps,run.hz,run.physicsMsPerFrame,run.peakSampledN,run.calmSampled);
  assert(s.paused&&!s.failed&&s.grab===null&&s.force===0);
  assert.equal(s.steps,b.step);
  assert.equal(await page.isEnabled('#trial'),false);
  return run;
}
const canvas=()=>page.locator('#simulation').boundingBox();
async function grab(body){
  const box=await canvas(),s=await state();
  const hand=s.screen.find(x=>x.body===body);
  const x=box.x+hand.x,y=box.y+hand.y;
  await page.mouse.move(x,y);
  await page.mouse.down();
  const after=await state();
  // Un clic sélectionne. Seul un glisser de plus de trois pixels applique la prise.
  assert.equal(after.grab,null);
  const down=await page.evaluate(()=>window.moves.findLast(e=>e.type==='pointerdown'));
  assert(down.trusted);
  return {x,y,scale:down.scale[body],start:down.origin[body],body,camera:after.camera,t:down.t};
}
async function release(){
  await page.mouse.up();
  const s=await state();
  assert(!s.grab&&s.force===0);
  return s.time;
}
async function orbit(dx){
  const box=await canvas(),x=box.x+80,y=box.y+80;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+dx,y);await page.mouse.up();
  await page.waitForTimeout(75);
}
async function probe(body,dx,dy){
  await page.keyboard.down('Control');
  const g=await grab(body),{yaw,pitch}=g.camera;
  await page.mouse.move(g.x+2,g.y);
  assert.equal((await state()).grab,null);
  await page.mouse.move(g.x+dx,g.y+dy);
  const s=await state(),events=await page.evaluate(()=>[window.moves.findLast(e=>e.type==='pointerdown'),window.moves.at(-1)]);
  assert.equal(s.grab?.body,body);
  assert(events.every(e=>e.trusted&&e.ctrl));
  const u=(events[1].x-events[0].x)/g.scale,v=-(events[1].y-events[0].y)/g.scale;
  const right=[Math.cos(yaw),Math.sin(yaw),0];
  const up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(yaw)*Math.sin(pitch),Math.cos(pitch)];
  const expected=right.map((r,i)=>r*u+up[i]*v),actual=s.grab.target.map((z,i)=>z-g.start[i]);
  const error=Math.hypot(...expected.map((x,i)=>x-actual[i]));
  report.pointer.push({...g,events,expected,actual,error});
  await release();
  await page.keyboard.up('Control');
  assert(s.paused&&s.time===0&&s.force===0&&error<.0002);
}
async function checkHands(){
  const initial=await state();
  const hands=[13,16].map(id=>initial.screen.find(x=>x.body===id));
  const radii=hands.map(h=>h.scale*initial.geometries.find(x=>x.body===h.body).radius);
  const distance=Math.hypot(hands[1].x-hands[0].x,hands[1].y-hands[0].y);
  const gap=distance-radii[0]-radii[1];
  assert(gap>0);
  return {hands,radii,distance,gap};
}
async function pausedOnly(){
  const initial=await state();
  assert.equal(initial.camera.yaw,.94);
  await probe(13,60,0);
  await photo('01-recentre');
  if(mode==='r28'){
    report.message=await page.evaluate(()=>({
      trial:document.querySelector('#trial').textContent,
      tip:document.querySelector('#mode-note').innerText,
      choice:document.querySelector('#progress').textContent
    }));
    assert(report.message.choice&&report.message.choice.startsWith(initial.recovery.decision));
    assert.match(report.message.trial,/R26/);
    assert(await page.isVisible('#mode-note')&&await page.isVisible('#progress'));
    assert.match(report.message.tip,/transfert/);
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(100);
  report.mobileHands=await checkHands();
  await probe(16,30,0);
  await probe(13,30,0);
  await photo('02-mobile');
  const final=await state();
  assert(final.steps===0&&final.time===0&&final.paused&&!final.grab&&!final.failed);
  assert.deepEqual(final.qpos,initial.qpos);
  assert.deepEqual(final.qvel,initial.qvel);
}
async function drag(kind,body,amp){
  await reset();
  // Le profil du côté tiré place la main testée devant la main opposée.
  await page.selectOption('#view',body===16?'left':'side');
  const start=await observe();
  await page.click('#pause');
  await wait(10);
  assert.equal(await page.isEnabled('#trial'),false);
  const g=await grab(body);
  assert.equal(g.camera.yaw,body===16?Math.PI:0);
  for(let k=1;k<=30;k++){
    await wait(g.t+.5*k/30);
    const u=k/30;
    await page.mouse.move(g.x+(body===16?-1:1)*g.scale*amp*u*u*u*(10+u*(6*u-15)),g.y);
  }
  const ramp=await state();
  assert.equal(ramp.grab?.body,body);
  if(kind==='ample') {await wait(g.t+.88);await photo(kind+'-transfert')}
  await wait(g.t+2.25);
  g.photoStart=(await state()).time-g.t;
  await photo(kind+'-traction');
  g.photoEnd=(await state()).time-g.t;
  if(mode==='r28'){
    const choice=await page.evaluate(()=>({
      display:document.querySelector('#progress').textContent,
      selected:window.__lhMujoco.state.recovery.decision
    }));
    g.choice=choice;
    assert(choice.selected&&choice.display.startsWith(choice.selected));
  }
  if(kind==='ample') {await wait(g.t+3.13);await photo(kind+'-reception')}
  await wait(g.t+3.8);
  const end=await release();
  await wait(end+2.2);await page.click('#pause');
  await photo(kind+'-fin');
  const run=await finish(kind,start);
  run.input={...g,amp,ramp:ramp.time-g.t,held:end-g.t,
    delta:ramp.grab.target.map((x,i)=>x-g.start[i]),release:end};
  assert(Math.abs(run.input.delta[0]-amp)<.0002&&Math.hypot(...run.input.delta.slice(1))<.0002);
  assert(run.peakSampledN>0);
  save();
}

try{
  const url=await new Promise((ok,no)=>{
    server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));
    server.once('exit',code=>no(Error('Serveur arrêté '+code)));
  });
  assert.equal((await fetch(url)).status,200);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  report.chromium=browser.version();
  page=await browser.newPage({viewport});
  page.on('pageerror',err=>report.errors.push(err.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
  page.on('requestfailed',r=>report.errors.push([r.url(),r.failure()]));
  page.on('response',r=>{
    report.requests.push({path:new URL(r.url()).pathname,status:r.status(),type:r.headers()['content-type']});
    if(!r.ok())report.errors.push([r.url(),r.status()]);
  });
  await page.goto(url);
  await page.waitForFunction(()=>window.__lhMujoco?.state?.screen.length);
  const s=await state();
  report.initial={engine:s.engine,bodies:s.physicalBodies,actuators:s.actuators,paused:s.paused,mode:s.mode,time:s.time};
  assert.equal(s.engine,'MuJoCo 3.17.0');
  assert(s.physicalBodies===16&&s.actuators===21&&s.time===0&&s.paused&&s.mode==='balance');
  assert.equal(await page.inputValue('#mode'),'r29');
  await page.selectOption('#mode','passive');
  assert.equal((await state()).mode,'passive');
  assert(await page.isEnabled('#trial'));
  assert(report.requests.some(x=>x.path.endsWith('.wasm')&&x.status===200&&x.type==='application/wasm'));
  await page.evaluate(()=>{
    window.moves=[];
    for(const type of ['pointerdown','pointermove','pointerup'])document.addEventListener(type,e=>{
      const state=window.__lhMujoco.state;
      const move={type,x:e.clientX,y:e.clientY,t:state.time,trusted:e.isTrusted,ctrl:e.ctrlKey};
      if(type==='pointerdown'){
        move.origin={};move.scale={};
        for(const body of [13,16]){
          move.origin[body]=state.geometries.find(g=>g.body===body).a;
          move.scale[body]=state.screen.find(g=>g.body===body).scale;
        }
      }
      window.moves.push(move);
    });
  });
  await photo('00-passif');
  if((mode==='recovery'||withTrial)&&!staticOnly){
    const start=await observe();
    await page.click('#scenarios');
    await page.click('#trial');
    for(const [t,name] of [[9.7,'station'],[10.88,'transfert'],[12.25,'vol'],[13.13,'reception']]){
      await wait(t);await photo('calibre-'+name);
    }
    await page.waitForFunction(()=>window.__lhMujoco.state.paused,null,{timeout:120000});
    await photo('calibre-fin');
    const c=await finish('calibre',start);
    assert.equal(c.live,12800);
    c.equalsF04=c.poseSha256===F04;
    assert(c.equalsF04,'qpos/qvel diffèrent de F04');
    await reset();
    assert.equal(await page.inputValue('#mode'),'recovery');
  }
  if(mode!=='recovery'||staticOnly){
    await page.selectOption('#mode',mode);
    await page.click('[data-tab="analysis"]');
    assert(await page.isVisible('#plot'));
    await page.click('[data-tab="setup"]');
    await reset();
  }
  report.hands=await checkHands();
  await probe(16,60,0);
  await orbit(1);
  await probe(13,60,0);
  assert(Math.abs(report.pointer[1].camera.yaw-report.pointer[0].camera.yaw-.008)<1e-8);
  await orbit(40);
  await probe(16,60,-15);
  await page.click('#camera-reset');
  await page.waitForTimeout(75);
  if(staticOnly)await pausedOnly();
  else{
    await drag('souris',16,.25);
    const p=await state();
    await page.waitForTimeout(180);
    assert.equal((await state()).steps,p.steps);
    await page.click('#pause');await wait(p.time+.25);await page.click('#pause');
    const resumed=await state();
    report.resume={start:p.steps,end:resumed.steps,live:resumed.steps-p.steps};
    assert(resumed.steps>p.steps&&resumed.paused&&!resumed.grab&&!resumed.failed&&resumed.force===0);
    if(mode!=='recovery'){
      await drag('miroir',13,.25);
      await drag('faible',16,.05);
      await drag('ample',16,.33);
    }
  }
  assert.deepEqual(report.errors,[]);
  report.uiPassed=true;
}catch(error){
  report.failure=String(error.stack);
  throw error;
}finally{
  if(page&&!page.isClosed()){
    if(report.failure){
      if((await state().catch(()=>null))?.paused===false)await page.click('#pause',{timeout:1000}).catch(()=>{});
      const partial=await page.evaluate(()=>window.monitor).catch(()=>null);
      if(partial)fs.writeFileSync(out+'/inacheve.json.gz',gzipSync(JSON.stringify(partial)));
    }
    report.live=(await state().catch(()=>null))?.steps??null;
    const events=await page.evaluate(()=>window.moves).catch(()=>null);
    if(events)fs.writeFileSync(out+'/events.json',JSON.stringify(events,null,2));
  }
  save();
  await browser?.close();
  server.kill();
}
