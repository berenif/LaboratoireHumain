// Exercer la page construite avec de vrais événements souris, tactiles
// et clavier. --observe ajoute une séance sans entrée de deux minutes.
import assert from 'node:assert/strict';
import {startPreview} from './start-preview.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {installContactReader,checkContactPixels} from './contact-pixels.mjs';

const out=process.env.PRESENCE_PROOFS??'.sites-runtime/presence-'+Date.now();
await mkdir(out,{recursive:true});
const errors=[];
const state=page=>page.evaluate(()=>window.__lhPresence.state);
const shot=(page,name)=>page.screenshot({path:out+'/'+name+'.png',scale:'css'});
function connected(s,kind,body){
  const mark=s.feedback;
  assert.equal(s.contact,kind);
  assert(mark?.active&&mark.kind===kind&&mark.body===body);
  if(kind==='hand'||kind==='ball'){
    const p=kind==='ball'?s.ball.screen:s.hands.find(h=>h.body===body);
    assert(Math.hypot(mark.x-p.x,mark.y-p.y)<.01,'Repère décalé par rapport à la prise');
  }
}
function released(s,message){
  assert(!s.grab,message);
  assert.equal(s.feedback,null,message);
}

// Lire le calque après le gestionnaire de la scène, dans le tour de boucle
// du tap. Au relâchement, les 120 ms du solveur ne sont pas écoulées.
async function shortTap(page){
  await page.evaluate(installContactReader);
  await page.evaluate(()=>{
    const layer=document.querySelector('#contact-layer');
    window.edges=[];
    function inspect(e){
      const {feedback,contact}=window.__lhPresence.state;
      const pixels=window.contactPixels(layer,{x:e.clientX,y:e.clientY});
      window.edges.push({feedback,contact,pixels});
    }
    for(const type of ['pointerdown','pointerup'])document.addEventListener(type,inspect,{once:true});
  });
  const {head}=await state(page);
  await page.touchscreen.tap(head.x,head.y);
  const [down,up]=await page.evaluate(()=>window.edges);
  connected(down,'head',2);
  assert.equal(down.feedback.pose,'touch');
  checkContactPixels(down.pixels,'glove');
  assert.equal(up.contact,'head');
  assert.equal(up.feedback,null);
  assert.equal(up.pixels.painted,0,'Le tap laisse une prise après le lâcher');
  assert.equal(up.pixels.sleeve,0,'La manche reste visible après le lâcher');
}

