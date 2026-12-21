// Depuis la racine après npm run build, lancer node scripts/verify-game.mjs [dossier-neuf].
// SITE permet de vérifier le déploiement avec les mêmes tests et les mêmes témoins locaux.
// Chaque action passe par Chromium. La sonde de l'application reste en lecture seule.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import {sole} from '../web/dist/recovery.js';

const out=process.argv[2]||'.sites-runtime/game-'+Date.now();
fs.mkdirSync(dirname(out),{recursive:true});
fs.mkdirSync(out);
const report={passed:false,layouts:[],runs:[],errors:[]};
const sizes=[[1920,1080],[1366,768],[1024,768],[768,1024],[360,800],[1440,900],[390,844]];
const save=()=>fs.writeFileSync(join(out,'game.json'),JSON.stringify(report,null,2)+'\n');
const pose=s=>Float64Array.from([...s.qpos,...s.qvel]);
const digest=s=>createHash('sha256').update(pose(s)).digest('hex');
const mj=await load(),xml=fs.readFileSync('web/dist/humanoid.xml','utf8');

// Témoin sans code du jeu ni affichage. Repartir du début et reproduire
// la prise physique au pas exact où Chromium a traité l'entrée du joueur.
function witness(end,reach) {
  const ramp={15:1120,27:800,33:400}[reach];
  const p=new Physics(mj,xml);
  p.setMode('balance');
  const controller=new Decision(p,{action:'step'});
  const hand=end.game.side==='left'?16:13;
  const release=Math.round(end.game.release*800),count=Math.round(end.time*800);
  let target,fall=null;
  const journal=[];
  const confirmed=(test,after=2)=>{
    if(after===null)return null;
    const i=journal.findIndex((row,k)=>row.tick>=Math.round(after*800)+40&&
      test(row)&&journal.slice(k-39,k).every(test));
    return i<0?null:journal[i].tick/800;
  };
  try {
    for(let n=0;n<count;n++){
      if(n===1600) {
        target=p.worldPoint(hand,[0,0,0]);
        p.beginGrab(hand,target);
      }
      if(n>=1600&&n<release){
        const u=Math.min(1,(n-1600)/ramp),x=(reach/100)*(u*u*u*(10+u*(6*u-15)));
        p.moveGrab([target[0]+x,target[1],target[2]]);
      }
      if(n===release)p.release();
      const z=n>=1600?sole(p,hand===16?10:7):null;
      controller.step();
      if(p.fallen)fall??=(n+1)/800;
      if(z!==null){
        const loads=p.reactions.normalLoads;
        const free=loads[hand===16?10:7]??0,other=loads[hand===16?7:10]??0;
        journal.push({tick:n+1,free,other,z});
      }
    }
    const sample=p.state(),q=pose(sample);
    const error=Math.max(...pose(end).map((value,i)=>Math.abs(value-q[i])));
    const lift=confirmed(r=>r.free<1&&r.other>=30&&r.z>0);
    const both=r=>r.free>=30&&r.other>=30;
    const land=confirmed(both,lift);
    // Le premier intervalle de partage peut coïncider avec la réception.
    const distributed=confirmed(r=>both(r)&&Math.min(r.free,r.other)/(r.free+r.other)>=.25,
      land===null?null:land-1/800);
    return {steps:count,releaseStep:release,lift,land,distributed,fall,poseSHA256:digest(sample),maxError:error};
  }finally{controller.dispose();p.dispose()}
}

function layout(){
  const modal=document.querySelector('dialog[open]');
  const frame=modal.getBoundingClientRect(),issues=[];
  if(frame.left<-.5||frame.right>innerWidth+.5||frame.top<-.5||frame.bottom>innerHeight+.5)
    issues.push('Dialogue hors écran');
  if(document.documentElement.scrollWidth>innerWidth||modal.scrollWidth>modal.clientWidth+1)
    issues.push('Débordement horizontal');
  const controls=[...modal.querySelectorAll('button,.game-distance label')].filter(e=>e.getClientRects().length);
  const old=modal.scrollTop;
  for(const el of controls){
    const id=el.id||el.getAttribute('aria-label')||el.textContent.trim();
    const r=el.getBoundingClientRect();
    if(r.top<frame.top||r.bottom>frame.bottom)modal.scrollTop+=(r.top+r.bottom-frame.top-frame.bottom)/2;
    const rect=el.getBoundingClientRect();
    if(!el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))
      issues.push(id+' inaccessible');
    if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)
      issues.push(id+' tronqué');
    if(matchMedia('(pointer:coarse)').matches&&(/^play-/.test(id)||el.matches('label'))&&rect.height<44)
      issues.push(id+' sous 44 px');
  }
  modal.scrollTop=old;
  return {width:innerWidth,height:innerHeight,dialog:[frame.width,frame.height],controls:controls.length,issues};
}

