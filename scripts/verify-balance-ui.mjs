// Exercer les entrées réelles de Chromium. Le pont de lecture ne fait avancer
// ni la simulation ni le temps de l'essai.
import assert from 'node:assert/strict';
import {startPreview} from './start-preview.mjs';
import {chromium} from 'playwright';
import {balanceLab,simulate} from './check-balance.mjs';
import {SlipMeter} from './balance-slip.mjs';
import {checkRecoveryPair} from './verify-turn-pair.mjs';
import {installContactReader,checkContactPixels} from './contact-pixels.mjs';

const near=(x,y,tolerance=1e-8)=>assert(Math.abs(x-y)<tolerance,x+' au lieu de '+y);

// Lire le calque et la pose dans la même image, avant tout rattrapage.
// Masquer les 16 px sous le doigt. Ni le survol, ni le bras armé, ni la
// relecture du même effort ne doivent peindre le repère de prise.
async function handCue(page,active){
 const result=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
  const {body,screen,feedback,grab,force,selected}=window.__lhMujoco.state;
  const {x,y}=screen.find(s=>s.body===13);
  const pixels=window.contactPixels(document.querySelector('#overlay'),{x,y});
  resolve({body,feedback,grab,force,selected,...pixels,x,y});
 })));
 const {body,feedback,grab,force,x,y}=result;
 assert.equal(!!feedback?.active,active);
 checkContactPixels(result,active?(body==='compact'?'glove':'ring'):null);
 if(active){
  assert.equal(grab.body,13);
  assert.equal(feedback.body,13);
  near(feedback.x,x);near(feedback.y,y);
  near(feedback.force,force);
 }
 return result;
}

// Relire la course en vue de face, avec et sans mouvement décoratif. Corriger
// le recadrage automatique avant de comparer les points de prise à l'écran.
async function checkExpressionReplay(page,state,walk,run){
 const painted=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const seek=async time=>{
  await page.locator('#scrub').evaluate((slider,t)=>{
   slider.value=t;
   slider.dispatchEvent(new Event('input',{bubbles:true}));
  },time);
  await painted();
  return state();
 };
 const motion=async reduced=>{
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  await page.waitForFunction(on=>document.querySelector('[data-layer=expressive]').checked===on,!reduced);
  await painted();
  return state();
 };
 await page.selectOption('#view','front');
 const running=await seek(run);
 assert(running.paused&&running.replay);
 assert.notEqual(await page.textContent('#balance-state'),'Effort en cours');
 assert(await page.isHidden('[data-tool=pick]'));
 assert.equal(await page.getAttribute('[data-tool=orbit]','aria-pressed'),'true');
 assert.equal((await handCue(page,false)).feedback,null);
 // Un geste de caméra en relecture ne change pas la sélection du direct.
 const box=await page.locator('#simulation').boundingBox();
 const other=running.screen.find(g=>g.body===16);
 await page.mouse.click(box.x+other.x,box.y+other.y);
 assert.equal((await handCue(page,false)).selected,13);
 const quiet=await motion(true);
 const center=await page.locator('#simulation').evaluate(c=>c.clientWidth/2);
 const horizontal=p=>(p.x-center)/p.scale;
 for(const [i,p] of running.screen.entries()){
  const x=horizontal(p),rest=horizontal(quiet.screen[i]);
  if([7,10,11,12,13].includes(p.body))near(x,rest);
  if(p.body===16)assert(Math.abs(x-rest)>.01,'Le bras libre garde son contrepoids');
 }
 assert.deepEqual((await motion(false)).screen,running.screen);
 assert((await seek(walk)).shownTime<running.shownTime);
 const again=await seek(run);
 assert.equal(again.shownTime,running.shownTime);
 assert.deepEqual(again.screen,running.screen);
 assert.equal(again.steps,running.steps);
 assert.deepEqual(again.qpos,running.qpos);
 await page.click('#live');
 assert.equal((await state()).selected,13);
 await page.waitForSelector('[data-tool=pick][aria-pressed=true]');
 await page.selectOption('#view','side');
}