async function wait(page,t){
  await page.waitForFunction(t=>{
    const s=window.__lhPresence?.state;
    return s?.failed||s?.t>=t;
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
  // Sur un rendu WebGL logiciel, plusieurs secondes simulées à 800 Hz
  // peuvent dépasser 75 s murales. Garder les mêmes échéances physiques.
  page.setDefaultTimeout(180000);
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
  assert.equal(await page.locator('#controls button').count(),4);
  assert.equal(await page.locator('#controls button[aria-label] svg use').count(),4);
  assert(await page.isVisible('#journal')&&await page.isVisible('#atelier'));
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
  // Après le salut, le petit compagnon garde le visiteur en vue au repos.
  const resting=await wait(page,2.85);
  assert.equal(resting.body,'compact');
  assert.equal(resting.focus.kind,'idle');
  assert(resting.expression.turn<-.35);
  await wait(page,4.2);

  const controls=page.locator('#controls');
  await page.mouse.move(12,12);
  await page.keyboard.press('Space');
  const pause=await state(page);
  assert(pause.paused);
  assert.equal(await page.getAttribute('#pause','aria-label'),'Reprendre');
  const idle=()=>controls.evaluate(c=>c.classList.contains('idle'));
  await page.waitForTimeout(6100);
  assert(!await idle());
  assert.equal(await controls.evaluate(c=>getComputedStyle(c).opacity),'1');
  assert.equal(await page.innerText('#hint'),'En pause');
  assert.equal(await page.locator('#hint').evaluate(h=>getComputedStyle(h).opacity),'1');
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
  assert.equal((await state(page)).feedback,null);
  await page.mouse.down();
  connected(await state(page),'head',2);
  await page.mouse.move(head.x-90,head.y+70);
  await page.waitForFunction(()=>!window.__lhPresence.state.contact);
  assert.equal((await state(page)).feedback,null);
  assert(!(await state(page)).grab,'La tête ne se saisit pas');
  await page.mouse.up();

  // Un mouvement ignoré, une deuxième tentative dans le délai, puis une
  // traction sur la même main. Le refus ne doit jamais couper le ressort.
  await page.evaluate(()=>window.draw=.1);
  const first=(await state(page)).hands.find(h=>h.body===13);
  await page.mouse.move(first.x-.12*first.scale,first.y);
  const ignored=(await state(page)).approach;
  assert.equal(ignored?.noticed,false);
  await page.evaluate(()=>window.draw=.9);
  await page.mouse.move(30,35);
  // La main peut avancer pendant la seconde approche. Relever son centre
  // juste avant la prise, puis vérifier le contact et le délai ensemble.
  const hand=(await state(page)).hands.find(h=>h.body===13);
  await page.mouse.move(hand.x,hand.y);
  await page.mouse.down();
  const pressed=await state(page);
  assert.deepEqual(pressed.approach,ignored);
  connected(pressed,'hand',13);
  assert.equal(pressed.grab,null);
  await page.mouse.move(hand.x+.06*hand.scale,hand.y);
  await page.evaluate(()=>delete window.draw);
  const held=await wait(page,(await state(page)).t+.26);
  assert.equal(held.grab?.body,13);
  assert.equal(held.feedback.pose,'grasp');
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
  connected(further,'hand',13);
  assert(further.walked>walk.walked+2);
  assert(Math.hypot(...further.com.slice(0,2))>1.3);
  assert(Math.hypot(...further.camera.center.slice(0,2))>1);
  assert(Math.abs(further.camera.origin.x-initial.camera.origin.x)>120);
  visible(further,page.viewportSize());
  await shot(page,'marche');
  await page.mouse.up();
  assert.equal((await state(page)).feedback,null);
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
  // Une main proposée a pu bouger pendant l'observation du regard.
  const offered=(await state(page)).hands.find(h=>h.body===16);
  await page.mouse.move(offered.x,offered.y);
  await page.mouse.down();
  await page.mouse.move(offered.x-90,offered.y);
  assert.equal((await state(page)).grab?.body,16);
  await page.waitForFunction(()=>window.__lhPresence.state.force>0);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  released(await state(page));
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
  released(await state(page));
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
    const corners=await page.locator('#atelier,#journal').evaluateAll(nodes=>
      nodes.map(node=>node.getBoundingClientRect().toJSON()));
    for(const button of corners){
      const radius=.145*s.head.scale;
      if(s.head.x+radius<button.left||s.head.x-radius>button.right)continue;
      assert(s.head.y-.218*s.head.scale>button.bottom,'Antenne sous un bouton');
    }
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
  // La zone tactile a une largeur minimale en pixels, même quand la
  // caméra s’éloigne. Viser juste au-delà de la paume et des doigts.
  const beside=h=>({x:Math.max(h.x,h.tip.x)+24,y:h.y});
  const near=beside((await state(page)).hands.find(h=>h.body===16));
  await page.touchscreen.tap(near.x,near.y);
  assert(!await page.locator('#controls').evaluate(c=>c.classList.contains('idle')));
  const look=await focus(page,'notice');
  assert(!look.grab&&look.focus.body===16);
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(({x,y},i)=>({x,y,id:i+1}))
  });
  // Un glissement commencé à côté peut susciter un regard, pas s'accrocher
  // en passant sur les doigts.
  const hand=look.hands.find(h=>h.body===16);
  await touch('touchStart',beside(hand));
  released(await state(page),'Le contact doit commencer en dehors de la main');
  await touch('touchMove',hand);
  await touch('touchMove',{x:hand.x-60,y:hand.y});
  released(await state(page));
  assert.equal((await state(page)).life.moments.length,0);
  await touch('touchEnd');
  async function drag(body){
    // Au lâcher, l'autre bras revient très vite. Attendre la fin du
    // freinage avant de relever les coordonnées du prochain contact.
    if((await state(page)).focus.kind==='recover')await focus(page,'release');
    const h=(await state(page)).hands.find(h=>h.body===body);
    await touch('touchStart',h);
    const still=await state(page);
    assert(!still.grab);
    connected(still,'hand',body);
    assert.equal(still.feedback.force,0);
    await touch('touchMove',{x:h.x+(body===13?1:-1)*.39*h.scale,y:h.y});
    await page.waitForFunction(()=>window.__lhPresence.state.force>0);
    const s=await state(page);
    assert.equal(s.grab?.body,body);
    return s;
  }
  const pull=await drag(16);
  await page.waitForFunction(()=>{
    const {feedback:f,force}=window.__lhPresence.state;
    return f?.force>2&&f.dx<0&&Math.abs(force-f.force)<1e-6;
  });
  const walk=await wait(page,pull.t+4);
  connected(walk,'hand',16);
  assert.equal(walk.phase,'Marche');
  assert(walk.walked>6);
  visible(walk,page.viewportSize());
  await shot(page,'marche-mobile');
  await touch('touchEnd');
  assert.equal((await state(page)).feedback,null);
  const stopped=await focus(page,'release');
  assert.equal((await wait(page,stopped.t+.62)).wrist.body,16);
  await focus(page,'idle');
  await drag(13);
  await touch('touchCancel');
  released(await state(page));
  const both=await drag(16);
  await touch('touchStart',both.hands.find(h=>h.body===16),{x:36,y:80});
  released(await state(page),'Un deuxième doigt annule la prise');
  await touch('touchEnd');
  await drag(16);
  await page.keyboard.press('Escape');
  released(await state(page));
  await touch('touchEnd');
  await drag(13);
  await page.keyboard.press('Space');
  const pause=await state(page);
  assert(pause.paused&&!pause.grab);
  assert.equal(pause.feedback,null);
  await touch('touchEnd');
  await page.waitForTimeout(250);
  assert.deepEqual(await state(page),pause);
  await page.tap('#pause');
  await drag(16);
  await page.keyboard.press('r');
  await touch('touchEnd');
  const reset=await state(page);
  assert(!reset.grab&&reset.focus.kind==='wrist');
  assert.equal(reset.feedback,null);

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
  // Le regard revient avant la fin du mouvement. En paysage court la
  // paume peut encore couvrir la tête avec son rayon tactile de 17 px.
  const idle=await focus(page,'idle');
  await page.waitForFunction(until=>{
    const {head,hands,t,fallen,failed}=window.__lhPresence.state;
    if(failed||fallen||t>until)throw Error('La tête reste sous une paume après la marche');
    return hands.every(h=>Math.hypot(h.x-head.x,h.y-head.y)>20);
  },idle.t+1);
  await shortTap(page);
  await cdp.detach();
  await page.close();
  console.log('Portrait, paysage court, toucher, annulation et interruption des prises · OK');
}