function barLayout() {
  const box=document.querySelector('#gamebar'),b=box.getBoundingClientRect();
  const issues=[];
  if(b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5)
    issues.push('Commandes de jeu hors écran');
  for(const el of box.querySelectorAll('button,#game-state,#game-tip,#game-feedback')){
    if(!el.getClientRects().length)continue;
    const rect=el.getBoundingClientRect();
    if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)
      issues.push(el.id+' tronqué');
    if(el.tagName==='BUTTON'){
      if(!el.disabled&&!el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))
        issues.push(el.id+' inaccessible');
      if(matchMedia('(pointer:coarse)').matches&&el.id==='let-go'&&rect.height<44)
        issues.push(el.id+' sous 44 px');
    }
  }
  return issues;
}

async function exercise(page,width,height,mobile){
  const suffix=width+'x'+height;
  const state=()=>page.evaluate(()=>window.__lhMujoco.state);
  const click=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const photo=name=>page.screenshot({path:join(out,name+'-'+suffix+'.png'),animations:'disabled'});
  const until=t=>page.waitForFunction(t=>window.__lhMujoco.state.time>=t,t);
  const same=(first,second)=>{
    for(const key of ['steps','resets','qpos','qvel','grab','force'])
      assert.deepEqual(second[key],first[key],key+' modifié pendant la pause ou la relecture');
  };
  page.setDefaultTimeout(25000);
  page.on('pageerror',err=>report.errors.push(err.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.url()+' '+r.status())});
  await page.goto(report.url+'#pause=1');
  await page.waitForFunction(()=>window.__lhMujoco?.state&&!document.querySelector('#pause').disabled);
  await page.evaluate(()=>document.fonts.ready);
  const start=await state();
  assert(start.paused&&!start.failed&&start.time===0);
  await click('#scenarios');
  await click('#challenge');
  await page.waitForSelector('#play-left:visible');
  await page.waitForSelector('#play-right:visible');
  const check=await page.evaluate(layout);
  report.layouts.push(check);
  assert.equal(check.width,width);
  assert.equal(check.height,height);
  await photo('defi');
  assert.deepEqual(check.issues,[]);
  await click('#challenge-intro summary');
  check.rules=await page.evaluate(layout);
  assert.deepEqual(check.rules.issues,[]);
  await click('#challenge-intro summary');
  same(start,await state());
  if(![1440,390,1366,768].includes(width)){
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]',{state:'hidden'});
    same(start,await state());
    return;
  }
  const side=mobile?'right':'left';
  const reach=width===1366?27:width===768?15:33;
  const radio='#challenge-intro [name=reach][value="'+reach+'"]';
  if(reach!==33)await click(radio);
  assert(await page.isChecked(radio));
  const rounds=reach!==33?[[reach+'cm',5.80,'win']]:mobile?
    [['tactile',5.60,'win']]:
    [['clavier',4.15,'fall'],['pause',5.60,'win'],['automatique',null,'timeout']];
  for(const [input,target,outcome] of rounds){
    const before=await state();
    await click(input===rounds[0][0]?'#play-'+side:'#game-again');
    await page.waitForFunction(()=>window.__lhMujoco.state.game&&!window.__lhMujoco.state.game.done);
    const initial=await state();
    assert.equal(initial.game.side,side);
    assert(initial.time<2&&!initial.grab&&!initial.paused);
    if(before.time>0)assert.equal(initial.resets,before.resets+1);
    await until(2.8);
    await page.waitForSelector('#let-go:enabled');
    const active=await state();
    assert.equal(active.grab?.body,mobile?13:16);
    assert(active.force>0&&!active.game.auto);
    assert.doesNotMatch(await page.textContent('#progress'),/traction dans/i);
    assert.deepEqual(await page.evaluate(barLayout),[]);
    if(input==='pause'){
      await until(3.85);
      await click('#pause');
      const held=await state();
      assert(held.paused&&held.grab&&held.game.assisted);
      await photo('appui-simple');
      same(held,await state());
      await click('#pause');
    }
    if(input==='tactile')await photo('traction');
    if(target!==null){
      // Localiser le bouton avant l'échéance. L'attente de stabilité de
      // locator.click/tap peut coûter plusieurs images sous rendu logiciel.
      // Conserver l'entrée native et la fenêtre de 400 ms vérifiée plus bas.
      const box=await page.locator('#let-go').boundingBox();
      assert(box&&box.width>0&&box.height>0);
      const x=box.x+box.width/2,y=box.y+box.height/2;
      await until(target);
      if(input==='clavier')await page.keyboard.press('d');
      else if(mobile)await page.touchscreen.tap(x,y);
      else await page.mouse.click(x,y);
    }
    await page.waitForFunction(()=>window.__lhMujoco.state.game?.done);
    const end=await state(),g=end.game;
    const run={input,side,reach,renderer:end.renderer,game:g,time:end.time,poseSHA256:digest(end)};
    report.runs.push(run);
    await photo(input);
    assert.deepEqual(await page.evaluate(barLayout),[]);
    run.tip=await page.textContent('#game-tip');
    if(input==='pause'){assert.match(run.tip,/assisté/i);assert.doesNotMatch(run.tip,/record/i)}
    if(outcome==='win'&&!g.assisted)assert.match(run.tip,/record/i);
    assert(end.paused&&!end.failed&&!end.grab&&end.time<10);
    assert.equal(end.resets,initial.resets);
    assert.equal(end.steps-initial.steps,Math.round((end.time-initial.time)*800));
    assert.equal(g.auto,target===null);
    assert.equal(g.assisted,input==='pause');
    assert.equal(g.outcome,outcome);
    assert(g.lift>2&&g.lift<g.release);
    if(target!==null)assert(g.release>=target-1e-8&&g.release<target+.4);
    else assert(g.release>=6.5-1e-8);
    assert(Math.abs(end.time-g.release-3)<.00126);
    if(outcome==='fall')assert(end.fallen);
    if(outcome==='win'){
      assert(!end.fallen&&g.land>g.lift&&g.land<g.release&&g.distributed&&g.settled);
    }
    run.witness=witness(end,reach);
    assert.equal(run.witness.fall!==null,end.fallen);
    for(const key of ['lift','land','distributed'])assert.equal(g[key],run.witness[key],key+' sur 40 intervalles');
    assert.equal(run.poseSHA256,run.witness.poseSHA256,'Divergence avec la simulation indépendante');
    if(outcome==='fall'||mobile){
      await click('#game-slow');
      await page.waitForFunction(()=>window.__lhMujoco.state.replay);
      const review=await state();
      assert.equal(Number(await page.inputValue('#speed')),.5);
      assert(review.shownTime<g.release);
      same(end,review);
      await page.waitForFunction(t=>window.__lhMujoco.state.shownTime>t,g.release);
      await photo('ralenti');
      same(end,await state());
      await click('#live');
      const restored=await state();
      assert(!restored.replay&&restored.paused);
      assert.equal(Number(await page.inputValue('#speed')),1);
      same(end,restored);
      run.replayed=true;
    }
  }
  const final=await state();
  await click('#game-exit');
  await page.waitForFunction(()=>!window.__lhMujoco.state.game);
  same(final,await state());
  await click(mobile?'[data-mobile=analysis]':'[data-tab=analysis]');
  await page.waitForSelector('#plot[aria-label]:visible');
  same(final,await state());
  await photo('analyse');
}

let server,browser;
try{
  report.url=process.env.SITE;
  if(!report.url){
    server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
      {stdio:['ignore','pipe','inherit']});
    report.url=await new Promise((ok,no)=>{
      server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));
      server.once('error',no);
      server.once('exit',code=>no(Error('Serveur arrêté, code '+code)));
    });
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  report.chromium=browser.version();
  for(const [width,height] of sizes){
    const mobile=width<=768;
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      reducedMotion:width===360?'reduce':'no-preference',locale:'fr-FR'});
    try{
      await exercise(page,width,height,mobile);
      console.log(width+'×'+height,'OK');
    }catch(error){
      report.errors.push(String(error.stack||error));
      console.error(width+'×'+height,error.message);
      await page.screenshot({path:join(out,'erreur-'+width+'x'+height+'.png')}).catch(()=>{});
    }finally{
      await page.context().close();
      save();
    }
  }
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}finally{
  save();
  await browser?.close();
  server?.kill();
}
