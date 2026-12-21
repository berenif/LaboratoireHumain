// Parcours GetUp/SLOW depuis l'entrée fournie. Lancer après npm run build.
// CHROMIUM_PATH facultatif. GETUP_PROOFS peut désigner un dossier neuf.
// Aucun checkpoint, aucune archive supplémentaire, aucun changement de commande.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright';

const out=process.env.GETUP_PROOFS;
if (out) mkdirSync(out);
const checksum=state=>createHash('sha256').update(Float64Array.from(state)).digest('hex');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8, a+' ≠ '+b);
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
  {stdio:['ignore','pipe','inherit']});
const report={passed:false,errors:[]};
let browser,page;

async function observe() {
  // Les sondes ne changent ni les données MuJoCo ni les décisions. Elles
  // comptent les appels après l'unique restauration initiale déclarée.
  const {GetUpCycle}=await import('./local-getup/cycle.js');
  const snapshot=GetUpCycle.prototype.snapshot;
  let world, current, expected, last, pending=0;
  const checks=window.studioChecks={
    native:0, steps200:0, steps800:0, pushes:0, sets:0, resets:0, samples:0, handoff:null, final:null
  };
  const require=(ok,reason)=>{if(!ok) throw Error(reason)};
  function watch(p) {
    world=p;
    const mj=p.mj;
    const pose=()=>[p.data.time,...p.data.qpos,...p.data.qvel];
    last=pose();
    for (const [fn,counter] of [['mj_resetData','resets'],['mj_setState','sets']]) {
      const wrapped=mj[fn];
      mj[fn]=(...args)=>{++checks[counter];return wrapped(...args)};
    }
    const step=mj.mj_step2;
    const spec=mj.mjtState.mjSTATE_INTEGRATION.value;
    require(mj.mj_stateSize(p.model,spec)===233,'Taille du vecteur natif');
    const buffer=new mj.DoubleBuffer(233);
    const raw=window.studioRaw=new Float64Array(14200*233);
    mj.mj_step2=(model,data)=>{
      const n=checks.native;
      require(model===p.model && data===p.data,'Monde différent');
      require(pose().every((v,i)=>v===last[i]),'Pose ou temps modifiés entre deux intégrations');
      const dt=n<400 ? .005 : .00125;
      require(model.opt.timestep===dt,'Cadence inattendue');
      const push=n>=11000 && n<11120;
      require(data.xfrc_applied.every((v,i)=>v===(push && i===6 ? 15 : 0)),'Effort hors fenêtre');
      if(push) checks.pushes++;
      const result=step(model,data);
      require(Math.abs(data.time-last[0]-dt)<1e-10,'Temps non continu');
      last=pose();
      mj.mj_getState(model,data,buffer,spec);
      raw.set(buffer.GetView(),n*233);
      if(n===14199) buffer.delete();
      checks.native++;
      if(n<400) checks.steps200++; else checks.steps800++;
      return result;
    };
  }
  GetUpCycle.prototype.snapshot=function() {
    if(!world) watch(this.p);
    require(this.p===world,'Monde remplacé pendant le scénario');
    current=this;
    return snapshot.call(this);
  };
  window.readCycle=()=>({
    vector:current.stateVector(),step:world.steps,resets:world.resets,force:world.lastForce,
    push:world.push && {...world.push},ticks:current.ticks,applied:current.pushAppliedTicks??0,
    samples:checks.samples,native:checks.native
  });
  const clickPause=()=>queueMicrotask(()=>{
    const button=document.querySelector('#pause');
    require(!button.disabled,'Pause non disponible');
    button.click();
  });
  window.__lhGetupAudit=message=>{
    const {kind,summary}=message;
    if(kind==='reserve') {
      require(pending===0 && message.ticks===current.ticks,'Décision en double');
      pending=message.pending;
      return;
    }
    require(checks.native===world.steps && !checks.sets && !checks.resets,'Restauration intermédiaire');
    if(kind==='start'){
      expected=message.row.t;
      if(summary.continuation){
        require(checks.native===10200 && !summary.restoredExact && !message.identities.checkpoint,
          'Reprise SLOW hors du monde vivant');
        require(message.initialState.length===233 && message.initialState.every((x,i)=>x===checks.handoff[i]),
          'Raccord incomplet');
        checks.continuous=true;
      }
    }
    if(kind==='sample'){
      require(pending===(checks.native<=400 ? 5 : 20),'Fenêtre de décision invalide');
      pending=0;
      ++checks.samples;
      expected+=.025;
      require(Math.abs(message.row.t-expected)<1e-8,'Horloge des échantillons');
      // Le bouton est activé après la décision, avant la prochaine intégration.
      if(checks.native===100 || checks.native===11040) clickPause();
    }
    if(kind==='final') {
      require(message.state.length===233 && pending===0,'État final non complet');
      checks[summary.continuation ? 'final' : 'handoff']=message.state;
    }
  };
}

