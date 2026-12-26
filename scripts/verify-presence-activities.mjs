// Parcours du guide avec les mêmes commandes que le visiteur. Le témoin
// permet seulement de lire les mesures de la simulation et les projections.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
import {catalogue} from '../web/dist/presence-catalog.js';
import {reloadRoom} from './presence-browser.mjs';

const out=process.env.PRESENCE_PROOFS??'.sites-runtime/activites-'+Date.now();
await mkdir(out,{recursive:true});
const errors=[],completed=new Set();
const profiles=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const engineName=process.argv.find(s=>s.startsWith('--browser='))?.slice(10)??'chromium';
const engine={chromium,firefox,webkit}[engineName];
assert(engine,'Navigateur inconnu');
const use=name=>!profiles.length||profiles.includes(name);
const state=page=>page.evaluate(()=>window.__lhPresence?.state);
const shot=(page,name)=>page.screenshot({path:out+'/'+name+'.png',scale:'css'});
const key=(page,k)=>page.keyboard.press(k);
const wait=(page,t)=>page.waitForFunction(t=>window.__lhPresence.state.t>=t,t);
const advance=async(page,seconds)=>wait(page,(await state(page)).t+seconds);
const touch=async(page,p)=>page.touchscreen.tap(p.x,p.y);

async function expect(page,what,field='stage'){
  await page.waitForFunction(([what,field])=>{
    const {activity:g,failed}=window.__lhPresence.state;
    return failed||!g||g[field]===what||['retry','interrupted','declined','completed'].includes(g.state);
  // Le chariot peut attendre l'amortissement du pendule pendant
  // 20 s simulées. Garder la même échéance physique en rendu logiciel.
  },[what,field],what==='launch'?{timeout:300000}:{});
  const s=await state(page);
  assert(!s.failed&&!s.fallen);
  assert.equal(s.activity?.[field],what,JSON.stringify(s.activity));
  if(s.activity.state==='completed'){
    assert.equal(s.progress.done,s.progress.total);
    for(const id of [s.activity.id,s.activity.origin]){
      assert(s.life.familiarity[id]?.successes>0,id+' sans réussite enregistrée');
      completed.add(id);
    }
  }
  return s;
}
async function guide(page,id,coarse=false){
  if(coarse){
    // Un toucher dans le vide réveille les boutons après une longue pause.
    await page.touchscreen.tap(9,110);
    await page.tap('#guide');
  }else await key(page,'g');
  const family=catalogue.get(id).family;
  const activate=el=>coarse?el.tap():el.click();
  const menu=page.locator('[data-family="'+family+'"]');
  await activate(menu);
  const el=page.locator('[data-activity="'+id+'"]');
  if(!await el.evaluate(d=>d.open))await activate(el.locator('summary'));
  await el.locator('.example').waitFor();
  assert.equal(await el.locator('.begin').textContent(),(await state(page)).activity?.id===id?'Recommencer':'Commencer');
  assert(await el.locator('kbd').textContent());
  if(!coarse)assert(await el.locator('kbd').isVisible());
  return el.locator('.begin');
}
async function start(page,id,coarse=false){
  const button=await guide(page,id,coarse);
  if(coarse)await button.tap();
  else await button.click();
  const s=await state(page);
  assert.equal(s.activity?.origin,id,JSON.stringify(s.activity));
  assert.equal(s.dt,1/800);
  assert(!s.failed&&!s.paused);
  assert(!await page.locator('#notebook').isVisible());
  return s;
}
async function fits(page){
  const clips=await page.evaluate(()=>{
    const list=[...document.querySelectorAll('#play-bar, #play-bar button, #controls, #hint')];
    return list.filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width>0&&(r.left<-1||r.top<-1||r.bottom>innerHeight+1||r.right>innerWidth+1);
    }).map(el=>el.id||el.textContent);
  });
  assert.deepEqual(clips,[]);
  const s=await state(page),{width:w,height:h}=page.viewportSize();
  for(const p of [s.head,...s.hands,...s.feet]){
    assert(p.x>0&&p.x<w&&p.y>0&&p.y<h,JSON.stringify(p));
  }
}
async function tapping(page){
  const cdp=await page.context().newCDPSession(page);
  const send=(type,p)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]
  });
  return {down:p=>send('touchStart',p),move:p=>send('touchMove',p),up:()=>send('touchEnd'),
    cancel:()=>send('touchCancel'),close:()=>cdp.detach()};
}

async function allButtons(page){
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const item of catalogue.values()){
    const s=await start(page,item.id,true);
    assert(s.activity.title&&s.activity.hint);
    await fits(page);
    await page.tap('#leave-game');
    assert.equal((await state(page)).activity,null);
  }
  await guide(page,'obstacle',true);
  assert.equal(await page.locator('#catalogue animate, #catalogue animateTransform').count(),0);
  await shot(page,'guide-defis');
  await page.tap('#close');
  console.log('Guide tactile · 36 activités, 5 défis, quitter et réduction des animations · OK');
}

