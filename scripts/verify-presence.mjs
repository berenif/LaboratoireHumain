// Exercer la page construite avec de vrais événements souris, tactiles
// et clavier. --observe ajoute une séance sans entrée de deux minutes.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const out=process.env.PRESENCE_PROOFS??'.sites-runtime/presence-'+Date.now();
await mkdir(out,{recursive:true});
const errors=[];
const state=page=>page.evaluate(()=>window.__lhPresence.state);
const shot=(page,name)=>page.screenshot({path:out+'/'+name+'.png',scale:'css'});
async function wait(page,t){
  await page.waitForFunction(t=>{
    const s=window.__lhPresence.state;
    return s.failed||s.t>=t;
  },t);
  const s=await state(page);
  assert(!s.failed&&!s.fallen);
  return s;
}
async function focus(page,kind){
  await page.waitForFunction(kind=>{
    const s=window.__lhPresence.state;
    return s.failed||s.focus.kind===kind;
  },kind);
  const s=await state(page);
  assert(!s.failed&&s.focus.kind===kind);
  return s;
}

function visible(s,{width:w,height:h}){
  assert(s.head.y-.18*s.head.scale>0,'antennes hors champ');
  for(const p of [s.head,...s.hands,...s.hands.map(h=>h.tip),...s.feet]){
    assert(p.x>0&&p.x<w&&p.y>0&&p.y<h,'extrémité hors champ');
  }
  for(const foot of s.feet)assert(foot.y+.09*foot.scale<h);
  if(s.grab){
    const {x,y}=s.hands.find(h=>h.body===s.grab.body);
    const point=s.grab.screen;
    assert(point&&Math.hypot(x-point.x,y-point.y)<1e-6,'La paume reste au centre du ressort');
  }
  assert.equal(s.dt,1/800);
  assert(!s.failed&&!s.fallen);
}