async function checkPull(page,cdp,state,wait){
 await page.evaluate(installContactReader);
 await page.click('#stance');
 await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>1);
 const initial=await state();
 const box=await page.locator('#simulation').boundingBox();
 const hand=initial.screen.find(g=>g.body===13);
 const x=box.x+hand.x,y=box.y+hand.y;
 assert(x+hand.scale*.53<box.x+box.width);
 const touch=(type,px)=>cdp.send('Input.dispatchTouchEvent',{
  type,touchPoints:type==='touchEnd'?[]:[{x:px,y,id:2}],
 });
 const move=distance=>cdp?touch('touchMove',x+hand.scale*distance):page.mouse.move(x+hand.scale*distance,y);
 if(cdp){
  await touch('touchStart',x);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:2},{x:x+52,y,id:3}]});
  assert.equal((await handCue(page,false)).feedback,null);
  await touch('touchEnd');
  assert.equal((await handCue(page,false)).selected,initial.selected,'Le pincement conserve la sélection');
 }else{
  await move(0);
  const hover=await handCue(page,false);
  assert.equal(hover.feedback?.body,13);
  assert.equal(hover.corners,0);
  await page.mouse.click(x,y);
  const selection=await handCue(page,false);
  assert.equal(selection.selected,13);
  assert(selection.corners>10);
  assert.equal(selection.grab,null);
 }
 if(cdp)await touch('touchStart',x);
 else{await move(0);await page.mouse.down()}
 const armed=await handCue(page,false);
 assert.equal(armed.feedback?.body,13);
 assert(armed.feedback.armed);
 assert(armed.corners>10);
 assert.equal(armed.grab,null);
 await move(.14);
 await wait(initial.time+1.25);
 await handCue(page,true);
 const yieldArm=await state();
 assert.equal(yieldArm.grab?.body,13);
 assert(!yieldArm.measurement.pull&&yieldArm.measurement.steps===0);
 assert.equal(yieldArm.recovery.phase,'Accompagnement');
 assert(Math.abs(yieldArm.qpos[23]-initial.qpos[23])>.1);
 await move(.33);
 await wait(yieldArm.time+3);
 const walk=await state();
 assert.equal(walk.grab?.body,13);
 assert.equal(walk.recovery.phase,'Marche');
 assert.equal(walk.measurement.pull.flights,0);
 await move(.53);
 // La vitesse du petit compagnon varie au fil des appuis. Observer
 // aussi la foulée suivante sans modifier les seuils de vitesse ou de vol.
 // Lire le libellé et les mesures sur la même image. Relâcher avant le
 // transfert des résultats pour ne pas prolonger la prise pendant la lecture.
 const sample=await page.waitForFunction(after=>{
  const s=window.__lhMujoco.state;
  if(s.failed)throw Error('Simulation interrompue à '+s.time+' s');
  if(s.time<after)return false;
  const speed=Math.hypot(...s.recovery.velocity.slice(0,2));
  if(s.body==='compact'&&s.time<after+.65&&speed<=1)return false;
  return {time:s.time,phase:s.recovery.phase,speed,flights:s.measurement.pull.flights,
   steps:s.measurement.steps,progress:document.querySelector('#progress').textContent};
 },walk.time+3);
 if(cdp)await touch('touchEnd');
 else await page.mouse.up();
 const run=await sample.jsonValue();
 await sample.dispose();
 assert.equal(run.phase,'Course');
 assert(run.flights>=3&&run.steps>walk.measurement.steps);
 assert(run.speed>1);
 assert.match(run.progress,/Course.*m\/s/);
 assert.equal((await handCue(page,false)).selected,13);
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
 const rest=await state();
 assert.equal(rest.grab,null);
 assert(!rest.failed);
 assert.equal(rest.recovery.falls,0);
 assert(rest.measurement.calm>=1,`Calme de ${rest.measurement.calm} s après lâcher à ${rest.measurement.release} s`);
 assert.equal(rest.resets,initial.resets);
 await checkExpressionReplay(page,state,walk.time-.1,run.time-.1);
 await page.click('#reset');
}

async function checkLeg(page,cdp,state,wait){
 const press=selector=>cdp?page.tap(selector):page.click(selector);
 await press('#stance');
 await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>1);
 const start=await state(),foot=start.screen.find(g=>g.body===7);
 const box=await page.locator('#simulation').boundingBox();
 const x=box.x+foot.x,y=box.y+foot.y;
 if(cdp){
  const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[{x,y,id:3}]});
  await touch('touchStart',y);
  await touch('touchMove',y-.15*foot.scale);
 }else{
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y-.15*foot.scale);
 }
 await wait(start.time+.99);
 const raised=await state();
 assert.equal(raised.grab?.body,7);
 assert(raised.feedback?.active&&raised.feedback.body===7);
 assert(!raised.measurement.pull&&raised.reactions.normalLoads[10]>250);
 assert((raised.reactions.normalLoads[7]??0)<1&&raised.qpos[13]<start.qpos[13]-.25);
 if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 else await page.mouse.up();
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
 await press('#pause');
 const rest=await state();
 assert(!rest.grab&&!rest.failed&&rest.force===0&&rest.measurement.stop);
 assert(rest.reactions.normalLoads[7]>30&&rest.reactions.normalLoads[10]>30);
 await press('#balance-result');
 await press('#review-release');
 await page.waitForFunction(()=>window.__lhMujoco.state.replay);
 const view=await state();
 assert(view.shownTime<rest.time&&view.steps===rest.steps);
 assert.deepEqual(view.qpos,rest.qpos);
 await press('#live');
 await press('#reset');
 console.log(cdp?'Tactile':'Souris','· jambe droite, transfert, flexion, retour et relecture');
}

// Le sol et le mannequin traversent l'arrière-plan pendant une rotation.
// Pour ces libellés sombres, vérifier le cas d'un fond entièrement noir.
async function checkSceneContrast(page){
 const rows=await page.evaluate(()=>{
  const values=s=>s.match(/[\d.]+/g).map(Number);
  return [...document.querySelectorAll('#status,#session,#progress,#push-pad>span')]
   .filter(e=>e.offsetWidth&&e.textContent)
   .map(e=>{
    // #status et #session partagent le fond de .state. S'arrêter avant
    // la scène, dont le canevas peut masquer le fond CSS.
    const layers=[];
    for(let p=e;p&&p.id!=='scene';p=p.parentElement){
     layers.push(values(getComputedStyle(p).backgroundColor));
    }
    return {label:e.textContent,ink:values(getComputedStyle(e).color),layers};
   });
 });
 const linear=n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
 const brightness=rgb=>[.2126,.7152,.0722].reduce((sum,k,i)=>sum+k*linear(rgb[i]/255),0);
 assert(rows.length);
 const over=(back,front)=>{
  const alpha=front[3]??1;
  return back.map((c,i)=>front[i]*alpha+c*(1-alpha));
 };
 for(const {label,ink,layers} of rows){
  const dim=layers.reduceRight(over,[0,0,0]).map(Math.floor);
  const ratio=(brightness(dim)+.05)/(brightness(over(dim,ink))+.05);
  assert(ratio>=4.5,`Contraste de ${label} · ${ratio.toFixed(2)}:1`);
 }
}

async function readCSV(page,press){
 await press('#export');
 const [download]=await Promise.all([page.waitForEvent('download'),press('#csv')]);
 let csv='';
 const stream=await download.createReadStream();
 stream.setEncoding('utf8');
 for await(const part of stream)csv+=part;
 const [head,...rows]=csv.trim().split('\r\n').map(line=>line.split(';'));
 assert(rows.length&&rows.every(r=>r.length===head.length));
 return {head,rows};
}