async function smallPalms(page){
  for(const body of [13,16]){
    await start(page,'highFive',true);
    await expect(page,'five');
    await advance(page,.30);
    const s=await state(page);
    assert.equal(s.target.body,body);
    const hand=s.hands.find(h=>h.body===body);
    assert(hand.tip.y<hand.y-.02*hand.scale&&s.wrist?.open>.92);
    for(const point of [hand,hand.tip]){
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,point),'presence');
    }
    await fits(page);
    await shot(page,body===13?'paume-droite-mobile':'paume-gauche-mobile');
    await touch(page,hand.tip);
    const after=await expect(page,'done');
    assert(after.progress.impulse>.22&&after.life.traits.alarm<.3);
    assert.equal(after.ball.hits,0);
    if(body===16)break;
    await page.tap('#leave-game');
    // Le salut libre suivant, à gauche, change sa préférence.
    await advance(page,.65);
    await touch(page,(await state(page)).hands.find(h=>h.body===16));
    await advance(page,1.8);
    await page.setViewportSize({width:375,height:490});
  }
  console.log('Petit écran · les deux paumes restent accessibles jusqu’au bout des doigts · OK');
}

async function desk(page){
  await key(page,'g');
  await page.locator('#families [data-family="contact"]').focus();
  await key(page,'Enter');
  await page.locator('[data-activity="highFive"] .begin').focus();
  await shot(page,'guide-contact');
  await key(page,'Enter');
  let s=await expect(page,'five');
  await key(page,'Space');
  const held=await state(page);
  assert(held.paused);
  await page.waitForTimeout(200);
  assert.equal((await state(page)).t,held.t);
  assert.equal((await state(page)).activity.deadline,held.activity.deadline);
  await key(page,'Space');
  await key(page,'g');
  const reading=await state(page);
  await page.waitForTimeout(240);
  assert.equal((await state(page)).t,reading.t);
  await key(page,'Escape');
  await page.locator('#notebook').waitFor({state:'hidden'});
  await page.locator('#presence').focus();
  await shot(page,'paume');
  s=await state(page);
  const hand=s.hands.find(h=>h.body===s.target.body);
  assert(hand.tip.y<hand.y-.025*hand.scale&&s.wrist?.open>.92);
  assert.equal(s.ball.hits,0);
  await page.mouse.click(hand.x,hand.y);
  s=await expect(page,'completed','state');
  assert(s.progress.impulse>.22&&s.life.familiarity.highFive.successes===1);
  assert(await page.evaluate(()=>{
    const a=window.__lhPresence.state;
    a.life.recent.length=0;
    a.activity.progress.done=-1;
    const b=window.__lhPresence.state;
    return b.progress.done===1&&b.life.recent[0]==='highFive';
  }));
  await start(page,'forearm');
  await advance(page,.5);
  const f=(await state(page)).limbs.find(v=>v.body===12).center;
  await page.mouse.move(f.x,f.y);
  await page.mouse.down();
  assert.equal((await state(page)).grab?.body,12);
  await page.mouse.move(f.x-.06*f.scale,f.y-.12*f.scale);
  await advance(page,.56);
  await page.mouse.up();
  s=await expect(page,'done');
  assert(s.progress.distance>.026);
  await start(page,'mirror');
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowUp');
  await advance(page,.80);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Shift');
  await page.waitForFunction(()=>window.__lhPresence.state.activity?.demonstrating?.body===13);
  await expect(page,'done');
  console.log('Bureau · paume à la souris, pause, prise de l’avant-bras et miroir au clavier · OK');
}

async function routine(page){
  await start(page,'secret');
  await page.keyboard.down('ArrowUp');
  await advance(page,.80);
  await page.keyboard.up('ArrowUp');
  assert.equal((await state(page)).progress.done,1);
  await advance(page,.36);
  // Une erreur ne doit pas apprendre une suite incomplète.
  await key(page,'m');
  let s=await expect(page,'retry','state');
  assert.equal(s.life.routines.length,0);
  await key(page,'Enter');
  await key(page,'Shift+m');
  await expect(page,'five');
  await key(page,'m');
  await expect(page,'show');
  await shot(page,'suite');
  s=await expect(page,'done');
  assert.deepEqual(s.life.routines[0].signs.map(v=>v.kind),['lift','tap','five']);
  // Une deuxième exécution physique réussie rend le salut familier.
  await key(page,'Enter');
  await expect(page,'record');
  await gesture(page,{body:13,kind:'lift'});
  await gesture(page,{body:16,kind:'tap'});
  await expect(page,'five');
  await key(page,'m');
  s=await expect(page,'done');
  const before=s.life.routines;
  assert.equal(before.length,1);
  assert.equal(before[0].successes,2);
  await reloadRoom(page,engine);
  await waitForRoom(page);
  s=await state(page);
  assert.deepEqual(s.life.routines,before);
  await page.waitForFunction(()=>window.__lhPresence.state.activity?.id==='greeting');
  s=await expect(page,'five');
  assert.equal(s.life.routines[0].successes,2);
  await shot(page,'retrouvailles');
  await key(page,'m');
  s=await expect(page,'done');
  assert.equal(s.life.routines[0].successes,3);
  await key(page,'j');
  const row=page.locator('.routine').first();
  await row.waitFor();
  assert((await row.innerText()).includes('Lever · droite'));
  assert(await page.locator('.favorite').count());
  assert(await page.locator('.achievement').count());
  await shot(page,'souvenirs');
  await row.getByText('Inverser').click();
  await page.waitForFunction(()=>window.__lhPresence.state.activity?.demonstrating?.kind==='five');
  await expect(page,'done');
  await key(page,'j');
  await page.click('#forget');
  await page.click('#erase');
  s=await state(page);
  assert(!s.activity&&!s.life.routines.length&&!s.life.recent.length&&!s.life.moments.length);
  assert.equal(await page.evaluate(()=>localStorage.getItem('laboratoire-humain/presence-v1')),null);
  await reloadRoom(page,engine);
  await waitForRoom(page);
  assert.deepEqual((await state(page)).life.familiarity,{});
  console.log('Suite au clavier · erreur, reprise, salut spontané après rechargement, inversion et effacement · OK');
}