async function start(width,height,touch=false,renderer='WebGL2'){
  const page=await browser.newPage({viewport:{width,height},locale:'fr-FR',
    deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch});
  page.setDefaultTimeout(75000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // Choisir le tirage uniquement pendant le geste testé. Aucune commande
  // de test, horloge accélérée ou graine fixe dans l'application.
  await page.addInitScript(()=>{
    const random=Math.random;
    Math.random=()=>window.draw??random();
    function first(){
      if(window.__lhPresence?.state)window.arrival=window.__lhPresence.state;
      else requestAnimationFrame(first);
    }
    requestAnimationFrame(first);
  });
  await page.goto(url);
  await page.waitForFunction(()=>window.arrival||!document.querySelector('#error').hidden);
  assert(await page.isHidden('#error'),await page.textContent('#error'));
  assert.equal(await page.locator('button').count(),3);
  assert.equal(await page.locator('button[aria-label] svg use').count(),3);
  assert.equal(await page.evaluate(()=>typeof window.__lhMujoco),'undefined');
  assert.equal((await state(page)).renderer,renderer);
  return page;
}

async function desktop(){
  const page=await start(1280,800);
  assert.equal(await page.evaluate(()=>window.arrival.focus.kind),'wrist');
  const initial=await page.evaluate(()=>{
    document.querySelector('#reset').click();
    return window.__lhPresence.state;
  });
  visible(initial,page.viewportSize());
  assert.equal(initial.focus.kind,'wrist');
  await shot(page,'arrivee');
  const visitor=await wait(page,1.3);
  assert.equal(visitor.focus.kind,'visitor');
  assert(visitor.expression.turn<-.35);
  await shot(page,'regard');
  const away=await wait(page,2.85);
  assert.equal(away.focus.kind,'away');
  assert(away.expression.turn>.2);
  await wait(page,4.2);

  const controls=page.locator('#controls');
  await page.mouse.move(12,12);
  await page.keyboard.press('Space');
  const pause=await state(page);
  assert(pause.paused);
  assert.equal(await page.getAttribute('#pause','aria-label'),'Reprendre');
  const idle=()=>controls.evaluate(c=>c.classList.contains('idle'));
  await page.waitForTimeout(4500);
  assert(!await idle());
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#controls')).opacity==='0',null,{timeout:2300});
  assert.deepEqual(await state(page),pause);
  await page.keyboard.press('Tab');
  assert(!await idle());
  assert(await page.locator('#pause').evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Enter');
  assert(!(await state(page)).paused);
  await page.click('#fullscreen');
  await page.waitForFunction(()=>document.fullscreenElement===document.documentElement);
  assert.equal(await page.getAttribute('#fullscreen','aria-label'),'Quitter le plein écran');
  await page.keyboard.press('f');
  await page.waitForFunction(()=>!document.fullscreenElement);
  await page.waitForFunction(()=>document.querySelector('#controls').classList.contains('idle'));
  await page.mouse.move(30,35);
  assert(!await idle());
  const head=(await state(page)).head;
  await page.mouse.move(head.x,head.y);
  await page.mouse.down();
  await page.mouse.move(head.x-90,head.y+70);
  assert(!(await state(page)).grab,'La tête ne se saisit pas');
  await page.mouse.up();

  // Un mouvement ignoré, une deuxième tentative dans le délai, puis une
  // traction sur la même main. Le refus ne doit jamais couper le ressort.
  await page.evaluate(()=>window.draw=.1);
  const hand=(await state(page)).hands.find(h=>h.body===13);
  await page.mouse.move(hand.x-.12*hand.scale,hand.y);
  const ignored=(await state(page)).approach;
  assert.equal(ignored?.noticed,false);
  await page.evaluate(()=>window.draw=.9);
  await page.mouse.move(30,35);
  await page.mouse.move(hand.x,hand.y);
  assert.deepEqual((await state(page)).approach,ignored);
  await page.mouse.down();
  assert.equal((await state(page)).grab,null);
  await page.mouse.move(hand.x+.06*hand.scale,hand.y);
  await page.evaluate(()=>delete window.draw);
  const held=await wait(page,(await state(page)).t+.26);
  assert.equal(held.grab?.body,13);
  assert(held.force>0&&!held.wrist);
  visible(held,page.viewportSize());
  await page.mouse.move(hand.x+.51*hand.scale,hand.y);
  const walk=await wait(page,held.t+3.1);
  assert.equal(walk.phase,'Marche');
  assert.equal(walk.action,'follow');
  assert(Math.hypot(...walk.grab.pace)<.7);
  assert(walk.walked>=5);
  visible(walk,page.viewportSize());
  const further=await wait(page,walk.t+2);
  assert(further.walked>walk.walked+2);
  assert(Math.hypot(...further.com.slice(0,2))>1.3);
  assert(Math.hypot(...further.camera.center.slice(0,2))>1);
  assert(Math.abs(further.camera.origin.x-initial.camera.origin.x)>120);
  visible(further,page.viewportSize());
  await shot(page,'marche');
  await page.mouse.up();
  const stopped=await focus(page,'release');
  assert(!stopped.grab&&stopped.left>30&&stopped.right>30);
  const inspect=await wait(page,stopped.t+.72);
  assert.equal(inspect.wrist?.body,13);
  assert(Math.abs(inspect.wrist.angle)>.25);
  await shot(page,'lacher');
  await focus(page,'idle');
  await page.keyboard.press('r');
  const reset=await state(page);
  assert.equal(reset.focus.kind,'wrist');
  assert.deepEqual(reset.camera,initial.camera);
  assert(!reset.paused&&!reset.grab);
  await page.click('#pause');
  await page.click('#reset');
  const frozen=await state(page);
  assert(frozen.paused&&frozen.t===0);
  assert.equal(frozen.focus.kind,'wrist');
  await page.click('#pause');
  await wait(page,4);
  const other=(await state(page)).hands.find(h=>h.body===16);
  await page.evaluate(()=>window.draw=.84);
  await page.mouse.move(other.x+.1*other.scale,other.y);
  const notice=await focus(page,'notice');
  assert.equal(notice.focus.body,16);
  const looking=await wait(page,notice.t+.48);
  // La main gauche est de l'autre côté du corps. Le regard descend bien
  // vers elle sans que les pupilles disparaissent derrière le profil.
  const {turn,nod,gaze,liftEyes}=looking.expression;
  assert(turn>0&&turn<.3&&nod>.38&&nod<.61);
  assert(gaze>0&&gaze<.85&&liftEyes<-.35);
  assert(!looking.grab);
  await shot(page,'attention-main-gauche');
  await page.mouse.move(other.x,other.y);
  await page.mouse.down();
  await page.mouse.move(other.x-90,other.y);
  await page.waitForFunction(()=>window.__lhPresence.state.force>0);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.equal((await state(page)).grab,null);
  await page.mouse.up();
  await focus(page,'release');
  // Forcer une perte de capture alors que le bouton demeure enfoncé.
  await page.evaluate(()=>document.querySelector('#presence').addEventListener(
    'gotpointercapture',e=>window.pointer=e.pointerId,{once:true}));
  const palm=(await state(page)).hands.find(h=>h.body===13);
  await page.mouse.move(palm.x,palm.y);
  await page.mouse.down();
  await page.mouse.move(palm.x+50,palm.y);
  assert.equal((await state(page)).grab?.body,13);
  await page.evaluate(()=>document.querySelector('#presence').releasePointerCapture(window.pointer));
  await page.mouse.move(palm.x+51,palm.y);
  assert(!(await state(page)).grab);
  await page.mouse.up();
  await page.close();
  console.log('Arrivée, pause, reprise, plein écran, fondu, refus, marche et lâcher · OK');
}

async function mobile(){
  const page=await start(320,740,true);
  const cdp=await page.context().newCDPSession(page);
  await page.evaluate(()=>{document.querySelector('#pause').click();document.querySelector('#reset').click()});
  // Encoche en portrait, bords arrondis en paysage et zone de retour à
  // l'accueil. Les commandes et la silhouette doivent rester accessibles.
  for(const [width,height,top=0,bottom=0,side=0] of [
    [320,740],[280,653,46,30],[390,844,59,34],[844,390,0,21,59],
    [568,320,0,20,44],[640,280,0,21,44],[768,1024]
  ]){
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom,left:side,right:side}});
    await page.setViewportSize({width,height});
    await page.waitForFunction(w=>Math.abs(window.__lhPresence.state.camera.origin.x-w/2)<.01,width);
    const s=await state(page);
    visible(s,{width,height});
    const box=await page.locator('#controls').boundingBox();
    assert(box.y+box.height<=height-bottom&&box.x>=side&&box.x+box.width<=width-side);
    assert(s.head.y-.18*s.head.scale>top);
    for(const h of s.hands)assert(h.x>side&&h.x<width-side);
    for(const foot of s.feet){
      assert(foot.y+.09*foot.scale<height-bottom);
      assert(foot.y<box.y||foot.x<box.x);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth&&
      document.documentElement.scrollHeight===innerHeight));
    await shot(page,'mobile-'+width+'x'+height);
  }
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(()=>document.querySelector('#pause').click());
  await wait(page,4.5);
  await page.waitForFunction(()=>document.querySelector('#controls').classList.contains('idle'));
  await page.evaluate(()=>window.draw=.88);
  const hand=(await state(page)).hands.find(h=>h.body===16);
  await page.touchscreen.tap(hand.x+.113*hand.scale,hand.y);
  assert(!await page.locator('#controls').evaluate(c=>c.classList.contains('idle')));
  const look=await focus(page,'notice');
  assert(!look.grab&&look.focus.body===16);
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(({x,y},i)=>({x,y,id:i+1}))
  });
  // Un glissement commencé à côté peut susciter un regard, pas s'accrocher
  // en passant sur les doigts.
  await touch('touchStart',{x:hand.x+.12*hand.scale,y:hand.y});
  await touch('touchMove',hand);
  await touch('touchMove',{x:hand.x-60,y:hand.y});
  assert(!(await state(page)).grab);
  await touch('touchEnd');
  async function drag(body){
    // Au lâcher, l'autre bras revient très vite. Attendre la fin du
    // freinage avant de relever les coordonnées du prochain contact.
    if((await state(page)).focus.kind==='recover')await focus(page,'release');
    const h=(await state(page)).hands.find(h=>h.body===body);
    await touch('touchStart',h);
    assert(!(await state(page)).grab);
    await touch('touchMove',{x:h.x+(body===13?1:-1)*.39*h.scale,y:h.y});
    await page.waitForFunction(()=>window.__lhPresence.state.force>0);
    const s=await state(page);
    assert.equal(s.grab?.body,body);
    return s;
  }
  const pull=await drag(16);
  const walk=await wait(page,pull.t+4);
  assert.equal(walk.phase,'Marche');
  assert(walk.walked>6);
  visible(walk,page.viewportSize());
  await shot(page,'marche-mobile');
  await touch('touchEnd');
  const stopped=await focus(page,'release');
  assert.equal((await wait(page,stopped.t+.62)).wrist.body,16);
  await focus(page,'idle');
  await drag(13);
  await touch('touchCancel');
  assert(!(await state(page)).grab);
  const both=await drag(16);
  await touch('touchStart',both.hands.find(h=>h.body===16),{x:36,y:80});
  assert(!(await state(page)).grab,'Un deuxième doigt annule la prise');
  await touch('touchEnd');
  await drag(16);
  await page.keyboard.press('Escape');
  assert(!(await state(page)).grab);
  await touch('touchEnd');
  await drag(13);
  await page.keyboard.press('Space');
  const pause=await state(page);
  assert(pause.paused&&!pause.grab);
  await touch('touchEnd');
  await page.waitForTimeout(250);
  assert.deepEqual(await state(page),pause);
  await page.tap('#pause');
  await drag(16);
  await page.keyboard.press('r');
  await touch('touchEnd');
  const reset=await state(page);
  assert(!reset.grab&&reset.focus.kind==='wrist');

  // Le pied en avant se projette plus bas pendant un pas qu'à l'arrêt.
  // Vérifier toute la traversée au-dessus de la barre d'accueil.
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:44,right:44}});
  await page.setViewportSize({width:640,height:280});
  await wait(page,4);
  const landscape=await drag(13);
  await page.waitForFunction(t=>{
    const s=window.__lhPresence.state;
    if(s.failed||s.fallen||s.feet.some(f=>f.y+.09*f.scale>innerHeight-21))
      throw Error('Appui hors de la zone sûre en paysage');
    return s.t>=t;
  },landscape.t+3.5);
  const steps=await state(page);
  assert(steps.walked>=5);
  visible(steps,page.viewportSize());
  await shot(page,'marche-paysage');
  await touch('touchEnd');
  await focus(page,'release');
  await cdp.detach();
  await page.close();
  console.log('Portrait, paysage court, toucher, annulation et interruption des prises · OK');
}

