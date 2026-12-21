import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {directory,read,sha} from './plan.mjs';

const file=process.argv[2]??'outputs/p1.html';
const url='http://localhost/p1.html';
const errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});

async function view(page,width){
  await page.setViewportSize({width,height:800});
  const go=async key=>{
    await page.locator('#nav a[href="#'+key+'"]').click();
    await page.locator('#nav a[aria-current][href="#'+key+'"]').waitFor();
    assert.equal(await page.locator('h1').count(),1,key);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth),key+' · '+width);
    assert(!/NaN|undefined|\[object Object\]/.test(await page.innerText('main')),key);
  };
  const button=(control,value)=>page.locator('#'+control+' button[data-option="'+value+'"]');
  const current=id=>page.locator('#'+id+' button[aria-pressed=true]');
  const total=id=>page.locator('#'+id+' tbody tr').count();
  const replay=async id=>assert.equal(await page.innerText('.replay code'),'npm run replay:p1 -- '+id);

  await go('coordination');
  await button('gait','run').click();
  assert.match(await page.innerText('#gaitData'),/Couverture insuffisante/);
  assert.equal(await page.locator('#gaitData .bad').count(),7);
  assert.equal(await total('humanRows'),7);
  await button('gait','pooled').click();
  assert.match(await page.innerText('#gaitData .hint'),/sujet 56/);
  await page.click('#humanMatches summary');
  assert.equal(await total('humanRows'),13);
  await page.selectOption('#subject','56');
  assert.equal(await total('humanRows'),6);
  assert.match(await page.innerText('#humanRows p[aria-live]'),/161/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth));
  await button('gait','walk').click();
  assert.equal(await total('humanRows'),69);
  assert.equal(await page.locator('#gaitData td .good').count(),8);
  assert.equal(await page.locator('#gaitData .stack').count()===0,width>=1150);

  await go('contacts');
  await replay('example');
  assert.match(await page.innerText('#now'),/Main et cuisse/);
  const tick=Number(await page.inputValue('#tick'));
  await page.press('#tick','ArrowRight');
  assert.equal(await page.inputValue('#tick'),String(tick+1));
  await page.click('#plot',{position:{x:1,y:15}});
  assert(Number(await page.inputValue('#tick'))<100);

  await go('terrain');
  assert.equal(await page.locator('#terrainMatrix button').count(),144);
  await current('terrainMatrix').press('ArrowRight');
  assert.match(await page.innerText('#terrainMatrix .detail'),/Main G 24/);
  await replay(await page.innerText('#terrainMatrix .detail .mono'));
  await button('surface','ice').click();
  await page.selectOption('#measure','exit');
  await page.locator('#terrainMatrix button[aria-label*="Pente"][aria-label*="Préparation"]').first().click();
  assert.match(await page.innerText('#terrainMatrix .detail'),/Aucun effort appliqué/);

  await go('symetrie');
  assert.equal(await total('symRows'),180);
  await page.selectOption('#symFilter','first');
  assert.equal(await total('symRows'),7);
  await button('symMode','mirror').click();
  await page.selectOption('#symFilter','tie');
  await page.fill('#symId','long/4-5');
  assert.equal(await total('symRows'),1);
  await page.selectOption('#symSort','peakDeltaMm');
  assert.match(await page.innerText('#symRows'),/long\/4-5/);
  assert.match(await page.innerText('#rankDetail h3'),/1,25 ms de retard/);
  await replay('long/4-5');
  await page.selectOption('#symEvent','lift');
  assert.match(await page.innerText('#rankDetail h3'),/Même instant/);
  await page.press('#poseRank','ArrowRight');
  assert.match(await page.innerText('#rankDetail h3'),/pose 2 /);
  await button('symMode','mirrorTie').click();
  await page.selectOption('#symEvent','touch');
  await page.locator('#poses').click({position:{x:1,y:4}});
  assert.match(await page.innerText('#rankDetail h3'),/pose 1 · Même instant/);
  await page.fill('#symId','inexistant');
  assert(await page.isDisabled('#symPair'));
  await page.fill('#symId','');
  assert.equal(await page.isDisabled('#symPair'),false);

  await go('pas');
  assert.equal(await page.locator('#secondMatrix button').count(),64);
  assert.match(await page.innerText('#secondMatrix .detail'),/180° · 100 N/);
  await replay('second/180-100-160');
  await page.selectOption('#policies','later');
  assert.match(await page.innerText('#contrast'),/0 gains et 0 pertes/);
  await current('secondMatrix').press('ArrowLeft');
  assert.equal(await current('secondMatrix').count(),1);

  await go('reprise');
  assert.equal(await page.locator('#restartMatrix button').count(),160);
  assert.match(await page.innerText('#restartMatrix .detail'),/Rechute/);
  await replay('restart/94-0');
  await page.locator('#restartMatrix button[aria-label*=" · 1 s · "]').first().click();
  assert.match(await page.innerText('#restartMatrix .detail'),/Marche et arrêt/);

  await go('controles');
  assert.equal(await total('timing'),2);
  assert.equal(await page.locator('.gates li').count(),5);
  assert.match(await page.innerText('.gates'),/Couverture insuffisante/);
  assert.match(await page.innerText('.gates'),/Indisponible/);
  await page.click('#next');
  assert.equal(await page.isDisabled('#prev'),false);
  await page.click('#prev');
  await page.fill('#physId','getup/0');
  await replay('getUp/0');
  await page.selectOption('#family','validation');
  await page.fill('#physId','validation/176');
  assert.equal(await total('physRows'),1);
  await replay('validation/176');
  await page.selectOption('#issue','different');
  assert.equal(await total('physRows'),0);
  assert.equal(await page.locator('.replay').count(),0);
  await page.selectOption('#family','fresh-assisted');
  await page.selectOption('#issue','timing');
  await page.fill('#physId','fresh-assisted/25');
  await replay('fresh-assisted/25');
  assert.match(await page.innerText('#applied'),/-418,75 ms/);
  await page.selectOption('#family','history');
  await page.fill('#physId','');
  assert.equal(await total('physRows'),0);

  await go('archives');
  assert.equal(await page.locator('.detail .muted').count(),3);
  assert.match(await page.innerText('main'),/closure\.json/);
  console.log('Rapport hors ligne · huit rubriques, clavier et filtres · largeur',width);
}

