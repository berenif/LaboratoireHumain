// Charges complémentaires du jeu libre. Le comparatif historique reste
// dans bench-presence.mjs, avec ses 40 tapes et ses paires alternées.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {distribution} from '../web/dist/mobile-performance.js';

const viewport={width:390,height:844},dpr=2,throttle=4;
const cases=['caresse','inversions','retour','balloon','wobbler','luciole'];
const requested=process.argv.slice(2);
const workloads=requested.length?requested:cases;
for(const name of workloads)assert(cases.includes(name),'Charge inconnue · '+name);
const repeats=Number(process.env.PRESENCE_RUNS??3);
assert(Number.isInteger(repeats)&&repeats>0);

async function measure(browser,url,name){
  const page=await browser.newPage({viewport,deviceScaleFactor:dpr,isMobile:true,hasTouch:true,locale:'fr-FR'});
  const errors=[];
  try{
    const cdp=await page.context().newCDPSession(page);
    page.setDefaultTimeout(90000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(name=>{
      let seed=127;
      Math.random=name==='luciole'?()=>.37:()=>((seed=seed*16807%2147483647)/2147483647);
      window.moves=[];
      document.addEventListener('pointermove',e=>{
        if(e.isTrusted&&e.buttons&&e.target.id==='presence')
          requestAnimationFrame(()=>window.moves.push(performance.now()-e.timeStamp));
      },true);
    },name);
    await page.goto(url);
    await page.waitForFunction(()=>window.__lhPresence?.state?.t>=2);
    if(name==='luciole')await page.waitForFunction(()=>!!window.__lhPresence.state.firefly);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});
    await page.waitForTimeout(2000);
    const snapshot=()=>page.evaluate(()=>{
      const {steps,renderer,dt,failed,fallen,contactDetail,brush,toy,firefly,fineFur,
        touchTargets,selection,t}=window.__lhPresence.state;
      return {time:performance.now(),steps,renderer,dt,failed,fallen,inputs:window.moves,
        touch:contactDetail?.touch,brush:brush?.count??0,toy:toy?.screen,held:!!toy?.target,
        point:toy?.point,light:!!firefly,fineFur,forehead:touchTargets.forehead,selection,t};
    });
    const toy=name==='balloon'||name==='wobbler';
    const stroke=name==='caresse'||name==='inversions';
    const send=(type,a)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:a?[{x:a.x,y:a.y,id:1}]:[]});
    if(toy){
      await page.keyboard.press('g');
      await page.locator('#free-help summary').click();
      await page.locator('#toys [data-toy='+name+']').tap();
    }else if(name==='retour'){
      await page.keyboard.press('c');
      await page.waitForFunction(()=>{
        const s=window.__lhPresence.state;
        return s.brush?.count>0&&!s.contact;
      });
    }
    const prep=await snapshot(),origin=toy?prep.toy:prep.forehead;
    if(stroke||toy)await send('touchStart',origin);
    const start=await snapshot();
    assert(!start.failed&&!start.fallen&&start.dt===1/800);
    assert.equal(start.renderer,'WebGL2');
    let active;
    if(stroke||toy){
      if(toy)assert(start.selection===name&&start.held);
      else assert(start.touch?.region==='forehead');
      // 24 glissements réels au calendrier mural. Les deux caresses
      // ont la même durée et la même amplitude, seul le sens change.
      const clock=performance.now();
      for(let i=1;i<=24;i++){
        await page.waitForTimeout(Math.max(0,clock+200*i-performance.now()));
        // Les caresses font deux allers-retours. Les jouets finissent
        // un quart de tour plus loin pour mesurer un déplacement même
        // lorsque le ressort suit le doigt sans retard perceptible.
        const a=i*Math.PI*(toy?3/16:1/6);
        const dx=name==='inversions'?(i%2?1:-1):Math.sin(a);
        const x=origin.x+origin.scale*dx*(toy?.159:.083);
        const y=origin.y+origin.scale*(toy?.059*(1-Math.cos(a)):0);
        await send('touchMove',{x,y});
      }
      await page.waitForTimeout(250);
      active=await snapshot();
      assert(active.inputs.length>=12);
      if(toy){
        assert(active.held&&Math.hypot(...active.point.map((x,i)=>x-start.point[i]))>.005);
      }else{
        assert(active.brush>0&&active.brush<=10&&active.touch.travel>.34);
        if(name==='inversions')assert(active.touch.reversals>=14);
        else assert(active.touch.reversals>=2&&active.touch.reversals<10);
      }
      await send('touchEnd');
      if(toy)await page.waitForFunction(t=>window.__lhPresence.state.t>=t+1.5,active.t);
    }else if(name==='retour'){
      assert(start.brush>0);
      await page.waitForFunction(()=>!window.__lhPresence.state.brush);
    }else{
      assert(start.light);
      await page.waitForFunction(t=>window.__lhPresence.state.t>=t+4,start.t);
    }
    const end=await snapshot();
    assert(!end.failed&&!end.fallen&&end.dt===1/800);
    assert.equal(start.fineFur,end.fineFur);
    assert(!end.held&&!end.touch);
    if(name==='retour')assert(!end.brush&&end.t-start.t>1.3);
    if(name==='luciole')assert(end.light);
    assert.deepEqual(errors,[]);
    const seconds=(end.time-start.time)/1000,steps=end.steps-start.steps;
    return {name,renderer:start.renderer,fineFur:start.fineFur,seconds,steps,hz:steps/seconds,
      travel:active?.touch?.travel,reversals:active?.touch?.reversals,
      latencyMS:end.inputs.length?distribution(end.inputs):undefined};
  }finally{await page.close()}
}

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
  const [line]=await once(server.stdout,'data');
  const url=line.toString().trim().split(' ').at(-1)+'presence.html';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const runs=[];
  for(let i=0;i<repeats;i++)for(const name of i%2?[...workloads].reverse():workloads){
    const result=await measure(browser,url,name);
    runs.push(result);
    console.error(name,result.hz.toFixed(1),'pas/s',result.latencyMS?.p50??'—');
  }
  const medians=workloads.map(name=>{
    const group=runs.filter(r=>r.name===name);
    const median=read=>distribution(group.map(read).filter(Number.isFinite)).p50;
    return {name,hz:median(r=>r.hz),latency:median(r=>r.latencyMS?.p50),p95:median(r=>r.latencyMS?.p95)};
  });
  console.log(JSON.stringify({version:browser.version(),viewport,dpr,throttle,runs,medians},null,2));
}finally{
  await browser?.close();
  server.kill();
}
