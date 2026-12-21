import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';

export async function mobilePage({engine='chromium',dist='web/dist',offline=false,dpr=1,
  width=390,height=844,out,init}={}){
  assert(['chromium','webkit'].includes(engine));
  if(out)mkdirSync(out,{recursive:true});
  let server,browser;
  const close=async()=>{try{await browser?.close()}finally{server?.kill()}};
  try{
    let url,documentPath;
    if(offline){
      const {offlinePath}=await import('../build-offline.mjs');
      documentPath=offlinePath;
      url=engine==='chromium'?'http://localhost/atelier.html':pathToFileURL(offlinePath).href;
    }else{
      server=spawn(process.execPath,['scripts/serve-rust-preview.mjs',dist,'0'],{stdio:['ignore','pipe','inherit']});
      url=await new Promise((ok,no)=>{
        server.once('exit',code=>no(Error('Serveur arrêté · '+code)));
        server.stdout.once('data',d=>ok(d.toString().trim().split(' ').at(-1)));
      });
    }
    browser=await (engine==='chromium'?chromium.launch({
      executablePath:process.env.CHROMIUM_PATH||undefined,
      args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']
    }):webkit.launch({executablePath:webkit.executablePath()}));
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
      deviceScaleFactor:dpr,locale:'fr-FR',offline:offline&&engine==='chromium'});
    const errors=[],network=[];
    page.setDefaultTimeout(45000);
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,160))});
    page.on('request',r=>{
      if(/^https?:/.test(r.url())&&!(offline&&r.url()===url&&r.isNavigationRequest()))
        network.push(r.url().slice(0,160));
    });
    // Comme verify-offline, livrer le seul document en mémoire sur
    // Chromium. Certains postes interdisent toute navigation file://.
    if(offline)await page.route(/^https?:/,route=>{
      const request=route.request();
      return request.isNavigationRequest()&&request.url()===url
        ?route.fulfill({path:documentPath,contentType:'text/html;charset=utf-8'}):route.abort();
    });
    if(init)await page.addInitScript(init);
    const open=async(hash='')=>{
      await page.goto(url+hash,{waitUntil:'domcontentloaded'});
      if(offline&&engine==='webkit')await page.context().setOffline(true);
      await page.waitForFunction(()=>window.__lhMujoco?.state||document.querySelector('#error')?.hidden===false);
      assert.deepEqual(errors,[]);
      assert(await page.isHidden('#error'),await page.textContent('#error'));
      await page.waitForSelector('#pad:enabled');
    };
    const taps=async(...selectors)=>{for(const selector of selectors)await page.tap(selector)};
    const screenshot=async name=>{
      if(out)await page.screenshot({path:join(out,name+'.png'),scale:'css',animations:'disabled'});
    };
    const download=async (selector,expectedName)=>{
      const [file]=await Promise.all([page.waitForEvent('download'),page.tap(selector)]);
      if(expectedName)assert.match(file.suggestedFilename(),expectedName);
      return readFileSync(await file.path(),'utf8');
    };
    const state=()=>page.evaluate(()=>window.__lhMujoco.state);
    const check=()=>{
      assert.deepEqual(errors,[]);
      if(offline)assert.deepEqual(network,[]);
    };
    const finish=async()=>{
      await page.waitForFunction(()=>window.__lhMujoco.state.failed||
        window.__lhMujoco.state.measurement?.complete,null,{timeout:240000,polling:250});
      check();
      const s=await state();
      assert(s.paused&&!s.failed);
      return s;
    };
    return {page,open,taps,download,close,check,finish,state,screenshot,version:browser.version()};
  }catch(error){await close();throw error}
}
