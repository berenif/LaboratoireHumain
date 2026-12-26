// Exercer les entrées réelles de la pièce et comparer les pixels d'une
// même pose. Aucune commande de test ni accélération dans l'application.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const out=process.env.PRESENCE_PROOFS??'.sites-runtime/vie-'+Date.now();
await mkdir(out,{recursive:true});
const state=p=>p.evaluate(()=>window.__lhPresence.state);
async function wait(p,delay){
  const at=(await state(p)).t+delay;
  await p.waitForFunction(t=>{const s=window.__lhPresence.state;return s.failed||s.t>=t},at);
  const s=await state(p);
  assert(!s.failed&&!s.fallen&&s.dt===1/800);
  return s;
}
async function shot(p,name){
  await p.screenshot({path:out+'/'+name+'.png',scale:'css'});
}

async function coatPixels(p,webgl){
  const results=await p.evaluate(async webgl=>{
    const {openingWorld,LiveRecorder}=await import('./live-session.js');
    const {startWaiting}=await import('./waiting.js');
    const {mannequin}=await import('./mannequin.js');
    const {humanSkins}=await import('./human.js');
    const {humanMaterial}=await import('./human-material.js');
    const {canvasHuman}=await import('./human-canvas.js');
    const {StrokeField}=await import('./companion-brush.js');
    const {headTarget}=await import('./presence-touch.js');
    const {WebGLRenderer,PerspectiveCamera,Scene}=await import('./vendor/three.module.min.js');
    const {physics}=await openingWorld();
    startWaiting({p:physics,memory:{}},{wristRaised:false});
    const frame=new LiveRecorder().capture(physics,'passive');
    const pose=mannequin(frame);
    const n=600,focal=1480;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const render=new Scene(),camera=new PerspectiveCamera(Math.atan(n/(2*focal))*360/Math.PI,1,.05,30);
    camera.up.set(0,0,1);camera.position.set(4,0,.7);camera.lookAt(0,0,.7);
    const stage={w:n,h:n,pose,maxRatio:1,focal,ctx,center:[0,0,.7],back:[1,0,0],u:[0,1,0],v:[0,0,1],
      project:([x,y,z])=>({x:n/2+focal*y/(4-x),y:n/2-focal*(z-.7)/(4-x),depth:4-x,scale:focal/(4-x)})};
    const draw=webgl?null:canvasHuman();
    const gl=webgl?new WebGLRenderer({alpha:true,preserveDrawingBuffer:true}):null;
    gl?.setSize(n,n);
    const rig=webgl?humanSkins(humanMaterial(false)):null;
    if(rig)render.add(rig.mesh);
    function paint(fine,field){
      pose.coat.brush=field;
      ctx.clearRect(0,0,n,n);
      if(webgl){
        rig.update(pose,physics.morphology,!fine);
        gl.render(render,camera);
        ctx.drawImage(gl.domElement,0,0);
      }else{
        stage.fineFur=fine;
        draw(stage,frame,{});
      }
      return ctx.getImageData(0,0,n,n).data;
    }
    function difference(a,b){
      let changed=0,front=0,distant=0,sum=0;
      for(let i=0;i<a.length;i+=4){
        const delta=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
        if(!delta)continue;
        sum+=delta;
        changed++;
        const x=i/4%n,y=Math.floor(i/(4*n));
        if(y>385)distant++;
        if(y<340&&y>109&&x>156&&x<444&&delta>8)front++;
      }
      return {changed,sum,front,distant};
    }
    const records=[];
    for(const fine of [false,true])for(const zone of ['forehead','cheek']){
      const point=headTarget(zone,1).point;
      const field=sign=>{
        const f=new StrokeField();
        f.stroke({point,previous:[point[0],point[1]-.02*sign,point[2]],at:3,
          direction:[0,sign,0],speed:1.2,travel:.13,localized:true,region:zone});
        return f;
      };
      const a=field(-1),b=field(1),rest=paint(fine);
      const left=paint(fine,a.sample(3)),l=canvas.toDataURL();
      const right=paint(fine,b.sample(3)),r=canvas.toDataURL();
      const fading=paint(fine,b.sample(4.75));
      paint(!fine);
      const same=paint(fine,b.sample(3)),settled=paint(fine,b.sample(5));
      records.push({fine,zone,left:l,right:r,delta:difference(left,right),full:difference(rest,right),
        fading:difference(rest,fading),again:difference(right,same),settled:difference(rest,settled)});
    }
    gl?.dispose();
    physics.dispose();
    return records;
  },webgl);
  for(const {fine,zone,left,right,delta,full,fading,again,settled} of results){
    const tag=(webgl?'webgl':'canvas')+'-'+(fine?'detail':'leger')+'-'+zone;
    for(const [name,data] of [['gauche',left],['droite',right]]){
      await writeFile(out+'/'+tag+'-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    }
    console.log(tag,delta.front,'pixels de face · variation',full.sum,'→',fading.sum,'→',settled.sum);
    assert(delta.front>90&&delta.distant===0,tag+' · inversion localisée');
    assert(fading.sum>0&&fading.sum<full.sum,tag+' · retour progressif');
    assert.equal(again.changed,0,tag+' · même échantillon après changement de qualité');
    assert.equal(settled.changed,0,tag+' · aucune dérive');
  }
}

async function touch(p,mobile){
  const tag=mobile?'tactile':'souris';
  const cdp=await p.context().newCDPSession(p);
  const send=(type,a)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:a?[{x:a.x,y:a.y,id:1}]:[]});
  const move=a=>mobile?send('touchMove',a):p.mouse.move(a.x,a.y);
  const down=async a=>{
    if(mobile)return send('touchStart',a);
    await move(a);
    await p.mouse.down();
  };
  const up=()=>mobile?send('touchEnd'):p.mouse.up();
  for(const side of ['left','right']){
    const sign=side==='left'?1:-1;
    const name=side+'Antenna';
    await down((await state(p)).touchTargets[name]);
    const start=await state(p);
    assert.equal(start.contactDetail?.touch.region,'antenna');
    assert.equal(start.contactDetail.touch.side,sign);
    const r=await wait(p,.11);
    assert(sign*r.expression.gaze>0);
    await shot(p,tag+'-'+name);
    if(mobile)await send('touchCancel');
    else await p.keyboard.press('Escape');
    if(!mobile)await up();
    const stop=await wait(p,.44);
    assert(!stop.contact&&!stop.feedback&&!stop.life.moments.length);
  }
  await down((await state(p)).touchTargets.rightCheek);
  let sample=await wait(p,.5);
  assert.equal(sample.contactDetail?.touch.region,'cheek');
  assert.equal(sample.contactDetail.touch.side,-1);
  assert(sample.expression.tilt>.04);
  const begin=sample.contactDetail.touch.since;
  await shot(p,tag+'-joue-droite');
  for(const [from,to] of [['rightCheek','forehead'],['forehead','leftCheek']]){
    for(let i=1;i<=7;i++){
      const target=(await state(p)).touchTargets;
      const a=target[from],b=target[to],k=i/7;
      await move({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});
    }
    sample=await wait(p,.58);
    assert.equal(sample.contactDetail?.touch.since,begin);
    assert.equal(sample.contactDetail.touch.mode,'stroke');
    assert(sample.brush?.count>0&&sample.brush.count<=10);
    if(to==='forehead'){
      assert.equal(sample.contactDetail.touch.region,'forehead');
      assert(sample.expression.open<.27);
    }else{
      assert.equal(sample.contactDetail.touch.side,1);
      assert(sample.expression.tilt<-.04);
    }
    await shot(p,tag+'-'+to);
  }
  const before=sample.contactDetail.touch.reversals;
  for(const direction of [-1,1]){
    for(let i=1;i<=5;i++){
      const {leftCheek,forehead}= (await state(p)).touchTargets;
      const k=direction<0?i/6:(5-i)/6;
      await move({x:leftCheek.x+(forehead.x-leftCheek.x)*k,y:leftCheek.y+(forehead.y-leftCheek.y)*k});
    }
    sample=await wait(p,.08);
    assert.equal(sample.contactDetail?.touch.since,begin);
    assert(sample.contactDetail.touch.direction[1]*direction>0);
  }
  assert(sample.contactDetail.touch.reversals>before);
  await up();
  sample=await wait(p,.1);
  assert.equal(sample.life.moments.length,1);
  assert.equal(sample.life.moments[0].kind,'stroke');
  assert(!sample.feedback&&sample.lastTouch?.released);
  await p.keyboard.press('Space');
  const frozen=await state(p);
  assert(frozen.brush?.count>0&&frozen.paused);
  await shot(p,tag+'-pause');
  await p.waitForTimeout(300);
  assert.deepEqual(await state(p),frozen);
  if(!mobile){
    const ext=await p.locator('#presence + canvas').evaluateHandle(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context'));
    await ext.evaluate(gl=>gl.loseContext());
    await p.waitForFunction(()=>window.__lhPresence.state.renderer==='Canvas 2D');
    await shot(p,tag+'-repli');
    await ext.evaluate(gl=>gl.restoreContext());
    await p.waitForFunction(()=>window.__lhPresence.state.renderer==='WebGL2');
    assert.deepEqual((await state(p)).brush,frozen.brush);
    await ext.dispose();
  }
  await p.keyboard.press('Space');
  assert(!(await wait(p,2.1)).brush);
  for(const [key,region,side] of [['z','crown',0],['k','cheek',-1],['Shift+k','cheek',1],['c','forehead',0]]){
    await p.keyboard.down(key.includes('+')?'Shift':key);
    if(key.includes('+'))await p.keyboard.down('k');
    const s=await wait(p,.43);
    assert.equal(s.contactDetail?.touch.region,region);
    assert.equal(s.contactDetail.touch.side,side);
    if(key==='z')assert(!s.brush&&s.contactDetail.touch.travel===0);
    else assert(s.brush?.count>0&&s.contactDetail.touch.travel>.045);
    await p.keyboard.up(key.at(-1));
    if(key.includes('+'))await p.keyboard.up('Shift');
    await wait(p,.57);
  }
  for(const key of ['i','Shift+i','t','i','t']){
    await p.keyboard.press(key);
    await wait(p,.19);
  }
  const enough=await state(p);
  assert.equal(enough.patReaction.kind,'enough');
  assert.equal(enough.life.moments[0].kind,'startle');
  await cdp.detach();
  console.log(tag,'· deux joues, front, antennes, continuité, annulation, pause et clavier OK');
}

async function choose(p,kind,mobile,evidence){
  if(mobile)await p.locator('#guide').tap();
  else await p.keyboard.press('g');
  if(!await p.locator('#free-help[open]').count())await p.locator('#free-help summary').click();
  const active=p.locator('#toys [aria-pressed=true]');
  assert.equal(await active.getAttribute('data-toy'),(await state(p)).selection);
  const buttons=p.locator('#toys button');
  assert.deepEqual((await buttons.allTextContents()).map(s=>s.trim()),['La balle','Le ballon léger','Le culbuto']);
  assert(await buttons.evaluateAll(list=>list.every(b=>b.offsetWidth>=44&&b.offsetHeight>=44&&b.scrollWidth<=b.offsetWidth+1)));
  if(evidence)await shot(p,evidence);
  const select=p.locator('#toys [data-toy='+kind+']');
  if(mobile)await select.tap();
  else{await select.focus();await p.keyboard.press('Enter')}
  const s=await state(p);
  assert.equal(s.selection,kind);
  assert.equal(!!s.ball,kind==='ball');
  assert(!s.contact&&!s.feedback&&!s.grab);
  return s;
}

// Arrêter la scène par sa commande publique au premier contact mesuré.
// On peut ainsi vérifier la même image sur des machines de vitesses différentes.
async function exchange(p,start,tag,kind){
  await p.waitForFunction(t=>{
    const s=window.__lhPresence.state,a=s.attempt;
    if(s.failed||s.t>t+5.9||a&&a.since>t&&(a.contact||a.result!=='reaching')){
      if(!s.paused)document.getElementById('pause').click();
      return true;
    }
  },start);
  const s=await state(p),a=s.attempt;
  assert(s.paused&&!s.failed&&!s.fallen&&!s.ball);
  assert(a?.since>start&&a.contact?.depth>0&&a.contact.body===a.body,tag+' · '+JSON.stringify(a));
  assert.equal(a.kind,kind);
  assert(s.toy.hits>0);
  const hand=s.hands.find(h=>h.body===a.body);
  const distance=Math.min(...s.toy.screen.parts.map(q=>Math.hypot(q.x-hand.x,q.y-hand.y)-q.radius));
  assert(distance<.17*hand.scale,tag+' · écart main-jouet '+distance);
  await shot(p,tag);
  await p.waitForTimeout(140);
  assert.deepEqual(await state(p),s);
  await p.keyboard.press('Space');
  const after=await wait(p,.24);
  assert.equal(after.attempt.result,'returned',tag+' · '+JSON.stringify(after.attempt));
  assert(after.attempt.contact.impulse>.005);
  if(after.selection==='balloon')assert(after.toy.velocity[2]>0);
  else if(kind==='steady')assert.equal(after.reaction.kind,'steady');
  assert.equal(after.life.rally,0);
  assert.deepEqual(after.life.moments,[]);
  assert.deepEqual(after.life.achievements,[]);
  return after;
}

async function toys(p,mobile){
  const tag=mobile?'tactile':'souris';
  const tap=point=>mobile?p.touchscreen.tap(point.x,point.y):p.mouse.click(point.x,point.y);
  for(const name of ['balloon','wobbler']){
    const at=await choose(p,name,mobile,name==='balloon'?tag+'-jouets':null);
    await exchange(p,at.t,tag+'-'+name+'-approche','bat');
    const ready=await wait(p,1.05);
    await tap(ready.toy.screen);
    await exchange(p,ready.t,tag+'-'+name+'-retour',name==='balloon'?'bat':'steady');
    await wait(p,1.1);
  }
  let w=await state(p);
  await p.keyboard.down('o');
  await p.keyboard.down('ArrowLeft');
  let held=await wait(p,.23);
  assert.equal(held.contact,'toy');
  assert(!held.grab&&held.force===0&&held.feedback?.force>0);
  assert(held.toy.screen.x<w.toy.screen.x-8);
  await shot(p,tag+'-oscillation');
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.up('o');
  assert(!(await wait(p,.06)).contact);
  await p.keyboard.down('o');
  await p.keyboard.down('ArrowRight');
  await wait(p,.08);
  await choose(p,'balloon',mobile);
  await p.keyboard.up('ArrowRight');
  await p.keyboard.up('o');
  await p.keyboard.down('o');await p.keyboard.down('ArrowDown');
  held=await wait(p,.37);
  assert(held.toy.target&&held.feedback?.kind==='toy');
  await p.keyboard.press('Escape');
  await p.keyboard.up('ArrowDown');await p.keyboard.up('o');
  assert(!(await wait(p,.16)).toy.target);
  await p.keyboard.press('r');
  const reset=await wait(p,.29);
  assert(reset.selection==='ball'&&reset.ball?.screen&&!reset.toy&&!reset.attempt);
  await choose(p,'wobbler',mobile);
  await p.reload();
  await p.waitForFunction(()=>window.__lhPresence?.state?.t>.72);
  const fresh=await state(p);
  assert(fresh.selection==='ball'&&fresh.ball?.screen&&!fresh.toy&&!fresh.attempt);
  assert(!await p.evaluate(()=>/balloon|wobbler|cheek|antenna|forehead/.test(JSON.stringify(localStorage))));
  console.log(tag,'· sélecteur, quatre contacts physiques, pause, saisie, changement, R et rechargement OK');
}

async function curiosity(p,mobile){
  const tag=mobile?'tactile':'souris';
  const {width:w,height:h}=p.viewportSize();
  await p.waitForFunction(()=>{
    const s=window.__lhPresence.state;
    return s.failed||s.t>28||s.firefly?.alpha>.75;
  });
  const start=await state(p),fly=start.firefly;
  assert(fly&&start.invitation?.subject==='firefly'&&!start.contact);
  const since=start.gesture.since;
  await shot(p,tag+'-vol');
  if(mobile)await p.touchscreen.tap(.22*w,.225*h);
  else await p.mouse.move(.22*w,.225*h);
  const follow=await wait(p,.48);
  assert(!follow.contact&&follow.gesture.pointer&&follow.firefly.x<fly.x-.19*fly.scale);
  await shot(p,tag+'-suivi');
  await p.waitForFunction(t=>window.__lhPresence.state.t>t,since+5.68);
  await p.keyboard.press('Space');
  const stop=await state(p),light=stop.firefly,palm=stop.hands.find(h=>h.body===light.body);
  assert(light.perch>.98&&stop.wrist?.open>.92&&!stop.fallen);
  assert(Math.hypot(palm.x-light.x,palm.y-light.y)<.105*palm.scale);
  // Vérifier la lumière effectivement tracée sur la paume.
  const bright=await p.locator('#contact-layer').evaluate((c,{x,y,radius})=>{
    const k=c.width/c.clientWidth,r=Math.ceil(radius*k*1.6);
    const pixels=c.getContext('2d').getImageData(x*k-r,y*k-r,2*r,2*r).data;
    let n=0;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]>218&&pixels[i+1]>196&&pixels[i+2]<184&&pixels[i+3]>210)n++;
    }
    return n;
  },light);
  assert(bright>2);
  await shot(p,tag+'-luciole');
  await p.waitForTimeout(340);
  assert.deepEqual(await state(p),stop);
  await p.keyboard.press('Space');
  const leaving=await wait(p,3.8);
  assert(leaving.firefly.perch<.07&&!leaving.contact&&!leaving.life.achievements.length);
  await wait(p,1.3);
  assert(!(await state(p)).firefly);
  await p.keyboard.press('k');
  const more=await wait(p,2.38);
  assert.equal(more.gesture?.kind,'more');
  assert(more.invitation.side===-1&&more.expression.tilt>.07&&more.expression.nuzzle>.2);
  assert.equal(more.life.moments.length,1);
  await shot(p,tag+'-encore');
  await p.keyboard.down('z');
  const interrupted=await wait(p,.17);
  assert(interrupted.contact==='head'&&!interrupted.gesture&&!interrupted.invitation);
  await p.keyboard.up('z');
  console.log(tag,'· suivi, luciole sur la paume, pause, envol, même joue et interruption OK');
}

