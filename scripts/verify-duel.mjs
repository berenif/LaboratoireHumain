// Exécuter après npm run build. SITE accepte la racine du site publié.
// Aucune écriture de pose ou d'horloge dans le navigateur.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,add,mul} from '../web/dist/engine.js';
import {Decision} from '../web/dist/r29.js';
import {AdaptedStep} from '../web/dist/r30.js';
import {sole,tilt,vec} from '../web/dist/recovery.js';

const out=process.argv[2]||'.sites-runtime/duel-'+Date.now();
fs.mkdirSync(dirname(out),{recursive:true});fs.mkdirSync(out);
const report={passed:false,errors:[],layouts:[],rounds:[]};
const mj=await load(),xml=fs.readFileSync('web/dist/humanoid.xml','utf8');
const digest=pose=>createHash('sha256').update(Float64Array.from(pose)).digest('hex');
const state=p=>p.evaluate(()=>window.__lhDuel.state);
const studio=p=>p.evaluate(()=>window.__lhMujoco.state);
const snap=(p,file)=>p.screenshot({path:join(out,file+'.png'),animations:'disabled'});
const wait=(p,phase)=>p.waitForFunction(phase=>window.__lhDuel?.state?.phase===phase,phase,{timeout:50000});
const traceKey=s=>s.lanes.map(l=>digest(l.pose));
const number=cell=>Number(cell.replace(',','.'));
const save=()=>fs.writeFileSync(join(out,'duel.json'),JSON.stringify(report,null,2)+'\n');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b);
const mission={15:[16,6],27:[23,5],33:[30,4]};

async function download(page,id,expected,extra=false){
 const received=page.waitForEvent('download');await page.click('#'+id);
 const file=await received,name=file.suggestedFilename();
 assert(name.includes('-'+expected.release.tick));
 assert.equal(name.includes('-maintien'),extra);
 await file.saveAs(join(out,name));
 const raw=fs.readFileSync(join(out,name),'utf8');
 assert.equal(raw.charCodeAt(0),0xfeff);
 const records=raw.slice(1).trimEnd().split('\r\n').map(s=>s.split(';'));
 const head=records.shift();
 assert.equal(records.length,expected.tick);assert.equal(new Set(head).size,head.length);
 for(let i=0;i<records.length;i++){
  const row=records[i];assert.equal(row.length,head.length);
  assert.equal(+row[0],i);assert.equal(number(row[1]),i/800);assert.equal(number(row[2]),(i+1)/800);
  assert.equal(row[3],expected.side==='left'?'G':'D');assert.equal(+row[4],expected.cm);
  assert.equal(+row[7],+(i+1===expected.release.tick));assert.equal(+row[8],+expected.release.auto);
  if(extra)for(const label of ['R29','R30'])for(const axis of ['x','y','z']){
   const key=label+'_traction_'+axis+'_N';
   assert.equal(row[head.indexOf('maintien_effort_'+key)],row[head.indexOf(key)]);
  }
 }
 return (i,field)=>{
  const k=head.indexOf(field);assert(k>=0,field);
  const x=records[i][k];return x===''?null:number(x);
 };
}