async function handInvitation(){
  const page=await browser.newPage({viewport:{width:1170,height:840},locale:'fr-FR'});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(new URL('./',url).href);
  await page.waitForFunction(()=>window.__lhMujoco?.state?.time>2);
  await page.click('#pause');
  const hand=await page.evaluate(()=>window.__lhMujoco.state.screen.find(point=>point.body===13));
  const canvas=await page.locator('#simulation').boundingBox();
  const x=canvas.x+hand.x,y=canvas.y+hand.y;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y-hand.scale*.18);
  await page.waitForFunction(()=>window.__lhMujoco.state.force>2);
  assert.equal(await page.evaluate(()=>window.__lhMujoco.state.grab.body),13);
  await page.mouse.up();
  await page.locator('#presence-link.inviting').waitFor();
  assert.match(await page.innerText('#presence-link'),/Levez sa main/);
  await shot(page,'invitation-main');
  await page.setViewportSize({width:320,height:740});
  assert.match(await page.innerText('#presence-link'),/Levez sa main/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  await page.close();
  console.log('Atelier · invitation à lever une main après une traction · OK');
}

async function rooms(){
  const page=await browser.newPage({viewport:{width:1280,height:800},locale:'fr-FR'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(error.message));
  const workshop=new URL('./',url).href;
  await page.goto(workshop);
  await page.waitForFunction(()=>window.__lhMujoco?.state?.time>.4);
  await page.locator('#pad').focus();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(()=>Math.hypot(...window.__lhMujoco.state.recovery.force)>34);
  await page.keyboard.up('ArrowRight');
  await page.locator('#presence-link.inviting').waitFor();
  assert.match(await page.textContent('#presence-link small'),/Jouez avec lui/);
  assert(await page.isHidden('#toast'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('laboratoire-humain/presence-v1')),null);
  await shot(page,'invitation-atelier');
  await page.click('#pause');
  await page.selectOption('#view','side');
  const snapshot=()=>page.evaluate(()=>{
    const {paused,time,qpos}=window.__lhMujoco.state;
    return {paused,time,qpos,view:document.querySelector('#view').value};
  });
  const before=await snapshot();
  assert(before.paused&&before.view==='side');
  for(const width of [280,319,320,350,351,375,390,471,481,512,651,768,906,1024,1101,1160,1161,1280]){
    await page.setViewportSize({width,height:800});
    assert(await page.isVisible('#presence-link strong'));
    assert.match(await page.innerText('#presence-link'),/mémoire|apprend vos gestes|Jouer à deux|Jouez avec lui/);
    // Le lien accessible conserve l’explication même quand le bandeau
    // n’affiche plus que « Atelier » ou disparaît sur les petits écrans.
    assert.match(await page.getAttribute('#presence-link','aria-label'),/Les essais de l’atelier ne modifient pas sa mémoire/);
    if(width>=320){
      const label=await page.innerText('.brand small');
      if(width<=350)assert.equal(label,'Atelier');
      else if(width<=1160)assert.match(label,/Essais libres/);
      else assert.match(label,/ne créent pas de souvenirs/);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  }
  await shot(page,'atelier');
  await page.click('#presence-link');
  const room=page.frameLocator('#adjacent-room');
  await room.locator('#pause:enabled').waitFor();
  await page.keyboard.press('c');
  await page.frames()[1].waitForFunction(()=>window.__lhPresence.state.life.moments[0]?.kind==='stroke');
  // Après le fondu, revenir au clavier. Le test du plein écran
  // exerce aussi le retour avec la souris.
  await room.locator('#atelier').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(workshop);
  await page.waitForFunction(()=>document.querySelector('#presence-link strong').textContent==='Le retrouver');
  assert.match(await page.textContent('#presence-link small'),/se souvient de vous/);
  assert.deepEqual(await snapshot(),before);
  await shot(page,'atelier-retour');
  const slept=(await state(page.frames()[1])).t;
  await page.waitForTimeout(300);
  assert.equal((await state(page.frames()[1])).t,slept);
  await page.goForward();
  await room.locator('#atelier').waitFor();
  await wait(page.frames()[1],slept+.35);
  await page.goBack();
  await page.waitForURL(workshop);
  assert.deepEqual(await snapshot(),before);
  await page.setViewportSize({width:568,height:320});
  await page.click('#scenarios');
  await page.locator('#new-run:enabled').waitFor();
  await page.locator('#library').evaluate(d=>Promise.all(d.getAnimations().map(a=>a.finished)));
  assert(await page.locator('#new-run').evaluate(button=>{
    const box=button.getBoundingClientRect();
    return box.top>0&&box.bottom<innerHeight&&box.bottom<document.querySelector('#choices').getBoundingClientRect().top;
  }));
  await shot(page,'choisir-un-essai');
  await page.click('#new-run');
  assert(await page.isEnabled('#decide'));
  await page.keyboard.press('Escape');
  await page.close();
  console.log('Atelier · caméra, pause, historique de navigation et état du corps conservés · OK');
}

async function landscapeLoad(){
  const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,isMobile:true,locale:'fr-FR'});
  page.setDefaultTimeout(75000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(new URL('./',url).href);
  await page.locator('#walk:enabled').waitFor();
  await page.evaluate(()=>{
    // Mesurer le texte effectivement peint et la projection du visage
    // dans le même repère, sans lire les pixels ni modifier la scène.
    const canvas=document.querySelector('#overlay'),ctx=canvas.getContext('2d');
    const paint=ctx.fillText;
    window.badges=[];
    ctx.fillText=function(text,x,y,...args){
      if(text==='35 N'){
        const head=window.__lhMujoco.state.screen.find(point=>point.body===2);
        const dx=Math.abs(x-head.x)-this.measureText(text).width/2-9,dy=Math.abs(y-head.y)-12;
        window.badges.push({margin:Math.max(dx,dy)-head.scale*.15,x,y});
      }
      return paint.call(this,text,x,y,...args);
    };
  });
  await page.tap('#walk');
  await page.tap('#walk-start');
  await page.waitForFunction(()=>window.__lhMujoco.state.time>=4);
  await shot(page,'marche-paysage-court');
  const badges=await page.evaluate(()=>window.badges);
  assert(badges.length>=3&&badges.every(b=>b.margin>0&&b.x>24&&b.x<544&&b.y>12));
  const scrub=page.locator('#scrub'),direct=await scrub.boundingBox();
  await scrub.press('Home');
  await page.waitForSelector('body.replay');
  assert.deepEqual(await scrub.boundingBox(),direct,'La piste ne doit pas sauter au passage en relecture');
  assert.equal((await page.evaluate(()=>window.__lhMujoco.state)).feedback,null);
  await page.close();
  console.log('Atelier en paysage court · la valeur de 35 N reste visible à côté du visage · OK');
}

// Le fondu se déclenche sur l'horloge murale. Rejoindre la commande
// puis cliquer à cet endroit sans attendre deux images stables de plus.
async function clickAfterFade(page,frame,selector){
  const {x,y,width,height}=await frame.locator(selector).boundingBox();
  await page.mouse.move(x+width/2,y+height/2);
  await page.mouse.click(x+width/2,y+height/2);
}
async function fullscreenRooms(){
  const page=await browser.newPage({viewport:{width:1280,height:777},locale:'fr-FR'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(error.message));
  const studio=new URL('./',url).href;
  await page.goto(studio);
  await page.waitForFunction(()=>window.__lhMujoco?.state?.time>.4);
  await page.click('#presence-link');
  const f=page.frames()[1];
  await wait(f,.5);
  for(const back of [false,true]){
    await clickAfterFade(page,f,'#fullscreen');
    await page.waitForFunction(()=>document.fullscreenElement?.id==='adjacent-room');
    if(back)await page.goBack();
    else await clickAfterFade(page,f,'#atelier');
    await page.waitForURL(studio);
    await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#visit').open);
    assert(await page.isVisible('#simulation'));
    if(back)await page.click('#presence-link');
    else await page.goForward();
    await page.waitForURL(url);
    await page.waitForFunction(()=>document.elementFromPoint(innerWidth/2,innerHeight/2)?.id==='adjacent-room');
    await clickAfterFade(page,f,'#journal');
    await f.click('#close');
    await page.keyboard.press('Space');
    assert((await state(f)).paused&&await f.isHidden('#notebook'));
    await page.keyboard.press('Space');
    await clickAfterFade(page,f,'#reset');
    await wait(f,.45);
    await page.keyboard.press('Space');
    const paused=await state(f);
    assert(paused.paused&&paused.t>=.45);
    await page.keyboard.press('Space');
    assert.equal(await f.getAttribute('#fullscreen','aria-label'),'Plein écran');
  }
  await page.keyboard.press('Tab');
  assert(await f.evaluate(()=>document.activeElement?.id==='fullscreen'));
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.fullscreenElement?.id==='adjacent-room');
  assert(!(await state(f)).paused);
  await page.keyboard.press('f');
  await page.waitForFunction(()=>!document.fullscreenElement);
  await shot(page,'retour-plein-ecran');
  await page.close();
  console.log('Plein écran dans la pièce voisine · retour avec le lien et le navigateur, réouverture et pause au clavier · OK');
}

async function reloadRooms(){
  const page=await browser.newPage({viewport:{width:1080,height:728},locale:'fr-FR'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(error.message));
  const studio=new URL('./',url).href;
  for(const [entry,link,view,other,title] of [
    [studio,'#presence-link','#simulation','#presence',/Simulation/],
    [url,'#atelier','#presence','#simulation',/Présence/]
  ]){
    await page.goto(entry);
    await page.waitForSelector('#pause:enabled');
    await clickAfterFade(page,page,link);
    await page.frameLocator('#adjacent-room').locator('#pause:enabled').waitFor();
    const neighbor=page.url();
    await page.reload();
    await page.waitForSelector('#pause:enabled');
    assert(await page.isVisible(other));
    await page.goBack();
    await page.waitForURL(entry);
    await page.waitForSelector(view);
    await page.waitForSelector('#pause:enabled');
    assert.match(await page.title(),title);
    await page.goForward();
    await page.waitForURL(neighbor);
    await page.waitForFunction(id=>{
      const current=document.querySelector('#visit[open] iframe')?.contentDocument??document;
      return current.querySelector(id)&&current.querySelector('#pause:enabled');
    },other);
    await page.goBack();
    await page.waitForURL(entry);
    await page.waitForSelector(view);
    await page.waitForSelector('#visit[open]',{state:'hidden'});
    await clickAfterFade(page,page,'#pause');
  }
  await page.close();
  console.log('Rechargement depuis les deux pièces · Précédent et Suivant retrouvent le bon écran sous un préfixe · OK');
}

async function memories(){
  const page=await start(390,844,true);
  await page.evaluate(installContactReader);
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]
  });
  async function guide(point,dx,dz,time){
    await touch('touchStart',point);
    await touch('touchMove',{x:point.x+dx*point.scale,y:point.y-dz*point.scale});
    const held=await wait(page,(await state(page)).t+time);
    if(point.body)connected(held,'hand',point.body);
    else{
      assert(held.ball.target);
      connected(held,'ball',0);
    }
    await touch('touchEnd');
    assert.equal((await state(page)).feedback,null);
  }
  const memory=kind=>page.waitForFunction(kind=>window.__lhPresence.state.life.moments[0]?.kind===kind,kind);
  await wait(page,2.1);
  const ball=(await state(page)).ball.screen;
  await touch('touchStart',ball);
  const stationary=await wait(page,(await state(page)).t+.6);
  connected(stationary,'ball',0);
  const pixels=await page.locator('#contact-layer').evaluate(layer=>
    window.contactPixels(layer,window.__lhPresence.state.feedback));
  checkContactPixels(pixels,'ring');
  assert(Math.hypot(stationary.feedback.x-ball.x,stationary.feedback.y-ball.y)<5,
    'La caméra écarte la balle du doigt immobile');
  await touch('touchEnd');
  released(await state(page));
  await guide((await state(page)).ball.screen,.31,.06,.36);
  await memory('return');
  assert((await state(page)).ball.hits>0);
  assert.equal((await state(page)).feedback,null);
  await shot(page,'jeu');
  await wait(page,(await state(page)).t+1.6);
  const hand=async()=> (await state(page)).hands.find(h=>h.body===16);
  await guide(await hand(),0,.33,1.1);
  await memory('lift');
  const lesson=(await state(page)).life.lesson;
  assert.equal(lesson.body,16);
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='echo');
  const echo=await wait(page,(await state(page)).t+1.4);
  assert.equal(echo.feedback,null);
  await shot(page,'apprentissage');
  await wait(page,(await state(page)).t+2.25);
  await guide(await hand(),-.33,0,2.25);
  await memory('walk');
  await page.waitForSelector('#recall:visible');
  await page.waitForTimeout(5650);
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='ask');
  assert.match(await page.textContent('#hint'),/voudrait rejouer/);
  assert(await page.isVisible('#recall'));
  assert(await page.locator('#controls').evaluate(c=>Number(getComputedStyle(c).opacity)>.6));
  const afterWalk=await state(page);
  assert.equal(afterWalk.life.moments[0].steps,afterWalk.walked);
  await shot(page,'rappel');
  await page.tap('#recall');
  await page.waitForFunction(()=>window.__lhPresence.state.ball.reeling);
  assert.equal((await state(page)).reaction.kind,'accepted');
  await page.waitForFunction(()=>!window.__lhPresence.state.ball.reeling);
  const again=await state(page);
  assert(again.ball.screen&&again.t>afterWalk.t&&again.walked===afterWalk.walked);
  const {x,radius}=again.ball.screen;
  assert(x>radius+4&&x+radius+4<page.viewportSize().width,'Balle entièrement dans le cadre');
  await shot(page,'balle-revenue');
  await page.tap('#reset');
  assert.deepEqual((await state(page)).life.lesson,lesson);
  await cdp.detach();

  // Seule l'horloge civile avance à la prochaine ouverture. L'horloge
  // MuJoCo, les entrées et les réactions du corps restent réelles.
  await page.addInitScript(()=>{
    const now=Date.now;
    Date.now=()=>now()+8*3600*1000;
  });
  await page.reload();
  await wait(page,.5);
  const waking=await state(page);
  assert(waking.life.arrival.slept&&waking.life.arrival.seconds>=28800);
  assert(waking.expression.tired>.8&&waking.gesture.kind==='wake');
  assert.equal(waking.life.thought.kind,'walk');
  assert.deepEqual(waking.life.moments,afterWalk.life.moments);
  await shot(page,'reveil');
  // La main est proposée au réveil, après le fondu des commandes.
  await wait(page,6.6);
  assert.equal((await state(page)).gesture?.kind,'offer');
  assert(await page.locator('main').evaluate(el=>el.classList.contains('quiet')));
  assert.match(await page.textContent('#hint'),/vous tend la main gauche/);
  assert(await page.locator('#hint').evaluate(el=>Number(getComputedStyle(el).opacity)>.95));
  await shot(page,'invitation');
  await page.tap('#journal');
  assert.match(await page.textContent('.thought'),/8 h/);
  await shot(page,'souvenirs');
  await page.tap('#forget');
  await page.tap('#cancel');
  assert((await state(page)).life.lesson);
  await page.tap('#forget');
  await page.tap('#erase');
  const erased=(await state(page)).life;
  assert(!erased.lesson&&!erased.repertoire.length&&!erased.moments.length&&!erased.thought);
  assert.equal(await page.evaluate(()=>localStorage.getItem('laboratoire-humain/presence-v1')),null);
  await page.reload();
  await wait(page,.3);
  assert(!(await state(page)).life.moments.length);
  await page.close();
  console.log('Toucher · retour de balle, geste appris, marche, treuil, nuit et effacement · OK');
}

