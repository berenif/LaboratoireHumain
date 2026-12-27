import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const out=process.argv[2]||'web/proofs/R26-'+Date.now();
fs.mkdirSync(out);
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','5263'],{stdio:['ignore','pipe','inherit']});
let browser,page;
const report={errors:[],predictions:0,runs:[]};
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 report.chromium=browser.version();
 const viewport={width:1440,height:960};
 const context=await browser.newContext({viewport,...(process.env.R26_VIDEO?{recordVideo:{dir:out,size:viewport}}:{})});
 page=await context.newPage();
 page.on('pageerror',err=>report.errors.push(err.message));
 // Depuis le démarrage en jeu libre, le scénario calibré exige une
 // entrée en pause au pas zéro, comme les autres essais de l’Atelier.
 await page.goto('http://127.0.0.1:5263/#pause=1');
 await page.waitForFunction(()=>window.__lhMujoco?.state);
 const state=()=>page.evaluate(()=>window.__lhMujoco.state);
 const wait=t=>page.waitForFunction(t=>{const s=window.__lhMujoco.state;return s.time>=t||s.failed},t,{timeout:35000});
 const photo=name=>page.screenshot({path:out+'/'+name+'.png'});
 const observe=()=>page.evaluate(()=>{
   const frames=window.monitor=[];
   let perf=null;
   const sample=()=>{
     if(frames!==window.monitor)return;
     const s=window.__lhMujoco.state;
     if(!s.paused||s.steps!==frames.at(-1)?.step){
       const stats=JSON.stringify(s.perf);
       frames.push({step:s.steps,t:s.time,wall:performance.now(),phase:s.recovery?.phase,
         hand:s.grab?.body,N:s.force,loads:s.reactions.normalLoads,stats:stats===perf?null:s.perf});
       perf=stats;
     }
     requestAnimationFrame(sample);
   };
   requestAnimationFrame(sample);
 });
 const record=async(kind,start)=>{
   const s=await state(),frames=await page.evaluate(()=>window.monitor);
   fs.writeFileSync(out+'/'+kind+'-frames.json',JSON.stringify(frames));
   const dt=(frames.at(-1).wall-frames[0].wall)/1e3;
   const stats=frames.map(x=>x.stats).filter(Boolean);
   const v={kind,live:s.steps-start,time:s.time,wall:dt,fps:(frames.length-1)/dt,ratio:(s.time-frames[0].t)/dt,
     hz:(s.steps-frames[0].step)/dt,physicsMsPerFrame:stats.reduce((t,x)=>t+x.physicsMsPerFrame,0)/stats.length,
     phases:[...new Set(frames.map(x=>x.phase))],peakSampledN:Math.max(...frames.map(x=>x.N)),fallen:s.fallen,
     finalLoads:s.reactions.normalLoads,finalSpeed:Math.hypot(...s.recovery.velocity),finalQ:s.qpos,finalV:s.qvel};
   report.runs.push(v);
   console.log(kind,v.live,v.phases,v.fps,v.ratio,v.hz,v.physicsMsPerFrame,v.fallen,v.finalSpeed);
   assert(!s.failed);assert(s.grab===null&&s.force===0);
   return v;
 };
 const entry=await state();
 assert(entry.paused&&entry.time===0&&entry.steps===0);
 await observe();
 await page.click('#scenarios');await page.click('#trial');
 await wait(9.7);await photo('01-station');
 await wait(10.88);await photo('02-transfert');
 await wait(12.25);await photo('03-avancee');
 await wait(13.13);await photo('04-reception');
 await page.waitForFunction(()=>window.__lhMujoco.state.paused);
 await photo('05-stable');
 const c=await record('calibre',0);
 assert.equal(c.live,12800);
 assert(c.phases.includes('Avancée')&&!c.fallen&&c.finalSpeed<.03);
 await page.click('#reset');await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(100);
 const start=(await state()).steps;
 await page.selectOption('#view','left');await observe();await page.click('#pause');await wait(2.5);
 const canvas=await page.locator('#simulation').boundingBox(),hand=(await state()).screen.find(p=>p.body===16);
 const x=canvas.x+hand.x,y=canvas.y+hand.y;
 await page.mouse.move(x,y);await page.mouse.down();
 const grabbed=await state();assert.equal(grabbed.grab,null);
 const t=grabbed.time;
 for(let k=1;k<=30;k++){
   await wait(t+.5*k/30);
   const u=k/30;
   await page.mouse.move(x-hand.scale*.25*u*u*u*(10+u*(6*u-15)),y);
 }
 assert.equal((await state()).grab?.body,16);
 await wait(t+2.32);await photo('06-souris');
 await wait(t+3.8);await page.mouse.up();
 await wait(t+6);await page.click('#pause');
 const mouse=await record('souris',start);
 assert(mouse.peakSampledN>8);
 assert.deepEqual(report.errors,[]);
 report.passed=!mouse.fallen&&mouse.phases.includes('Avancée')&&mouse.finalSpeed<.03;
 const video=page.video();
 await context.close();
 if(video)report.video=(await video.path()).split(/[\\/]/).at(-1);
}finally{
 if(page&&!page.isClosed())report.last=await page.evaluate(()=>window.__lhMujoco?.state).catch(()=>null);
 fs.writeFileSync(out+'/browser.json',JSON.stringify(report,null,2));
 await browser?.close();server.kill();
}
assert(report.passed,'See browser.json for the manual-pointer outcome');