async function downloads(page){
  const hashes=read(directory+'/hashes.json');
  const names=await page.locator('#csv option').evaluateAll(options=>options.map(o=>o.value+'.csv'));
  assert.deepEqual(names.sort(),Object.keys(hashes).filter(k=>k.endsWith('.csv')).sort());
  for(const name of names){
    await page.selectOption('#csv',name.slice(0,-4));
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#save')]);
    assert.equal(download.suggestedFilename(),name);
    assert.equal(sha(await readFile(await download.path())),hashes[name],name);
  }
  console.log('Exports CSV identiques aux tableaux publiés',names.length);
}

try{
  const page=await browser.newPage({offline:true,locale:'fr-FR'});
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  // Comme pour l’atelier hors ligne, fournir uniquement le document HTML
  // initial à chaque ouverture et refuser tout chargement annexe.
  const requests=[];
  page.on('request',req=>requests.push(req.url()));
  await page.route(/^https?:/,route=>route.request().url()===url
    ?route.fulfill({path:file,contentType:'text/html;charset=utf-8'}):route.abort());
  await page.goto(url+'#controles');
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  assert.equal(await page.inputValue('#csv'),'physics');
  await page.reload();
  assert.equal(await page.locator('#nav a[aria-current]').getAttribute('href'),'#controles');
  for(const width of [1320,390,320])await view(page,width);
  await downloads(page);
  assert.deepEqual(requests,[url,url]);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