async function gestureFile(page,state,ticks){
 await page.click('#export');
 assert.match(await page.textContent('#export-gesture-note'),/Marche et arrêt → Geste du disque/);
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#export-gesture')]);
 assert(file.suggestedFilename().endsWith('.geste.json'));
 let text='';
 const stream=await file.createReadStream();
 stream.setEncoding('utf8');
 for await(const part of stream)text+=part;
 const data=JSON.parse(text);
 assert.equal(data.hz,800);
 assert.equal(data.ticks,ticks);
 assert(data.commands.length>=2);
 // L’essai repart du fichier seul, y compris après rechargement de la page.
 await page.reload();
 await page.waitForSelector('#pad:enabled');
 const initial=await state();
 await page.click('#walk');
 await page.click('#choose-gesture');
 await page.click('[data-gesture="quart-de-tour"]');
 await page.waitForSelector('#loaded-gesture:visible');
 const preview=page.locator('#gesture-timepoint');
 assert.equal(await page.textContent('#gesture-demand'),'35,0 N · 0,0°');
 assert.equal(await page.getAttribute('#gesture-tip','cy'),'-35');
 await preview.press('ArrowRight');
 assert.equal(await preview.inputValue(),'800');
 assert.equal(await page.textContent('#gesture-demand'),'35,0 N · 90,0°');
 assert.equal(await page.getAttribute('#gesture-tip','cx'),'-35');
 await preview.press('End');
 assert.equal(await preview.inputValue(),'2400');
 assert.equal(await page.textContent('#gesture-demand'),'Lâcher · 0 N');
 await preview.press('ArrowLeft');
 assert.equal(await preview.inputValue(),'800');
 await preview.press('ArrowLeft');
 assert.equal(await preview.inputValue(),'0');
 assert.equal((await state()).steps,initial.steps);
 await page.click('#unload-gesture');
 await page.click('#choose-fixed');
 assert(await page.isVisible('#walk-form'));
 await page.click('#choose-gesture');
 const choose=async payload=>{
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.click('#open-gesture')]);
  await picker.setFiles({name:file.suggestedFilename(),mimeType:'application/json',buffer:Buffer.from(payload)});
 };
 await choose('{"test":1}');
 await page.waitForSelector('#load-gesture-note:not(:empty)');
 assert(!await page.isVisible('#loaded-gesture'));
 await choose(text);
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.textContent('#gesture-name'),file.suggestedFilename());
 assert.equal((await state()).steps,initial.steps);
 await page.click('#unload-gesture');
 assert(await page.isVisible('#gesture-choices'));
 await choose(text);
 await page.waitForSelector('#loaded-gesture:visible');
 assert(!await page.isVisible('#walk-form'));
 assert.equal((await state()).resets,initial.resets);
}

async function checkGestureTiming(page,url,state){
 const short={format:'laboratoire-humain/disque-v2',hz:800,startTick:0,ticks:80,commands:[[0,15,0]]};
 await page.goto('about:blank');
 await page.goto(url+'#geste='+encodeURIComponent(JSON.stringify(short)));
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.inputValue('#gesture-start'),'0');
 assert.equal((await state()).steps,0);
 // Une demande de 100 ms en vol se termine avant que l'aide puisse agir.
 await page.click('#load-assisted');
 await page.waitForSelector('#balance-result:visible');
 const noForce=await state();
 assert(noForce.paused&&!noForce.failed&&!noForce.measurement);
 assert.equal(noForce.steps,3280);
 assert.equal(await page.textContent('#balance-state'),'Aucune poussée');
 await page.keyboard.press('b');
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.inputValue('#gesture-start'),'0');
 await page.selectOption('#gesture-start','1200');
 await page.click('#load-direct');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
 const first=await state();
 assert.equal(first.steps-noForce.steps,4480);
 near(first.measurement.start,1.5);
 near(first.measurement.release,1.6);
 await page.click('#export');
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#export-gesture')]);
 let json='';
 for await(const bytes of await file.createReadStream())json+=bytes;
 assert.deepEqual(JSON.parse(json),{...short,startTick:1200,morphology:'reference'});
 await page.click('#balance-result');
 await page.click('#retry-gesture summary');
 assert.match(await page.textContent('#retry-timing'),/1,5 s/);
 await page.click('#try-assisted');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete&&window.__lhMujoco.state.measurement.assist);
 const second=await state();
 assert.equal(second.steps-first.steps,4480);
 near(second.measurement.release,1.6);
 await page.click('#balance-result');
 assert(await page.isVisible('#gesture-report'));
 await page.click('#retry-gesture summary');
 await page.click('#change-start');
 await page.waitForSelector('#loaded-gesture:visible');
 assert.equal(await page.inputValue('#gesture-start'),'1200');
 await page.selectOption('#gesture-start','1600');
 await page.click('#load-direct');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete&&!window.__lhMujoco.state.measurement.assist);
 const third=await state();
 assert.equal(third.steps-second.steps,4880);
 near(third.measurement.start,2);
 await page.click('#balance-result');
 assert(!await page.isVisible('#gesture-report'));
 await page.keyboard.press('Escape');
 console.log('Départ immédiat sans poussée, export, comparaison à 1,5 s et nouveau départ à 2 s');
}

