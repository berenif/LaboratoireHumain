// Après npm run build, lancer node scripts/verify-studio.mjs [dossier-neuf].
// Chromium pilote les contrôles de l'atelier. Le pont de diagnostic reste en lecture seule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join, dirname} from 'node:path';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const sizes=[[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[360,800]];
const out=process.argv[2] || '.sites-runtime/studio-'+Date.now();
fs.mkdirSync(dirname(out),{recursive:true});
fs.mkdirSync(out);
const report={passed:false,runs:[]};
const save=()=>fs.writeFileSync(join(out,'studio.json'),JSON.stringify(report,null,2)+'\n');

// Exécution dans la page. Pour un panneau déroulant, vérifier également les
// commandes sous la ligne de flottaison puis rétablir le défilement d'origine.
function layout() {
  const modal=document.querySelector('dialog[open]');
  const panel=document.querySelector('body.panel aside');
  const root=modal || panel || document.body;
  const visible=s=>[...root.querySelectorAll(s)].filter(e=>e.checkVisibility() && e.getClientRects().length);
  const name=e=>e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0,40) || e.tagName;
  const issues=[];
  if (document.documentElement.scrollWidth>innerWidth || document.body.scrollWidth>innerWidth)
    issues.push('Débordement horizontal de la page');
  if (document.documentElement.scrollHeight>innerHeight+1 || document.body.scrollHeight>innerHeight+1)
    issues.push('Débordement vertical de la page');
  for (const e of [root,...visible('header,nav,footer,.brand,.tabs,.scroll,.line,.layer,.controls,#transport,#mobile-nav,#loads,#hint,button,summary,dl,dd,p,output')]) {
    if (e.clientWidth && e.scrollWidth>e.clientWidth+1)
      issues.push(name(e)+' déborde de '+(e.scrollWidth-e.clientWidth)+' px');
  }
  const measure=document.createElement('canvas').getContext('2d');
  for (const select of visible('select')) {
    const style=getComputedStyle(select), label=select.selectedOptions[0]?.label;
    if (!label) continue;
    // Dans le sélecteur compact le pictogramme remplace le libellé.
    if(select.id==='view'&&style.color==='rgba(0, 0, 0, 0)'){
      if(!select.getAttribute('aria-label')||!select.parentElement.querySelector('svg')?.checkVisibility())
        issues.push('Sélecteur de vue sans pictogramme ou nom accessible');
      continue;
    }
    measure.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    const room=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    if (measure.measureText(label).width>room+2) issues.push('Sélection tronquée '+select.id+' « '+label+' »');
  }
  // Chaque ensemble contient des éléments frères qui doivent rester distincts.
  for (const group of [
    'header,#scene,#transport,aside,footer,#mobile-nav','.brand,nav','nav button',
    '#corner,.views,#tools,#zoom,#hint,#loads,#pick-label,#push-pad,#release-walk','.views>*','#tools button','#zoom button',
    '#transport>*','.controls>*','#mobile-nav button','.tabs button','.seg button','#choices button',
    '#quick-layers .layer','#all-layers .layer','#ruler span'
  ]) {
    const nodes=visible(group);
    nodes.forEach((a,i)=>{
      const r=a.getBoundingClientRect();
      for (const b of nodes.slice(i+1)) {
        const q=b.getBoundingClientRect();
        const dx=Math.min(r.right,q.right)-Math.max(r.left,q.left);
        const dy=Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top);
        if (dx>1 && dy>1) issues.push('Recouvrement entre '+name(a)+' et '+name(b)+
          ' de '+dx.toFixed(2)+' × '+dy.toFixed(2)+' px');
      }
    });
  }
  const controls=visible('button,select,input,summary');
  const positions=new Map();
  for (const e of controls) {
    const scroller=e.closest('.scroll,dialog');
    if (scroller) {
      if (!positions.has(scroller)) positions.set(scroller,scroller.scrollTop);
      const r=e.getBoundingClientRect(), q=scroller.getBoundingClientRect();
      if (r.top<q.top || r.bottom>q.bottom)
        scroller.scrollTop+=(r.top+r.bottom-q.top-q.bottom)/2;
    }
    const r=e.getBoundingClientRect();
    if (r.left < -1 || r.right>innerWidth+1 || r.top < -1 || r.bottom>innerHeight+1)
      issues.push(name(e)+' hors écran');
    const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
    if (!e.matches(':disabled') && !e.contains(hit)) issues.push(name(e)+' inaccessible au centre');
    if (e.matches('button') && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title)
      issues.push('Bouton sans libellé '+name(e));
  }
  for (const [e,top] of positions) e.scrollTop=top;
  return {controls:controls.length,width:innerWidth,height:innerHeight,issues};
}