try {
  const url=await new Promise((ok,no)=>{
    server.once('error',no);
    server.stdout.once('data',data=>ok(String(data).trim().split(' ').at(-1)));
    server.once('exit',code=>no(Error('Serveur arrêté, code '+code)));
  });
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  report.chromium=browser.version();
  page=await browser.newPage({viewport:{width:1366,height:768}});
  page.setDefaultTimeout(15000);
  const resources=[];
  page.on('pageerror',err=>report.errors.push(err.message));
  page.on('response',response=>{
    if(!response.ok()) report.errors.push(response.url()+' · '+response.status());
    resources.push(response.url());
  });
  const photo=async name=>{if(out) await page.screenshot({path:join(out,name+'.png')})};
  const state=()=>page.evaluate(()=>window.__lhMujoco.state);
  const cycle=()=>page.evaluate(()=>window.readCycle());
  const click=id=>page.click('#'+id);
  const wait=async n=>{
    await page.waitForFunction(target=>{
      const s=window.__lhMujoco.state;
      return s.failed || (s.steps>=target && !document.getElementById('reset').disabled && s.paused);
    },n,{timeout:120000});
    const s=await state();
    assert(!s.failed,await page.textContent('#error'));
    assert.equal(s.steps,n);
    assert.equal(s.resets,1);
    assert(!s.grab && !s.recovery && !s.replay);
    assert(await page.isDisabled('#mode') && await page.isDisabled('#apply'));
    return s.getup;
  };
  await page.goto(url+'#pause=1');
  await page.waitForSelector('#pause:enabled');
  assert(!resources.some(s=>s.includes('getup-assets')));
  const initial=await state();
  report.renderer=initial.renderer;
  assert(initial.paused && !initial.getup && initial.steps===0);
  await page.evaluate(observe);
  await click('scenarios');
  await click('getup-start');
  await wait(100);
  await photo('chute');
  const first=await cycle();
  close(first.vector[0],8.75);
  await click('step');
  await wait(105);
  close((await cycle()).vector[0]-first.vector[0],.025);
  await click('pause');
  await page.waitForFunction(()=>window.__lhMujoco.state.steps>=3500,null,{timeout:45000});
  await photo('relevage');
  const g=await wait(10200);
  assert(g.done && g.rateChangePreservedFullState && g.observedHold);
  assert.equal(g.passiveTicks,400);
  assert.equal(g.slowTicks,9800);
  assert.equal(g.calmSamples,85);
  close(g.receptionTime,18.85);
  assert.equal(g.nonfootSamples,0);
  assert.equal(g.newFlightSamples,0);
  assert(g.maxTorqueRatio<=1 && g.maxTorqueErrorNm<=2e-4);
  assert.deepEqual(g.transitions.map(x=>x.phase),['SLOW-moving','SLOW-holding']);
  const handoff=await cycle();
  close(handoff.vector[0],22.5);
  await photo('reception');
  assert(await page.isEnabled('#getup-continue'));
  assert.deepEqual(await cycle(),handoff);
  report.getup={steps:g.ticks,passive:g.passiveTicks,slow:g.slowTicks,calmSeconds:g.calmSeconds,
    reception:g.receptionTime,torqueRatio:g.maxTorqueRatio,terminalSHA256:checksum(handoff.vector)};
  await click('getup-continue');
  const paused=await wait(11040);
  assert(paused.continuation && !paused.restoredExact && paused.pushAppliedTicks===40);
  const pulse=await cycle(), camera=(await state()).camera;
  close(pulse.vector[0],23.55);
  close(pulse.push.remaining,.1);
  assert.equal(pulse.force,15);
  await photo('pause-poussee');
  await click('zoom-in');
  assert.notDeepEqual((await state()).camera,camera);
  await click('camera-reset');
  await page.waitForTimeout(200);
  assert.deepEqual(await cycle(),pulse,'Caméra ou pause ayant modifié la poussée');

  // La lecture d'images passées doit conserver jusqu'au dernier état natif.
  await page.locator('#scrub').press('Home');
  await page.waitForFunction(()=>window.__lhMujoco.state.replay && document.querySelector('#status').textContent==='Relecture');
  assert.equal(await page.textContent('#status'),'Relecture');
  close((await state()).shownTime,8.25);
  await click('step');
  await page.waitForFunction(()=>window.__lhMujoco.state.shownTime>8.26);
  close((await state()).shownTime,8.275);
  await click('pause');
  await page.waitForFunction(()=>window.__lhMujoco.state.shownTime>8.45);
  await click('pause');
  assert(await page.isDisabled('#getup-continue'));
  assert.deepEqual(await cycle(),pulse,'Relecture ayant modifié le monde vivant');
  await photo('relecture');
  await click('live');
  await page.waitForFunction(()=>!window.__lhMujoco.state.replay);
  close((await state()).shownTime,23.55);
  assert.deepEqual(await cycle(),pulse,'Retour au direct ayant modifié le monde');
  await click('pause');
  const slow=await wait(14200);
  assert(slow.continuation && slow.completedWindow && slow.observedHold && !slow.restoredExact);
  assert.equal(slow.pushAppliedTicks,120);
  close(slow.pushStartedAt,23.5);
  close(slow.pushEndedAt,23.65);
  close(slow.calmSeconds,3.3);
  assert(slow.maxTorqueRatio<=1 && slow.maxTorqueErrorNm<=2e-4);
  assert(await page.isDisabled('#step') && await page.isDisabled('#getup-continue'));
  const final=await cycle();
  close(final.vector[0],27.5);
  assert(!final.push && final.force===0);
  await photo('fin');
  await click('pause');
  await page.waitForFunction(()=>window.__lhMujoco.state.replay && document.querySelector('#status').textContent==='Relecture');
  await click('live');
  await page.waitForTimeout(150);
  assert.deepEqual(await cycle(),final,'État final non figé');
  const {handoff:head,final:tail,...trace}=await page.evaluate(()=>window.studioChecks);
  assert.deepEqual(head,handoff.vector);
  assert.deepEqual(tail,final.vector);
  assert.deepEqual(trace,{native:14200,steps200:400,steps800:13800,pushes:120,sets:0,resets:0,samples:770,continuous:true});
  assert(!resources.some(s=>s.includes('final-state.json')));
  report.trace=trace;
  const digest=await page.evaluate(async()=>Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256',window.studioRaw))));
  // Référence 05f5bf1, Chromium 143.0.7499.4. SHA-256 de la concaténation
  // des 14 200 états mjSTATE_INTEGRATION (233 Float64 LE après mj_step2).
  report.trajectorySHA256=Buffer.from(digest).toString('hex');
  assert.equal(report.trajectorySHA256,'6ec0cc4d927ad03c70f9ed9bd35c87afa1f107b823391506b1bccd686504ae0b',
    'Trajectoire GetUp/SLOW différente du parcours navigateur à 05f5bf1');
  report.slow={steps:slow.ticks,pushTicks:slow.pushAppliedTicks,pauseAtTick:pulse.step,pauseDuringPulse:pulse.applied,
    secondsRemaining:+pulse.push.remaining.toFixed(3),calmSeconds:slow.calmSeconds,
    torqueRatio:slow.maxTorqueRatio,finalSHA256:checksum(final.vector)};
  assert.equal(report.getup.terminalSHA256,'4d046a98429eb7e4c1342fc79c90812f4db90b782d9a5c5e9a3e63a321ec298e');
  assert.equal(report.slow.finalSHA256,'64226697c8810599e07a2ccf9a9358a5a1f74be04eb678f6a4da48a692345258');
  report.replayFrozen=true;

  await click('export');
  const download=page.waitForEvent('download');
  await click('csv');
  const csv=readFileSync(await (await download).path(),'utf8').trim().split(/\r?\n/);
  const fields=csv.shift().split(';');
  const series=key=>csv.map(line=>{
    const v=line.split(';')[fields.indexOf(key)];
    assert(v && Number.isFinite(Number(v.replace(',','.'))),key);
    return Number(v.replace(',','.'));
  });
  assert.equal(csv.length,771);
  const times=series('temps_s');
  times.forEach((value,i)=>close(value,8.25+i*.025));
  const forces=series('force_ext_N');
  forces.forEach((f,i)=>assert.equal(f,i>610 && i<=616 ? 15 : 0));
  report.exportedFrames=csv.length;
  await click('reset');
  await page.waitForFunction(()=>!window.__lhMujoco.state.getup);
  const reset=await state();
  assert(reset.paused && !reset.failed && !reset.replay && reset.resets===2);
  assert.deepEqual(reset.qpos,initial.qpos);
  assert.deepEqual(reset.qvel,initial.qvel);
  assert.deepEqual(report.errors,[]);
  report.explicitReset=true;
  report.passed=true;
} catch(error) {
  report.failure=error.message;
  if(out && page) await page.screenshot({path:join(out,'error.png')}).catch(()=>{});
  process.exitCode=1;
  console.error(error);
} finally {
  await browser?.close();
  server.kill();
  console.log(JSON.stringify(report,null,2));
}