async function checkReleaseLayout(page,state){
 const original=page.viewportSize();
 await page.click('#pause');
 const paused=await state();
 assert(paused.paused);
 for(const [width,height] of [[320,320],[320,568],[390,844],[667,375],[480,300],[768,551],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.waitForFunction(()=>{
   const c=document.querySelector('#simulation');
   return c.width===c.clientWidth&&c.height===c.clientHeight;
  });
  const problems=await page.evaluate(()=>{
   const issues=[];
   const boxes=[...document.querySelectorAll('#push-pad,#release-walk,#loads,#zoom,#tools')].
    filter(el=>el.getClientRects().length).map(el=>[el.id,el.getBoundingClientRect()]);
   for(const [i,[id,a]] of boxes.entries()){
    for(const [other,b] of boxes.slice(i+1)){
     if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)issues.push(id+' / '+other);
    }
   }
   const button=document.querySelector('#release-walk');
   const r=button.getBoundingClientRect();
   if(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==button)issues.push('Lâcher');
   if(innerHeight>=551){
    const {screen,geometries}=window.__lhMujoco.state;
    const limit=document.querySelector('#loads').getBoundingClientRect().top-
     document.querySelector('#simulation').getBoundingClientRect().top;
    for(const [i,p] of screen.entries()){
     if((p.body===7||p.body===10)&&p.y+p.scale*geometries[i].radius>limit)issues.push('Pied '+p.body);
    }
   }
   return issues;
  });
  assert.deepEqual(problems,[],width+' × '+height+' · '+problems.join(', '));
 }
 await page.setViewportSize(original);
 assert.equal((await state()).steps,paused.steps);
 await page.click('#pause');
}

async function retryGesture(page,state,previous){
 const ticks=Math.round((previous.release-previous.start)*800);
 await gestureFile(page,state,ticks);
 let direct,helped;
 for(const assisted of [false,true,false]){
  const initial=await state();
  if(direct){
   await page.click('#balance-result');
   assert.equal(await page.isVisible('#gesture-report'),!!helped);
  }
  if(helped){
   await page.click('#gesture-report summary');
   const read=async(row,col)=>page.locator('#gesture-measures tr').nth(row).locator('td').nth(col).textContent();
   const number=async(row,col)=>Number((await read(row,col)).replace(',','.'));
   for(const [i,r] of [helped,direct].entries()){
    const m=r.measurement;
    assert.equal(await number(3,i),m.steps);
    assert.equal(await number(4,i),Number(m.peak.toFixed(2)));
    assert.equal(await number(5,i),Number((m.feet[7].total+m.feet[10].total).toFixed(1)));
    assert.equal(await number(6,i),Number((m.excursion*100).toFixed(1)));
   }
   assert.equal(await number(2,1),0);
   assert(await number(1,1)>=await number(1,0));
   assert.equal(await page.textContent('#gesture-report th[aria-current=true]'),'Avec aide');
   for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:800});
    assert(await page.locator('#balance-report').evaluate(el=>el.scrollWidth===el.clientWidth));
   }
  }
  if(!direct)await page.click('#load-direct');
  else{
   await page.click('#retry-gesture summary');
   const duration=await page.textContent('#gesture-time');
   near(Number(duration.replace(',','.').split(' ')[0]),ticks/800);
   await page.click(assisted?'#try-assisted':'#try-direct');
  }
  await page.waitForSelector('#pad[data-replay][data-pushing]');
  assert(await page.isDisabled('#pad'));
  assert(await page.isVisible('#release-walk'));
  assert(!await page.isVisible('#pad-assist'));
  if(!direct)await checkReleaseLayout(page,state);
  await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
  const end=await state(),m=end.measurement;
  assert(end.paused&&!end.replay&&!end.failed);
  assert.equal(end.resets,initial.resets+1);
  assert.equal(end.steps-initial.steps,1600+ticks+3200);
  near(end.time,6+ticks/800);
  assert.equal(m.assist,assisted);
  assert.equal(m.walk,null);
  assert(!m.trialId);
  near(m.start,2);
  near(m.release,2+ticks/800);
  if(assisted)helped=end;
  else{
   assert.equal(m.waitingTime,0);
   if(direct){
    assert.deepEqual(end.qpos,direct.qpos);
    assert.deepEqual(m,direct.measurement);
   }
   direct=end;
  }
 }
 await page.click('#balance-result');
 assert.equal(await page.textContent('#gesture-report th[aria-current=true]'),'Sans aide');
 await page.keyboard.press('Escape');
 assert(await page.isChecked('#pad-assist'));
 console.log('Geste de',ticks,'intervalles rouvert depuis le JSON. Deux simulations directes identiques, une avec assistance.');
}