async function guideFirstStep(page){
  const before=await expect(page,'guide');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(count=>{
    const {walked,contactDetail}=window.__lhPresence.state;
    return walked>count&&contactDetail?.guided;
  },before.walked);
  await advance(page,.18);
  await page.keyboard.up('ArrowRight');
  const s=await state(page);
  assert(s.walked>before.walked&&!s.grab);
}

async function obstacle(page){
  await start(page,'obstacle');
  for(let i=0;i<3;i++)await key(page,'Enter');
  const first=await expect(page,'guide');
  assert.equal(first.target.markers.length,3);
  assert(!first.target.lit);
  await shot(page,'trois-dalles');
  await guideFirstStep(page);
  const last=await expect(page,'foot');
  assert.equal(last.progress.done,3);
  assert(last.walked>=3&&last.target.lit&&Math.max(...last.target.loads)>30);
  assert.equal(last.progress.activations.length,3);
  for(const [i,a] of last.progress.activations.entries()){
    assert(a.duration>=.06&&Math.max(...a.loads)>30);
    if(i)assert(last.progress.activations[i-1].at<a.at);
  }
  await page.keyboard.down('l');
  await page.waitForFunction(()=>window.__lhPresence.state.contactDetail?.raised);
  await page.keyboard.up('l');
  const balance=await expect(page,'balance');
  assert(!balance.contact&&!balance.grab);
  await shot(page,'equilibre');
  const done=await expect(page,'done');
  assert(done.progress.held>=.85&&done.progress.done===4);
  assert.equal(done.life.achievements[0].id,'obstacle');
  await fits(page);
  await key(page,'v');
  await expect(page,'walking');
  const home=await expect(page,'done');
  assert.equal(home.activity.id,'home');
  assert(Math.hypot(home.com[0],home.com[1])<.16);
  console.log('Parcours · guidage au clavier, trois dalles, équilibre et retour au centre · OK');
}

async function cooperative(page){
  await start(page,'cooperative');
  await expect(page,'aim');
  await key(page,'Enter');
  await expect(page,'place');
  await key(page,'Enter');
  await guideFirstStep(page);
  let radius=1;
  for(const [i,body] of [13,16,13].entries()){
    const s=await expect(page,'launch');
    assert.equal(s.progress.done,i);
    assert.equal(s.target.hand,body);
    assert.equal(s.target.hoop.moving,i===2);
    assert(s.target.hoop.radius<radius);
    radius=s.target.hoop.radius;
    for(let attempt=0;attempt<3;attempt++){
      const before=await expect(page,'launch');
      assert.equal(before.target.hand,body);
      assert.equal(before.target.hoop.radius,radius);
      await advance(page,attempt===0?.30:1.1);
      await fits(page);
      if(i===2)await shot(page,'cible-mobile');
      await key(page,'b');
      await page.waitForFunction(()=>{
        const g=window.__lhPresence.state.activity;
        return !g||['reel','done','pause'].includes(g.stage);
      });
      const after=await state(page);
      if(after.activity?.state==='retry'&&attempt<2){
        assert.equal(after.progress.done,i);
        assert(!after.life.favorites.includes('cooperative'));
        await shot(page,'relance');
        await key(page,'Enter');
        continue;
      }
      assert.equal(after.activity?.stage,i===2?'done':'reel',JSON.stringify(after.activity));
      assert.equal(after.progress.done,i+1);
      assert(after.ball.hits>before.ball.hits);
      assert.equal(after.life.moments[0].kind,'return');
      assert.equal(after.life.moments[0].body,body);
      break;
    }
  }
  const done=await expect(page,'done');
  assert(done.progress.crossed);
  assert.equal(done.life.achievements[0].score,3);
  console.log('Ensemble au cerceau · guidage, trois traversées, alternance et cible mobile · OK');
}