// Refaire la manche à partir du mouvement de ressort et du seul numéro
// d'intervalle de lâcher. Ne pas importer le jeu pour ce calcul.
function witness(end,k,cell,atelier=false){
 const p=new Physics(mj,xml);p.setMode('balance');
 const c=k?new AdaptedStep(p):new Decision(p,{action:'step'});
 const start=atelier?8000:1600,hand=end.side==='left'?16:13;
 const ramp={15:1120,27:800,33:400}[end.cm],key=k?'R30_':'R29_';
 let anchor,fall=null,other=null,abort=null,quiet=0,flight=null,contact=null;
 const counts=[0,0],origins=[];
 let advance=null,atRelease=null;
 try{
  for(let n=0;n<end.tick;n++){
   if(n===start){
    anchor=p.worldPoint(hand,[0,0,0]);p.beginGrab(hand,anchor);
   }
   if(n>=start&&n<end.release.tick){
    const u=Math.min(1,(n-start)/ramp);
    p.moveGrab(add(anchor,mul([1,0,0],end.cm/100*(u*u*u*(10+u*(6*u-15))))));
   }
   if(n===end.release.tick)p.release();
   const z=[sole(p,10),sole(p,7)],x=[p.data.xpos[30],p.data.xpos[21]];
   c.step();
   const loads=[p.reactions.normalLoads[10]??0,p.reactions.normalLoads[7]??0];
   const angle=tilt(p),speed=Math.hypot(...vec(p.data.subtree_linvel,3));
   if(n>=start){
    if(p.fallen)fall??=n+1;
    if(p.reactions.supportedBodies.some(b=>b!==10&&b!==7))other??=n+1;
    if(c.memory.abort)abort??=n+1;
    if(flight==null)for(let f=0;f<2;f++){
     if(counts[f]===0)origins[f]=x[f];
     if(z[f]>0&&loads[f]<1&&loads[1-f]>=30)counts[f]++;else counts[f]=0;
     if(counts[f]===40)flight=f;
    }
    if(flight!==null&&contact===null){
     if(z[flight]<=0||loads[flight]>=1)contact=n;
     else advance=(x[flight]-origins[flight])*1000;
    }
   }
   quiet=n>=end.release.tick&&Math.min(...loads)>30&&angle<.2&&speed<.03?quiet+1:0;
   if(n+1===end.release.tick)atRelease={advance,force:p.lastForce,air:flight!==null&&contact===null};
   if(cell){
    for(const [name,v] of [['gauche_N',loads[0]],['droite_N',loads[1]],['garde_G_m',z[0]],['garde_D_m',z[1]],
      ['traction_N',p.lastForce],['inclinaison_rad',angle],['vitesse_m_s',speed],['calme_intervalles',quiet]]){
     close(cell(n,key+name),v);
    }
    for(const [i,axis] of ['x','y','z'].entries())close(cell(n,key+'traction_'+axis+'_N'),p.data.xfrc_applied[6*hand+i]);
   }
  }
  const poseSHA=digest([...p.data.qpos,...p.data.qvel]);
  const recovered=quiet>=800&&!fall&&!other&&!abort;
  if(!atelier){
   const lane=end.lanes[k];
   assert.equal(lane.steps,p.steps);assert.equal(lane.resets,1);
   assert.equal(digest(lane.pose),poseSHA);
   assert.equal(lane.fall,fall);assert.equal(lane.abort,abort);assert.equal(lane.other,other);
   assert.equal(end.result.recovered[k],recovered);
   assert.equal(lane.quiet,quiet);close(end.release.forces[k],atRelease.force);
   if(k===1){
    assert.equal(end.release.air,atRelease.air);
    if(atRelease.advance===null)assert.equal(end.release.mm,null);else close(end.release.mm,atRelease.advance);
    const [goal,radius]=mission[end.cm],error=Math.abs(atRelease.advance-goal);
    const ok=atRelease.air&&error<=radius&&recovered&&!end.release.auto;
    assert.equal(end.result.points,ok?100-Math.round(50*error/radius):0);
   }
  }
  return {poseSHA,recovered,fall,quiet,release:atRelease};
 }finally{c.dispose();p.dispose()}
}

async function layout(page,name){
 const {width,height}=page.viewportSize();
 const data=await page.evaluate(()=>{
  const room=document.querySelector('#duel-room'),bad=[];
  if(room.scrollWidth>room.clientWidth+1||room.scrollHeight>room.clientHeight+1)bad.push('débordement');
  const controls=[...room.querySelectorAll('button')].filter(el=>el.offsetWidth);
  for(const el of controls){
   const box=el.getBoundingClientRect();
   const id=el.id||el.textContent;
   if(box.left<-.5||box.top<-.5||box.right>innerWidth+1||box.bottom>innerHeight+1||
      el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)bad.push(id);
   if(!(el.getAttribute('aria-label')||el.textContent.trim()))bad.push('nom absent '+id);
   if(!el.disabled&&!el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))bad.push('masqué '+id);
  }
  const canvases=[...room.querySelectorAll('canvas')].map(c=>[c.clientWidth,c.clientHeight]);
  return {bad,canvases,count:controls.length,backend:window.__lhDuel.state.renderers};
 });
 report.layouts.push({width,height,name,...data});
 await snap(page,name+'-'+width+'x'+height);
 assert.deepEqual(data.bad,[],name+' '+width+'×'+height);
 assert(data.canvases.every(([w,h])=>w>120&&h>95));
}