async function guided(page,touch,state,wait){
 const press=selector=>touch?page.tap(selector):page.click(selector);
 const initial=await state();
 if(!touch){
  await press('[data-tab=analysis]');
  assert.match(await page.textContent('#motion-status'),/humaine indisponible/);
  const reference={metadata:{id:'Essai synthétique',source:'simulation',timeUnit:'s',angleUnit:'rad',skeleton:'getup-humanoid'},
   samples:[0,.5,1].map(time=>({time,angles:{right_knee:-.4}})),
   contacts:[{time:0,foot:'right'},{time:.5,foot:'left'},{time:1,foot:'right'}]};
  await page.setInputFiles('#motion-file',{name:'cycle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(reference))});
  await page.waitForFunction(()=>document.querySelector('#motion-next').textContent.includes('synthétique'));
  await press('[data-tab=setup]');
 }
 if(touch)await press('#walk');
 else await page.keyboard.press('m');
 await page.waitForSelector('#walk-setup[open]');
 assert(await page.isDisabled('#walk-mirror'));
 if(touch){
  const compass=page.locator('#compass');
  const c=await compass.boundingBox();
  // Garder la cible dans le repère de la boussole, même sur écran étroit.
  await compass.tap({position:{x:.12*c.width,y:c.height/2}});
  assert.equal(+await page.inputValue('#walk-angle'),90);
  await press('[name=newtons][value="40"]');
  await press('[name=seconds][value="20"]');
 }else{
  await page.fill('#walk-angle','152');
  await page.check('[name=newtons][value="45"]');
 }
 await press('#walk-mirror');
 assert.equal(await page.inputValue('#walk-id'),touch?'270/0/40/16000':'208/0/45/4000');
 await press('#walk-mirror');
 await press('#walk-start');
 await wait(2.7);
 assert(!await page.isVisible('#push-pad'));
 assert(await page.isVisible('#release-walk'));
 await press('#pause');
 const held=await state();
 assert(held.paused&&!held.failed);
 near(held.measurement.start,2);
 assert.equal(held.measurement.release,null);
 near(Math.hypot(...held.recovery.force),touch?40:45);
 const release=touch?held.time:7;
 if(touch){
  await press('#release-walk');
  await page.waitForSelector('#release-walk',{state:'hidden'});
  assert.deepEqual((await state()).qpos,held.qpos);
 }
 await press('#pause');
 await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.complete);
 const end=await state(),m=end.measurement;
 const id=(touch?'90/0/40/':'152/0/45/')+Math.round((release-2)*800);
 assert.equal(m.trialId,id);
 assert.equal(m.assist,null);
 near(end.time,release+4);
 near(m.release,release);
 near(end.steps-initial.steps,end.time*800);
 assert(end.paused&&!end.failed&&!m.other&&!m.fall);
 assert.equal(m.stop,true);
 assert.equal(typeof m.walk,'boolean');
 assert(end.movement.complete&&end.movement.behaviour.force.continuous);
 assert.equal(end.movement.ticks,Math.round((release-2)*800)+3200);
 near(end.movement.physical.peakSlipMm,m.peak);
 if(!touch){
  assert.equal(m.walk,true);
  const observer=new SlipMeter(4000);
  const [reference]=simulate(await balanceLab(),[{degrees:152,newtons:45,seconds:5,sustained:true,observer}]);
  const score=observer.result();
  assert.equal(m.steps,reference.steps.length);
  near(m.progress,reference.walking.release.com,1e-5);
  near(m.peak,score.score,1e-4);
  assert.equal(m.peakFoot,score.foot);
  near(m.peakTime,2+score.start/800);
  near(m.quiet,reference.stop.timeToQuiet);
  near(m.drift,reference.stop.maxDrift,1e-5);
  near(m.postDrift,reference.stop.postDrift,1e-5);
  for(const foot of [7,10]){
   const live=m.feet[foot],ref=score.feet[foot];
   near(live.net,Math.hypot(...ref.net),1e-4);
   near(live.total,ref.mm,1e-4);
   near(live.loaded,ref.loadedTicks/800);
   near(live.peakTime,2+ref.start/800);
   near(live.peak,ref.score,1e-4);
  }
  await press('[data-tab=analysis]');
  await page.waitForFunction(()=>document.querySelector('#motion-status').textContent.includes('Référence simulée'));
  assert(!end.movement.reference.humanAvailable&&end.movement.reference.available);
  assert.match(await page.textContent('#movement-values'),/Glissement max/);
  await press('#movement-details summary');
  await page.waitForFunction(()=>document.querySelector('#movement-physical').textContent.includes('Marge articulaire'));
  await press('#movement-quality details:last-of-type summary');
  await press('#remove-motion');
  await press('#export');
  const [file]=await Promise.all([page.waitForEvent('download'),press('#export-movement')]);
  const stream=await file.createReadStream();
  let json='';
  stream.setEncoding('utf8');
  for await(const chunk of stream)json+=chunk;
  const movement=JSON.parse(json);
  assert.equal(Object.keys(movement.physical.joints).length,21);
  assert.deepEqual(movement.reference,end.movement.reference);
  await page.selectOption('#field','pressure');
  await page.waitForFunction(()=>document.querySelector('#plot').getAttribute('aria-label')?.includes('Du talon à la pointe'));
  await press('[data-tab=setup]');
 }
 assert.match(await page.textContent('#balance-announcement'),/Appuyez sur B/);
 if(touch)await press('#balance-result');
 else await page.keyboard.press('b');
 await page.waitForSelector('#balance-report:visible');
 assert(!await page.isVisible('#review-gesture'));
 assert(!await page.isVisible('#retry-gesture'));
 assert.match(await page.textContent('#measures'),/Pic de glissement/);
 await press('#criteria summary');
 assert.equal(await page.locator('#criteria-list h2').count(),2);
 assert.equal(await page.locator('#criteria li').count(),13);
 assert.equal(!!await page.locator('#criteria li[data-failed]').count(),!m.walk);
 assert.match(await page.textContent('#solver-note'),/800 Hz/);
 await press('#criteria summary');
 const checkCloseUp=async(state,foot)=>{
  assert(state.camera.feet);
  assert.equal(await page.inputValue('#view'),'feet');
  const score=m.feet[foot].peak.toFixed(1).replace('.',',');
  assert.equal(await page.textContent('#balance-score'),score+' / '+score+' mm');
  const {width,height}=await page.locator('#simulation').boundingBox();
  const soles=state.screen.filter(g=>g.body===7||g.body===10);
  assert.equal(soles.length,4);
  assert(soles.every(g=>g.x>0&&g.x<width&&g.y>0&&g.y<height));
  assert(soles[0].scale>end.screen.find(g=>g.body===7).scale*1.15);
 };
 await press('#review-slide');
 await page.waitForSelector('#interval:visible');
 assert.equal(await page.inputValue('#speed'),'.25');
 await page.waitForSelector('#pause[data-label=Lire]');
 const peak=await state();
 assert(peak.replay);
 await checkCloseUp(peak,m.peakFoot);
 near(peak.shownTime,m.peakTime+.5,.04);
 assert.deepEqual(peak.qpos,end.qpos);
 const scrub=page.locator('#scrub');
 near(+await scrub.getAttribute('min'),m.peakTime);
 near(+await scrub.getAttribute('max'),m.peakTime+.5);
 assert(await page.isDisabled('#step'));
 await scrub.press('Home');
 await page.waitForSelector('#step:enabled');
 const start=await state();
 near(start.shownTime,m.peakTime,.04);
 assert.match(await page.textContent('#balance-score'),/^0,0 \/ /);
 await press('#step');
 const stepped=await state();
 assert(stepped.shownTime>start.shownTime);
 assert.deepEqual(stepped.camera,peak.camera);
 assert.equal(stepped.steps,end.steps);
 await scrub.press('ArrowLeft');
 near((await state()).shownTime,start.shownTime);
 await scrub.press('ArrowRight');
 near((await state()).shownTime,stepped.shownTime);
 await scrub.press('End');
 await page.waitForSelector('#step:disabled');
 await checkCloseUp(await state(),m.peakFoot);
 if(touch)await press('#balance-result');
 else await scrub.press('b');
 await press('#feet-report summary');
 assert.equal(await page.locator('#foot-measures tr').count(),6);
 const foot=17-m.peakFoot;
 await press(foot===7?'#review-right':'#review-left');
 // Le bouton peut encore porter « Lire » pendant l'image de départ.
 // Attendre la légende du nouveau pied et la fin de sa propre fenêtre.
 await page.waitForFunction(label=>document.getElementById('balance-state').textContent.includes(label)
  &&document.getElementById('pause').dataset.label==='Lire',foot===7?'pied droit':'pied gauche');
 const other=await state();
 assert(other.replay);
 await checkCloseUp(other,foot);
 near(other.shownTime,m.feet[foot].peakTime+.5,.04);
 assert.match(await page.textContent('#balance-state'),foot===7?/pied droit/:/pied gauche/);
 assert.deepEqual(other.qpos,end.qpos);
 await press('#balance-result');
 await press('#review-release');
 await page.waitForFunction(()=>document.getElementById('balance-state').textContent==='Lâcher au ralenti');
 assert(await page.isVisible('#interval'));
 assert.equal(await page.inputValue('#speed'),'.5');
 assert.deepEqual((await state()).camera,end.camera);
 near(+await scrub.getAttribute('min'),release-.5);
 near(+await scrub.getAttribute('max'),release+2.25);
 await scrub.press('Home');
 await page.waitForSelector('#pause[data-label=Lire]');
 near((await state()).shownTime,release-.5,.04);
 if(touch)await press('#interval');
 else await page.keyboard.press('Escape');
 await page.waitForSelector('#interval',{state:'hidden'});
 near(+await scrub.getAttribute('min'),0);
 near((await state()).shownTime,release-.5,.04);
 assert((await state()).replay);
 await press('#live');
 const back=await state();
 assert(!back.replay&&back.paused);
 assert.deepEqual(back.qpos,end.qpos);
 assert.deepEqual(back.camera,end.camera);
 assert.equal(back.steps,end.steps);
 assert.equal(await page.inputValue('#speed'),'1');
 const {head,rows}=await readCSV(page,press),last=rows.at(-1);
 assert(rows.every(r=>r[head.indexOf('disque_x_N')]===''&&r[head.indexOf('disque_y_N')]===''));
 const read=k=>Number(last[head.indexOf(k)].replace(',','.'));
 near(read('effort_fin_s'),release);
 near(read('pic_glissement_mm'),m.peak);
 assert.equal(read('arret_strict'),1);
 assert.equal(read('marche_continue'),+m.walk);
 assert.equal(read('pas_progressifs'),m.walking.advancing);
 near(read('intervalle_max_s'),m.walking.maxGap);
 near(read('avance_gauche_m'),m.walking.left);
 near(read('avance_droit_m'),m.walking.right);
 assert.equal(read('alternance'),+m.walking.alternating);
 assert.equal(read('marche_interrompue'),+m.walking.interrupted);
 assert.equal(read('appui_indisponible'),m.solver.unavailable);
 assert.equal(read('nouvelles_resolutions'),m.solver.retries);
 assert.equal(read('pas_satures'),m.solver.saturated);
 assert.equal(last[head.indexOf('essai_marche')],'"'+id+'"');
 for(const [side,foot] of [['gauche',10],['droit',7]]){
  near(read(side+'_pic_mm'),m.feet[foot].peak);
  near(read(side+'_cumul_mm'),m.feet[foot].total);
  near(read(side+'_impulsion_Ns'),m.feet[foot].impulse);
  near(read(side+'_pression_x_mm'),m.feet[foot].copX);
 }
 await press('#balance-result');
 await press('#repeat-walk');
 assert.equal(await page.inputValue('#walk-id'),id);
 near(+await page.inputValue('#walk-time'),release-2);
 if(touch)await press('#walk-setup .close');
 else{
  await page.fill('#walk-id','142.3005/37/40/0');
  assert(!await page.locator('#walk-form').evaluate(f=>f.checkValidity()));
  await page.fill('#walk-id','142.3005/37/40/3501');
  await press('#walk-mirror');
  assert.equal(await page.inputValue('#walk-id'),'217.6995/37/40/3501');
  await press('#walk-mirror');
  assert.equal(await page.inputValue('#walk-angle'),'142.3005');
  assert.equal(await page.inputValue('#walk-yaw'),'37');
  assert(await page.isChecked('[name=newtons][value="40"]'));
  near(+await page.inputValue('#walk-time'),3501/800);
  await press('#walk-start');
  await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.trialId==='142.3005/37/40/3501'&&window.__lhMujoco.state.measurement.complete);
  const exact=await state(),n=exact.measurement,observer=new SlipMeter(3501);
  const [ref]=simulate(await balanceLab(),[{degrees:142.3005,newtons:40,seconds:3501/800,sustained:true,observer}],37);
  near(exact.time,8301/800);
  assert.equal(exact.steps-end.steps,8301);
  near(n.release,2+3501/800);
  assert.equal(n.walk,ref.walking.continuous);
  assert.equal(n.stop,ref.stop.ok);
  assert.equal(n.steps,ref.steps.length);
  near(n.peak,observer.result().score,1e-4);
  near(n.progress,ref.walking.release.com,1e-5);
  near(n.quiet,ref.stop.timeToQuiet);
  console.log('Reprise par identifiant, orientation de 37°, durée et contacts vérifiés');
 }
 await press('#reset');
 await page.waitForSelector('#pad:enabled');
 assert.equal((await state()).measurement,null);
 assert(!await page.isVisible('#balance-result'));
 console.log(touch?'Lâcher anticipé':'Marche programmée',m.steps,'pas, pic de',m.peak.toFixed(3),'mm, ralentis et CSV vérifiés');
}

