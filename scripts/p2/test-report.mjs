import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync,readFileSync} from 'node:fs';
import {PerformanceLog} from '../../web/dist/mobile-performance.js';

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
  const path=process.argv[2]??'outputs/p2.html',out=process.argv[3];
  if(out)mkdirSync(out,{recursive:true});
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:900}});
  const url='http://localhost/p2.html',requests=[],errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>requests.push(req.url()));
  await page.route(/.*/,r=>r.request().url()===url?
    r.fulfill({path,contentType:'text/html;charset=utf-8'}):r.abort());
  await page.goto(url);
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
  await page.click('[href="#v4"]');
  await page.waitForSelector('#delta');
  await check('v4');
  await csv(24);
  await page.selectOption('#delta','worse');
  await csv(8);
  await page.click('[href="#v5"]');
  await page.waitForSelector('#hand');
  await check('v5');
  await page.selectOption('#hand','16');
  await page.selectOption('#pull','13');
  assert.match(await csv(6),/13,4,2560,16/);
  await page.setViewportSize({width:360,height:780});
  await check('petit');
  await page.selectOption('#split','development');
  assert.match(await csv(6),/8,0,2400,16/);
  await page.click('[href="#mobile"]');
  await page.waitForSelector('#files');
  assert(await page.isDisabled('#save'));
  await check('emulation');
  assert.match(await page.textContent('#results'),/9,02/);
  await page.click('#examples');
  assert.equal(await page.locator('#run option').count(),4);
  await page.selectOption('#run','0');
  await check('exemples');
  assert.match(await page.textContent('#results'),/550,7/);
  assert.match(await csv(24),/émulation tactile/);
  await page.click('#clear');
  await page.setInputFiles('#files',['chromium-walk','webkit-rise'].map(name=>
    'docs/evidence/p2/mobile/'+name+'.json'));
  await page.waitForSelector('#run');
  assert.equal(await page.locator('#run option').count(),2);
  await csv(12);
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
  await page.click('#clear');
  assert(await page.isDisabled('#save'));
  await page.click('[href="#corps"]');
  await page.waitForSelector('#body');
  await check('petit-corps');
  console.log('Rapport P2 hors ligne · filtres, exports et import mobile vérifiés');
}finally{await browser.close()}