async function inspect(page,final,withHold){
 const unchanged=async()=>{
  const after=await state(page);
  assert.deepEqual(traceKey(after),traceKey(final));assert.deepEqual(after.result,final.result);
  assert.deepEqual(after.release,final.release);assert.equal(after.tick,final.tick);
 };
 await page.click('#duel-instant');
 let now=await state(page);assert.equal(now.shownTick,final.release.tick);
 await page.click('#duel-compare');await page.waitForSelector('#duel-measures[open]');
 const side=final.side==='left'?'G':'D';
 assert.equal(await page.inputValue('#measure-url'),report.url+'#duel/r30/'+side+'/'+final.cm+'/'+final.release.tick);
 const shareBox=await page.locator('#measure-link').boundingBox(),closeBox=await page.locator('#duel-measures .close').boundingBox();
 assert(shareBox.x+shareBox.width<=closeBox.x,'Le lien et la fermeture doivent avoir des zones tactiles distinctes');
 assert.equal(await page.inputValue('#measure-seek'),String(final.release.tick));
 const name='comparaison-'+page.viewportSize().width;
 await snap(page,name);
 for(const field of ['avance_mm','gauche_N','droite_N','inclinaison_rad','vitesse_m_s','traction_N']){
  await page.selectOption('#measure-field',field);
  const desc=await page.getAttribute('#measure-plot','aria-label');
  assert.match(desc,/R29 .*R30/);assert.doesNotMatch(desc,/NaN|Infinity|undefined/);
 }
 await page.click('#measure-zoom');await page.locator('#measure-seek').press('Home');
 assert.equal(Number(await page.inputValue('#measure-seek')),Math.max(1600,final.release.tick-800)+1);
 await page.locator('#measure-plot').click({position:{x:110,y:95}});
 await page.click('#measure-drop');await page.selectOption('#measure-field','avance_mm');
 await snap(page,name+'-vol');await unchanged();
 if(withHold){
  await page.click('#measure-test');await page.click('#hold-back');
  await page.click('#measure-test');await page.waitForSelector('#hold-outcome:visible',{timeout:45000});
  for(const id of [29,30]){
   assert.equal(await page.textContent('#hold-result-'+id),'Stable');
   assert.equal(await page.textContent('#hold-air-'+id),'0,00 ms');
  }
  await snap(page,name+'-maintien');
  await download(page,'hold-csv',final,true);
  await page.click('#hold-back');await page.click('#measure-test');
  assert(await page.isVisible('#hold-outcome'));await page.click('#hold-back');
  await unchanged();
 }
 await page.click('#measure-show');await wait(page,'review');
 now=await state(page);assert.equal(now.shownTick,final.release.tick);
 await page.click('#duel-replay');
 await page.waitForFunction(t=>window.__lhDuel.state.shownTick>t+30,final.release.tick);
 await page.click('#duel-replay');assert(!(await state(page)).playing);
 await page.locator('#duel-seek').press('Home');
 assert.equal((await state(page)).shownTick,0);
 await unchanged();
}