async function gesture(page,{body,kind}){
  if(kind==='tap'){
    await key(page,body===16?'Shift+m':'m');
    await advance(page,.45);
  }else{
    assert.equal(kind,'lift');
    if(body===16)await page.keyboard.down('Shift');
    await page.keyboard.down('ArrowUp');
    await advance(page,.80);
    await page.keyboard.up('ArrowUp');
    if(body===16)await page.keyboard.up('Shift');
    await advance(page,.45);
  }
}

async function duel(page){
  await start(page,'duel');
  await gesture(page,{kind:'lift',body:13});
  await gesture(page,{kind:'tap',body:16});
  const first=await expect(page,'copy');
  const round=first.activity.signs;
  await gesture(page,{kind:'tap',body:13});
  const missed=await expect(page,'retry','state');
  assert(!missed.life.recent.length);
  await key(page,'Enter');
  for(const length of [3,5]){
    const s=await expect(page,'copy');
    assert.deepEqual(s.activity.signs.slice(0,3),round);
    assert.equal(s.activity.signs.length,length);
    for(const sign of s.activity.signs)await gesture(page,sign);
    await expect(page,'add');
    await gesture(page,{kind:'tap',body:16});
  }
  await shot(page,'duel');
  const done=await expect(page,'done');
  assert.equal(done.life.achievements[0].score,6);
  assert(!done.life.routines.length);
  console.log('Duel · erreur de signe, reprise et six gestes sans enregistrer la manche · OK');
}

async function surprise(page){
  await start(page,'surprise');
  for(let i=0;i<2;i++){
    await key(page,'p');
    await advance(page,1.15);
  }
  const wary=await state(page);
  assert.equal(wary.progress.done,2);
  assert(wary.life.traits.alarm>.38);
  await shot(page,'surprise');
  await key(page,'c');
  await advance(page,1.12);
  await key(page,'m');
  const done=await expect(page,'done');
  assert(done.life.traits.trust>wary.life.traits.trust);
  assert(done.life.traits.alarm<wary.life.traits.alarm);
  await key(page,'v');
  const invitation=await expect(page,'ask');
  await key(page,'v');
  assert.notEqual((await state(page)).activity.invited,invitation.activity.invited);
  await key(page,'Escape');
  assert.equal((await state(page)).activity,null);
  console.log('Confiance · deux sursauts, rapprochement, invitation et autre proposition · OK');
}

async function portrait(page){
  const finger=await tapping(page);
  await start(page,'oneLeg',true);
  await advance(page,.42);
  const foot=(await state(page)).limbs.find(g=>g.body===7).center;
  await finger.down(foot);
  assert.equal((await state(page)).grab?.body,7);
  await finger.move({x:foot.x,y:foot.y-.17*foot.scale});
  await page.waitForFunction(()=>window.__lhPresence.state.contactDetail?.raised);
  await finger.up();
  let s=await expect(page,'done');
  assert(s.progress.held>=.85);
  await start(page,'tiles',true);
  await advance(page,.4);
  s=await state(page);
  assert(s.target.screen.y>page.viewportSize().height*.60);
  await touch(page,s.target.badge);
  await page.waitForFunction(()=>window.__lhPresence.state.progress.placed===1);
  assert.deepEqual((await state(page)).target.markers[0],s.target.cursor);
  assert(!(await state(page)).target.lit);
  await shot(page,'dalles');
  await page.tap('[data-command="go"]');
  // Lire le même pas pour la lumière et la charge. Entre deux lectures
  // distinctes le pied peut déjà être reparti et la lampe rester allumée.
  const loading=await page.waitForFunction(()=>{
    const {target,progress}=window.__lhPresence.state;
    if(target?.lit&&Math.max(...target.loads)>30)return {target,progress};
  });
  const activation=await loading.jsonValue();
  await loading.dispose();
  const [event]=activation.progress.activations;
  assert(event.duration>=.06&&Math.max(...event.loads)>30);
  assert(Math.max(...activation.target.loads)>30);
  await shot(page,'appui');
  s=await expect(page,'done');
  assert(s.walked>0&&s.progress.distance<.16);
  await page.setViewportSize({width:740,height:360});
  await start(page,'path',true);
  for(let i=0;i<2;i++)await page.tap('[data-command="place"]');
  await fits(page);
  await shot(page,'paysage');
  await page.tap('[data-command="undo"]');
  assert.equal((await state(page)).progress.placed,1);
  await page.tap('#leave-game');
  await finger.close();
  console.log('Téléphone · lever le pied, charge d’une dalle, placement et retrait en paysage · OK');
}

