// Exercer le sélecteur au doigt et à la souris. Comparer deux rendus de
// la même pause dans le même navigateur, sans imposer de pixels à un GPU.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

const errors=[];
const state=room=>room.evaluate(()=>(window.__lhPresence??window.__lhMujoco).state);
const painted=room=>room.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));

// Le décor et l'ombre sont sur le canevas 2D, le personnage sur un
// calque WebGL. Pendant une perte du contexte le pelage doit passer
// sur le décor, même sans reprendre la simulation ni tourner le téléphone.
async function interruptGraphics(room,before){
  const control=await room.locator('#presence + canvas').evaluateHandle(
    c=>c.getContext('webgl2').getExtension('WEBGL_lose_context'));
  const blue=()=>room.locator('#presence').evaluate(c=>{
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let count=0;
    for(let i=0;i<data.length;i+=4)if(data[i+2]>data[i]+55)count++;
    return count/(c.width*c.height);
  });
  assert(await blue()<.01);
  await control.evaluate(extension=>extension.loseContext());
  await room.waitForFunction(()=>window.__lhPresence.state.renderer==='Canvas 2D');
  await painted(room);
  assert(await blue()>.05,'Pelage absent du fond après perte du contexte');
  await control.evaluate(extension=>extension.restoreContext());
  await room.waitForFunction(()=>window.__lhPresence.state.renderer==='WebGL2');
  await control.dispose();
  await painted(room);
  assert(await blue()<.01,'Ancien pelage Canvas encore présent sous le calque WebGL');
  const after=await state(room);
  assert(after.paused&&after.fineFur);
  assert.equal(after.steps,before.steps);
  assert.deepEqual(after.expression,before.expression);
  assert.deepEqual(after.hands,before.hands);
}