async function round(page,{cm,side,reason,input,assisted=false,analysis=false}){
 const select=async id=>input==='touch'?page.tap(id):page.click(id);
 const before=await state(page);
 if(before.phase!=='ready')await select('#duel-change');
 await select('[data-hand="'+side+'"]');await select('[data-cm="'+cm+'"]');
 assert.equal((await state(page)).cm,cm);assert.equal((await state(page)).side,side);
 const started=Date.now();
 await select('#duel-start');await wait(page,'run');
 await page.keyboard.press('d');assert.equal((await state(page)).release,null);
 if(assisted){
  await page.waitForFunction(()=>window.__lhDuel.state.tick>400);
  await page.keyboard.press('p');await wait(page,'pause');
  const stop=await state(page);await page.waitForTimeout(150);
  assert.equal((await state(page)).tick,stop.tick);
  await page.keyboard.press('d');await select('#duel-resume');
 }
 await page.waitForSelector('#duel-drop:enabled',{timeout:20000});
 const box=await page.locator('#duel-drop').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 if(reason==='hit'||reason==='miss'){
  await page.waitForFunction(()=>window.__lhDuel.state.lanes[1].air,null,{timeout:30000});
  if(analysis)await snap(page,'vol-'+page.viewportSize().width);
  const [goal,radius]=mission[cm];
  await page.waitForFunction(mm=>window.__lhDuel.state.lanes[1].mm>=mm,reason==='hit'?goal-radius*.56:1);
 }else if(reason==='late')await page.waitForFunction(()=>window.__lhDuel.state.lanes[1].touch!==null,null,{timeout:35000});
 if(reason!=='timeout'){
  if(input==='touch')await page.touchscreen.tap(x,y);
  else if(input==='mouse')await page.mouse.click(x,y);
  else await page.keyboard.press('d');
  assert((await state(page)).release);
  if(assisted){
   const measured=await page.textContent('#duel-value');
   await page.waitForFunction(()=>window.__lhDuel.state.tick>window.__lhDuel.state.release.tick+500);
   await page.keyboard.press('p');await wait(page,'pause');
   assert.equal(await page.textContent('#duel-value'),measured,'La pause doit conserver la visée au lâcher');
   await page.keyboard.press('p');
  }
 }
 await wait(page,'result');
 const final=await state(page);
 const info={cm,side,input,assisted,expected:reason,release:final.release,result:final.result,elapsed:Date.now()-started};
 report.rounds.push(info);save();console.log(cm,side,input,final.release.tick,final.result.reason,final.result.points);
 assert.equal(final.result.reason,reason);assert.equal(final.assisted,assisted);
 assert.equal(final.tick,final.release.tick+2400);assert.equal(final.release.auto,reason==='timeout');
 if(assisted)assert(!final.record);
 if(reason==='hit'&&!assisted)assert(final.best>=final.result.points);
 if(analysis)await layout(page,'bilan');
 const cell=await download(page,'duel-csv',final);
 info.witness=[0,1].map(k=>witness(final,k,cell));
 if(analysis)await inspect(page,final,true);
 return info;
}

