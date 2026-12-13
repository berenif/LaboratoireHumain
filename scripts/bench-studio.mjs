import {chromium} from 'playwright';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs',process.env.BENCH_DIST||'web/dist','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
 const url=await new Promise((ok,no)=>{server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));server.once('exit',no)});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-precise-memory-info','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',console.error);
 // Instrument synchronous rendering only, never touch a controller or its clock.
 await page.route('**/app.js',async route=>{
  const response=await route.fetch(),src=await response.text();
  const marker=src.includes('function draw(){')?'  draw();':'  paintFrame();';
  if(!src.includes(marker))throw Error('Missing draw hook');
  await route.fulfill({response,body:src.replace(marker,'{ const beginDraw=performance.now();'+marker+'if(window.samples)window.samples.push([beginDraw,performance.now()-beginDraw]); }')});
 });
 await page.addInitScript(()=>{
  window.latencies=[];
  window.addEventListener('click',()=>{const t=performance.now();requestAnimationFrame(()=>window.latencies.push(performance.now()-t))},true);
  function watch(){if(window.__lhMujoco?.state)window.readyTime=performance.now();else requestAnimationFrame(watch)}
  requestAnimationFrame(watch);
 });
 await page.goto(url);
 await page.waitForFunction(()=>window.readyTime);
 const measure=()=>page.evaluate(()=>performance.memory?.usedJSHeapSize/1048576);
 const init=await measure();
 const legacy=await page.locator('#diagnostic-toggle').count();
 if(!legacy)await page.click('#scenarios');
 await page.evaluate(()=>window.samples=[]);
 await page.click('#step-test');
 await page.waitForFunction(()=>window.__lhMujoco.state.time>=15.999,null,{timeout:100000});
 const heap=await measure();
 const result=await page.evaluate(()=>{
  const a=window.samples,elapsed=(a.at(-1)[0]-a[0][0])/1000;
  window.samples=null;
  const times=a.map(x=>x[1]).sort((a,b)=>a-b),p=q=>times[Math.ceil(times.length*q)-1],s=window.__lhMujoco.state;
  const gl=document.createElement('canvas').getContext('webgl2');
  const deltas=a.slice(1).map((sample,i)=>sample[0]-a[i][0]).sort((a,b)=>a-b),intervals=[.5,.95,.99].map(q=>deltas[Math.ceil(deltas.length*q)-1]);
  return {renderer:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL),
   loadMs:window.readyTime,frames:a.length,steps:s.steps,elapsed,sim:s.time,hz:s.steps/elapsed,rtf:s.time/elapsed,fps:(a.length-1)/elapsed,median:p(.5),p95:p(.95),p99:p(.99),backend:s.renderer||'Canvas 2D',intervalsMs:intervals};
 });
 for(let i=0;i<6;i++)for(const id of ['zoom-in','zoom-out']){
  await page.locator('#'+id).click();await page.waitForTimeout(45);
 }
 const latency=await page.evaluate(()=>window.latencies.slice(-12).sort((a,b)=>a-b));
 const data={chromium:browser.version(),legacy:!!legacy,viewport:'1440×900',...result,heapMiB:{init,final:heap},latencyMs:latency};
 console.log(data);
 fs.writeFileSync(process.argv[2]||'bench-studio.json',JSON.stringify(data,null,2)+'\n');
}finally{await browser?.close();server.kill()}
