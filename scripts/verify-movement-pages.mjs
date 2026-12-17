// Charger les fichiers seuls en mémoire. N’autoriser aucun téléchargement
// de ressource, pas même les polices, depuis un serveur.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {readReport,gestureJobs} from './movement-report.mjs';
import {metrics} from './render-turns.mjs';
import {correctiveSequence} from './summarize-movement.mjs';
import {compareCampaigns} from './compare-movement.mjs';
import {replay} from './render-movement.mjs';
import {evidenceDir} from './verify-movement-evidence.mjs';

const [folder='outputs',dir=evidenceDir]=process.argv.slice(2);
const report=name=>readReport(join(dir,name));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
 args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
const failures=[];
async function open(name,width=1280){
 const page=await browser.newPage({viewport:{width,height:855},offline:true});
 page.on('pageerror',e=>failures.push(e.message.slice(0,240)));
 page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,240))});
 page.on('request',r=>{if(!/^(data|blob):/.test(r.url()))failures.push(r.url().slice(0,140))});
 page.setDefaultTimeout(90000);
 await page.setContent(readFileSync(join(folder,name+'.html'),'utf8'));
 assert(!await page.evaluate(()=>navigator.onLine));
 return page;
}

async function responsive(page){
 for(const width of [1280,390,320]){
  await page.setViewportSize({width,height:855});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Débordement à '+width+' px');
 }
}

async function player(){
 const page=await open('rattrapages');
 await page.waitForSelector('#play:enabled');
 const [before,after]=[report('avant'),report('apres')];
 const jobs=gestureJobs('highlights');
 const contents=await page.evaluate(()=>{
  const {cases,revision,inputs}=JSON.parse(document.getElementById('data').textContent);
  return {revision,inputs,pairs:cases.map(({id,runs})=>({id,runs:runs.map(({frames,...values})=>values)}))};
 });
 assert.equal(contents.revision,after.report.revision);
 assert.equal(contents.inputs,after.report.inputsSHA256);
 assert.equal(contents.pairs.length,8);
 const force=()=>page.locator('.force').allTextContents();
 const tick=()=>page.locator('#seek').evaluate(el=>el.valueAsNumber);
 for(const [i,{id,job}] of jobs.entries()){
  assert.deepEqual(contents.pairs[i],{id,runs:[before,after].map(j=>metrics(j.rows.find(t=>!t.assist&&t.id===id)))});
  const selector=i%2?'#directions':'#delays';
  const btn=page.locator(selector+' button').nth(i%2?1:Math.floor(i/2));
  await btn.click();
  if(!(i%2))await page.locator('#directions button').first().click();
  await page.waitForFunction(id=>!document.getElementById('play').disabled&&document.querySelector('#identity code').textContent===id,id);
  assert.equal(await page.locator('.verdict').last().innerText(),'Réussite');
  await page.click('#turn');
  assert.equal(await tick(),Math.round(job.delay*100));
  const requested='45 N · '+(job.to>0?'+Y':'−Y');
  assert.deepEqual(await force(),[requested,requested]);
  await page.click('#prev');
  assert.deepEqual(await force(),['45 N · +X','45 N · +X']);
  await page.click('#next');
  assert.deepEqual(await force(),[requested,requested]);
  await page.click('#release');
  assert.equal(await tick(),Math.round(job.delay*100)+300);
  assert.deepEqual(await force(),['0 N · relâché','0 N · relâché']);
 }
 await page.check('#raw');
 await page.selectOption('#view','feet');
 await page.click('#marks button:first-child');
 assert(await page.locator('canvas').evaluateAll(items=>items.length===2&&items.every(c=>c.width>0&&c.height>0)));
 await page.click('#start');
 await page.click('#play');
 await page.waitForFunction(()=>document.getElementById('seek').valueAsNumber>3);
 await page.click('#play');
 assert(!await page.locator('#play').evaluate(el=>el.classList.contains('playing')));
 await responsive(page);
 await page.close();
 console.log('Huit paires, deux caméras, horloge commune, changements de direction, poses et lâchers');
}

