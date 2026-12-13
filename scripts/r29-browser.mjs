// Deux entrées de l'interface et 3 × 12 800 intégrations, depuis le reset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const [out,proof='../essais/H']=process.argv.slice(2);
fs.mkdirSync(out);
const sha=b=>createHash('sha256').update(b).digest('hex');
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0'],{stdio:['ignore','pipe','inherit']});
let browser;
const report={errors:[],runs:[],files:{}};
const save=()=>fs.writeFileSync(out+'/browser.json',JSON.stringify(report,null,2));
try{
 const url=await new Promise((ok,no)=>{
   server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));
   server.once('exit',code=>no(Error('serveur '+code)));
 });
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 report.chromium=browser.version();
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 page.on('pageerror',err=>report.errors.push(err.message));
 page.on('response',r=>{if(!r.ok())report.errors.push(r.url())});
 const state=()=>page.evaluate(()=>window.__lhMujoco.state);
 const photo=name=>page.screenshot({path:out+'/'+name+'.png'});
 await page.goto(url);await page.waitForSelector('#mode:enabled');
 assert.equal(await page.inputValue('#mode'),'r29');
 assert((await state()).paused);
 for(const f of fs.readdirSync('web/dist',{recursive:true})){
   const path='web/dist/'+f;
   if(fs.statSync(path).isFile())report.files[f]=sha(fs.readFileSync(path));
 }
 await photo('accueil');
 for(const [button,key] of [['decide','S'],['step-test','S-step'],['trial','F04']]){
   const s=await state();
   assert.equal(s.time,0);
   await page.evaluate(()=>{
     const frames=window.seen=[];
     function sample(){
       if(window.seen!==frames)return;
       const s=window.__lhMujoco.state;
       if(s.steps!==frames.at(-1)?.step)frames.push({step:s.steps,t:s.time,wall:performance.now(),
         phase:s.recovery?.phase,loads:s.reactions.normalLoads,force:s.force,perf:s.perf});
       requestAnimationFrame(sample);
     }
     requestAnimationFrame(sample);
   });
   await page.click('#scenarios');await page.click('#'+button);
   await page.waitForFunction(()=>window.__lhMujoco.state.time>=12.2,null,{timeout:45000});
   await photo(key+'-traction');
   await page.waitForFunction(()=>window.__lhMujoco.state.paused,null,{timeout:30000});
   const end=await state();
   const frames=await page.evaluate(()=>{const a=window.seen;window.seen=null;return a});
   const hash=sha(Buffer.from(Float64Array.from([...end.qpos,...end.qvel]).buffer));
   const initial=frames.find(r=>r.step>s.steps),final=frames.at(-1),wall=(final.wall-initial.wall)/1e3;
   const r={key,hash,steps:end.steps-s.steps,phases:[...new Set(frames.map(x=>x.phase))],
     hz:(final.step-initial.step)/wall,rtf:(final.t-initial.t)/wall,fps:(frames.length-2)/wall,
     peak:Math.max(...frames.map(x=>x.force)),finalLoads:end.reactions.normalLoads,fallen:end.fallen};
   report.runs.push(r);save();
   fs.writeFileSync(out+'/'+key+'.json',JSON.stringify(frames));
   console.log(r);
   assert.equal(end.steps-s.steps,12800);assert(!end.fallen&&!end.failed&&!end.grab);
   if(key==='F04')assert.equal(hash,'28ea94ff58045dc6599c189cf8949038d50b59705eacbc43969e897e5e2cb52d');
   else{
     const expected=JSON.parse(fs.readFileSync(proof+'/'+key+'/terminal.json'));
     r.expected=sha(Buffer.from(Float64Array.from([...expected.q,...expected.dq]).buffer));
     const err=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
     r.maxError=Math.max(err(end.qpos,expected.q),err(end.qvel,expected.dq));
     assert.equal(r.phases.includes('Avancée'),key==='S-step');
     assert(r.maxError<1e-8,'état final divergent');
   }
   await page.click('#reset');
 }
 await page.setViewportSize({width:390,height:844});
 await page.click('[data-mobile=setup]');await page.selectOption('#mode','r29');await page.click('#close-panel');
 await page.evaluate(()=>window.scrollTo(0,0));await photo('mobile');
 assert(await page.isEnabled('#decide'));assert.deepEqual(report.errors,[]);
 report.passed=true;
} catch(e){report.failure=String(e.stack);throw e}
finally{save();await browser?.close();server.kill()}