async function replays(page){
 // Intercepter uniquement le presse-papiers de la page de test.
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){
   if(window.blockCopy)throw Error('Copie indisponible');
   window.testCopy=value;
  }}});
 });
 const link=report.url+'#duel/r30/G/33/3360';
 await page.goto(report.url+'?test=1#duel/r30/G/33/3360');
 await wait(page,'result');
 const final=await state(page);
 assert(final.shared&&!final.record&&!final.best);
 assert.equal(final.release.tick,3360);assert.equal(final.result.points,69);
 assert.deepEqual(final.result.recovered,[false,true]);
 const refs=JSON.parse(fs.readFileSync('docs/evidence/r30-A.json')).measures;
 assert.deepEqual(traceKey(final),['A31-R29','A31-R30'].map(id=>refs.find(m=>m.id===id).final));
 assert.deepEqual(await page.evaluate(async()=>{
  const {dec}=await import('./inspector.js');
  return [dec(-.002,1),dec(-.08,1),dec(-.001,0),dec(NaN,2)];
 }),['0,0','-0,1','0','—']);
 await snap(page,'lien-A31');await page.click('#duel-compare');
 assert.equal(await page.inputValue('#measure-url'),link);
 await page.click('#measure-link');
 await page.waitForFunction(()=>window.testCopy);
 assert.equal(await page.evaluate(()=>window.testCopy),link);
 await page.evaluate(()=>{window.blockCopy=true});
 await page.click('#measure-link');await page.waitForSelector('#measure-url:visible');
 assert.equal(await page.evaluate(()=>document.activeElement.value),link);
 await page.keyboard.press('Escape');
 await page.click('#duel-change');await wait(page,'ready');
 assert.equal(new URL(page.url()).hash,'#duel');assert(!(await state(page)).shared);

 // Recalculer une manche jouée au toucher, hors d’un instant prédéfini.
 const original=report.rounds.find(r=>r.side==='right'&&r.cm===27);
 const tick=original.release.tick;
 await page.goto(report.url+'#duel/r30/D/27/'+tick);
 await wait(page,'result');
 const replay=await state(page);
 assert.deepEqual(replay.result,original.result);assert.deepEqual(replay.release,original.release);
 assert.deepEqual(traceKey(replay),original.witness.map(w=>w.poseSHA));
 assert(replay.shared&&!replay.record&&!replay.best);
 const before=fs.readFileSync(join(out,'duel-droite-27cm-'+tick+'.csv'));
 const received=page.waitForEvent('download');await page.click('#duel-csv');
 const file=await received;
 assert(before.equals(fs.readFileSync(await file.path())),'Le CSV rejoué doit être identique');
 await page.click('#duel-again');await wait(page,'run');
 assert(!(await state(page)).shared);assert.equal(new URL(page.url()).hash,'#duel');
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.__lhDuel.state);

 await page.goto(report.url+'#duel/r30/G/33/5201');await wait(page,'ready');
 await page.click('#duel-center');
 assert.equal(await page.textContent('#duel-message'),'Lien non reconnu');
 assert.equal((await state(page)).tick,0);
 await page.goto(report.url+'#duel/r30/D/15/5200');await wait(page,'rebuild');
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.__lhDuel.state&&!location.hash);
 await page.goto(report.url+'#duel/r30/D/15/5200');await wait(page,'result');
 const late=await state(page);
 assert(late.release.auto&&late.shared&&!late.record);assert.equal(late.result.reason,'timeout');
 report.replays={A31:traceKey(final),manual:tick,csvIdentical:true,automatic:late.release.tick};
}

async function atelier(page){
 await page.click('#duel-exit');
 await page.waitForFunction(()=>!window.__lhDuel.state&&!location.hash);
 assert(!page.url().includes('#duel'));
 await page.click('#reset');
 const start=await studio(page);
 await page.click('#scenarios');await page.click('#adaptive-test');
 // Localiser la commande pendant la traction. Le contrôle automatique
 // de stabilité d’un sélecteur peut dépasser la fenêtre de 400 ms.
 await page.waitForFunction(()=>window.__lhMujoco.state.time>10.2,null,{timeout:60000});
 const box=await page.locator('#pause').boundingBox();
 assert(box&&box.width>0&&box.height>0);
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);
 await page.waitForFunction(()=>window.__lhMujoco.state.time>11.8,null,{timeout:60000});
 await page.mouse.click(x,y);
 const pulled=await studio(page);assert(pulled.grab&&pulled.paused&&pulled.force>0);
 assert(pulled.time>11.8&&pulled.time<=12.2+1e-8);
 report.pauseTime=pulled.time;
 await page.keyboard.press('j');await wait(page,'ready');await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__lhDuel.state&&!location.hash);
 const restored=await studio(page);
 for(const key of ['steps','qpos','qvel','grab','force','paused'])assert.deepEqual(restored[key],pulled[key]);
 await page.click('#pause');
 await page.waitForFunction(()=>window.__lhMujoco.state.paused&&window.__lhMujoco.state.time>15.99,null,{timeout:45000});
 const end=await studio(page);
 assert.equal(end.steps-start.steps,12800);assert(!end.fallen&&!end.failed);
 const ref=witness({side:'left',cm:33,tick:12800,release:{tick:9760}},1,null,true);
 assert.equal(digest([...end.qpos,...end.qvel]),ref.poseSHA);
 assert.equal(await page.inputValue('#mode'),'r30');
 await snap(page,'atelier-r30');report.atelier=ref;
}