async function hoops(page){
  const finger=await tapping(page);
  await start(page,'target',true);
  // Capturer le cerceau pendant l'attente de 860 ms simulées. En
  // rendu logiciel, une capture après ce délai décale le geste d'une
  // fraction de période du pendule, selon la charge de la machine.
  const ready=await expect(page,'launch');
  await shot(page,'cerceau');
  await wait(page,ready.activity.since+.86);
  let s=await state(page);
  const hoop=s.target.screen;
  assert(hoop.x>10&&hoop.x<page.viewportSize().width-10);
  const handle=hoop.handle;
  assert(handle.y>12&&handle.y<hoop.y);
  assert(Math.hypot(handle.x-s.ball.screen.x,handle.y-s.ball.screen.y)>s.ball.screen.radius+13);
  await Promise.all([finger.down(handle),finger.move({x:handle.x-6,y:handle.y-5}),finger.up()]);
  await advance(page,.05);
  const adjusted=(await state(page)).target;
  assert.notDeepEqual(adjusted.hoop.center,s.target.hoop.center);
  assert(adjusted.screen.x<hoop.x-1&&adjusted.screen.y<hoop.y-1);
  await key(page,'b');
  s=await expect(page,'done');
  assert(s.progress.crossed&&s.progress.hand===13&&s.ball.hits>0);
  await start(page,'leftBall',true);
  await expect(page,'launch');
  await advance(page,.3);
  const ball=(await state(page)).ball.screen;
  assert(ball.x>ball.radius&&ball.x+ball.radius<page.viewportSize().width);
  await shot(page,'main-gauche');
  await finger.down(ball);
  assert.equal((await state(page)).contact,'ball');
  await finger.move({x:ball.x-.34*ball.scale,y:ball.y-.09*ball.scale});
  await advance(page,.36);
  await finger.up();
  s=await expect(page,'done');
  assert(s.progress.hand===16&&s.life.moments[0].body===16);
  await finger.close();
  console.log('Balle · ajustement tactile du cerceau, traversée et renvoi de la main gauche · OK');
}

async function controls(page){
  // Les raccourcis des deux jambes utilisent la vraie prise. Échap coupe
  // le ressort, y compris si la touche n'a pas encore été relâchée.
  for(const [letter,body] of [['u',5],['n',9]]){
    if(body===9)await page.keyboard.down('Shift');
    await page.keyboard.down(letter);
    await advance(page,.30);
    const held=await state(page);
    assert.equal(held.grab.body,body);
    assert(held.contactDetail.impulse>0&&held.contactDetail.displacement>0);
    await key(page,'Escape');
    await page.keyboard.up(letter);
    if(body===9)await page.keyboard.up('Shift');
    assert(!(await state(page)).grab);
    await advance(page,1.5);
  }
  await start(page,'shoulder');
  await key(page,'Shift+e');
  await expect(page,'show');
  await expect(page,'done');
  await start(page,'resist');
  await page.keyboard.down('x');
  await page.waitForFunction(()=>window.__lhPresence.state.contactDetail?.braced>.06);
  await page.keyboard.up('x');
  const held=await expect(page,'done');
  assert(held.progress.tension>.45);
  await start(page,'rock');
  for(const side of ['q','s','q']){
    await key(page,side);
    await advance(page,.5);
  }
  await expect(page,'done');
  const load=await start(page,'weight');
  await key(page,load.target.body===7?'q':'s');
  const loaded=await expect(page,'done');
  assert(loaded.progress.load>.62);
  await start(page,'pats');
  await key(page,'c');
  await advance(page,.95);
  for(let i=0;i<2;i++){
    await key(page,'t');
    await advance(page,.33);
  }
  await expect(page,'done');
  const moving=await start(page,'freeze');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(n=>window.__lhPresence.state.walked>n,moving.walked);
  await key(page,'Enter');
  await page.keyboard.up('ArrowLeft');
  const stopped=await expect(page,'done');
  assert(!stopped.grab&&stopped.left>40&&stopped.right>40);
  await fits(page);
  console.log('Commandes · cuisse, mollet, épaule, résistance, balancement, transfert, caresses et arrêt · OK');
}

async function mouseGuide(page){
  const before=await start(page,'guide');
  const marker=before.target.screen;
  await page.mouse.click(marker.x+24,marker.y+3);
  const placed=await expect(page,'guide');
  assert.notDeepEqual(placed.target.point,before.target.cursor);
  const pull=async sign=>{
    const s=await state(page),hand=s.hands.find(h=>h.body===16);
    const dx=s.target.screen.x-hand.x,dy=s.target.screen.y-hand.y;
    const gain=sign*.32*hand.scale/Math.hypot(dx,dy);
    await page.mouse.move(hand.x,hand.y);
    await page.mouse.down();
    await page.mouse.move(hand.x+gain*dx,hand.y+gain*dy);
    assert.equal((await state(page)).grab?.body,16);
  };
  await pull(-1);
  await advance(page,1.08);
  await page.mouse.up();
  const missed=await expect(page,'retry','state');
  assert.equal(missed.walked,before.walked);
  assert(!missed.life.favorites.includes('guide'));
  await key(page,'Enter');
  await expect(page,'guide');
  await advance(page,.45);
  await pull(1);
  await page.waitForFunction(()=>window.__lhPresence.state.activity?.hint.startsWith('Lâchez sa main.'));
  await page.mouse.up();
  const done=await expect(page,'done');
  assert(done.progress.guidedSteps>0&&done.walked>done.progress.guidedSteps);
  assert.equal(done.life.moments[0].steps,done.progress.guidedSteps);
  console.log('Souris · point libre au sol, traction opposée, aide puis marche autonome distinguées · OK');
}

