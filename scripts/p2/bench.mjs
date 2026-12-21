// Deux parcours complets via l'interface tactile du document autonome.
// Le fichier exporté est contrôlé sans accéder au moteur de simulation.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {join} from 'node:path';
import {writeFileSync} from 'node:fs';
import {mobilePage} from './browser.mjs';
import {checkMobile} from './check-mobile.mjs';

const {values}=parseArgs({options:{
  browser:{type:'string',default:'chromium'},dpr:{type:'string',default:'3'},
  out:{type:'string'},online:{type:'boolean'},only:{type:'string'}
}});
const dpr=Number(values.dpr);
assert(dpr>=1&&dpr<=4);
const engine=values.browser,offline=!values.online;
const out=values.out??'outputs/p2-'+engine+'-'+Date.now();
const suite=await mobilePage({engine,dpr,offline,out});
const {page,open,taps,download,check,state,screenshot}=suite;

async function measure(type){
  assert(['walk','rise'].includes(type));
  await taps('[data-mobile=setup]','#adapt','#perf-page','#perf-'+type);
  await page.waitForFunction(()=>document.body.classList.contains('running')||
    window.__lhMujoco.state.failed);
  check();
  assert(!(await state()).failed,await page.textContent('#error'));
  // Touchers du fond, à l'écart de la prise, des commandes et du mannequin.
  for(let i=0;i<6;i++)await page.touchscreen.tap(66,195+4*i);
  await page.waitForSelector('#adaptation[open] #perf-export',{timeout:240000});
  assert.match(await page.textContent('#perf-quality'),/6 touchers sur 6 prévus/);
  await page.fill('#device-name','Playwright · '+engine+' '+suite.version+' · émulation tactile');
  await screenshot(type);
  const filename=type==='rise'?/performance-getup-.*Z\.json$/:/performance-marche-.*Z\.json$/;
  const text=await download('#perf-export',filename),r=JSON.parse(text);
  check();
  writeFileSync(join(out,type+'.json'),text,{flag:'wx'});
  checkMobile(r,type,dpr,offline);
  console.log({engine,type,out,renderer:r.renderer,fps:r.fps,realTime:r.realTime,
    loop:r.loopMS,input:r.inputSubmissionMS,frames:r.frames.length});
  await taps('#adaptation .close');
}
try{
  await open('#pause=1');
  if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false);
  for(const type of values.only?[values.only]:['walk','rise'])await measure(type);
}catch(error){
  await screenshot('error');
  console.error(await page.evaluate(()=>document.querySelector('#error')?.textContent??document.title));
  throw error;
}finally{await suite.close()}
