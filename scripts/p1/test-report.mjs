import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {directory,read,sha} from './plan.mjs';

const file=process.argv[2]??'outputs/p1.html';
const url='http://localhost/p1.html';
const errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});

async function matrixKeys(page,total){
  const matrix=page.locator('.matrix'),selected=matrix.locator('button[aria-pressed=true]');
  assert.equal(await matrix.locator('button[aria-pressed=false]').count(),total-1);
  const cols=await matrix.locator('tbody tr').first().locator('button').count();
  for(const [key,expected] of [
    ['Control+End',total-1],['Home',total-cols],['ArrowLeft',total-cols],
    ['Control+Home',0],['End',cols-1],['ArrowRight',cols-1],['Home',0]
  ]){
    await selected.press(key);
    const state=await selected.evaluate(button=>{
      const box=button.getBoundingClientRect();
      const label=button.closest('tr').cells[0].getBoundingClientRect();
      const viewport=button.closest('.scroll').getBoundingClientRect();
      const top=button.closest('table').tHead.getBoundingClientRect().bottom;
      return [Number(button.dataset.index),document.activeElement===button,
        box.left>=label.right&&box.right<=viewport.right,
        box.top>=top&&box.bottom<=viewport.bottom,box.width>=44&&box.height>=44,
        button.closest('.scroll').nextElementSibling.textContent.includes(button.title.split(' · ').at(-1))];
    });
    assert.deepEqual(state,[expected,true,true,true,true,true],key);
  }
}

async function view(page,width){
  await page.setViewportSize({width,height:800});
  assert(await page.locator('#nav').evaluate(nav=>nav.scrollWidth<=nav.clientWidth&&
    Array.from(nav.children).every(link=>link.getBoundingClientRect().height>=44)));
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
  if(width===320)await matrixKeys(page,144);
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
  assert.equal(await page.locator('#poseRank:focus').count(),1);
  assert.match(await page.innerText('#rankDetail h3'),/pose 1 · Même instant/);
  await page.fill('#symId','inexistant');
  assert(await page.isDisabled('#symPair'));
  assert.match(await page.innerText('#symCount'),/Aucune paire/);
  await page.locator('#resetPairs').press('Enter');
  assert.equal(await page.inputValue('#symId'),'');
  assert.equal(await page.locator('#symId:focus').count(),1);
  assert.equal(await total('symRows'),180);
  assert.equal(await page.isDisabled('#symPair'),false);

  await go('pas');
  assert.equal(await page.locator('#secondMatrix button').count(),64);
  assert.match(await page.innerText('#secondMatrix .detail'),/180° · 100 N/);
  await replay('second/180-100-160');
  await page.selectOption('#policies','later');
  assert.match(await page.innerText('#contrast'),/0 gains et 0 pertes/);
  await current('secondMatrix').press('ArrowLeft');
  assert.equal(await current('secondMatrix').count(),1);
  if(width===320)await matrixKeys(page,64);

  await go('reprise');
  assert.equal(await page.locator('#restartMatrix button').count(),160);
  assert.match(await page.innerText('#restartMatrix .detail'),/Rechute/);
  await replay('restart/94-0');
  await page.locator('#restartMatrix button[aria-label*=" · 1 s · "]').first().click();
  assert.match(await page.innerText('#restartMatrix .detail'),/Marche et arrêt/);
  if(width===320)await matrixKeys(page,160);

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
  await page.click('#resetTrials');
  assert.equal(await total('physRows'),20);
  assert.equal(await page.locator('#physId:focus').count(),1);

  await go('archives');
  assert.equal(await page.inputValue('#csv'),'');
  assert(await page.isDisabled('#save'));
  assert.equal(await page.locator('.detail .muted').count(),3);
  assert.match(await page.innerText('main'),/closure\.json/);
  console.log('Rapport hors ligne · huit rubriques, clavier et filtres · largeur',width);
}

async function printLayout(page,width){
  await page.setViewportSize({width,height:1040});
  await page.emulateMedia({media:'print'});
  const links=await page.locator('#nav a').evaluateAll(all=>all.map(a=>a.hash));
  for(const hash of links){
    await page.evaluate(h=>{location.hash=h},hash);
    await page.locator('#nav a[aria-current][href="'+hash+'"]').waitFor({state:'attached'});
    const issues=await page.evaluate(()=>{
      document.querySelectorAll('details').forEach(el=>{el.open=true});
      const page=document.documentElement;
      return [page.scrollWidth>page.clientWidth,
        [...document.querySelectorAll('.scroll')].some(el=>el.scrollWidth>el.clientWidth+1),
        [...document.querySelectorAll('.matrix button')].some(el=>!el.clientHeight)];
    });
    assert.deepEqual(issues,[false,false,false],'Impression · '+hash+' · largeur '+width);
  }
  await page.emulateMedia({media:'screen'});
  console.log('Impression · largeur des tableaux et visibilité des grilles vérifiées · largeur',width);
}

async function downloads(page){
  const hashes=read(directory+'/hashes.json');
  const names=await page.locator('#csv option:enabled').evaluateAll(options=>options.map(o=>o.value+'.csv'));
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
  // Largeurs utiles A4 avec des marges de 8 et 20 mm de chaque côté.
  for(const width of [734,643])await printLayout(page,width);
  assert.deepEqual(requests,[url,url]);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