async function handKeys(){
  const page=await start(1080,760);
  await wait(page,1.3);
  await page.keyboard.press('g');
  assert.match(await page.innerText('#hands-help'),/droite.*Maj.*gauche/);
  await shot(page,'guide-clavier');
  await page.keyboard.press('Escape');
  for(const [id,pattern] of [[13,/gauche.*Maj \+ ↑/],[16,/paume droite.*M/]]){
    if(id===16)await page.keyboard.down('Shift');
    await page.keyboard.down('ArrowUp');
    const lifted=await wait(page,(await state(page)).t+1.4);
    connected(lifted,'hand',id);
    assert.equal(lifted.feedback.pose,'lift');
    await page.keyboard.up('ArrowUp');
    assert.equal((await state(page)).feedback,null);
    if(id===16)await page.keyboard.up('Shift');
    // Un geste spontané peut remplacer le conseil dès 7,30 s. Choisir
    // un délai médian au début du rappel pour pouvoir le lire à 7,36 s.
    await page.evaluate(()=>window.draw=.5);
    await page.waitForFunction(id=>window.__lhPresence.state.gesture?.kind==='echo'&&
      window.__lhPresence.state.life.lesson?.body===id,id);
    const start=await page.evaluate(()=>{
      delete window.draw;
      return window.__lhPresence.state.gesture.since;
    });
    for(const delta of [3.65,7.36]){
      await wait(page,start+delta);
      assert.match(await page.innerText('#hint'),pattern);
      assert(await page.locator('#controls').evaluate(c=>c.classList.contains('idle')));
      assert(await page.locator('#hint').evaluate(h=>Number(getComputedStyle(h).opacity)>.95));
    }
    await shot(page,'suite-main-'+id);
  }
  assert.deepEqual((await state(page)).life.repertoire.map(l=>l.body),[16,13]);
  for(const [key,body] of [['m',13],['Shift+m',16]]){
    await page.keyboard.press(key);
    await page.waitForFunction(id=>window.__lhPresence.state.grab?.body===id,body);
    await page.waitForFunction(id=>window.__lhPresence.state.life.moments[0].body===id&&
      ['palm','handshake'].includes(window.__lhPresence.state.life.moments[0].kind),body);
  }
  await page.close();
  console.log('Clavier · deux gestes enseignés, deux paumes et conseils lisibles après le fondu · OK');
}

