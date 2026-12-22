// Exécuter avec deux versions déjà construites. Aucune instrumentation
// dans le moteur ni modification de l'horloge physique des deux versions.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {distribution} from '../web/dist/mobile-performance.js';

const baseline=process.argv[2];
assert(baseline,'Indiquer le répertoire web/dist de la version de référence.');
const servers=[];
async function serve(directory){
  const child=spawn(process.execPath,['scripts/serve-rust-preview.mjs',directory,'0'],{stdio:['ignore','pipe','inherit']});
  servers.push(child);
  const [line]=await once(child.stdout,'data');
  return line.toString().trim().split(' ').at(-1)+'presence.html';
}

const throttle=4,taps=40,viewport={width:390,height:844},dpr=2;
async function measure(browser,url){
  const page=await browser.newPage({viewport,deviceScaleFactor:dpr,isMobile:true,hasTouch:true,locale:'fr-FR'});
  try{
    const cdp=await page.context().newCDPSession(page);
    page.on('pageerror',error=>console.error(error.message));
    await page.addInitScript(()=>{
      let seed=127;
      Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
      const samples=window.samples=[];
      // Même borne que PerformanceLog : fin du traitement de l'image
      // suivante, sans délai matériel de numérisation ni d'affichage.
      document.addEventListener('pointerdown',e=>{
        if(e.isTrusted&&e.target.id==='presence')
          requestAnimationFrame(()=>samples.push(performance.now()-e.timeStamp));
      },true);
    });
    await page.goto(url);
    await page.waitForFunction(()=>window.__lhPresence?.state?.t>=2,null,{timeout:90000});
    // Laisser le WASM et le rendu achever leur démarrage avant de
    // mesurer le régime interactif sous limitation CPU.
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});
    await page.waitForTimeout(2000);
    const snapshot=()=>page.evaluate(()=>{
      const {steps,renderer,dt,failed,head,body}=window.__lhPresence.state;
      return {time:performance.now(),steps,renderer,dt,failed,head,body:body??'reference',inputs:window.samples};
    });
    const start=await snapshot();
    console.error('Départ',start.body,start.steps,start.renderer);
    // Touchers de la tête au même rythme mural, depuis le centre projeté.
    const clock=performance.now();
    for(let i=0;i<taps;i++){
      await page.waitForTimeout(Math.max(0,clock+300*i-performance.now()));
      await page.touchscreen.tap(start.head.x,start.head.y);
    }
    await page.waitForTimeout(Math.max(200,clock+300*taps-performance.now()));
    const end=await snapshot();
    assert(!end.failed&&end.dt===1/800);
    assert.equal(end.inputs.length,taps);
    const seconds=(end.time-start.time)/1000;
    return {body:end.body,renderer:end.renderer,seconds,steps:end.steps-start.steps,
      hz:(end.steps-start.steps)/seconds,latencyMS:distribution(end.inputs)};
  }finally{await page.close()}
}

let browser;
try{
  const urls=[await serve(baseline),await serve('web/dist')];
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const runs=[];
  for(const order of [[0,1],[1,0],[0,1]]){
    const pair=[];
    for(const i of order){
      pair[i]=await measure(browser,urls[i]);
      console.error(pair[i]);
    }
    assert.equal(pair[0].renderer,pair[1].renderer);
    runs.push(pair);
  }
  const median=read=>[0,1].map(i=>distribution(runs.map(pair=>read(pair[i]))).p50);
  const hz=median(r=>r.hz),latency=median(r=>r.latencyMS.p50),p95=median(r=>r.latencyMS.p95);
  console.log(JSON.stringify({version:browser.version(),viewport,dpr,throttle,taps,runs,hz,latency,p95,
    throughputLoss:1-hz[1]/hz[0],latencyIncrease:latency[1]/latency[0]-1},null,2));
}finally{
  await browser?.close();
  for(const child of servers)child.kill();
}