async function check(browser,url,mobile,renderer){
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800};
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'fr-FR'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // One of the four journeys simulates a private window. The choice
  // must still reach the neighbouring document without localStorage.
  const blocked=mobile&&renderer==='Canvas 2D';
  if(blocked)await page.addInitScript(()=>{
    for(const name of ['getItem','setItem']){
      const saved=Storage.prototype[name];
      Storage.prototype[name]=function(key,...args){
        if(key==='laboratoire-humain/pelage')throw new DOMException('Refus','SecurityError');
        return saved.call(this,key,...args);
      };
    }
  });
  const press=locator=>mobile?locator.tap():locator.click();
  const pixelRatio=element=>element.evaluate(c=>c.width/c.getBoundingClientRect().width);
  const workshop=page.mainFrame();
  const layers=page.locator((mobile?'#mobile-nav':'#tools')+' [data-open=layers]');
  async function change(room,value,clearCovered=false){
    const studio=room===workshop;
    await press(studio?layers:room.locator('#guide'));
    const control=room.getByRole('combobox',{name:'Pelage'});
    await control.waitFor();
    const box=await control.boundingBox();
    assert(box.height>=43&&box.x>=0&&box.x+box.width<=viewport.width);
    await control.selectOption(value);
    if(clearCovered){
      // WebKit peut écarter un calque redimensionné pendant que la
      // fenêtre Gestes le recouvre, sans perte de contexte WebGL.
      await room.locator('#presence + canvas').evaluate(c=>{
        const gl=c.getContext('webgl2');
        gl.clear(gl.COLOR_BUFFER_BIT);
      });
    }
    if(studio)await page.keyboard.press('Escape');
    else await press(room.locator('#close'));
    await control.waitFor({state:'hidden'});
    await painted(room);
    const s=await state(room);
    assert(!s.failed&&s.paused);
    assert.equal(s.renderer,renderer);
    assert.equal(s.fineFur,value==='fine'||value==='auto'&&!mobile);
    return s;
  }
  try{
    await page.goto(url+'#pause=1');
    await page.waitForFunction(()=>window.__lhMujoco?.state?.paused);
    await page.evaluate(()=>document.fonts.ready);
    if(mobile&&renderer==='WebGL2'){
      // Les outils de côté masquaient le bout de la patte sur les
      // écrans courts. Vérifier la marge réelle autour des deux paumes.
      for(const size of [{width:320,height:568},{width:390,height:664},viewport]){
        await page.setViewportSize(size);
        await painted(workshop);
        const box=await page.locator('#simulation').boundingBox();
        const tools=await page.locator('#tools,#zoom,#push-pad').evaluateAll(nodes=>
          nodes.map(n=>n.getBoundingClientRect().toJSON()));
        for(const id of [13,16]){
          const paw=(await state(workshop)).screen.find(p=>p.body===id);
          const x=box.x+paw.x,y=box.y+paw.y;
          for(const b of tools){
            const dx=Math.max(0,b.left-x,x-b.right),dy=Math.max(0,b.top-y,y-b.bottom);
            assert(Math.hypot(dx,dy)>.11*paw.scale,'Patte '+id+' sous les commandes à '+size.width+' px');
          }
        }
      }
    }
    const first=await state(workshop);
    assert.equal(first.body,'compact');
    assert.equal(first.fineFur,!mobile);
    assert.equal(await page.locator('#fur').inputValue(),'auto');
    const studioImage=()=>page.locator('#simulation').evaluate(c=>c.toDataURL());
    await change(workshop,'light');
    const light=await studioImage();
    const fine=await change(workshop,'fine');
    assert(light!==await studioImage(),'Le pelage doit changer à la pause');
    if(!blocked)assert.equal(await page.evaluate(()=>localStorage.getItem('laboratoire-humain/pelage')),'fine');
    if(mobile)assert(await pixelRatio(page.locator('#simulation'))>1.95);
    assert.deepEqual(fine.qpos,first.qpos);
    assert.deepEqual(fine.geometries,first.geometries);

    await press(page.locator('#presence-link'));
    const element=await page.waitForSelector('#adjacent-room');
    const room=await element.contentFrame();
    await room.waitForFunction(()=>window.__lhPresence?.state?.t>.25);
    // Espace fonctionne aussi quand les commandes se sont estompées
    // pendant le chargement du deuxième contexte WebGL.
    if(mobile)await room.locator('#pause').tap();
    else await room.locator('#presence').press('Space');
    const arrival=await state(room);
    assert.equal(arrival.dt,1/800);
    assert(arrival.paused&&arrival.fineFur);
    assert.equal(await room.locator('#fur').inputValue(),'fine');
    if(mobile&&renderer==='WebGL2'){
      // Agrandir uniquement le tampon du personnage en pause, même
      // après le passage au budget économique pendant le mouvement.
      assert(await pixelRatio(room.locator('#presence + canvas'))>1.95);
      await interruptGraphics(room,arrival);
    }
    // La peau WebGL de Présence est superposée au décor en Canvas.
    const {width:w,height:h}=viewport;
    async function face(){
      const png=await page.screenshot({clip:{x:w/2-92,y:h/2-116,width:184,height:168},scale:'css'});
      // Vérifier l'image composée à l'écran. L'état du moteur peut
      // rester correct alors que le décor et les ombres sont seuls.
      const coverage=await room.evaluate(async src=>{
        const image=new Image();
        image.src=src;
        await image.decode();
        const c=document.createElement('canvas'),ctx=c.getContext('2d');
        c.width=image.width;
        c.height=image.height;
        ctx.drawImage(image,0,0);
        const {data}=ctx.getImageData(0,0,c.width,c.height);
        let blue=0;
        for(let i=0;i<data.length;i+=4)if(data[i+2]>data[i]+55)blue++;
        return blue/(c.width*c.height);
      },'data:image/png;base64,'+png.toString('base64'));
      assert(coverage>.05,'Compagnon absent après fermeture de Gestes');
      return png;
    }
    const auto=await change(room,'auto');
    assert.equal(auto.fineFur,!mobile);
    await change(room,'light');
    const simple=await face();
    await change(room,'fine');
    assert(!simple.equals(await face()),'Deux niveaux visibles dans Présence');
    const again=await change(room,'light',renderer==='WebGL2');
    assert.equal(again.t,arrival.t);
    assert.equal(again.steps,arrival.steps);
    assert.deepEqual(again.expression,arrival.expression);
    assert(simple.equals(await face()),'Le même pelage après un aller-retour');
    await press(room.locator('#atelier'));
    await page.locator('#visit').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!window.__lhMujoco.state.fineFur);
    assert.equal(await page.locator('#fur').inputValue(),'light');
    assert(light===await studioImage(),'Même pose, même pelage au retour dans l’atelier');
    await change(workshop,'auto');

    // Relire un véritable enregistrement de l'accueil. Chercher une autre
    // image, changer de niveau et repasser par la première pose enregistrée.
    await press(page.locator('#pause'));
    await page.waitForFunction(()=>window.__lhMujoco.state.time>.7);
    await press(page.locator('#pause'));
    const end=await state(workshop);
    async function seek(t){
      await page.locator('#scrub').evaluate((slider,t)=>{
        slider.valueAsNumber=t;
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      },t);
      await painted(workshop);
      const replay=await state(workshop);
      assert(replay.replay&&replay.paused&&!replay.failed);
      assert.equal(replay.steps,end.steps);
      assert.deepEqual(replay.qpos,end.qpos);
      return replay;
    }
    const a=await seek(.45),recorded=await studioImage();
    assert(a.shownTime>0&&a.shownTime<end.time);
    await seek(0);
    assert(recorded!==await studioImage());
    await change(workshop,mobile?'fine':'light');
    const b=await seek(.45);
    assert.equal(b.shownTime,a.shownTime);
    assert.deepEqual(b.screen,a.screen);
    await change(workshop,'auto');
    assert(recorded===await studioImage(),'Pose et pelage fidèles après recherche dans le film');
    console.log((mobile?'Tactile':'Bureau')+' · '+renderer+' · pelage, aller-retour, pause et relecture OK');
  }finally{await page.close()}
}

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
  {stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Serveur arrêté')})]);
  const url=line.toString().trim().split(' ').at(-1);
  for(const renderer of ['WebGL2','Canvas 2D']){
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
      args:[renderer==='WebGL2'?'--enable-unsafe-swiftshader':'--disable-webgl','--disable-dev-shm-usage']});
    try{
      for(const mobile of [true,false])await check(browser,url,mobile,renderer);
    }finally{await browser.close()}
  }
  assert.deepEqual(errors,[]);
}finally{server.kill()}