async function losses(){
 const before=report('validation-avant'),after=report('validation-apres');
 const ids=compareCampaigns(before,after).unseen.lost;
 const page=await open('pertes');
 await page.waitForSelector('#play:enabled');
 assert.equal(await page.locator('#lostCase option').count(),ids.length);
 const pairs=await page.evaluate(()=>{
  const {cases,rate}=JSON.parse(document.getElementById('data').textContent);
  return {rate,items:cases.map(({id,corrections,fallAt,runs})=>({id,corrections,fallAt,
   runs:runs.map(({frames,...measures})=>measures)}))};
 });
 const {rate}=pairs;
 assert.equal(rate,200);
 const tick=()=>page.locator('#seek').evaluate(el=>el.valueAsNumber);
 for(const [i,id] of ids.entries()){
  const [a,b]=[before,after].map(batch=>batch.rows.find(row=>row.id===id));
  const {force,to,delay}=b.job;
  const commands=correctiveSequence(b),fall=b.movement.behaviour.firstFallS;
  assert.deepEqual(pairs.items[i],{id,corrections:commands,fallAt:fall,runs:[a,b].map(metrics)});
  await page.selectOption('#lostCase',String(i));
  await page.waitForFunction(id=>document.querySelector('#identity code').textContent===id&&!document.getElementById('play').disabled,id);
  assert.deepEqual(await page.locator('.verdict').allTextContents(),['Réussite',b.measurement.fall?'Chute':'Échec']);
  await page.click('#turn');
  assert.equal(await tick(),Math.round(rate*delay));
  const label=force+' N · '+(to>0?'+Y':'−Y');
  assert.deepEqual(await page.locator('.force').allTextContents(),[label,label]);
  const buttons=page.locator('#orders button:not(.fall)');
  assert.equal(await buttons.count(),commands.length);
  for(const [k,d] of commands.entries()){
   await buttons.nth(k).click();
   assert.equal(await tick(),Math.round(rate*d.tick/800));
  }
  if(fall!=null){
   await page.click('#orders .fall');
   assert.equal(await tick(),Math.round(rate*fall));
  }
  await page.click('#release');
  assert.equal(await tick(),Math.round(rate*(delay+3)));
  assert.deepEqual(await page.locator('.force').allTextContents(),['0 N · relâché','0 N · relâché']);
 }
 await responsive(page);
 await page.close();
 console.log(ids.length+' régressions · consignes, chutes, forces et empreintes des deux contrôleurs');
}

async function explorer(){
 const page=await open('virages');
 const before=report('validation-avant'),after=report('validation-apres');
 assert.equal(await page.locator('.cell').count(),582);
 assert.equal(await page.locator('.cell.known').count(),8);
 assert.equal(await page.locator('#hash').innerText(),after.report.inputsSHA256);
 const title=page.locator('#title');
 assert.match(await title.innerText(),/45 N · \+90° · 250 ms/);
 await page.press('.cell[aria-pressed=true]','ArrowDown');
 assert.match(await title.innerText(),/−90°/);
 await page.click('#next');
 assert.match(await title.innerText(),/275 ms/);
 await page.click('#chosen summary');
 assert(await page.locator('#pressure').innerText());
 const hasLoss=before.rows.some((row,i)=>row.ok&&!after.rows[i].ok);
 assert.equal(await page.isVisible('#loss'),hasLoss);
 if(hasLoss){
  await page.click('#loss');
  assert.equal(await page.locator('#values tr').first().locator('td').first().innerText(),'Réussite');
  assert.notEqual(await page.locator('#values tr').first().locator('td').last().innerText(),'Réussite');
  assert(await page.locator('#failure').innerText());
 }
 const id=(await page.locator('#case').textContent()).split(' ')[0];
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
 const data=JSON.parse(readFileSync(await download.path()));
 assert.deepEqual(data,replay(before.rows.find(t=>t.id===id)));
 for(const metric of ['ok','slip','saturation','stable','coordination','fall'])await page.selectOption('#metric',metric);
 assert(await page.isVisible('#periods'));
 for(const key of ['slip','saturation','limits','unloaded','tilt','correlation']){
  await page.selectOption('#slice',key);
  assert.equal(await page.locator('#segments tr').count(),5);
  assert(!/NaN|undefined/.test(await page.locator('#segments').textContent()));
 }
 await responsive(page);
 await page.close();
 console.log('582 paires, grille au clavier, régressions, fenêtres de mesure et réimportation du geste');
}

try{
 await player();
 await losses();
 await explorer();
 assert.deepEqual(failures,[]);
}finally{await browser.close()}