let server,browser,page;
try{
 report.url=process.env.SITE;
 if(!report.url){
  server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
   {stdio:['ignore','pipe','inherit'],windowsHide:true});
  report.url=await new Promise((ok,no)=>{
   server.stdout.once('data',d=>ok(String(d).trim().split(' ').at(-1)));
   server.once('error',no);server.once('exit',code=>no(Error('Serveur arrêté, code '+code)));
  });
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 report.chromium=browser.version();
 const sizes=[[1920,1080],[1366,768],[1024,768],[768,1024],[320,568],[360,800],[568,320],[667,375],[844,390],[390,844],[1440,900]];
 for(const [width,height] of sizes){
  const mobile=width<=768||height<500;
  page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'fr-FR',deviceScaleFactor:width===360?2:1,
   reducedMotion:width===360?'reduce':'no-preference'});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.url()+' '+r.status())});
  page.setDefaultTimeout(20000);
  await page.goto(report.url+(width===1440?'':'#duel'));
  if(width===1440){
   await page.waitForSelector('#duel:enabled');
   await page.click('#step');await page.waitForFunction(()=>window.__lhMujoco.state.time>0);
   await page.keyboard.press('j');
  }
  await wait(page,'ready');await page.evaluate(()=>document.fonts.ready);
  const start=await studio(page);
  assert(start.paused);
  await layout(page,'depart');
  if(width===390||width===1440){
   await page.click('#duel-help');await page.waitForSelector('#duel-rules[open]');
   await page.keyboard.press('Escape');await wait(page,'ready');
   const canvas=await page.locator('#lane-30').boundingBox();
   await page.mouse.move(canvas.x+60,canvas.y+55);await page.mouse.down();
   await page.mouse.move(canvas.x+123,canvas.y+70,{steps:4});await page.mouse.up();
   const {cameras}=await state(page);assert.deepEqual(cameras[0],cameras[1]);assert.notEqual(cameras[0].yaw,.78);
   await page.click('#duel-center');assert.equal((await state(page)).cameras[0].yaw,.78);
  }
  if(width===320)await round(page,{cm:15,side:'left',input:'touch',reason:'early'});
  if(width===844)await round(page,{cm:15,side:'right',input:'touch',reason:'hit',assisted:true});
  if(width===390)await round(page,{cm:27,side:'right',input:'touch',reason:'hit',analysis:true});
  if(width===1440){
   await round(page,{cm:33,side:'left',input:'key',reason:'hit',analysis:true});
   const best=(await state(page)).best;
   await page.click('#duel-again');await wait(page,'run');
   assert.equal((await state(page)).best,best);
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.__lhDuel.state);
   await page.click('#duel');await wait(page,'ready');
   await round(page,{cm:33,side:'right',input:'mouse',reason:'hit'});
   await round(page,{cm:27,side:'left',input:'mouse',reason:'miss'});
   await round(page,{cm:15,side:'left',input:'key',reason:'late'});
   await round(page,{cm:33,side:'left',input:'none',reason:'timeout'});
   assert.equal((await state(page)).best,best);
  }
  const after=await studio(page);
  for(const key of ['steps','qpos','qvel','grab','force','paused'])assert.deepEqual(after[key],start[key]);
  if(width===1440)await atelier(page);
  else{
   await page.click('#duel-exit');
   await page.waitForFunction(()=>!window.__lhDuel.state);
   await page.waitForSelector('#duel:enabled');
  }
  await page.close();page=null;save();
 }
 page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'fr-FR'});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)report.errors.push(r.url()+' '+r.status())});
 await replays(page);
 assert.deepEqual(report.errors,[]);report.passed=true;
} catch(error){
 report.failure=String(error.stack||error);
 if(page&&!page.isClosed())await snap(page,'erreur').catch(()=>{});
 throw error;
} finally {
 save();await browser?.close();server?.kill();
}
console.log('Duel validé',report.layouts.length,'vues',report.rounds.length,'manches, liens de relecture et atelier R30');