async function travel(page){
  const first=await start(page,'stopGo');
  await key(page,'Enter');
  await page.waitForFunction(n=>window.__lhPresence.state.walked>n,first.walked);
  await key(page,'Enter');
  const stopped=await expect(page,'stopped');
  assert(stopped.left>40&&stopped.right>40);
  await key(page,'Enter');
  const done=await expect(page,'done');
  assert(done.walked>stopped.walked);
  await start(page,'turn');
  await key(page,'Enter');
  await page.waitForFunction(n=>window.__lhPresence.state.walked>n,done.walked);
  await key(page,'Enter');
  const turn=await expect(page,'done');
  assert(turn.progress.turn>.28);
  await page.setViewportSize({width:320,height:568});
  await start(page,'path',true);
  for(let i=0;i<12;i++)await key(page,'ArrowRight');
  await advance(page,.12);
  const marker=await state(page);
  assert(marker.target.badge.x<310&&marker.target.badge.x>10);
  await touch(page,marker.target.badge);
  assert.deepEqual((await state(page)).target.markers[0],marker.target.cursor);
  await fits(page);
  await shot(page,'petit-ecran');
  await page.tap('[data-command="undo"]');
  for(let i=0;i<3;i++)await page.tap('[data-command="place"]');
  await fits(page);
  await page.setViewportSize({width:568,height:320});
  await advance(page,.22);
  await fits(page);
  await shot(page,'petit-paysage');
  await page.tap('[data-command="place"]');
  const complete=await expect(page,'done');
  assert.equal(complete.progress.done,4);
  console.log('Marche · freinage, reprise, virage, curseur et quatre repères sur petit écran · OK');
}

async function footing(page){
  await start(page,'liftFoot');
  await page.keyboard.down('Shift');
  await page.keyboard.down('l');
  await page.waitForFunction(()=>window.__lhPresence.state.contactDetail?.raised);
  const c=(await state(page)).contactDetail;
  assert(c.transferred<c.raised&&c.clearance>.012&&c.body===10);
  await page.keyboard.up('l');
  await page.keyboard.up('Shift');
  await expect(page,'done');
  await advance(page,.45);
  await start(page,'squats');
  for(let n=0;n<2;n++){
    const up=await expect(page,'touch');
    assert.equal(up.progress.done,n);
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(()=>window.__lhPresence.state.contactDetail?.bent);
    await advance(page,.24);
    const down=await state(page);
    assert(up.com[2]-down.com[2]>.035);
    await page.keyboard.up('ArrowDown');
    const standing=await expect(page,n?'done':'touch');
    assert(standing.com[2]>up.com[2]-.023);
  }
  const trip=await start(page,'come');
  await key(page,'Enter');
  const end=await expect(page,'done');
  assert(end.walked>trip.walked&&end.progress.distance<.16&&end.left>40&&end.right>40);
  console.log('Appuis · pied gauche, deux flexions mesurées et point de rendez-vous au clavier · OK');
}

async function apprenticeship(page){
  const tap=body=>gesture(page,{kind:'tap',body});
  await start(page,'double');
  await tap(13);await tap(13);
  const pair=await expect(page,'done');
  assert.equal(pair.activity.signs.length,2);
  assert.equal(pair.life.moments.length,1);
  await key(page,'v');
  assert.equal((await expect(page,'record')).activity.id,'rhythm');
  await tap(13);await tap(16);
  await advance(page,.78);
  await tap(16);
  await key(page,'v');
  const rhythm=await expect(page,'show');
  const [short,long]=rhythm.progress.intervals;
  assert(long>1.3*short);
  await expect(page,'done');
  await key(page,'v');
  assert.equal((await expect(page,'record')).activity.id,'teach');
  await gesture(page,{kind:'lift',body:16});
  await key(page,'h');
  await expect(page,'five');
  await tap(13);
  await advance(page,.32);
  await tap(16);
  assert.equal((await state(page)).life.routines.length,0);
  await key(page,'v');
  const teaching=await expect(page,'done');
  const signs=teaching.life.routines[0].signs;
  assert.deepEqual(signs.map(s=>s.kind+s.body),['lift16','five13','tap16']);
  await key(page,'j');
  await page.locator('.routine').first().getByText('Revoir').click();
  const alone=await expect(page,'show');
  assert.equal(alone.activity.id,'practice');
  assert.deepEqual(alone.activity.signs,signs);
  const end=await expect(page,'done');
  assert.deepEqual(end.life.moments,teaching.life.moments);
  await key(page,'j');
  await page.locator('.routine').first().getByText('Finir').click();
  const ask=await expect(page,'copy');
  assert.equal(ask.activity.id,'finish');
  assert.deepEqual(ask.activity.expected,signs.at(-1));
  await tap(16);
  await expect(page,'done');
  await start(page,'leader');
  const leader=await expect(page,'copy');
  assert.equal(leader.activity.signs.length,2);
  for(const s of leader.activity.signs)await gesture(page,s);
  const done=await expect(page,'done');
  assert.deepEqual(done.life.routines,teaching.life.routines);
  console.log('Transmission · double salut, rythme, apprentissage, exercice, dernier geste et guide · OK');
}