async function responses(){
  const page=await start(375,740,true);
  await wait(page,1.3);
  await page.keyboard.press('m');
  await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('serre la main'));
  assert.equal((await state(page)).feedback,null,'Après le relâchement de M, il salue seul');
  await shot(page,'salut');
  await page.waitForFunction(()=>window.__lhPresence.state.life.moments[0]?.kind==='handshake');
  await wait(page,(await state(page)).t+2.9);
  await page.keyboard.press('p');
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='guard');
  assert.match(await page.textContent('#hint'),/doucement/);
  await shot(page,'surpris');
  await page.keyboard.down('c');
  assert.equal((await state(page)).feedback?.pose,'caress');
  await page.keyboard.up('c');
  await page.waitForFunction(()=>window.__lhPresence.state.life.moments[0]?.kind==='stroke');
  await wait(page,(await state(page)).t+.55);
  assert.match(await page.textContent('#hint'),/rassuré/);
  if(!await page.isVisible('#recall')){
    await page.keyboard.down('ArrowLeft');
    await wait(page,(await state(page)).t+1.6);
    await page.keyboard.up('ArrowLeft');
    await page.waitForSelector('#recall:visible');
  }
  for(const [w,h] of [[375,740],[320,590],[640,280],[1280,800]]){
    await page.setViewportSize({width:w,height:h});
    // Un geste par format pour observer la réaction pendant sa durée
    // réelle, même si les captures prennent plusieurs secondes.
    await page.waitForFunction(()=>!window.__lhPresence.state.gesture);
    await wait(page,(await state(page)).t+.45);
    await page.keyboard.down('ArrowUp');
    await wait(page,(await state(page)).t+1.25);
    await page.keyboard.up('ArrowUp');
    await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='echo');
    await wait(page,(await state(page)).t+1.15);
    assert.match(await page.textContent('#hint'),/refait le geste/);
    const box=async id=>page.locator('#'+id).boundingBox();
    const line=await box('hint'),button=await box('recall');
    assert(line&&button&&line.y+line.height<=button.y);
    assert(await page.locator('#hint').evaluate(e=>getComputedStyle(e).opacity!=='0'&&getComputedStyle(e).clipPath==='none'));
    await shot(page,'geste-et-rappel-'+w);
  }
  await page.close();
  console.log('Salut, surprise, réconfort et geste visible pendant le rappel · OK');
}

