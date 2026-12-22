// Fournir uniquement le document initial en mémoire. Les ressources suivantes
// doivent provenir du document lui-même, sans serveur ni cache préexistant.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {chromium,firefox,webkit} from 'playwright';
import {offlinePath} from './build-offline.mjs';
import {balanceLab,simulate} from './check-balance.mjs';
import {SlipMeter} from './balance-slip.mjs';
import {checkRecoveryPair} from './verify-turn-pair.mjs';

const {values:{browser:name}}=parseArgs({options:{browser:{type:'string',default:'chromium'}}});
const engines={chromium,firefox,webkit};
assert(Object.hasOwn(engines,name),'Choisir chromium, firefox ou webkit');
const engine=engines[name];
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH||undefined,
 args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']}:
 {executablePath:engine.executablePath()});
try{
 const page=await browser.newPage({viewport:{width:1056,height:738},offline:engine===chromium});
 const documentURL='http://localhost/atelier.html';
 const errors=[],requests=[];
 page.setDefaultTimeout(engine===chromium?120000:300000);
 page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 page.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.url().slice(0,160))});
 // Firefox refuse même la première navigation interceptée si la coupure
 // précède la réponse. N’autoriser que ce document dès le début.
 await page.route(/^https?:/,r=>r.request().url()===documentURL
  ?r.fulfill({path:offlinePath,contentType:'text/html;charset=utf-8'}):r.abort());
 await page.goto(documentURL+'#marche=152/0/45/4000');
 if(engine!==chromium)await page.context().setOffline(true);
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 await page.waitForSelector('#pad:enabled');
 assert(await page.evaluate(()=>document.fonts.check('14px Inter')&&
  [...document.querySelectorAll('img')].every(e=>e.complete&&e.naturalWidth>0)&&
  [...document.querySelectorAll('use')].every(e=>document.querySelector(e.getAttribute('href')))));
 const state=()=>page.evaluate(()=>window.__lhMujoco.state);
 const initial=await state();
 assert(initial.paused&&initial.steps===0);
 assert(await page.isVisible('#walk-setup'));
 assert.equal(await page.inputValue('#walk-id'),'152/0/45/4000');
 assert.equal(await page.inputValue('#walk-angle'),'152');
 assert(await page.isChecked('[name=newtons][value="45"]'));
 await page.click('#walk-start');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
 const end=await state(),m=end.measurement;
 const observer=new SlipMeter(4000);
 const [ref]=simulate(await balanceLab(),[{degrees:152,newtons:45,seconds:5,sustained:true,observer}]);
 assert(m.stop&&m.walk&&end.paused&&!end.failed);
 assert.equal(end.steps,8800);
 assert.equal(m.steps,ref.steps.length);
 assert(Math.abs(m.peak-observer.result().score)<1e-4);
 await page.click('#balance-result');
 await page.click('#review-slide');
 await page.waitForSelector('#interval:visible');
 await page.waitForSelector('#pause[data-label=Lire]');
 const peak=await state();
 assert(peak.replay&&peak.camera.feet);
 assert.deepEqual(peak.qpos,end.qpos);
 await page.click('#reset');
 assert.equal((await state()).time,0);
 await page.click('#scenarios');
 await page.click('#getup-start');
 await page.waitForFunction(()=>window.__lhMujoco.state.getup?.done||window.__lhMujoco.state.failed);
 const rise=await state();
 assert(!rise.failed&&rise.getup.observedHold&&rise.getup.ticks===10200);
 await page.click('#getup-continue');
 await page.waitForFunction(()=>window.__lhMujoco.state.getup?.continuation&&window.__lhMujoco.state.getup.done
   ||window.__lhMujoco.state.failed);
 const continuation=await state();
 assert(!continuation.failed&&continuation.getup.observedHold&&continuation.getup.ticks===4000);
 assert.equal(continuation.steps,14200);
 // Exemple du guide, chargé depuis le paquet. Le changement de
 // direction impose une reprise d’appui avant de reprendre la poussée.
 await page.click('#reset');
 await page.click('#walk');
 await page.click('#choose-gesture');
 await page.click('[data-gesture="courbe"]');
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.getAttribute('#gesture-timepoint','max'),'3136');
 await page.click('#unload-gesture');
 await page.click('[data-gesture="quart-de-tour"]');
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.getAttribute('#gesture-timepoint','max'),'2400');
 await page.press('#gesture-timepoint','ArrowRight');
 assert.equal(await page.textContent('#gesture-demand'),'35,0 N · 90,0°');
 await page.click('#load-assisted');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete||window.__lhMujoco.state.failed);
 const run=await state(),disk=run.measurement;
 assert(run.paused&&!run.failed&&disk.assist&&disk.stop&&!disk.fall);
 assert.equal(run.steps-continuation.steps,7200);
 assert(disk.waitingTime>0&&disk.waitingTime<2);
 assert(Math.abs(disk.release-5)<1e-9);
 // Relire aussi les deux bilans physiques avec le même moteur V8 que le banc.
 if(engine===chromium){
  await page.click('#reset');
  await checkRecoveryPair(page,state);
  await page.keyboard.press('Escape');
 }
 // Le modèle du relief doit pouvoir être recompilé sans aucune requête.
 await page.click('#reset');
 await page.keyboard.press('t');
 await page.click('[name=terrain][value=slope]');
 await page.press('#terrain-value','ArrowLeft');
 await page.selectOption('#surface','slick');
 await page.click('#terrain-apply');
 await page.waitForFunction(()=>window.__lhMujoco.state.terrain.id==='slope');
 const slope=await state();
 assert(slope.paused&&slope.time===0&&slope.terrain.value===3&&slope.terrain.surface==='slick');
 await page.click('#stance');
 await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>1);
 const landing=await state();
 assert(!landing.failed&&landing.reactions.normalLoads[7]>0&&landing.reactions.normalLoads[10]>0);
 await page.click('#scenarios');
 await page.click('#push');
 await page.waitForFunction(()=>window.__lhMujoco.state.movement||window.__lhMujoco.state.failed);
 await page.click('#terrain');
 await page.keyboard.press('Escape');
 const pushed=await state();
 assert(pushed.paused&&!pushed.failed&&pushed.time>landing.time);
 assert.deepEqual(pushed.movement.terrain,{id:'slope',value:3,surface:'slick'});
 await page.press('#scrub','Home');
 const replay=await state();
 assert(replay.replay&&replay.shownTime===0);
 assert.deepEqual(replay.qpos,pushed.qpos);
 await page.click('#reset');
 assert.deepEqual((await state()).terrain,slope.terrain);
 await page.click('#scenarios');
 await page.click('#decide');
 assert.deepEqual((await state()).terrain,initial.terrain);
 await page.click('#presence-link');
 const room=page.frameLocator('#adjacent-room');
 await room.locator('#pause:enabled').waitFor();
 const presence=page.frames().find(f=>f.parentFrame()===page.mainFrame());
 assert.equal(await presence.evaluate(()=>navigator.onLine),false);
 await room.locator('#presence').click({position:{x:10,y:15}});
 await page.keyboard.press('c');
 await presence.waitForFunction(()=>window.__lhPresence.state.life.moments[0]?.kind==='stroke');
 await page.keyboard.press('j');
 assert.match(await room.locator('#moments').innerText(),/apaisé/);
 await room.locator('#close').click();
 // Réveiller les commandes au clavier si le fondu a eu lieu pendant
 // le rendu logiciel de la pièce.
 await room.locator('#atelier').press('Enter');
 await page.locator('#visit').waitFor({state:'hidden'});
 assert(!(await state()).failed);
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[documentURL]);
 if(engine===chromium){
  await page.goForward();
  await room.locator('#pause:enabled').waitFor();
  await page.reload();
  await room.locator('#pause:enabled').waitFor();
  assert(await page.locator('#visit').evaluate(d=>d.open));
  assert.equal(await page.frames()[1].evaluate(()=>window.__lhPresence.state.life.moments[0].kind),'stroke');
  await page.goBack();
  await page.locator('#visit').waitFor({state:'hidden'});
  await page.waitForSelector('#pad:enabled');
  assert.deepEqual(requests,[documentURL,documentURL]);
  assert.deepEqual(errors,[]);
 }
 console.log(JSON.stringify({browser:name,version:browser.version(),renderer:initial.renderer,externalRequests:requests.filter(u=>u!==documentURL).length,
  steps:m.steps,slideMM:m.peak,stop:m.stop,rise:rise.getup.ticks,continuation:continuation.getup.ticks,
  gestureSteps:disk.steps,gestureWait:disk.waitingTime,gestureStop:disk.stop}));
}finally{await browser.close()}