const server=await startPreview({mount: '/LaboratoireHumain/'});
const errors=[];
let browser;
try{
 const url=server.url;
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
   await page.goto(url+(touch?'#geste=%7B':'#marche=15/0/500/800'));
   await page.waitForSelector('#pad:enabled');
   assert(await page.isHidden('#walk-setup'));
   await checkSceneContrast(page);
   if(!touch){
    const azerty=(key,code)=>page.evaluate(([key,code])=>document.body.dispatchEvent(
     new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true})),[key,code]);
    await azerty(',','KeyM');
    assert(await page.isHidden('#walk-setup'));
    await azerty('m','Semicolon');
    assert(await page.isVisible('#walk-setup'));
    await page.keyboard.press('Escape');
    await page.keyboard.press('b');
    assert(await page.isHidden('#balance-report'));
   }
   await page.selectOption('#view','side');
   const origin=await state();
   if(touch)await page.tap('#stance');
   else await page.click('#stance');
   await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>1);
   const rest=await state();
   near(rest.time,2);
   assert.equal(rest.steps-origin.steps,1600);
   assert.equal(rest.resets,origin.resets);
   assert(!rest.failed&&!rest.measurement&&rest.reactions.normalLoads[7]>30&&rest.reactions.normalLoads[10]>30);
   await checkSceneContrast(page);
   assert(await page.isHidden('#stance'));
  };
  await start();
  const pad=page.locator('#pad');
  async function checkDirection(after=0){
   // Échantillonner pendant la relecture. Une requête ultérieure au
   // navigateur peut tomber après le lâcher sur un rendu logiciel.
   const direction=await page.waitForFunction(after=>{
    if(window.__lhMujoco.state.shownTime<=after)return false;
    const button=document.querySelector('#pad');
    const parent=button.getBoundingClientRect(),thumb=button.querySelector('b').getBoundingClientRect();
    return [thumb.x+thumb.width/2-parent.x-parent.width/2,thumb.y+thumb.height/2-parent.y-parent.height/2,
     parseFloat(button.style.getPropertyValue('--bearing'))];
   },after);
   const [x,y,a]=await direction.jsonValue();
   assert(x>0&&y<0,'La poignée doit suivre le geste en haut à droite');
   near(Math.atan2(y,x),a,.02);
  }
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
  // Le disque est encore au centre, la simulation en pause. Après le
  // déplacement, une lecture distante pourrait déjà avoir plusieurs images de retard.
  const first=(await state()).time;
  await drag(.67,0);
  await wait(first+1.4);
  const forward=await state();
  assert(forward.feedback?.active&&forward.feedback.body===1&&forward.feedback.dx>0);
  assert.equal(forward.measurement.assist,true);
  assert.equal(forward.measurement.waitingTime,0);
  assert(forward.recovery.force[0]>30&&forward.recovery.force[0]<=45);
  assert(Math.abs(forward.recovery.force[1])<2);
  await drag(1,.55);
  await wait(forward.time+1.5);
  const turned=await state();
  assert(turned.recovery.force[1]>15);
  assert(Math.abs(Math.hypot(...turned.recovery.force)-45)<1e-8);
  assert(turned.recovery.stepsTaken>=4);
  assert.equal(await pad.getAttribute('aria-pressed'),'true');
  await checkDirection();
  if(touch)await finger('touchEnd');
  else await page.mouse.up();
  assert.equal(await pad.getAttribute('aria-pressed'),'false');
  await wait(turned.time+4.4);
  await page.click('#pause');
  const settled=await state();
  assert.equal(settled.recovery.falls,0);
  assert.equal(settled.resets,forward.resets);
  assert(Math.hypot(...settled.recovery.velocity)<.03);
  assert.equal(settled.measurement.stop,true);
  assert.equal(settled.measurement.walk,null);
  assert.equal(settled.measurement.waitingTime,0);
  near(settled.measurement.start,first,.15);
  assert.equal(Math.hypot(...settled.recovery.force),0);
  assert(!settled.failed&&settled.paused);
  await page.click('#balance-result');
  if(touch){
   await page.tap('#retry-gesture summary');
   for(const mode of ['#try-direct','#try-assisted']){
    const b=await page.locator(mode).boundingBox();
    assert(b.width>90&&b.x>=0&&b.x+b.width<=390);
   }
  }
  await page.click('#review-gesture');
  await page.waitForSelector('#pad[data-replay][data-pushing]');
  assert(await pad.isDisabled());
  assert.equal(await page.inputValue('#speed'),'1');
  const scrub=page.locator('#scrub');
  near(+await scrub.getAttribute('min'),settled.measurement.start);
  near(+await scrub.getAttribute('max'),settled.measurement.release+2.25);
  await page.waitForFunction(()=>window.__lhMujoco.state.measurement?.intent?.[1]>15);
  assert.match(await page.textContent('#balance-score'),/Demande · 45 N/);
  assert.deepEqual((await state()).measurement.intent,turned.measurement.intent);
  await checkDirection(settled.measurement.start+2.2);
  await scrub.press('End');
  await page.waitForSelector('#pad[data-replay][aria-pressed=false]');
  assert.equal(await page.textContent('#push-pad>span'),'Lâché');
  await page.click('#live');
  await page.waitForSelector('#pad:enabled');
  assert.equal(await page.textContent('#push-pad>span'),'Pousser');
  assert.equal((await state()).steps,settled.steps);
  assert.deepEqual((await state()).qpos,settled.qpos);
  if(!touch){
   await page.click('[data-tab=analysis]');
   await page.click('#movement-change summary');
   await page.waitForFunction(()=>document.querySelector('#movement-turn').textContent.includes('Changement de cap'));
   assert(settled.movement.turnCount>0);
   await page.selectOption('#field','force');
   await page.waitForFunction(()=>document.querySelector('#plot').getAttribute('aria-label')?.includes('Demande du disque'));
   await page.click('[data-tab=setup]');
   const {head,rows}=await readCSV(page,selector=>page.click(selector));
   const read=(r,k)=>Number(r[head.indexOf(k)].replace(',','.'));
   const turn=rows.filter(r=>read(r,'disque_y_N')>15);
   assert(turn.length>1);
   for(const [k,axis] of ['x','y'].entries()){
    const requested='disque_'+axis+'_N',applied='force_ext_'+axis+'_N';
    near(read(turn[0],requested),turned.measurement.intent[k]);
    near(read(turn.at(-1),applied),read(turn.at(-1),requested));
    assert.equal(rows.at(-1)[head.indexOf(requested)],'');
   }
   assert(read(turn[0],'force_ext_y_N')<read(turn[0],'disque_y_N'));
   await retryGesture(page,state,settled.measurement);
   await page.click('#reset');
   await page.selectOption('#view','side');
   await page.click('#pause');
   await wait(2);
  }
  if(touch){
   await finger('touchStart',.8,.2);
   await wait(settled.time+.15);
   await finger('touchCancel');
   assert.equal(await pad.getAttribute('aria-pressed'),'false');
  }else{
   const before=await state();
   await pad.focus();
   await page.keyboard.down('ArrowLeft');
   // La simulation continue pendant la prise de focus. Mesurer les 250 ms
   // à partir de la touche, comme pour le déplacement du disque à la souris.
   await wait((await state()).time+.25);
   const backwards=await state();
   assert(backwards.feedback?.active&&backwards.feedback.dx<0);
   assert.equal(backwards.camera.yaw,before.camera.yaw);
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
  assert(await page.isVisible('#stance'));
  if(!touch){
   // Saisir le disque avant la pause prévue permet de continuer à marcher.
   await page.click('#stance');
   await wait(.35);
   await pad.focus();
   await page.keyboard.down('ArrowRight');
   await page.waitForFunction(()=>window.__lhMujoco.state.paused||window.__lhMujoco.state.time>2.1);
   const interrupted=await state();
   assert(!interrupted.paused&&interrupted.time>2&&interrupted.measurement?.assist);
   await page.keyboard.up('ArrowRight');
   await page.click('#reset');
   // Le premier appui arrive après le départ. Annuler la demande avant
   // le contact ne doit jamais provoquer de poussée différée.
   await pad.focus();
   await page.keyboard.down('ArrowLeft');
   // Lire le disque et le calque dans la même image. Les pas de
   // rattrapage peuvent atteindre 100 ms avant le prochain rendu.
   const waiting=await page.waitForFunction(()=>{
    const s=window.__lhMujoco.state;
    return s.time>=.10&&document.querySelector('#pad[data-waiting]')&&
     {feedback:s.feedback,measurement:s.measurement};
   });
   assert.deepEqual(await waiting.jsonValue(),{feedback:null,measurement:null});
   await page.keyboard.up('ArrowLeft');
   await wait(1.7);
   assert.equal((await state()).measurement,null);
   await page.click('#reset');
   assert(await page.isChecked('#adaptive-recovery'));
   await page.uncheck('#adaptive-recovery');
   await page.click('#reset');
   assert(!await page.isChecked('#adaptive-recovery'));
   assert(!await page.isChecked('#load-adaptive'));
   assert(!await page.isChecked('#try-adaptive'));
   await page.check('#adaptive-recovery');
   assert(await page.isChecked('#pad-assist'));
   await page.uncheck('#pad-assist');
   await pad.focus();
   await page.keyboard.down('ArrowLeft');
   await wait(.10);
   const direct=await state();
   near(direct.measurement.start,0);
   assert.equal(direct.measurement.assist,false);
   assert(direct.movement.adaptiveRecovery);
   assert(await page.isDisabled('#adaptive-recovery'));
   near(Math.hypot(...direct.recovery.force),35);
   await page.keyboard.up('ArrowLeft');
   await page.click('#reset');
   assert(await page.isChecked('#adaptive-recovery'));
   await page.uncheck('#adaptive-recovery');
   await page.check('#pad-assist');
   await page.focus('#simulation');
  }
  console.log(touch?'Tactile':'Souris et clavier',turned.recovery.stepsTaken,'pas en marche, arrêt debout');
  await checkPull(page,cdp,state,wait);
  await checkLeg(page,cdp,state,wait);
  if(cdp)await cdp.detach();
  await guided(page,touch,state,wait);
  if(!touch){
   const gesture={format:'laboratoire-humain/disque-v1',hz:800,ticks:2400,commands:[[0,35,0],[800,0,35]]};
   await page.goto('about:blank');
   await page.goto(url+'#geste='+encodeURIComponent(JSON.stringify(gesture)));
   await page.waitForSelector('#loaded-gesture:visible');
   assert.equal(await page.getAttribute('#gesture-timepoint','max'),'2400');
   await page.press('#gesture-timepoint','ArrowRight');
   assert.equal(await page.textContent('#gesture-demand'),'35,0 N · 90,0°');
   assert.equal((await state()).steps,0);
   await page.click('#unload-gesture');
   assert(await page.isVisible('#gesture-choices'));
   await page.keyboard.press('Escape');
   assert((await state()).paused);
   await checkGestureTiming(page,url,state);
   await page.goto('about:blank');
   await page.goto(url);
   await checkRecoveryPair(page,state);
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 server.close();
}