async function unfinished(){
  const page=await start(414,858,true);
  const key='laboratoire-humain/presence-v1';
  const snapshot=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  await wait(page,1.9);
  await page.keyboard.down('ArrowLeft');
  await wait(page,(await state(page)).t+2.4);
  await page.keyboard.up('ArrowLeft');
  const ask=()=>page.waitForFunction(()=>window.__lhPresence?.state?.gesture?.kind==='ask');
  await ask();
  const pending=await snapshot();
  assert.equal(pending.goal.kind,'ball');
  assert(Math.hypot(...pending.place.feet)>.3);
  await shot(page,'aide');
  await page.addInitScript(()=>{
    const now=Date.now;
    Date.now=()=>now()+120000;
  });
  await page.reload();
  await ask();
  const saved=await snapshot(),again=await state(page);
  assert.equal(again.life.goal.since,pending.goal.since);
  assert(Math.hypot(...pending.place.feet.map((x,j)=>x-saved.place.feet[j]))<.01);
  assert.deepEqual(again.ball.anchor.slice(0,2),pending.place.hook);
  assert(!again.ball.hits&&!again.life.discovery);
  visible(again,page.viewportSize());
  await page.tap('#recall');
  await wait(page,again.t+1.6);
  assert((await state(page)).ball.reeling);
  await shot(page,'treuil');
  await page.reload();
  const mid=await wait(page,.14);
  assert(mid.ball.reeling&&!mid.life.discovery);
  await page.waitForFunction(()=>window.__lhPresence.state.life.discovery?.kind==='play');
  const served=await state(page);
  assert(!!served.ball.screen&&served.ball.hits>0&&served.life.rally===0);
  assert.match(await page.textContent('#hint'),/invite à jouer/);
  await page.waitForFunction(t=>{
    const {ball,t:now}=window.__lhPresence.state;
    const s=ball.screen;
    if(!s||s.x<s.radius||s.x+s.radius>innerWidth)throw Error('Balle renvoyée hors champ');
    return now>t+.65;
  },served.t);
  await shot(page,'service');
  for(const passes of [1,2,3]){
    await wait(page,(await state(page)).t+3.1);
    await page.keyboard.press('b');
    await page.waitForFunction(n=>window.__lhPresence.state.life.rally===n,passes);
    if(passes===2){
      await page.reload();
      const last=await wait(page,.42);
      assert.equal(last.life.rally,2);
      assert.match(await page.textContent('#hint'),/2 renvois/);
      await shot(page,'deux-renvois');
    }
  }
  await page.tap('#journal');
  assert.match(await page.textContent('#moments'),/3 renvois de suite/);
  assert.deepEqual((await state(page)).life.moments.map(m=>m.kind),['return','walk']);
  assert.equal(await page.locator('#moments li:not(.thought,.discovery)').count(),2);
  await shot(page,'partie');
  await page.close();
  console.log('Retour au même endroit, aide demandée, treuil en route et troisième échange après trois rechargements · OK');
}