async function observe(){
  const page=await start(960,640);
  // Aucune entrée à partir de la navigation. Comparer les mouvements
  // affichés à plusieurs décalages, pas seulement les noms des cibles.
  await page.evaluate(()=>{
    const trace=window.trace=[];
    function sample(){
      const {t,focus,expression:e,fallen,failed,left,right,camera}=window.__lhPresence.state;
      const previous=trace.at(-1);
      if(!previous||t>previous.t)trace.push({
        t,kind:focus.kind,subject:focus.subject,since:focus.since,turn:e.turn,nod:e.nod,
        eyes:e.gaze,open:e.open,chest:e.chest,left,right,fallen,failed,center:camera.center
      });
      if(t<120&&!failed)requestAnimationFrame(sample);
    }
    sample();
  });
  for(let i=1;i<=12;i++){
    await page.waitForFunction(t=>window.trace.at(-1)?.t>=t||window.__lhPresence.state.failed,
      i*10,{timeout:180000});
    await shot(page,'observation-'+i);
    const s=await state(page);
    visible(s,page.viewportSize());
    console.log(Math.floor(s.t)+' s sans intervention');
  }
  const trace=await page.evaluate(()=>window.trace);
  await writeFile(out+'/observation.json',JSON.stringify(trace));
  const looks=trace.filter((r,i)=>r.kind==='glance'&&trace[i-1]?.since!==r.since);
  const gaps=looks.slice(1).map((r,i)=>r.since-looks[i].since);
  assert(looks.length>=9&&gaps.every(x=>x>=4&&x<=12.11));
  assert(new Set(gaps.map(Math.round)).size>=3);
  assert(new Set(looks.map(x=>x.subject)).size>=3);
  assert(looks.every((f,i)=>f.subject!==looks[i-1]?.subject&&f.subject!==looks[i-2]?.subject));
  assert(trace.every(s=>!s.fallen&&!s.failed&&s.center[0]===trace[0].center[0]));
  const still=trace.filter(s=>s.t>4);
  assert(still.some(s=>s.left>s.right+20)&&still.some(s=>s.right>s.left+20));
  assert(still.some(s=>s.chest>.003)&&still.some(s=>s.chest<-.003));
  assert(still.some(s=>s.open<.3));
  // Rééchantillonner à 10 Hz. Une répétition exacte garde le même regard
  // et la même inclinaison sur presque toute la fenêtre commune.
  let index=0;
  const poses=Array.from({length:1150},(_,i)=>{
    while(still[index].t<4+i/10)index++;
    return still[index];
  });
  for(let lag=40;lag<=600;lag++){
    let changes=0;
    for(let i=lag;i<poses.length;i++){
      const a=poses[i],b=poses[i-lag];
      if(Math.hypot(a.turn-b.turn,a.nod-b.nod,.3*(a.eyes-b.eyes))>.1)changes++;
    }
    assert(changes>.32*(poses.length-lag),'Répétition à '+lag/10+' s');
  }
  await page.close();
  console.log(looks.length+' regards en deux minutes, intervalles en secondes',gaps.map(t=>t.toFixed(2)));
}

async function fallback(){
  const page=await start(360,780,true,'Canvas 2D');
  visible(await state(page),page.viewportSize());
  const blue=await page.locator('#presence').evaluate(canvas=>{
    const {width:w,height:h}=canvas;
    const {data}=canvas.getContext('2d').getImageData(0,0,w,h);
    let n=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]>180&&data[i+2]>data[i]+40&&data[i+2]>data[i+1]+15)n++;
    }
    return n/(w*h);
  });
  assert(blue>.025,'Silhouette bleue sans WebGL');
  await shot(page,'sans-webgl');
  await page.close();
  console.log('Mannequin sans WebGL · OK');
}

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
  {stdio:['ignore','pipe','inherit']});
let browser,url;
try{
  const [line]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Serveur arrêté')})]);
  url=line.toString().trim().split(' ').at(-1)+'presence.html';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  await desktop();
  await mobile();
  if(process.argv.includes('--observe'))await observe();
  await browser.close();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-webgl','--disable-dev-shm-usage']});
  await fallback();
  assert.deepEqual(errors,[]);
  console.log('Présence · captures dans '+out);
}finally{
  await browser?.close();
  server.kill();
}
