import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {mobilePage} from './browser.mjs';
import {readStudy} from './verify.mjs';
import {bodies} from '../../web/dist/morphology.js';

const {values}=parseArgs({options:{
  browser:{type:'string',default:'chromium'},out:{type:'string'},offline:{type:'boolean'},
  'all-bodies':{type:'boolean'}
}});
const engine=values.browser;
const study=readStudy();
const ui=await mobilePage({engine,out:values.out,offline:values.offline});
const {page,open,check,taps,download,finish,state,screenshot}=ui;
const adapt=()=>taps('[data-mobile=setup]','#adapt');
async function applyBody(){
  await taps('#apply-adapt');
  // La première application télécharge le XML avant de fermer le panneau.
  await page.waitForSelector('#adaptation',{state:'hidden'});
}
const near=(x,y,tol=1e-8)=>assert(Math.abs(x-y)<tol,'Écart · '+x+' / '+y);

// Saisir le point projeté à l’écran et passer par le vrai ressort de la
// scène. Le pont de lecture sert uniquement à repérer et observer le geste.
async function dragHand(body,dx,dy,expected){
  await taps('#stance');
  await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>1);
  const initial=await state();
  const box=await page.locator('#simulation').boundingBox();
  const hand=initial.screen.find(g=>g.body===body);
  const x=box.x+hand.x,y=box.y+hand.y;
  const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;
  if(cdp){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
      touchPoints:[{x:x+dx*hand.scale,y:y+dy*hand.scale,id:2}]});
  }else{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx*hand.scale,y+dy*hand.scale);
  }
  await page.waitForFunction(time=>window.__lhMujoco.state.time>time,initial.time+1.6);
  const held=await state();
  await screenshot('geste-'+expected);
  if(cdp){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  }else await page.mouse.up();
  await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete,null,{timeout:120000});
  const end=await state();
  check();
  assert.equal(held.grab.body,body);
  assert.equal(held.adaptation.intent,'auto');
  assert.equal(held.adaptation.action,expected);
  const {actions}=end.measurement.experiment;
  assert(actions[expected]>0);
  assert(end.measurement.stop&&!end.measurement.fall&&!end.grab&&!end.failed);
  assert.equal(end.adaptation.action,null);
  assert.equal(end.resets,initial.resets);
  console.log({body,expected,actions,stop:end.measurement.stop});
  await taps('#reset');
}

async function fit(){
  const extra=await page.locator('#adaptation').evaluate(d=>d.scrollWidth-d.clientWidth);
  assert(extra<=1,'Débordement du panneau · '+extra);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}

// Une poussée pour laquelle quatre morphologies chutent. Reprendre le
// même identifiant dans le formulaire et comparer le résultat au banc.
async function difficultPush(initial){
  const {body}=initial;
  const proof=(body==='reference'?study.reference:study.bodies[body])
    .find(r=>r.settings.degrees===66.3125);
  const id='66.3125/90/45/3487';
  await taps('#walk','#walk-extra summary');
  await page.fill('#walk-id',id);
  await taps('#walk-start');
  const end=await finish();
  const m=end.measurement;
  assert.equal(m.trialId,id);
  assert.equal(m.experiment.body,body);
  assert.equal(end.steps-initial.steps,8287);
  for(const key of ['walk','stop','fall'])assert.equal(m[key],proof[key]);
  near(m.peak,proof.peakMM,1e-6);
  near(m.experiment.armEffort,proof.armEffort,1e-9);
  await screenshot('poussee-'+body);
  await taps('#balance-result');
  if(m.fall)assert.match(await page.textContent('#balance-report'),/Chute/);
  await screenshot('bilan-'+body);
  await taps('#balance-report .close');
  console.log({body,id,walk:m.walk,stop:m.stop,fall:m.fall,peakMM:m.peak});
}

