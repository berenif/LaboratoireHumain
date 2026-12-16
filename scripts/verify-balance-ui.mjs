// Exercer les entrées réelles de Chromium. Le pont de lecture ne fait avancer
// ni la simulation ni le temps de l'essai.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
 {stdio:['ignore','pipe','inherit']});
const errors=[];
let browser;
try{
 const [address]=await once(server.stdout,'data');
 const url=String(address).trim().split(' ').at(-1);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const touch of [false,true]){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},
   isMobile:touch,hasTouch:touch,locale:'fr-FR'});
  page.setDefaultTimeout(75000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const state=()=>page.evaluate(()=>window.__lhMujoco.state);
  const wait=async t=>page.waitForFunction(t=>window.__lhMujoco.state.time>=t,t);
  const start=async()=>{
   await page.goto(url);
   await page.waitForSelector('#pad:enabled');
   await page.selectOption('#view','side');
   await page.click('#pause');
   await wait(2);
  };
  await start();
  const pad=page.locator('#pad');
  const box=await pad.boundingBox();
  const xy=(x,y)=>[box.x+box.width*(.5+x/2),box.y+box.height*(.5-y/2)];
  const cdp=touch?await page.context().newCDPSession(page):null;
  const finger=(type,x=0,y=0)=>{
   const [a,b]=xy(x,y);
   return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:a,y:b,id:1}]});
  };
  const drag=(x,y)=>touch?finger('touchMove',x,y):page.mouse.move(...xy(x,y));
  if(touch)await finger('touchStart');
  else{await drag(0,0);await page.mouse.down()}
  await drag(.67,0);
  const first=(await state()).time;
  await wait(first+1.4);
  const forward=await state();
  assert(forward.recovery.force[0]>30&&forward.recovery.force[0]<=45);
  assert(Math.abs(forward.recovery.force[1])<2);
  await drag(1,.55);
  await wait(forward.time+1.5);
  const turned=await state();
  assert(turned.recovery.force[1]>15);
  assert(Math.abs(Math.hypot(...turned.recovery.force)-45)<1e-8);
  assert(turned.recovery.stepsTaken>=4);
  assert.equal(await pad.getAttribute('aria-pressed'),'true');
  if(touch)await finger('touchEnd');
  else await page.mouse.up();
  assert.equal(await pad.getAttribute('aria-pressed'),'false');
  await wait(turned.time+4.4);
  await page.click('#pause');
  const settled=await state();
  assert.equal(settled.recovery.falls,0);
  assert.equal(settled.resets,forward.resets);
  assert(Math.hypot(...settled.recovery.velocity)<.03);
  assert.equal(Math.hypot(...settled.recovery.force),0);
  assert(!settled.failed&&settled.paused);
  if(touch){
   await finger('touchStart',.8,.2);
   await wait(settled.time+.15);
   await finger('touchCancel');
   assert.equal(await pad.getAttribute('aria-pressed'),'false');
   await cdp.detach();
  }else{
   await pad.focus();
   await page.keyboard.down('ArrowLeft');
   await wait(settled.time+.25);
   const backwards=await state();
   assert.equal(backwards.camera.yaw,settled.camera.yaw);
   assert(Math.abs(backwards.recovery.force[0]+35)<1e-8);
   await page.keyboard.press('Escape');
   await page.keyboard.up('ArrowLeft');
   assert.equal(await pad.getAttribute('aria-pressed'),'false');
   await page.keyboard.down('ArrowRight');
   await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
   await page.keyboard.up('ArrowRight');
   assert((await state()).paused);
   assert.equal(await pad.getAttribute('aria-pressed'),'false');
  }
  await page.click('#reset');
  const reset=await state();
  assert(reset.paused&&!reset.failed&&!reset.grab&&reset.time===0);
  console.log(touch?'Tactile':'Souris et clavier',turned.recovery.stepsTaken,'pas en marche, arrêt debout');
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 server.kill();
}