async function company(page){
  await start(page,'highFive');
  for(let n=0;n<2;n++){
    await expect(page,'five');
    await key(page,'m');
    const g=await expect(page,'done');
    assert.equal(g.life.familiarity.highFive.successes,n+1);
    if(!n)await key(page,'Enter');
  }
  const offer=await start(page,'ritual');
  assert.equal(offer.activity.invited,'highFive');
  assert(!offer.life.familiarity.ritual);
  await key(page,'Enter');
  await expect(page,'five');
  await key(page,'m');
  const played=await expect(page,'done');
  assert.equal(played.life.familiarity.ritual.successes,1);
  assert(!played.life.favorites.includes('ritual'));
  await key(page,'Escape');
  for(let i=0;i<2;i++){
    await key(page,'p');
    await advance(page,1.15);
  }
  const guarded=await start(page,'rally');
  assert.equal(guarded.activity.state,'declined');
  assert(!guarded.life.familiarity.rally?.successes);
  const proposal=await start(page,'invite');
  const id=proposal.activity.invited;
  assert(['pats','shoulder','reconcile'].includes(id));
  await key(page,'Enter');
  const calm=async()=>{
    await key(page,'c');await advance(page,1.16);
    await key(page,'c');
    return expect(page,'done');
  };
  if(id==='pats'){
    await key(page,'c');await advance(page,1.16);
    await key(page,'t');await advance(page,.34);
    await key(page,'t');
  }else if(id==='shoulder')await key(page,'e');
  else await calm();
  const invited=await expect(page,'done');
  assert.equal(invited.life.familiarity.invite.successes,1);
  assert.equal(invited.life.familiarity[id].successes,1);
  await start(page,'reconcile');
  const trusted=await calm();
  assert(trusted.life.traits.trust>guarded.life.traits.trust&&trusted.life.traits.alarm<.28);
  await start(page,'rally');
  await expect(page,'launch');
  console.log('Complicité · rituel favori, refus, jeu calme proposé et réconciliation · OK');
}

async function ballSeries(page){
  const shotAt=async(body,next='done')=>{
    for(let n=0;n<3;n++){
      const before=await expect(page,'launch');
      assert.equal(before.target.hand,body);
      await advance(page,n?.95:.32);
      await key(page,'b');
      await page.waitForFunction(()=>{
        const g=window.__lhPresence.state.activity;
        return !g||['reel','done','pause'].includes(g.stage);
      });
      const s=await state(page);
      if(s.activity?.state==='retry'&&n<2){
        assert.equal(s.progress.done,before.progress.done);
        await key(page,'Enter');
        continue;
      }
      const after=await expect(page,next);
      assert(after.ball.hits>before.ball.hits);
      assert.equal(after.life.moments[0].kind,'return');
      assert.equal(after.life.moments[0].body,body);
      return after;
    }
  };
  await start(page,'gentle');
  const first=await expect(page,'launch');
  const soft=await shotAt(13);
  assert(soft.progress.speed>=first.target.speedRange[0]&&soft.progress.speed<=first.target.speedRange[1]);
  await start(page,'rally');
  const right=await shotAt(13,'reel');
  assert.equal(right.progress.done,1);
  const left=await shotAt(16);
  assert.equal(left.progress.done,2);
  await start(page,'moving');
  const a=await expect(page,'launch');
  await advance(page,.55);
  const b=await state(page);
  assert(a.target.hoop.moving&&b.target.movable);
  assert.notDeepEqual(a.target.hoop.center,b.target.hoop.center);
  const target=await shotAt(13);
  assert(target.progress.crossed);
  console.log('Renvois · vitesse douce, deux mains successives et cible mobile au clavier · OK');
}

async function fallback(page){
  const finger=await tapping(page);
  await start(page,'elbow',true);
  await advance(page,.36);
  let el=(await state(page)).limbs.find(g=>g.kind==='upper'&&g.body===11).center;
  await finger.down(el);
  assert.equal((await state(page)).contact,'upper');
  await finger.move({x:el.x-.10*el.scale,y:el.y-.08*el.scale});
  await advance(page,.48);
  await finger.cancel();
  let s=await state(page);
  assert(!s.grab&&!s.contact&&!s.feedback);
  assert(!s.life.familiarity.elbow);
  await advance(page,.6);
  el=(await state(page)).limbs.find(g=>g.kind==='upper'&&g.body===11).center;
  await finger.down(el);
  await finger.move({x:el.x-.10*el.scale,y:el.y-.08*el.scale});
  await advance(page,.56);
  await finger.up();
  s=await expect(page,'done');
  assert(s.progress.compensation>.03);
  await start(page,'moving',true);
  await expect(page,'launch');
  await fits(page);
  await shot(page,'cible-canvas');
  await finger.close();
  console.log('Sans WebGL · annulation tactile, coude, compensation et cible mobile · OK');
}

