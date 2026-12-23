import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {PerformanceLog} from '../../web/dist/mobile-performance.js';

const {values,positionals}=parseArgs({allowPositionals:true,options:{
  browser:{type:'string',default:'chromium'}
}});
assert(['chromium','webkit'].includes(values.browser));
const disk=values.browser==='webkit';
const browser=disk?await webkit.launch({executablePath:webkit.executablePath()}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
  const [path='outputs/p2.html',out]=positionals;
  if(out)mkdirSync(out,{recursive:true});
  const url=disk?pathToFileURL(resolve(path)).href:'http://localhost/p2.html';
  const requests=[],errors=[];
  async function openReport(width,height,hash=''){
    // Dans WebKit, setOffline bloque aussi File.text() sur les fichiers
    // choisis. Ouvrir le HTML sur disque et interdire tout accès HTTP.
    const tab=await browser.newPage({offline:!disk,viewport:{width,height}});
    requests.length=0;
    tab.on('pageerror',err=>errors.push(err.message));
    tab.on('request',req=>requests.push(req.url().split('#')[0]));
    await tab.route(/^https?:/,r=>!disk&&r.request().url()===url?
      r.fulfill({path,contentType:'text/html;charset=utf-8'}):r.abort());
    await tab.goto(url+hash);
    return tab;
  }
  let page=await openReport(1366,900);
  const check=async name=>{
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[url]);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(out)await page.screenshot({path:out+'/'+name+'.png',fullPage:true});
  };
  const csv=async expected=>{
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#save')]);
    const text=readFileSync(await download.path(),'utf8');
    assert.equal(text.trimEnd().split('\r\n').length,1+expected);
    return text;
  };
  await check('corps');
  await csv(84);
  await page.check('#failures');
  await csv(8);
  await page.selectOption('#body','short');
  await csv(3);
  await page.selectOption('#body','heavy');
  assert(await page.isDisabled('#save'));
  assert.match(await page.innerText('#results [role="status"]'),/Échecs seuls/);
  await page.locator('button.rail').first().press('Enter');
  assert.equal(await page.inputValue('#body'),'reference');
  assert(!await page.isChecked('#failures'));
  assert.equal(await page.locator('#body:focus').count(),1);
  assert.equal(await page.locator('table[aria-label="Marches"] tbody tr').count(),12);
  await page.click('[href="#v4"]');
  await page.waitForSelector('#delta');
  assert.match(await page.title(),/^Correction V4/);
  await check('v4');
  await csv(24);
  await page.selectOption('#delta','worse');
  await csv(8);
  await page.click('[href="#v5"]');
  await page.waitForSelector('#hand');
  assert(await page.isDisabled('#variant'));
  await check('v5');
  await page.selectOption('#hand','16');
  await page.selectOption('#pull','13');
  assert.match(await csv(6),/13,4,2560,16/);
  await page.setViewportSize({width:360,height:780});
  await check('petit');
  await page.selectOption('#split','development');
  await page.selectOption('#variant','short');
  await check('transfert');
  assert.match(await page.textContent('#results'),/3,65 cm · manqué/);
  assert.match(await page.textContent('#results'),/9 pas · 11,55 cm · manqué/);
  const comparison=await csv(42);
  assert.match(comparison,/8,0,2400,16/);
  assert.match(comparison,/"transfer","legs"/);
  await page.selectOption('#pull','12');
  assert.equal(await page.locator('table[aria-label^="Même main"] .warn').count(),1);
  await page.selectOption('#split','validation');
  assert.equal(await page.inputValue('#variant'),'reference');
  await csv(6);
  await page.click('[href="#mobile"]');
  await page.waitForSelector('#files');
  assert(await page.isDisabled('#save'));
  await check('emulation');
  assert.match(await page.textContent('#results'),/9,02/);
  // Chromium limite les téléchargements en rafale dans une même page.
  // Après les huit CSV des études, vérifier l'accès direct aux relevés
  // dans une page neuve et y télécharger les cinq CSV de la mesure mobile.
  await page.close();
  page=await openReport(360,780,'#mobile');
  await page.waitForSelector('#files');
  assert(await page.isDisabled('#save'));
  await page.click('#examples');
  assert.equal(await page.locator('#run option').count(),4);
  await page.selectOption('#run','0');
  await page.setViewportSize({width:320,height:640});
  await check('exemples');
  assert.match(await page.textContent('#results'),/550,7/);
  assert.match(await csv(24),/émulation tactile/);
  await page.setInputFiles('#files',{name:'incomplet.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await page.waitForSelector('#problem:not(:empty)');
  assert.equal(await page.inputValue('#run'),'0');
  assert.equal(await page.locator('#files:focus').count(),1);
  await page.click('#clear');
  assert.equal(await page.locator('#files:focus').count(),1);
  await page.setInputFiles('#files',['chromium-walk','webkit-rise'].map(name=>
    'docs/evidence/p2/mobile/'+name+'.json'));
  await page.waitForSelector('#run');
  assert.equal(await page.locator('#run option').count(),2);
  await csv(12);
  await page.click('#clear');
  // Intervalles modifiés uniquement dans ce test. Les deux relevés incomplets
  // et celui d'une autre commande restent visibles, hors de la médiane.
  const sample=JSON.parse(readFileSync('docs/evidence/p2/mobile/chromium-walk.json'));
  const batch=[1,1.6,1.2,2,2.1,2.2].map((scale,i)=>{
    const r=structuredClone(sample);
    for(const frame of r.frames)frame.intervalMS*=scale;
    if(i===3)r.omittedInputs++;
    if(i===4)r.controller='Balance';
    if(i===5)r.benchmark.issues.push('pause');
    return {name:'passage-'+i+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(r))};
  });
  await page.setInputFiles('#files',batch);
  const medians=page.locator('table[aria-label="Médianes"] tbody');
  await medians.waitFor();
  assert.equal(await medians.locator('tr').count(),1);
  assert.equal(await medians.locator('th').textContent(),'1, 2, 3');
  assert.equal(await medians.locator('td').nth(2).textContent(),'8,7');
  assert.match(await csv(36),/physicsHz,readyMS,prepareMS/);
  // Réimporter sous un autre nom ne change ni l'effectif ni la médiane.
  await page.setInputFiles('#files',{...batch[0],name:'copie.json'});
  await page.getByText('Doublon du relevé 1',{exact:true}).waitFor();
  assert.equal(await medians.locator('th').textContent(),'1, 2, 3');
  assert.equal(await medians.locator('td').nth(2).textContent(),'8,7');
  assert.match(await csv(42),/7,.*Doublon du relevé 1/);
  await page.click('#clear');
  await page.setInputFiles('#files',[batch[0],{...batch[0],name:'copie.json'},batch[1]]);
  await page.getByText('Doublon du relevé 1',{exact:true}).waitFor();
  assert.equal(await medians.count(),0);
  await page.click('#clear');
  // Une petite fixture synthétique vérifie le recalcul, jamais le débit d'une machine.
  const log=new PerformanceLog(0);
  log.record(5,14,20,16,.02,1,1);
  log.record(21,32,40,16,.02,1,1);
  const fixture={...log.report(),device:'=nouveau <b>test</b>',fps:999};
  const upload=data=>page.setInputFiles('#files',{name:'capture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(data))});
  await upload(fixture);
  await page.waitForSelector('#run');
  await check('mobile');
  assert.match(await page.textContent('#results'),/50,0/);
  assert.equal(await page.locator('#results b').count(),0);
  const text=await csv(6);
  assert(!text.includes('999'));
  assert(text.includes("'=nouveau"));
  await upload({...fixture,frames:[{simS:-1}]});
  await page.waitForSelector('#problem:not(:empty)');
  assert.match(await page.textContent('#problem'),/refusé/);
  await upload({...fixture,inputs:[{frame:3,dispatchMS:2,submissionMS:3}]});
  await page.getByText(/Mesure de saisie invalide/).waitFor();
  assert.equal(await page.locator('#run option').count(),1);
  await page.click('#clear');
  assert(await page.isDisabled('#save'));
  await page.click('[href="#corps"]');
  await page.waitForSelector('#body');
  await page.setViewportSize({width:320,height:640});
  await check('petit-corps');
  assert(await page.locator('.rail').first().evaluate(rail=>
    rail.getBoundingClientRect().right<=rail.closest('.scroller').getBoundingClientRect().right));
  const toggle=page.getByRole('button',{name:'Lire en fiches · Marches'});
  await toggle.click();
  const cards=page.locator('.cards');
  assert(await cards.evaluate(el=>el.scrollWidth===el.clientWidth));
  assert.equal(await cards.locator('td').first().getAttribute('data-label'),'Angle relatif');
  await page.selectOption('#body','reference');
  assert.equal(await cards.locator('tbody tr').count(),12);
  await page.getByRole('button',{name:'Comparer en tableau · Marches'}).click();
  assert.equal(await cards.count(),0);
  console.log('Rapport P2 ·',values.browser,'· filtres, 13 exports et import local vérifiés');
}finally{await browser.close()}