const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0'],{stdio:['ignore','pipe','inherit']});
const errors=[];
try{
  const [line]=await once(server.stdout,'data');
  const url=line.toString().trim().split(' ').at(-1)+'presence.html';
  const selected=process.argv.slice(2);
  const wants=name=>!selected.length||selected.includes(name);
  for(const webgl of [true,false]){
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
      args:[webgl?'--enable-unsafe-swiftshader':'--disable-webgl','--disable-dev-shm-usage']});
    try{
      const mobile=!webgl;
      for(const name of ['coat','touch','toys','curiosity']){
        if(!wants(name))continue;
        const p=await browser.newPage({locale:'fr-FR',hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1,
          viewport:mobile?{width:390,height:844}:{width:1366,height:768}});
        p.setDefaultTimeout(90000);
        p.on('pageerror',e=>errors.push(e.message));
        p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
        await p.addInitScript(name=>{
          let seed=73;
          Math.random=name==='curiosity'?()=>.37:()=>((seed=seed*16807%2147483647)/2147483647);
        },name);
        await p.goto(url);
        await p.waitForFunction(()=>window.__lhPresence?.state?.t>1.55);
        assert.equal((await state(p)).renderer,webgl?'WebGL2':'Canvas 2D');
        if(name==='coat'){
          await p.keyboard.press('Space');
          await coatPixels(p,webgl);
        }
        if(name==='touch')await touch(p,mobile);
        if(name==='toys')await toys(p,mobile);
        if(name==='curiosity')await curiosity(p,mobile);
        assert.deepEqual(errors,[]);
        await p.close();
      }
    }finally{await browser.close()}
  }
}finally{server.kill()}