try{
  await open('#pause=1');
  const first=await state();
  assert(first.paused&&!first.failed&&!first.adaptation);
  await adapt();
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
    await page.setViewportSize({width,height});
    await fit();
    await screenshot('panneau-'+width);
    await taps('#perf-page');
    await fit();
    await taps('#body-page');
  }
  if(values['all-bodies'])await page.setViewportSize({width:320,height:568});
  for(const b of bodies){
    await page.selectOption('#body-type',b.id);
    assert.equal(await page.isEnabled('#learned'),b.id==='reference');
    assert.match(await page.textContent('#body-height'),/cm/);
    await applyBody();
    const s=await state();
    assert(s.paused&&!s.failed&&!s.profile&&s.time===0);
    assert.equal(s.body,b.id);
    assert.equal(s.adaptation.intent,'auto');
    near(s.qpos[2],b.rootZ);
    assert(await page.isDisabled('#terrain'));
    assert(await page.isDisabled('#getup-start'));
    if(b.id==='short'||values['all-bodies'])await difficultPush(s);
    await taps('#reset');
    assert.equal((await state()).body,b.id);
    if(b.id==='tall'||b.id==='arms')await screenshot(b.id);
    await adapt();
  }
  if(values['all-bodies'])await page.setViewportSize({width:390,height:844});
  await page.selectOption('#body-type','reference');
  await applyBody();
  await dragHand(13,.14,0,'follow');
  await dragHand(16,0,.14,'crouch');
  await adapt();
  await page.selectOption('#response','reach');
  await page.selectOption('#test-hand','16');
  await taps('#try-hand');
  const end=await finish();
  const m=end.measurement;
  assert(m.hand.passed&&m.stop&&!m.fall);
  assert.equal(m.experiment.ticks,2400);
  assert.equal(m.experiment.actions.reach,2400);
  assert.equal(m.walk,null);
  const proof=study['hands-development'].find(r=>
    r.settings.intent==='reach'&&r.settings.body===16&&r.settings.newtons===8);
  near(m.hand.reachM,proof.reachM);
  await taps('#balance-result');
  assert.match(await page.textContent('#measures'),/Gain de portée/);
  assert.match(await page.textContent('#criteria-list'),/portée ≥ 10 cm/);
  await screenshot('bilan');
  await taps('#balance-report .close','#export');
  const csv=await download('#csv');
  const [header,...lines]=csv.trimEnd().split('\r\n');
  assert.match(header,/masse_kg;v4;correction_active;intention;action/);
  assert(lines.length>30&&lines.some(l=>l.includes(';reach;reach;')));
  assert(lines.every(l=>l.split(';').length===header.split(';').length));
  await taps('#export');
  const report=JSON.parse(await download('#export-movement'));
  assert.equal(report.experiment.hand.passed,true);
  assert.equal(report.experiment.actions.reach,2400);
  await page.locator('#scrub').fill('3');
  await page.waitForFunction(()=>window.__lhMujoco.state.replay);
  assert.equal((await state()).adaptation.action,'reach');
  await taps('#live');

  await adapt();
  await page.check('#learned');
  await taps('#try-p2-walk');
  const walking=await finish();
  const e=walking.measurement.experiment;
  assert(walking.measurement.walk&&walking.measurement.stop&&!walking.failed);
  assert(e.learned&&e.activeTicks>0&&e.activeTicks<=3213);
  assert.equal(e.ticks,3213);
  assert(!walking.adaptation.correcting);
  assert.equal(walking.measurement.trialId,'6.3125/0/35/3213');
  await taps('#balance-result');
  assert.match(await page.textContent('#measures'),/Correction V4 active/);
  await screenshot('marche');
  await taps('#balance-report .close');
  await adapt();
  await page.selectOption('#body-type','light');
  assert(!await page.isChecked('#learned'));
  await page.selectOption('#response','resist');
  await taps('#try-hand');
  await page.waitForSelector('#release-walk:visible',{timeout:120000});
  await taps('#release-walk');
  const short=await finish();
  assert(short.measurement.hand.interrupted);
  assert.equal(short.measurement.hand.passed,null);

  // Un arrêt correct ne doit pas masquer un objectif manqué.
  for(const [body,intent,limit] of [['short','crouch','4 cm'],['tall','follow','20 cm']]){
    await adapt();
    await page.selectOption('#body-type',body);
    await page.selectOption('#response',intent);
    await page.selectOption('#test-force','8');
    await page.selectOption('#test-hand','16');
    await taps('#try-hand');
    const {measurement:m}=await finish();
    assert(m.stop&&!m.fall);
    assert.equal(m.hand.passed,false);
    await taps('#balance-result');
    assert.equal(await page.textContent('#verdict-title'),'Objectif manqué');
    assert((await page.textContent('#verdict-note')).includes(limit));
    await screenshot('objectif-'+body);
    await taps('#balance-report .close');
  }
  await taps('[data-mobile=setup]','#leave-adapt');
  await page.waitForFunction(()=>window.__lhMujoco.state.adaptation===null);
  const last=await state();
  assert(last.paused&&last.adaptation===null);
  assert.equal(last.controller,first.controller);
  assert.equal(last.profile,first.profile);
  assert.deepEqual(last.qpos,first.qpos);
  assert(!await page.isDisabled('#terrain'));
  check();
  console.log({engine,version:ui.version,renderer:first.renderer,models:bodies.length,
    reachM:m.hand.reachM,v4:e,interrupted:short.measurement.hand.interrupted});
}catch(error){
  await screenshot('error');
  console.error(await page.evaluate(()=>document.querySelector('#error')?.textContent??document.title));
  throw error;
}finally{await ui.close()}