async function autonomy(){
  const page=await start(360,740,true);
  await wait(page,1.9);
  await page.keyboard.down('ArrowRight');
  await wait(page,(await state(page)).t+2.4);
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='ask');
  const led=await state(page);
  assert(led.life.moments[0].kind==='walk'&&led.walked>0);
  await page.waitForFunction(()=>window.__lhPresence.state.route);
  const moving=await wait(page,(await state(page)).t+.85);
  assert(moving.route&&!moving.grab&&!moving.ball.reeling&&!moving.life.discovery);
  assert.equal(moving.feedback,null);
  visible(moving,page.viewportSize());
  assert(await page.isHidden('#recall'));
  assert.match(await page.textContent('#hint'),/balle/);
  await shot(page,'marche-autonome');
  await page.waitForFunction(()=>window.__lhPresence.state.life.discovery?.steps>0);
  const back=await state(page);
  assert(back.ball.hits>led.ball.hits&&back.ball.screen&&!back.route);
  assert.equal(back.life.discovery.steps,back.walked-led.walked);
  assert.deepEqual(back.life.moments,led.life.moments);
  assert.equal(back.life.rally,0);
  visible(back,page.viewportSize());
  await shot(page,'retrouver-la-balle');
  await page.tap('#journal');
  assert.match(await page.textContent('#moments'),/pas tout seul/);
  await shot(page,'souvenir-autonome');
  await page.close();
  console.log('Marche autonome · il revient de lui-même et touche la balle, sans s’attribuer un renvoi · OK');
}

async function backstage(){
  const page=await start(1080,750);
  await page.addInitScript(()=>{
    const now=Date.now;
    window.awayMS=0;
    Date.now=()=>now()+window.awayMS;
  });
  await page.reload();
  await wait(page,1.9);
  await page.keyboard.down('ArrowLeft');
  await wait(page,(await state(page)).t+2.4);
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='ask');
  const first=await state(page);
  const around=async()=>{
    await clickAfterFade(page,page,'#atelier');
    const studio=page.frameLocator('#adjacent-room');
    await studio.locator('#pause:enabled').waitFor();
    const time=(await state(page)).t;
    await page.evaluate(()=>window.awayMS+=120000);
    await studio.locator('#presence-link').click();
    await page.waitForURL(url);
    return wait(page,time+.8);
  };
  const again=await around();
  assert.equal(again.gesture?.kind,'ask');
  assert.equal(again.life.goal.since,first.life.goal.since);
  assert.equal(again.walked,first.walked);
  assert(again.life.arrival.seconds>=120);
  await page.click('#recall');
  assert((await state(page)).ball.reeling);
  const later=await around();
  assert(!later.ball.reeling&&later.ball.screen);
  await page.waitForFunction(()=>window.__lhPresence.state.life.discovery?.kind==='play');
  assert.equal((await state(page)).life.rally,0);
  await shot(page,'partie-atelier');
  await page.close();
  console.log('Deux allers-retours après une marche · demande reprise et treuil amorti pendant la visite à l’atelier · OK');
}

async function repertoire(){
  const page=await start(860,740);
  const hintVisible=()=>page.locator('#hint').evaluate(el=>Number(getComputedStyle(el).opacity)>.95);
  await page.waitForFunction(()=>window.__lhPresence.state.gesture?.kind==='play');
  await wait(page,(await state(page)).gesture.since+.85);
  assert.match(await page.textContent('#hint'),/balle/);
  assert(await hintVisible());
  await wait(page,10.3);
  assert.match(await page.textContent('#hint'),/Levez sa main/);
  assert(await hintVisible());
  const angles=[];
  for(const body of [13,16]){
    const hand=(await state(page)).hands.find(h=>h.body===body);
    await page.mouse.move(hand.x,hand.y);
    await page.mouse.down();
    await page.mouse.move(hand.x,hand.y-(body===13?.32:.21)*hand.scale);
    await wait(page,(await state(page)).t+1.25);
    await page.mouse.up();
    await page.waitForFunction(id=>window.__lhPresence.state.life.lesson?.body===id,body);
    angles.push((await state(page)).life.lesson.arm);
    await wait(page,(await state(page)).t+1.4);
  }
  await page.keyboard.press('j');
  assert.match(await page.textContent('#familiar'),/deux gestes/);
  await shot(page,'repertoire');
  await page.click('#close');
  await page.addInitScript(()=>{
    const now=Date.now;
    Date.now=()=>now()+8*3600*1000;
  });
  await page.reload();
  await wait(page,.5);
  const moves=(await state(page)).life.repertoire;
  assert.deepEqual(moves.map(g=>g.arm),angles.reverse());
  for(const item of moves){
    await page.waitForFunction(id=>{
      const {gesture:g}=window.__lhPresence.state;
      return g?.kind==='echo'&&g.body===id;
    },item.body);
    const r=await wait(page,(await state(page)).t+1.28);
    assert.deepEqual(r.gesture.lesson.arm,item.arm);
    assert(await hintVisible());
    if(item.body===13){
      assert.match(await page.textContent('#hint'),/autre geste de la main droite/);
      await shot(page,'autre-geste');
    }
  }
  await page.waitForFunction(()=>window.__lhPresence.state.life.discovery?.kind==='pair');
  await page.keyboard.press('c');
  await page.waitForFunction(()=>window.__lhPresence.state.contact==='head');
  await wait(page,(await state(page)).t+.08);
  assert.equal((await state(page)).gesture,null);
  await page.close();
  console.log('Jeu et apprentissage visibles après le fondu, deux gestes dans le bon ordre et interruption · OK');
}

