// Teste la relecture pendant une prise et la comparaison dans la vraie interface.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
const refs=JSON.parse(fs.readFileSync('tests/studio-physics.json')).cases;
const out=process.argv[2]||'.sites-runtime/trials-'+Date.now();
fs.mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],{stdio:['ignore','pipe','inherit']});
const report={errors:[],runs:[],passed:false};
let browser,page;
try{
 const url=await new Promise((ok,no)=>{server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));server.once('exit',no)});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('response',r=>{if(!r.ok())report.errors.push(r.url())});
 const state=()=>page.evaluate(()=>window.__lhMujoco.state);
 const wait=t=>page.waitForFunction(t=>window.__lhMujoco.state.time>=t,t,{timeout:55000});
 const photo=async file=>{await page.mouse.move(400,60);await page.waitForTimeout(140);await page.screenshot({path:out+'/'+file+'.png'})};
 await page.goto(url+'#pause=1');await page.waitForSelector('#mode:enabled');
 report.renderer=(await state()).renderer;
 await page.click('#scenarios');await photo('scenarios');await page.keyboard.press('Escape');
 for(const [button,key] of [['decide','S'],['step-test','S-step'],['release-test','F-step']]){
  const original=await state();
  await page.click('#scenarios');await page.click('#'+button);
  // F-step lâche la main à 12,20 s. Déclencher le bouton dans l'image qui
  // atteint 11,90 s, avant l'attente de stabilité du clic de Playwright.
  await page.waitForFunction(()=>{
   if(window.__lhMujoco.state.time<11.9)return false;
   document.querySelector('#pause').click();
   return true;
  },null,{timeout:55000});
  const held=await state();
  assert(held.time>=11.9&&held.time<12.2);
  assert(held.paused&&held.grab&&held.force>0);
  await photo(key+'-pause');
  await page.locator('#scrub').press('Home');
  await page.waitForFunction(()=>window.__lhMujoco.state.replay);
  assert.equal((await state()).shownTime,0);
  await page.click('#live');
  const restored=await state();
  for(const name of ['qpos','qvel','grab','steps','force'])assert.deepEqual(restored[name],held[name]);
  await page.click('#pause');
  await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>15.99,null,{timeout:30000});
  const f=await state(),n=f.steps-original.steps;
  const digest=createHash('sha256').update(Float64Array.from([...f.qpos,...f.qvel])).digest('hex');
  assert.equal(n,12800);assert.equal(digest,refs[key].poseSHA256);
  assert.equal(f.fallen,key==='F-step');
  report.runs.push({key,steps:n,pausedAt:held.time,force:held.force,identicalPoseSHA256:digest,fallen:f.fallen});
  if(key==='S-step'){
   await page.click('[data-tab=analysis]');await page.click('#window');await page.click('#compare');
   await page.locator('#scrub').evaluate(s=>{s.value=12.25;s.dispatchEvent(new Event('input',{bubbles:true}))});
   await page.waitForFunction(()=>window.__lhMujoco.state.replay&&window.__lhMujoco.state.shownTime>12.1);
   await page.waitForSelector('#reference:visible');
   await photo('comparaison');
   for(const field of ['loads','clear','force','velocity','tilt','margin']){
    await page.selectOption('#field',field);await page.waitForTimeout(150);
    assert.match(await page.getAttribute('#plot','aria-label'),/Référence/);
    if(field==='clear')await photo('garde');
   }
   await page.click('#plot',{position:{x:140,y:128}});
   assert((await state()).shownTime>=10);
   assert.deepEqual((await state()).qpos,f.qpos);
   await page.click('#live');await page.click('[data-tab=setup]');
   report.comparison=true;
  }
  if(key==='F-step')await photo('chute');
  await page.click('#reset');
 }
 for(const value of ['balance','passive','r28','r29-step','r29']){
  await page.selectOption('#mode',value);await page.click('#pause');await wait(.8);await page.click('#pause');
  assert(!(await state()).failed);await page.click('#reset');
 }
 await page.click('#pause');await wait(.65);
 await page.selectOption('#mode','r28');
 const held=await state();
 assert(held.paused&&held.time>.6);
 await page.click('#step');await wait(held.time+.019);
 await page.locator('#scrub').press('Home');
 await page.waitForFunction(()=>document.querySelector('#mode').value==='r29');
 await page.click('#live');await page.waitForFunction(()=>document.querySelector('#mode').value==='r28');
 await page.click('#reset');
 await page.click('#raw');await photo('capsules');
 await page.click('#raw');
 await page.selectOption('#view','top');await photo('dessus');
 await page.click('#camera-reset');
 await page.click('#tools [data-open=layers]');
 for(const name of ['cop','reaction','velocity','points','trace','dcm'])await page.check('#all-layers [data-layer='+name+']');
 await page.keyboard.press('Escape');
 await page.click('#pause');await wait(1);await page.click('#pause');
 await photo('vecteurs');
 report.modesAndLayers=true;
 assert.deepEqual(report.errors,[]);report.passed=true;
} catch(e){
 report.failure=String(e.stack||e);
 if(page)await page.screenshot({path:out+'/error.png'}).catch(()=>{});
 throw e;
}finally{
 fs.writeFileSync(out+'/trials.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
 await browser?.close();server.kill();
}
