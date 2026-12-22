// Même parcours sur web/dist et sur le site publié. Le pont de l'atelier
// sert uniquement à lire l'état du mannequin entre deux gestes.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

async function checkSwitch(page){
  const state=()=>page.evaluate(()=>{
    const {controller,profile,paused,failed,steps,resets,qpos,qvel}=window.__lhMujoco.state;
    return {controller,profile,paused,failed,steps,resets,qpos,qvel};
  });
  assert.equal(await page.inputValue('#live-body'),'compact');
  await page.selectOption('#live-body','reference');
  const start=await state(),toggle=page.locator('#human-coordination');
  assert(start.paused&&!start.failed&&start.steps===0);
  assert(await toggle.isChecked());
  assert.equal(start.controller,'GuidedBalance');
  assert(start.profile);

  // Après la réception, une remise à zéro intempestive changerait la pose.
  await page.click('#stance');
  await page.waitForFunction(()=>{
    const s=window.__lhMujoco.state;
    return s.paused&&s.steps>0;
  });
  const rest=await state();
  assert.equal(rest.steps,1600);
  assert.notDeepEqual(rest.qpos,start.qpos);
  await toggle.uncheck();
  assert.deepEqual(await state(),{...rest,controller:'Balance',profile:null});
  await toggle.check();
  assert.deepEqual(await state(),rest);
  console.log('Démarrage guidé et aller-retour au témoin à 2 s sans changer la pose ni les vitesses');
  return start.profile;
}

async function openComparison(page){
  await page.click('[data-tab=analysis]');
  await page.click('#compare-coordination');
  await page.locator('#coordination-ab[open]').waitFor();
}

async function simulate(page){
  await page.click('#ab-start');
  // Le bouton redevient actif aussi en cas d'erreur. Afficher alors le diagnostic.
  await page.locator('#ab-start:enabled').waitFor({timeout:180000});
  assert(await page.isVisible('#ab-controls'),await page.textContent('#ab-status'));
  const cells=label=>page.locator('#ab-results tr').filter({hasText:label}).locator('td').allTextContents();
  assert.deepEqual(await cells('Course · erreur CMU'),['Insuffisant','Insuffisant']);
  assert.deepEqual(await cells('Critères d’arrêt'),['Atteints','Atteints']);
  return cells('Marche · erreur CMU');
}

async function checkCurves(page){
  await page.click('#ab-joints summary');
  const curves=page.locator('#ab-plot polyline');
  await curves.first().waitFor();
  const points=()=>curves.evaluateAll(lines=>lines.map(line=>line.getAttribute('points')));
  const initial=await points();
  assert.equal(initial.length,3,'A, B et moyenne CMU');
  for(const line of initial){
    const samples=line.split(' ');
    assert.equal(samples.length,101);
    for(const sample of samples){
      const xy=sample.split(',').map(Number);
      assert(xy.length===2&&xy.every(Number.isFinite));
    }
  }
  assert.equal(await page.locator('#ab-axis option').count(),21);
  await page.selectOption('#ab-axis','left_hip_y');
  const hip=await points();
  assert.notDeepEqual(hip,initial);
  await page.selectOption('#ab-cycle',{index:1});
  assert.notDeepEqual(await points(),hip);
  await page.click('#ab-jump');
  const instant=await page.inputValue('#ab-scrub');
  const label=await page.textContent('#ab-cycle-info');
  assert(label.startsWith('A à '+Number(instant).toFixed(2).replace('.',',')+' s'),label);
  console.log('Trois courbes de 101 points, changement d’axe et de foulée, relecture à la pose du pied');
}

async function downloadPair(page){
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#ab-export')]);
  const buffer=await readFile(await file.path());
  return {name:file.suggestedFilename(),mimeType:'application/json',buffer};
}

function withoutTimings(pair){
  return {...pair,results:pair.results.map(({stepMs,...report})=>report)};
}

async function checkPair(page,profile){
  await openComparison(page);
  await page.selectOption('#ab-input','example');
  const displayed=await simulate(page);
  await checkCurves(page);
  const file=await downloadPair(page),pair=JSON.parse(file.buffer);
  assert.equal(pair.format,'laboratoire-humain/coordination-v1');
  assert.deepEqual([pair.tape.hz,pair.tape.onset,pair.tape.end],[800,1600,14400]);
  assert.deepEqual(pair.results.map(r=>r.controller),['Balance','GuidedBalance']);
  const [a,b]=pair.results;
  assert.equal(a.coordination.activeTicks,0);
  assert.equal(b.profile,profile);
  assert(b.coordination.activeTicks>0);
  for(const r of pair.results){
    assert(r.complete&&r.stop.passed&&r.behaviour.falls===0);
    assert(r.human.walk.sufficient&&!r.human.run.sufficient);
  }
  assert.deepEqual(displayed,pair.results.map(r=>
    (r.human.walk.rmseRad*180/Math.PI).toFixed(1).replace('.',',')+'°'));
  console.log('Marche',displayed.join(' / '),'· Course insuffisante · Guidage actif sur',b.coordination.activeTicks,'intervalles');

  // Repartir d'une page neuve pour exclure toute réutilisation de la paire en mémoire.
  await page.reload();
  await page.locator('#pad:enabled').waitFor();
  await openComparison(page);
  await page.selectOption('#ab-input','file');
  assert(await page.isDisabled('#ab-start'));
  await page.locator('#ab-file').setInputFiles(file);
  await page.locator('#ab-start:enabled').waitFor();
  assert.deepEqual(await simulate(page),displayed);
  const replay=JSON.parse((await downloadPair(page)).buffer);
  assert.deepEqual(withoutTimings(replay),withoutTimings(pair));
  console.log('Export et réimportation A/B · commandes et bilans identiques hors temps de calcul');
}

let server,browser;
try{
  let url=process.env.SITE;
  if(!url){
    server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0','/LaboratoireHumain/'],
      {stdio:['ignore','pipe','inherit']});
    url=await new Promise((resolve,reject)=>{
      server.once('error',reject);
      server.once('exit',code=>reject(Error('Arrêt du serveur local, code '+code)));
      server.stdout.once('data',data=>resolve(String(data).trim().split(' ').at(-1)));
    });
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1366,height:900},locale:'fr-FR'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+response.url())});
  await page.goto(url+'#pause=1');
  await page.locator('#pad:enabled').waitFor();
  const profile=await checkSwitch(page);
  await checkPair(page,profile);
  assert.deepEqual(errors,[]);
}finally{
  server?.kill();
  await browser?.close();
}