async function tabs(){
  const context=await browser.newContext({viewport:{width:1060,height:760},locale:'fr-FR'});
  context.setDefaultTimeout(180000); // même marge pour le rendu logiciel que dans start()
  const a=await context.newPage();
  a.on('pageerror',error=>errors.push(error.message));
  await a.goto(url);
  await wait(a,1);
  await a.keyboard.press('c');
  await a.waitForFunction(()=>window.__lhPresence.state.life.moments.length===1);
  await a.keyboard.press('j');
  await a.click('#close');
  const b=await context.newPage();
  b.on('pageerror',error=>errors.push(error.message));
  await b.goto(url);
  await b.waitForFunction(()=>window.__lhPresence?.state?.t>1.3);
  assert.equal(await a.locator('#journal.new').count(),0,'Une relecture ne crée pas de nouveau souvenir');
  await b.keyboard.press('p');
  await b.waitForFunction(()=>window.__lhPresence.state.life.mood==='Surpris');
  await a.waitForSelector('#journal.new',{state:'attached'});
  await b.keyboard.press('j');
  assert.equal(await b.textContent('#mood'),'Surpris');
  await b.waitForFunction(()=>document.querySelector('#mood').textContent==='Méfiant');
  assert.equal((await state(b)).life.mood,'Méfiant');
  await shot(b,'humeur');
  await a.bringToFront();
  await clickAfterFade(a,a,'#pause');
  const read=()=>b.evaluate(()=>JSON.parse(localStorage.getItem('laboratoire-humain/presence-v1')));
  assert.deepEqual((await read()).moments.map(m=>m.kind),['startle','stroke']);
  await b.bringToFront();
  await b.click('#forget');
  await b.click('#erase');
  await a.waitForFunction(()=>!window.__lhPresence.state.life.moments.length);
  await a.close();
  assert.equal(await read(),null);
  await context.close();
  console.log('Deux onglets · humeur actualisée, contacts et effacement partagés · OK');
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
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]
  });
  // La poussée s'interrompt physiquement avant la levée du doigt.
  const {torso}=await wait(page,1.3);
  // Mesurer au début du contact, comme pour le tap court. Un aller-retour
  // entre l'appui et le glissé peut ajouter 200 ms de pression normale
  // avant la poussée latérale en rendu logiciel, jusqu'à le faire tomber.
  await page.evaluate(()=>document.addEventListener('pointerdown',()=>{
    window.torsoDown=window.__lhPresence.state;
  },{once:true}));
  await Promise.all([touch('touchStart',torso),touch('touchMove',{x:torso.x+.32*torso.scale,y:torso.y})]);
  connected(await page.evaluate(()=>window.torsoDown),'torso',1);
  const stopped=await wait(page,(await state(page)).t+.45);
  assert(!stopped.contact&&!stopped.feedback);
  assert.equal(stopped.life.moments[0].kind,'startle');
  await touch('touchEnd');
  // Méfiant, il ne répond pas. La paume reste pourtant en contact.
  await touch('touchStart',stopped.hands.find(h=>h.body===16));
  const held=await wait(page,(await state(page)).t+1.65);
  assert.equal(held.grab?.body,16);
  connected(held,'hand',16);
  assert.equal(held.feedback.force,0,'La réponse du bras ne vient pas du visiteur');
  await touch('touchEnd');
  const declined=await state(page);
  assert.equal(declined.life.moments[0].kind,'palm');
  assert.equal(declined.feedback,null);
  await shortTap(page);
  await cdp.detach();
  await page.close();
  console.log('Sans WebGL · poussée interrompue, poignée de main refusée et tap · OK');
}

const server=await startPreview({mount: '/LaboratoireHumain/'});
let browser,url;
try{
  url=server.url+'presence.html';
  // Un parcours peut être repris seul, notamment sur WebGL logiciel.
  const tests=[desktop,mobile,responses,handKeys,handInvitation,rooms,landscapeLoad,
    fullscreenRooms,reloadRooms,memories,unfinished,autonomy,backstage,repertoire,tabs];
  const selection=process.argv.slice(2).filter(name=>!name.startsWith('--'));
  for(const name of selection)assert([...tests,fallback,observe].some(run=>run.name===name),'Parcours inconnu · '+name);
  const selected=run=>!selection.length||selection.includes(run.name);
  const list=(process.argv.includes('--journey')?tests.slice(2):tests).filter(selected);
  if(process.argv.includes('--observe')||selection.includes('observe'))list.push(observe);
  if(list.length){
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
      args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
    for(const run of list)await run();
    await browser.close();
  }
  if(selected(fallback)){
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
      args:['--disable-webgl','--disable-dev-shm-usage']});
    await fallback();
  }
  assert.deepEqual(errors,[]);
  console.log('Présence · captures dans '+out);
}finally{
  await browser?.close();
  server.close();
}