async function rooms(page){
  await start(page,'highFive');
  const ready=await expect(page,'five');
  await key(page,ready.target.body===16?'Shift+m':'m');
  await expect(page,'done');
  // Les commandes se masquent après quelques secondes sans mouvement de souris.
  await page.mouse.move(42,36);
  await page.click('#atelier');
  const workshop=page.frameLocator('#visit[open] iframe');
  await workshop.locator('#pad:enabled').waitFor();
  await workshop.locator('#presence-link').click();
  await page.locator('#visit').waitFor({state:'hidden'});
  await advance(page,.1);
  const back=await state(page);
  assert(!back.failed&&back.life.familiarity.highFive.successes===1);
  assert(await page.evaluate(()=>[...document.querySelectorAll('use')].every(el=>{
    const ref=el.getAttribute('href');
    return !ref.startsWith('#')||document.getElementById(ref.slice(1));
  })));
  console.log('Présence, Atelier, retour et souvenir conservé · '+new URL(page.url()).protocol+' · OK');
}

async function waitForRoom(page){
  await page.waitForFunction(()=>!!window.__lhPresence?.state||!document.querySelector('#error')?.hidden);
  assert((await state(page))?.dt===1/800,await page.textContent('#error'));
  await wait(page,1.42);
}

let server,browser,url;
try{
  const offline=process.argv.includes('--presence');
  const file=offline?(await import('./build-offline.mjs')).offlinePath:null;
  if(offline)url=process.argv.includes('--file')?pathToFileURL(file).href:'http://localhost/presence.html';
  else{
    server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
      {stdio:['ignore','pipe','inherit']});
    const [line]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Serveur arrêté')})]);
    url=line.toString().trim().split(' ').at(-1)+'presence.html';
  }
  const groups=[
    [true,[[desk,1180,800,false],[routine,1100,770,false],[portrait,390,844,true],[hoops,360,780,true],[rooms,1060,730,false]]],
    [false,[[smallPalms,320,568,true],[allButtons,360,780,true],[fallback,680,345,true],[obstacle,970,702,false],
      [cooperative,928,680,false],[duel,940,690,false],[surprise,945,680,false],
      [controls,980,690,false],[mouseGuide,920,683,false],[travel,860,470,true],
      [footing,880,650,false],[apprenticeship,930,683,false],[company,972,696,false],[ballSeries,912,670,false]]]
  ];
  // Les glissés tactiles de ces trois scénarios emploient le protocole
  // de Chromium. Les autres parcours s'exécutent aussi avec le moteur natif.
  const native=groups.flatMap(([,tests])=>tests).filter(([run])=>![portrait,hoops,fallback].includes(run));
  const jobs=engine===chromium?groups:[[null,native]];
  for(const profile of profiles)assert(jobs.some(([,tests])=>tests.some(([run])=>run.name===profile)),profile+' indisponible sur '+engineName);
  for(const [webgl,tests] of jobs){
    if(!tests.some(([run])=>use(run.name)))continue;
    browser=await engine.launch(engine!==chromium?{}:{executablePath:process.env.CHROMIUM_PATH||undefined,
      args:[webgl?'--enable-unsafe-swiftshader':'--disable-webgl','--disable-dev-shm-usage']});
    for(const [run,width,height,mobile] of tests){
      if(!use(run.name))continue;
      const page=await browser.newPage({viewport:{width,height},locale:'fr-FR',isMobile:mobile&&engine!==firefox,
        hasTouch:mobile,deviceScaleFactor:mobile?2:1,offline:offline&&engine===chromium});
      page.setDefaultTimeout(75000);
      page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
      if(offline)await page.route(/^https?:/,r=>{
        if(r.request().url()===url)return r.fulfill({path:file,contentType:'text/html;charset=utf-8'});
        errors.push(r.request().url());
        return r.abort();
      });
      try{
        // --file ouvre le fichier sur les postes qui autorisent file://.
        // Sinon seule la toute première réponse en mémoire est permise.
        await page.goto(url);
        if(offline&&engine!==chromium)await page.context().setOffline(true);
        await waitForRoom(page);
        const renderer=(await state(page)).renderer;
        if(webgl!==null)assert.equal(renderer,webgl?'WebGL2':'Canvas 2D');
        else console.log(engineName+' · '+renderer);
        if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false);
        await run(page);
      }catch(error){
        const s=await state(page).catch(()=>null);
        console.log(run.name,s?.t,s?.activity,errors);
        await shot(page,'echec-'+run.name).catch(()=>{});
        throw error;
      }finally{await page.close()}
    }
    await browser.close();
    browser=null;
  }
  assert.deepEqual(errors,[]);
  if(!profiles.length&&engine===chromium){
    const missing=[...catalogue.keys()].filter(id=>!completed.has(id));
    assert.deepEqual(missing,[],'Fiches sans réussite dans le navigateur · '+missing.join(', '));
  }
  console.log('Réussites observées · '+completed.size+' sur '+catalogue.size);
  console.log('Activités · captures dans '+out);
}finally{
  await browser?.close();
  server?.kill();
}