async function fingers(page) {
  const cdp=await page.context().newCDPSession(page);
  const r=await page.locator('#simulation').boundingBox();
  const camera=()=>page.evaluate(()=>window.__lhMujoco.state.camera);
  const send=(type,...xy)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:xy.map(([x,y],id)=>({id,x:r.x+r.width*x,y:r.y+r.height*y,radiusX:4,radiusY:4}))
  });
  try {
    await page.locator('[data-tool=orbit]').tap();
    const before=await camera();
    await send('touchStart',[.31,.45]);
    await send('touchMove',[.4,.45]);
    await send('touchMove',[.54,.48]);
    await send('touchEnd');
    const rotated=await camera();
    assert.notEqual(rotated.yaw,before.yaw,'La rotation au doigt doit modifier la caméra');
    await send('touchStart',[.35,.55],[.65,.55]);
    await send('touchMove',[.30,.58],[.70,.58]);
    await send('touchMove',[.23,.61],[.77,.61]);
    await send('touchEnd');
    const pinch=await camera();
    assert(pinch.zoom>rotated.zoom,'Zoom à deux doigts');
    assert.notDeepEqual(pinch.pan,rotated.pan,'Translation à deux doigts');
    await page.locator('[data-tool=pick]').tap();
    await page.locator('#camera-reset').tap();
    const s=await page.evaluate(()=>window.__lhMujoco.state);
    assert(s.paused && !s.grab && s.time===0);
    return {before,rotated,pinch};
  } finally { await cdp.detach(); }
}

async function exercise(page,url,run) {
  const {width,height,mobile}=run, suffix=width+'x'+height;
  const detailed=width===1440 || width===390;
  const state=()=>page.evaluate(()=>window.__lhMujoco.state);
  const click=selector=>mobile ? page.locator(selector).tap() : page.locator(selector).click();
  const photo=async name=>{
    const filename=name+'-'+suffix+'.png';
    // Laisser disparaître le retour tactile natif de Chromium sur les captures.
    // Aucune attente de durée fixe dans les contrôles du temps de simulation.
    if (mobile && name!=='accueil') await page.waitForTimeout(350);
    await page.screenshot({path:join(out,filename),animations:'disabled'});
    run.images.push(filename);
  };
  const check=async name=>{
    const result=await page.evaluate(layout);
    run.layouts[name]=result;
    if (result.width!==width || result.height!==height) result.issues.push('Dimensions de fenêtre incorrectes');
    for (const error of result.issues) run.errors.push(name+' · '+error);
  };
  const open=async tab=>{
    await click(mobile?'[data-mobile='+tab+']':'[data-tab='+tab+']');
    await page.waitForSelector('#'+tab+':visible');
  };
  const close=async()=>{
    if (mobile && await page.isVisible('#close-panel')) {
      await click('#close-panel');
      await page.waitForSelector('aside',{state:'hidden'});
    }
  };
  const escape=async id=>{
    await page.keyboard.press('Escape');
    await page.waitForSelector(id,{state:'hidden'});
  };
  const download=async(selector,ext)=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
    const target=join(out,'export-'+suffix+'.'+ext);
    await file.saveAs(target);
    return fs.readFileSync(target);
  };
  page.on('pageerror',err=>run.errors.push(String(err.stack||err)));
  page.on('console',msg=>{if (msg.type()==='error') run.errors.push(msg.text());});
  page.on('response',r=>{if (r.status()>=400) run.errors.push(r.status()+' '+r.url());});
  page.on('requestfailed',r=>{if (r.url().startsWith(url)) run.errors.push(r.url()+' '+r.failure()?.errorText);});
  page.setDefaultTimeout(10000);
  // Sous rendu logiciel, le rapport temps simulé / temps mural varie.
  // Garder 30 s de délai par seconde de simulation et repérer un blocage
  // dès le premier palier manqué, même pendant une longue traction.
  const wait=async end=>{
    for(let t=(await state()).time;t<end;t+=1){
      await page.waitForFunction(target=>{
        const s=window.__lhMujoco.state;
        if(s.failed)throw Error('Simulation interrompue à '+s.time+' s');
        return s.time>=target;
      },Math.min(t+1,end),{timeout:30000});
    }
  };
  await page.goto(url);
  await page.waitForFunction(()=>window.__lhMujoco?.state && !document.querySelector('#pause').disabled);
  await page.waitForSelector('#loading',{state:'hidden'});
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  // L'accueil doit continuer après le salut sans attendre de clic.
  await wait(2.00125);
  const live=await state();
  assert(!live.paused&&!live.failed&&!live.fallen);
  await click('#reset');
  const initial=await state();
  run.renderer=initial.renderer;
  assert(initial.paused && !initial.failed && initial.time===0 && !initial.replay);
  assert.equal(await page.inputValue('#mode'),'omni');
  assert.equal(await page.isVisible('#mobile-nav'),mobile);
  await photo('accueil');
  await check('accueil');
  await click('#terrain');
  await click('[name=terrain][value=slope]');
  await check('terrain');
  if(detailed)await photo('terrain');
  await escape('#terrain-setup');
  assert.equal((await state()).terrain.id,'flat');
  if (mobile) {
    await open('setup');
    await check('simulation');
    if (detailed) await photo('simulation');
  }
  await page.selectOption('#target','15');
  await check('cible longue');
  await page.selectOption('#target','1');
  if (mobile) await close();
  else {
    await click('#expand');
    await page.waitForSelector('aside',{state:'hidden'});
    await check('immersion');
    await click('#expand');
    await page.waitForSelector('aside:visible');
  }
  await page.locator('#help').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#guide[open]');
  assert(await page.evaluate(()=>document.activeElement.closest('dialog')?.id==='guide'));
  await check('aide');
  await escape('#guide');
  assert(await page.locator('#help').evaluate(el=>document.activeElement===el),'Retour de focus après Échap');
  await click('#scenarios');
  await page.waitForSelector('#library[open]');
  await page.keyboard.press('Tab');
  assert(await page.evaluate(()=>document.activeElement.closest('dialog')?.id==='library'));
  await check('scénarios');
  await escape('#library');
  await click(mobile?'#mobile-nav [data-open=layers]':'#tools [data-open=layers]');
  await page.waitForSelector('#layers[open]');
  await check('couches');
  const expression=page.locator('#all-layers [data-layer=expressive]');
  assert.equal(await expression.isChecked(),run.reducedMotion!=='reduce');
  if(detailed){
    // Comparer la même image en pause, sans figer de pixels propres au GPU.
    const image=()=>page.locator('#simulation').evaluate(async canvas=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return canvas.toDataURL();
    });
    const raw=page.locator('#all-layers [data-layer=raw]');
    // Le reset change l'état avant le prochain rendu. Relever les points
    // sur l'image peinte, une fois le cadrage de l'atelier rétabli.
    const face=await image(),displayed=await state();
    await expression.uncheck();
    assert((await image())!==face,'Les expressions animent le visage');
    await raw.check();
    const capsules=await image();
    // Corriger le recadrage avec l'échelle projetée du pied.
    const stature=({screen})=>{
      const foot=screen.find(p=>p.body===7),head=screen.find(p=>p.body===2);
      return (foot.y-head.y)/foot.scale;
    };
    const physical=await state();
    // Dans le pelage, les yeux sont plus bas et les pattes affleurent
    // le ventre. Les capsules du modèle de 1,22 m restent inchangées.
    assert.equal(displayed.body,'compact');
    assert.deepEqual(physical.qpos,displayed.qpos);
    assert.deepEqual(physical.geometries,displayed.geometries);
    // Le téléphone regarde d'un peu plus haut. Vérifier la projection
    // inclinée, puis refaire la mesure historique à son angle d'origine,
    // sans changer de posture ni faire avancer l'essai.
    if(mobile){
      assert.equal(physical.camera.pitch,.435);
      assert.equal(displayed.camera.pitch,.435);
      assert(Math.abs(stature(physical)-1.078)<.01);
      assert(Math.abs(stature(displayed)-.683)<.01);
    }
    function checkStature(physical,displayed){
      assert.equal(physical.camera.pitch,.185);
      assert.equal(displayed.camera.pitch,.185);
      assert.deepEqual(physical.qpos,initial.qpos);
      assert.deepEqual(displayed.qpos,initial.qpos);
      assert(Math.abs(stature(physical)-1.12)<.015);
      assert(Math.abs(stature(displayed)-.74)<.015);
    }
    const span=(right,left)=>{
      const a=displayed.screen.find(g=>g.body===right),b=displayed.screen.find(g=>g.body===left);
      return 2*(b.x-a.x)/(a.scale+b.scale);
    };
    assert(span(13,16)>.60&&span(13,16)<.74,'Les paumes encadrent la fourrure');
    assert(span(7,10)>.30&&span(7,10)<.39,'Les orteils dépassent sous le ventre');
    await expression.check();
    assert((await image())===capsules,'Les expressions ne changent pas les capsules');
    await raw.uncheck();
    assert((await image())===face,'Retrouver la même expression en pause');
    assert.deepEqual((await state()).qpos,initial.qpos);
    if(mobile){
      await page.setViewportSize({width:640,height});
      await image();
      const straight=await state();
      await raw.check();
      await image();
      checkStature(await state(),straight);
      await raw.uncheck();
      await page.setViewportSize({width,height});
      assert((await image())===face,'Même expression après retour en portrait');
    }else checkStature(physical,displayed);

    // Conserver aussi le contrôle de coïncidence pour le mannequin
    // de référence, puis revenir à la même pose du compagnon.
    const choose=async body=>{
      await escape('#layers');
      if(mobile)await open('setup');
      await page.selectOption('#live-body',body);
      if(mobile)await close();
      await click(mobile?'#mobile-nav [data-open=layers]':'#tools [data-open=layers]');
      await page.waitForSelector('#layers[open]');
      await image();
      assert.equal((await state()).body,body);
    };
    await choose('reference');
    const reference=await state();
    await raw.check();
    await image();
    const volumes=await state();
    function sameStature(reference,volumes){
      assert.deepEqual(reference.qpos,volumes.qpos);
      assert.deepEqual(reference.geometries,volumes.geometries);
      assert(Math.abs(stature(reference)-stature(volumes))<.015,'Même stature à échelle égale');
    }
    if(mobile){
      // En plongée, le regard vers la caméra fait avancer la tête.
      // Contrôler aussi le corps sans cette rotation expressive.
      assert(Math.abs(stature(reference)-1.382)<.01);
      assert(Math.abs(stature(volumes)-1.398)<.01);
      await raw.uncheck();
      await expression.uncheck();
      await image();
      sameStature(await state(),volumes);
      await expression.check();
      await page.setViewportSize({width:640,height});
      await image();
      const straight=await state();
      await raw.check();
      await image();
      sameStature(straight,await state());
      await page.setViewportSize({width,height});
      await image();
      assert.deepEqual((await state()).screen,volumes.screen);
    }else sameStature(reference,volumes);
    for(const [i,g] of reference.screen.entries())if([7,10,13,16].includes(g.body)){
      const p=volumes.screen[i];
      const gap=Math.hypot(g.x-p.x,g.y-p.y);
      assert(gap<2,`${g.name} · décalage à l’écran de ${gap.toFixed(2)} px`);
    }
    await raw.uncheck();
    await choose('compact');
    assert.deepEqual((await state()).screen,displayed.screen);
    assert((await image())===face,'Même image après changement de corps');
  }
  const layer=page.locator('#all-layers input[type=checkbox]').first();
  const checked=await layer.isChecked();
  await layer.click();
  assert.notEqual(await layer.isChecked(),checked);
  await layer.click();
  await escape('#layers');
  await click('#zoom-in');
  assert((await state()).camera.zoom>initial.camera.zoom);
  await click('#camera-reset');
  assert.equal((await state()).camera.zoom,initial.camera.zoom);
  if (width===390) run.touch=await fingers(page);
  await click('#pause');
  await wait(1);
  await click('#pause');
  const paused=await state(), loads=paused.reactions.normalLoads;
  assert(paused.paused && !paused.failed && !paused.fallen);
  assert(loads[7]>=3 && loads[10]>=3,'Double charge mesurée');
  assert.equal(await page.textContent('#support'),'Deux pieds');
  assert(await page.isVisible('#loads'));
  run.station={t:paused.time,steps:paused.steps,leftN:loads[10],rightN:loads[7]};
  await check('appuis');
  await page.selectOption('#speed','.25');
  assert.equal(await page.inputValue('#speed'),'.25');
  await click('#step');
  await page.waitForFunction(n=>window.__lhMujoco.state.steps>n,paused.steps);
  const advanced=await state();
  assert(advanced.paused && advanced.time>paused.time);
  run.step={steps:advanced.steps-paused.steps,seconds:advanced.time-paused.time};
  assert.equal(run.step.steps,16);
  assert(Math.abs(run.step.seconds-.020)<1e-10);
  await page.selectOption('#speed','1');
  const slider=page.locator('#scrub'), box=await slider.boundingBox();
  assert(box && box.width>60 && await slider.isEnabled());
  const fraction=await slider.evaluate(e=>(e.valueAsNumber-Number(e.min))/(Number(e.max)-Number(e.min)));
  await slider.click({position:{x:4+(box.width-8)*fraction*.42,y:box.height/2}});
  await page.waitForSelector('body.replay');
  const replay=await state();
  assert(replay.replay && replay.shownTime>0 && replay.shownTime<advanced.time);
  assert.deepEqual(replay.qpos,advanced.qpos);
  assert.deepEqual(replay.qvel,advanced.qvel);
  run.replay={t:replay.time,displayed:replay.shownTime};
  await check('relecture');
  if (detailed) await photo('relecture');
  if (detailed) {
    await page.selectOption('#speed','.25');
    await click('#pause');
    await page.waitForFunction(t=>window.__lhMujoco.state.shownTime>t+.05,replay.shownTime);
    await click('#pause');
    const played=await state();
    assert(played.replay && played.shownTime>replay.shownTime);
    assert.equal(played.steps,advanced.steps);
    await page.selectOption('#speed','1');
  }
  await click('#live');
  await page.waitForFunction(()=>!window.__lhMujoco.state.replay);
  assert.equal((await state()).steps,advanced.steps);
  await open('analysis');
  await page.waitForSelector('#plot[aria-label]');
  await check('analyse');
  if (detailed) await photo('analyse');
  await page.selectOption('#field','margin');
  await click('#analysis details:has(#torques) > summary');
  await page.waitForSelector('#torques:not(:empty)');
  await check('couples');
  if (mobile) await close(); else await open('setup');
  await click('#reset');
  const reset=await state();
  assert(reset.paused && !reset.replay && reset.time===0 && reset.resets===advanced.resets+1);
  if (mobile) await open('setup');
  await click('#apply');
  await close();
  await page.waitForFunction(()=>window.__lhMujoco.state.time>=.35);
  await click('#pause');
  const pushed=await state();
  assert(pushed.paused && !pushed.failed && pushed.time>0);
  await click('#export');
  await page.waitForSelector('#exports[open]');
  await check('export');
  const csv=(await download('#csv','csv')).toString('utf8').trim().split(/\r?\n/);
  const headers=csv.shift().split(';'), force=headers.indexOf('force_ext_N');
  assert(force>=0 && csv.length>2 && headers.includes('qvel_26'));
  const peak=Math.max(...csv.map(line=>Number(line.split(';')[force].replace(',','.'))));
  assert.equal(peak,15,'Poussée initiale de 15 N dans les données exportées');
  if (await page.isVisible('#exports')) await escape('#exports');
  const quick=await page.isVisible('#capture');
  if(!quick)await click('#export');
  const png=await download(quick?'#capture':'#png','png');
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert(png.length>5000 && png.readUInt32BE(16)>=width/2 && png.readUInt32BE(20)>=height/2);
  run.export={rows:csv.length,columns:headers.length,peakN:peak,pngBytes:png.length,
    pngWidth:png.readUInt32BE(16),pngHeight:png.readUInt32BE(20)};
  if (detailed) {
    await open('analysis');
    await page.selectOption('#field','force');
    await click('#compare');
    await page.waitForSelector('#reference:visible');
    assert.match(await page.getAttribute('#plot','aria-label'),/Référence/);
    await check('comparaison');
    await photo('comparaison');
    if (mobile) await close(); else await open('setup');
    if (mobile) await open('setup');
    await click('[data-action=pull]');
    await page.selectOption('#target','13');
    await click('#apply');
    await close();
    await page.waitForFunction(()=>window.__lhMujoco.state.grab?.body===13 && window.__lhMujoco.state.force>0);
    const pulled=await state();
    assert(pulled.force<=180.0001 && !pulled.failed);
    await page.keyboard.press('Escape');
    assert.equal((await state()).grab,null);
    await click('#pause');
    run.pull={body:pulled.grab.body,forceN:pulled.force};
    if(!mobile){
      await click('[data-action=push]');
      await click('#reset');
      await click('#pause');
      await wait(2);
      const hold=page.locator('#hold-push');
      await hold.hover();
      await page.mouse.down();
      await page.mouse.move(400,60);
      const begin=await state();
      await wait(begin.time+4);
      const moving=await state();
      assert.equal(await hold.getAttribute('aria-pressed'),'true');
      assert(moving.recovery.stepsTaken>=4 && moving.recovery.falls===0);
      await page.mouse.up();
      await wait(moving.time+4);
      await click('#pause');
      const stopped=await state();
      assert.equal(await hold.getAttribute('aria-pressed'),'false');
      assert.equal(stopped.recovery.falls,0);
      assert(Math.hypot(...stopped.recovery.velocity)<.03);
      assert.equal(stopped.resets,moving.resets);
      run.walk={steps:moving.recovery.stepsTaken,phase:stopped.recovery.phase};
      await click('#reset');
      await click('#camera-reset');
      await click('[data-tool=pick]');
      const box=await page.locator('#simulation').boundingBox();
      const hand=(await state()).screen.find(point=>point.body===16);
      const x=box.x+hand.x,y=box.y+hand.y;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+.33*hand.scale,y,{steps:10});
      await wait(5);
      const dragging=await state();
      assert.equal(dragging.grab?.body,16);
      assert(dragging.recovery.stepsTaken>=4);
      await page.mouse.up();
      await wait(dragging.time+4);
      await click('#pause');
      const letGo=await state();
      assert(!letGo.grab&&!letGo.failed&&letGo.recovery.falls===0);
      assert(Math.hypot(...letGo.recovery.velocity)<.03);
      run.drag={steps:dragging.recovery.stepsTaken,phase:letGo.recovery.phase};
    }
  }
  assert.equal(await page.isVisible('#error'),false);
}

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
  {stdio:['ignore','pipe','inherit']});
let browser;
try {
  const url=await new Promise((ok,no)=>{
    server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));
    server.once('error',no);
    server.once('exit',code=>no(Error('Serveur arrêté, code '+code)));
  });
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  report.chromium=browser.version();
  for (const [width,height] of sizes) {
    const mobile=width<=768, reducedMotion=width===360?'reduce':'no-preference';
    const run={width,height,mobile,reducedMotion,images:[],layouts:{},errors:[]};
    report.runs.push(run);
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      reducedMotion,acceptDownloads:true,locale:'fr-FR'});
    try { await exercise(page,url,run); }
    catch (e) {
      run.errors.push(String(e.stack||e));
      await page.screenshot({path:join(out,'erreur-'+width+'x'+height+'.png')}).catch(()=>{});
    } finally { await page.context().close(); }
    run.passed=!run.errors.length;
    console.log(width+'×'+height,run.passed?'OK':run.errors);
    save();
  }
  report.passed=report.runs.every(r=>r.passed);
  assert(report.passed,'Contrôles en échec, voir '+join(out,'studio.json'));
} catch (e) {
  report.failure=String(e.stack||e);
  throw e;
} finally {
  save();
  server.kill();
  await browser?.close();
}
