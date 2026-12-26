// Exercer les entrées réelles de la pièce et comparer les pixels d'une
// même pose. Aucune commande de test ni accélération dans l'application.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,firefox,webkit} from 'playwright';
import {catalogue} from '../web/dist/presence-catalog.js';
import {reloadRoom} from './presence-browser.mjs';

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

// Les détails fins (bec, plastron, ailes et reflet) doivent rester au
// même endroit lors du passage en Canvas, même pour une bascule vers nous.
async function toyPixels(p){
  const {poses,landings,depth}=await p.evaluate(async()=>{
    const {PresenceScene}=await import('./presence-scene.js');
    const {canvasToy,showToy}=await import('./presence-toy-view.js');
    const {WebGLRenderer,PerspectiveCamera,Scene}=await import('./vendor/three.module.min.js');
    const {canvasHuman}=await import('./human-canvas.js');
    const {humanSkins}=await import('./human.js');
    const {humanMaterial}=await import('./human-material.js');
    const {openingWorld,LiveRecorder}=await import('./live-session.js');
    const {startWaiting}=await import('./waiting.js');
    const {mannequin}=await import('./mannequin.js');
    const {physics}=await openingWorld();
    startWaiting({p:physics,memory:{}},{wristRaised:false});
    const source=new LiveRecorder().capture(physics,'passive');
    const pose=mannequin(source),draw=canvasHuman(),n=620,focal=2700;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const gl=new WebGLRenderer({alpha:true,preserveDrawingBuffer:true});
    const rig={scene:new Scene()};
    const camera=new PerspectiveCamera(Math.atan(n/(2*focal))*360/Math.PI,1,.05,30);
    camera.up.set(0,0,1);
    gl.setSize(n,n,false);
    const poses=[],landings=[],depth=[],u=[Math.sin(.52),Math.cos(.52),0];
    const stage=Object.assign(Object.create(PresenceScene.prototype),{
      u,w:n,h:n,cx:n/2,cy:n/2,pose,maxRatio:1,fineFur:false,ctx,focal
    });
    function aim(center,lift){
      stage.center=center;
      stage.handheld={lift};
      stage.aim();
      camera.position.fromArray(stage.eye);
      camera.lookAt(...center);
    }
    function paint(webgl,frame){
      ctx.clearRect(0,0,n,n);
      if(webgl){
        showToy(rig,stage,frame);
        gl.render(rig.scene,camera);
        ctx.drawImage(gl.domElement,0,0);
      }else draw(stage,frame,{prop:frame.display?canvasToy:null});
    }
    for(const lift of [0,.25])for(const kind of ['wobbler','balloon']){
      const bird=kind==='wobbler';
      // Isoler le jouet sur fond transparent, loin de la silhouette.
      aim([8*u[0],8*u[1],bird?.342:.84],lift);
      const point=[8*u[0],8*u[1],bird?.158:.862];
      const directions=bird?[[0,0],[.65,0],[-.65,0],[.31,.623],[0,-.655],[-.26,-.77]]:
        [[.1,.07],[-.22,-.13],...[.11,.124,.145,.173,.21,.25].map(h=>[0,0,h])];
      for(const [x,y,h] of directions){
        if(h){
          point[2]=h;
          aim(point,lift);
        }
        const axis=[x*u[0]+y*u[1],x*u[1]-y*u[0],Math.sqrt(1-x*x-y*y)];
        const frame={...source,toy:{kind,point},display:{origin:point,axis}};
        paint(true,frame);
        const a=ctx.getImageData(0,0,n,n).data,webgl=canvas.toDataURL();
        paint(false,frame);
        const b=ctx.getImageData(0,0,n,n).data;
        let union=0,both=0,rgb=0;
        for(let i=0;i<a.length;i+=4){
          if(a[i+3]>=128||b[i+3]>=128)union++;
          if(a[i+3]>=128&&b[i+3]>=128){
            both++;
            for(let j=0;j<3;j++)rgb+=Math.abs(a[i+j]-b[i+j]);
          }
        }
        const view={kind,x,y,lift,webgl,canvas:canvas.toDataURL(),coverage:both/union,pixel:rgb/(3*both)};
        if(!h)poses.push(view);
        else{
          const ground=stage.project([point[0],point[1],0]).y;
          // Mesurer le volume gonflé seul. Écarter les lignes trop
          // courtes, qui peuvent représenter uniquement le ruban.
          const outlines=[a,b].map(pixels=>{
            const rows=new Uint16Array(n);
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=128)rows[Math.floor(i/(4*n))]++;
            const width=Math.max(...rows);
            const full=count=>count>.24*width;
            const bottom=rows.findLastIndex(full)+1;
            const last=rows.findLastIndex(count=>count>0);
            let x=0;
            while(x<n&&pixels[(last*n+x)*4+3]<128)x++;
            return {ratio:(bottom-rows.findIndex(full))/width,gap:(ground-bottom)/width,
              tip:(x-stage.cx)/width};
          });
          landings.push({...view,h,outlines});
        }
      }
    }
    const human=humanSkins(humanMaterial(false));
    human.update(pose,physics.morphology,true);
    rig.scene.add(human.mesh);
    for(const webgl of [true,false])for(const hand of [13,16]){
      aim(pose.point(hand),0);
      const samples=[];
      for(const gap of [0,-.8,.85]){
        // Le même rayon traverse le ballon et la paume, dans les deux sens.
        const point=stage.center.map((a,i)=>a+gap*stage.back[i]);
        paint(webgl,gap?{...source,toy:{kind:'balloon',point},display:{origin:point,axis:[0,0,1]}}:source);
        samples.push({image:canvas.toDataURL(),center:[...ctx.getImageData(n/2-6,n/2-6,12,12).data]});
      }
      depth.push({renderer:webgl?'webgl':'canvas',hand,samples});
    }
    physics.dispose();
    gl.dispose();
    return {poses,landings,depth};
  });
  const save=(tag,data)=>writeFile(out+'/'+tag+'.png',Buffer.from(data.split(',')[1],'base64'));
  for(const [i,pose] of poses.entries()){
    const tag='projection-'+pose.kind+'-'+i;
    for(const key of ['webgl','canvas'])await save(tag+'-'+key,pose[key]);
    assert(pose.coverage>.99&&pose.pixel<4,tag+' · forme et reflets du jouet');
  }
  for(const [i,l] of landings.entries()){
    const tag='sol-ballon-'+i;
    for(const key of ['webgl','canvas'])await save(tag+'-'+key,l[key]);
    assert(l.coverage>.99&&l.pixel<4,tag+' · ruban et forme dans les deux moteurs');
    for(const {ratio,gap,tip} of l.outlines){
      assert(ratio>Math.min(.88,l.h*7)&&ratio<1.17,tag+' · volume gonflé, hauteur/largeur '+ratio);
      if(l.h<=.124)assert(Math.abs(gap)<.065,tag+' · au contact du sol, écart relatif '+gap);
      if(l.h===.173)assert(tip<-.23,tag+' · ruban encore replié sur le côté');
      if(l.h===.25)assert(Math.abs(tip)<.1,tag+' · ruban déployé sous le nœud');
    }
  }
  const settled=landings.filter(l=>l.h===.124).flatMap(l=>l.outlines);
  console.log(landings.length,'vues du ballon près du sol · rapport hauteur/largeur au repos',
    ...settled.map(s=>s.ratio.toFixed(3)));
  for(const {renderer,hand,samples} of depth){
    const tag='profondeur-'+renderer+'-'+hand;
    for(const [i,entry] of samples.entries())await save(tag+'-'+i,entry.image);
    const [bare,behind,ahead]=samples.map(s=>s.center);
    assert.deepEqual(behind,bare,tag+' · ballon masqué par la patte');
    for(let i=0;i<bare.length;i+=4){
      assert(bare[i+2]>bare[i]&&bare[i+3]===255,tag+' · patte bleue');
      assert(ahead[i]>ahead[i+2]+100,tag+' · ballon devant la patte');
    }
  }
  console.log(poses.length,'poses · aire commune ≥',(100*Math.min(...poses.map(o=>o.coverage))).toFixed(2),
    '% · écart moyen maximal',Math.max(...poses.map(o=>o.pixel)).toFixed(2),'/ 255 · profondeur des deux pattes vérifiée');
}

async function pointer(p,mobile){
  const cdp=await p.context().newCDPSession(p);
  const send=(type,a)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:a?[{x:a.x,y:a.y,id:1}]:[]});
  const move=a=>mobile?send('touchMove',a):p.mouse.move(a.x,a.y);
  const down=async a=>{
    if(mobile)return send('touchStart',a);
    await move(a);
    await p.mouse.down();
  };
  const up=()=>mobile?send('touchEnd'):p.mouse.up();
  const cancel=async()=>{
    if(mobile)return send('touchCancel');
    await p.keyboard.press('Escape');
    await up();
  };
  return {down,move,up,cancel,close:()=>cdp.detach()};
}

async function touch(p,mobile){
  const tag=mobile?'tactile':'souris';
  const {move,down,up,cancel,close}=await pointer(p,mobile);
  // Chromium peut acquitter touchMove avant de livrer pointermove.
  // Attendre l'entrée elle-même, sans attendre la réaction attendue.
  async function sweepTo(name){
    const destination=await p.evaluate(name=>{
      window.lastMove=null;
      addEventListener('pointermove',e=>{
        window.lastMove={x:e.clientX,y:e.clientY,trusted:e.isTrusted};
      },{once:true});
      return window.__lhPresence.state.touchTargets[name];
    },name);
    await move(destination);
    await p.waitForFunction(()=>window.lastMove,null,{timeout:5000});
    const delivered=await p.evaluate(()=>window.lastMove);
    assert(delivered.trusted&&Math.hypot(delivered.x-destination.x,delivered.y-destination.y)<1.5);
    return state(p);
  }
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
    await cancel();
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
  // Un événement regroupé par le navigateur pendant une caresse reste
  // dans la même prise, même si les deux joues sont éloignées à l'écran.
  const across=await sweepTo('rightCheek');
  assert.equal(across.contactDetail?.touch.since,begin);
  assert.equal(across.contactDetail.touch.side,-1);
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
  // Sur un écran chargé, le tout premier déplacement peut déjà
  // atteindre l'autre joue, sans échantillon intermédiaire sur le nez.
  await down((await state(p)).touchTargets.rightCheek);
  const first=(await wait(p,.14)).contactDetail.touch;
  assert.equal(first.side,-1);
  const swipe=(await sweepTo('leftCheek')).contactDetail?.touch;
  assert.equal(swipe?.since,first.since);
  assert.equal(swipe.side,1);
  assert.equal(swipe.mode,'stroke');
  assert(swipe.travel>.42);
  const brushed=await wait(p,.14);
  assert(brushed.brush?.count>1&&brushed.feedback);
  await shot(p,tag+'-passage');
  await cancel();
  const released=await wait(p,2.1);
  assert(!released.brush&&!released.feedback&&!released.contact);
  assert.deepEqual(released.life.moments,sample.life.moments);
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
  const taps=[];
  for(const key of ['i','Shift+i','t','i','t']){
    await p.keyboard.press(key);
    taps.push(await wait(p,.19));
  }
  const enough=await state(p);
  assert.deepEqual(taps.map(t=>t.patReaction.kind),['soft','playful','playful','playful','enough']);
  assert.equal(enough.patReaction.kind,'enough');
  assert.equal(enough.life.moments[0].kind,'startle');
  // Vérifier qu'on voit le retrait, au-delà de son inscription au carnet.
  const retreat=await wait(p,.18);
  assert(retreat.expression.worry>taps[1].expression.worry+.35);
  assert(retreat.expression.nuzzle<-.45&&retreat.expression.joy<taps[1].expression.joy-.38);
  await shot(p,tag+'-retrait');
  await close();
  console.log(tag,'· deux joues, front, antennes, premier balayage, continuité, annulation, pause et clavier OK');
}

async function choose(p,kind,mobile,evidence){
  async function tabTo(selector){
    for(let i=0;i<6;i++){
      await p.keyboard.press('Tab');
      if(await p.locator(selector).evaluate(node=>node.matches(':focus-visible')&&
        parseFloat(getComputedStyle(node).outlineWidth)>=2))return;
    }
    assert.fail('Cible inaccessible ou sans indicateur de focus · '+selector);
  }
  if(mobile)await p.locator('#guide').tap();
  else{
    await p.keyboard.press('g');
    await tabTo('#free-help summary');
  }
  if(!await p.locator('#free-help[open]').count()){
    if(mobile)await p.locator('#free-help summary').tap();
    else await p.keyboard.press('Enter');
  }
  const active=p.locator('#toys [aria-pressed=true]');
  assert.equal(await active.getAttribute('data-toy'),(await state(p)).selection);
  const buttons=p.locator('#toys button');
  assert.deepEqual((await buttons.allTextContents()).map(s=>s.trim()),['La balle','Le ballon léger','Le culbuto']);
  assert(await buttons.evaluateAll(list=>list.every(b=>b.offsetWidth>=44&&b.offsetHeight>=44&&b.scrollWidth<=b.offsetWidth+1)));
  if(evidence)await shot(p,evidence);
  const select='#toys [data-toy='+kind+']';
  if(mobile)await p.locator(select).tap();
  else{
    await tabTo(select);
    if(evidence){
      // L'ombre et le fond de la case sélectionnée disparaissent en
      // couleurs forcées. Conserver un signe distinct du cadre de focus.
      for(const forcedColors of ['none','active']){
        await p.emulateMedia({forcedColors});
        assert(await buttons.evaluateAll(list=>list.every(b=>{
          const tick=getComputedStyle(b,'::after');
          const visible=tick.content!=='none'&&tick.borderRightStyle==='solid'&&parseFloat(tick.borderRightWidth)>=2;
          return visible===(b.getAttribute('aria-pressed')==='true');
        })),'Repère du jouet actif · '+forcedColors);
        assert(await p.locator(select).evaluate(b=>b.matches(':focus-visible')&&parseFloat(getComputedStyle(b).outlineWidth)>=3));
        await shot(p,evidence+(forcedColors==='none'?'-focus':'-contraste'));
      }
      await p.emulateMedia({forcedColors:'none'});
    }
    await p.keyboard.press('Enter');
  }
  const s=await state(p);
  assert.equal(s.selection,kind);
  assert.equal(!!s.ball,kind==='ball');
  assert(!s.contact&&!s.feedback&&!s.grab);
  return s;
}

// Arrêter la scène par sa commande publique au premier contact mesuré.
// On peut ainsi vérifier la même image sur des machines de vitesses différentes.
async function exchange(p,start,tag,kind,moments=[]){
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
  assert.deepEqual(after.life.moments,moments);
  assert.deepEqual(after.life.achievements,[]);
  return after;
}

async function toys(p,mobile){
  const tag=mobile?'tactile':'souris';
  const tap=point=>mobile?p.touchscreen.tap(point.x,point.y):p.mouse.click(point.x,point.y);
  for(const name of ['balloon','wobbler']){
    const at=await choose(p,name,mobile,name==='balloon'?tag+'-jouets':null);
    if(!mobile&&name==='balloon'){
      // En allant rejoindre le jouet, la souris peut passer au-dessus de
      // l'autre patte. Le simple survol ne doit pas détourner son regard.
      await p.waitForFunction(()=>window.__lhPresence.state.attempt?.result==='reaching');
      const swing=await state(p),other=swing.hands.find(h=>h.body!==swing.attempt.body);
      await p.mouse.move(other.x,other.y);
      const next=await wait(p,.06);
      assert.deepEqual(next.approach,swing.approach);
      assert.equal(next.gesture?.kind,'bat');
    }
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
  if(mobile){
    // Changer de jouet alors que le cadre réserve encore de la place
    // pour la course de la balle. Le ballon doit repartir au centre.
    const origin=(await wait(p,.97)).camera.origin.x;
    await p.keyboard.press('b');
    const swinging=await wait(p,.85);
    assert(swinging.camera.origin.x-origin>7);
    const next=await choose(p,'balloon',true);
    assert(Math.abs(next.camera.origin.x-origin)<2.5);
    assert(Math.abs((await wait(p,.44)).camera.origin.x-origin)<2.5);
  }
  console.log(tag,'· sélecteur, quatre contacts physiques, pause, saisie, changement, R et rechargement OK');
}

// Deux glissés de part et d'autre, puis un dernier un peu trop large.
// Viser sur l'image. Une frappe oblique peut ramener le ballon vers la
// caméra entre les deux prises.
async function passes(p,mobile){
  const {down,move,up,close}=await pointer(p,mobile);
  const click=async selector=>{
    const el=p.locator(selector);
    await el.evaluate(d=>d.scrollIntoView({block:'center',behavior:'instant'}));
    const r=await el.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(mobile)await p.touchscreen.tap(x,y);
    else await p.mouse.click(x,y);
    await p.clock.runFor(64);
  };
  await click('#guide');
  if(!await p.locator('#free-help[open]').count())await click('#free-help summary');
  await click('[data-toy=balloon]');
  let s=await state(p),last=s.t,low=Infinity;
  assert(s.selection==='balloon'&&!s.paused);
  async function advance(ms){
    const before=s.t;
    await p.clock.runFor(ms);
    s=await state(p);
    assert(s.t>before&&!s.paused);
    assert(!s.failed&&!s.falls&&!s.grab&&!s.ball&&!s.toy.returning);
    assert(!s.life.rally&&!s.life.achievements.length&&!s.life.moments.length);
    low=Math.min(low,s.toy.point[2]);
  }
  for(const [i,body] of [13,16,13,16].entries()){
    while(s.t-last<5.2){
      await advance(s.attempt?.since>last?32:96);
      if(s.attempt?.since>last&&s.attempt.result!=='reaching')break;
    }
    const a=s.attempt;
    assert(a?.since>last&&a.body===body,JSON.stringify(a));
    if(i===3){
      assert(a.result==='miss'&&!a.contact&&s.toy.velocity[2]<0,JSON.stringify(a));
      break;
    }
    assert.equal(a.result,'returned');
    assert(a.contact?.body===body&&a.contact.depth>0&&a.contact.up>.006&&s.toy.velocity[2]>.115);
    while(s.t-last<1.38||s.toy.point[2]>.835||s.toy.velocity[2]>-.08){
      await advance(80);
      assert(s.t-last<10);
    }
    const start=s.toy.screen;
    const x=s.camera.origin.x+(i===2?.933:body===13?.706:-.706)*start.scale;
    const y=s.touchTargets.forehead.y-.06*start.scale;
    await down(start);
    for(let n=1;n<=16;n++){
      const t=.5*(1-Math.cos(n*Math.PI/16));
      await move({x:start.x+t*(x-start.x),y:start.y+t*(y-start.y)});
      await advance(32);
      assert(s.contact==='toy'&&s.toy.target);
    }
    await advance(176);
    const b=s.toy.screen;
    assert(Math.hypot(b.x-x,b.y-y)<.54*b.radius);
    await up();
    last=s.t;
  }
  await close();
  assert(low>.65);
  console.log(s.renderer,'· ballon de droite à gauche puis de gauche à droite, trois renvois puis un raté, hauteur minimale',low.toFixed(3),'m');
}

async function drag(p,mobile){
  const tag=mobile?'tactile':'souris';
  const {down,move,up,cancel,close}=await pointer(p,mobile);
  for(const kind of ['balloon','wobbler']){
    const b=kind==='balloon';
    await choose(p,kind,mobile);
    const first=await wait(p,.32),from=first.toy.screen.parts[0];
    await down(from);
    assert.equal((await state(p)).contact,'toy');
    for(let i=1;i<=12;i++){
      const step=from.scale*i/12;
      await move({x:from.x+step*(b?1.413:1.524),y:from.y-(b?.114*step:0)});
      const s=await wait(p,b?.044:.09);
      assert(s.toy.target&&s.contact==='toy'&&!s.attempt?.solo);
    }
    const hold=await wait(p,b?.48:1.54);
    const q=hold.toy.pivot??hold.toy.point;
    assert(q[1]>.37,kind+' · déplacement du centre '+q);
    assert(hold.toy.screen.x>p.viewportSize().width*.5);
    assert(!hold.force&&!hold.grab&&!hold.failed);
    await shot(p,tag+'-'+kind+'-gauche');
    await up();
    const strike=await exchange(p,hold.t,tag+'-'+kind+'-patte-gauche','bat');
    assert.equal(strike.attempt.body,16);
    if(b){
      await p.keyboard.down('o');
      await p.keyboard.down('ArrowDown');
      const floor=await wait(p,1.56);
      await p.keyboard.up('ArrowDown');
      await p.keyboard.up('o');
      assert(floor.toy.point[2]<.2);
      await wait(p,.5);
      await p.keyboard.press('v');
      const lift=await wait(p,.28);
      assert(lift.toy.returning&&lift.toy.velocity[2]>0&&!lift.contact);
      // Le ballon peut déjà avoir rebondi au plafond au prochain aller-
      // retour de Playwright. Mesurer l'impulsion dès l'événement clavier.
      await p.evaluate(()=>{
        function track(e){
          if(e.key.toLowerCase()!=='b')return;
          removeEventListener('keydown',track,true);
          const before=window.__lhPresence.state;
          const peak=window.peak={before:before.toy.velocity[2],speed:0,side:0};
          function measure(){
            const s=window.__lhPresence.state;
            if(!s.toy.returning){
              peak.speed=Math.max(peak.speed,s.toy.velocity[2]);
              peak.side=Math.max(peak.side,s.toy.velocity[1]);
            }
            if(s.t-before.t<.6)requestAnimationFrame(measure);
          }
          requestAnimationFrame(measure);
        }
        addEventListener('keydown',track,true);
      });
      await p.keyboard.press('Shift+b');
      const bat=await wait(p,.14);
      const peak=await p.evaluate(()=>window.peak);
      assert(!bat.toy.returning&&peak.speed>peak.before+.2&&peak.side>.08,JSON.stringify(peak));
    }else{
      const head=(await wait(p,1.52)).toy.screen;
      await down(head);
      await move({x:head.x+.235*head.scale,y:head.y+.07*head.scale});
      const tilt=await wait(p,.46);
      assert(tilt.toy.axis[2]<.99&&tilt.toy.target);
      await shot(p,tag+'-culbuto-incline');
      await cancel();
      const free=await wait(p,.24);
      assert(!free.toy.target&&!free.contact&&!free.feedback&&!free.grab);
      assert(free.toy.omega.some(v=>Math.abs(v)>.045));
      await p.keyboard.down('Shift');
      await p.keyboard.down('o');
      await p.keyboard.up('Shift');
      await p.keyboard.down('ArrowLeft');
      const held=await wait(p,.35);
      assert(held.toy.target&&held.toy.pivot[1]<free.toy.pivot[1]-.02);
      await p.keyboard.press('Space');
      const frozen=await state(p);
      assert(frozen.paused&&!frozen.contact&&!frozen.feedback&&!frozen.toy.target);
      await p.keyboard.up('ArrowLeft');
      await p.keyboard.up('o');
      await p.waitForTimeout(170);
      assert.deepEqual(await state(p),frozen);
      await p.keyboard.press('Space');
      const resumed=await wait(p,.3);
      assert(!resumed.toy.target&&!resumed.contact&&!resumed.life.moments.length);
    }
  }
  await close();
  console.log(tag,'· deux traversées, patte gauche, rappel, inclinaison, socle, annulation et pause OK');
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

// Une visite avec l'ancien carnet minimal, sans modifier l'état du
// contrôleur. Vérifier le mouvement visible autant que le choix du geste.
async function tempo(p,mobile){
  const tag=mobile?'tactile':'souris';
  const visit=async energy=>{
    await p.evaluate(e=>sessionStorage.setItem('energie-test',e),energy);
    await p.reload();
    await p.waitForFunction(()=>window.__lhPresence?.state?.t>1.3);
    const s=await state(p);
    assert(Math.abs(s.life.traits.energy-energy)<.02&&s.life.visits===2);
  };
  await visit(.33);
  await p.waitForFunction(()=>{
    const s=window.__lhPresence.state;
    return s.invitation?.subject==='paw'||s.t>22;
  });
  const start=await state(p);
  assert.equal(start.gesture?.kind,'choice');
  const look=async (age,subject,file)=>{
    await p.waitForFunction(t=>window.__lhPresence.state.t>t,start.gesture.since+age);
    const s=await state(p);
    assert.equal(s.invitation?.subject,subject);
    assert(!s.life.moments.length&&!s.life.achievements.length&&!s.activity&&!s.fallen);
    assert.equal(s.ball.hits,start.ball.hits);
    if(file)await shot(p,tag+'-'+file);
    return s;
  };
  const paw=await look(1.13,'paw','choix-patte');
  const hand=paw.hands.find(h=>h.body===paw.gesture.body);
  assert((paw.head.x-hand.x)/paw.head.scale>.335,'La patte masque son regard');
  const toy=await look(2.28,'toy','choix-jouet');
  const visitor=await look(4.14,'visitor','choix-visiteur');
  assert(toy.expression.turn<paw.expression.turn-.18);
  assert(visitor.expression.gaze>toy.expression.gaze+.35);
  await look(5.1,undefined);

  const rest=async label=>{
    await p.keyboard.down('z');
    const held=await wait(p,.82);
    assert(held.contactDetail?.touch?.mode==='hold'&&!held.gesture&&!held.invitation);
    assert(!held.brush);
    await shot(p,tag+'-repos-'+label);
    await p.keyboard.up('z');
    return held.expression;
  };
  await visit(.115);
  await p.waitForFunction(()=>{
    const s=window.__lhPresence.state;
    return s.gesture?.kind==='doze'||s.t>12;
  });
  const sleepy=await wait(p,2.1);
  assert(sleepy.expression.tired>.94&&sleepy.expression.open<.1);
  await shot(p,tag+'-somnolence');
  const tired=await rest('fatigue');
  await visit(.94);
  const lively=await rest('eveil');
  assert(lively.comfort>tired.comfort+.1&&lively.nuzzle>tired.nuzzle+.06);
  console.log(tag,'· ancien carnet, trois regards sans contact, repos et même pression selon l’énergie OK');
}

// Le contrôle de chaque format inclut de vraies prises. Les captures
// utilisent les pixels CSS pour comparer les deux moteurs à taille égale.
// Une main quitte la patte et revient sur la tête à l'instant où la
// commande de rappel apparaît. Garder la cible sous le doigt.
async function framing(p,webgl){
  const cdp=await p.context().newCDPSession(p);
  const {down,move,up,close}=await pointer(p,true);
  const tag=webgl?'webgl':'canvas';
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:44,right:44}});
  await p.keyboard.press('r');
  const h=(await wait(p,4)).hands.find(a=>a.body===13);
  await down(h);
  assert.equal((await state(p)).contact,'hand');
  await move({x:h.x+.39*h.scale,y:h.y});
  await p.waitForFunction(()=>window.__lhPresence.state.force>0);
  const walking=await wait(p,3.5);
  assert(walking.walked>=5&&!await p.isVisible('#recall'));
  await up();
  await p.waitForFunction(()=>window.__lhPresence.state.focus.kind==='release');
  const before=(await state(p)).head;
  await p.waitForSelector('#recall:visible');
  const after=(await wait(p,.11)).head;
  const zoom=after.depth*after.scale/(before.depth*before.scale);
  assert(Math.abs(zoom-1)<.04,tag+' · variation de focale '+zoom);
  await shot(p,tag+'-640x280-rappel');
  await down(before);
  assert.equal((await state(p)).contact,'head');
  await up();
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:0,right:0}});
  await p.setViewportSize({width:320,height:568});
  await p.waitForSelector('#recall:visible');
  const s=await wait(p,.14);
  const hint=await p.locator('#hint').boundingBox();
  for(const foot of s.feet)assert(foot.y+.09*foot.scale<hint.y,tag+' · message sur les pieds');
  await shot(p,tag+'-320x568-rappel');
  // Le haut du ballon passait sous Atelier, la tête du culbuto sous le
  // message de droite. Contrôler tout le contour, avec les marges système.
  for(const [kind,width,height,edge] of [['balloon',640,280,44],['wobbler',844,390,59]]){
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:edge,right:edge}});
    await p.setViewportSize({width,height});
    await p.keyboard.press('r');
    await wait(p,1.56);
    await choose(p,kind,true);
    const b=kind==='balloon';
    await wait(p,.21);
    if(!b){
      await p.keyboard.down('Shift');
      await p.keyboard.down('o');
      await p.keyboard.up('Shift');
      await p.keyboard.down('ArrowRight');
      const pushed=await wait(p,1.93);
      assert(pushed.toy.pivot[1]>.46);
      await p.keyboard.up('ArrowRight');
      await p.keyboard.up('o');
      await wait(p,.36);
    }
    const x=b?'ArrowLeft':'ArrowRight',y=b?'ArrowUp':'ArrowDown';
    await p.keyboard.down('o');
    await p.keyboard.down(x);
    await p.keyboard.down(y);
    const atEdge=await wait(p,b?.91:.61),toy=atEdge.toy;
    assert(toy.target&&(b?toy.point[2]>1.24:toy.axis[2]<.7));
    const bars=await p.locator('#hint,#controls,#recall,#atelier,#journal').evaluateAll(nodes=>
      nodes.filter(node=>node.offsetWidth).map(node=>node.getBoundingClientRect().toJSON()));
    for(const {x,y,radius} of toy.screen.parts)for(const box of bars){
      const gap=Math.hypot(Math.max(box.left-x,x-box.right,0),Math.max(box.top-y,y-box.bottom,0));
      assert(gap>=radius,tag+' · '+kind+' sous une commande en paysage');
    }
    await shot(p,tag+'-'+width+'x'+height+'-bord');
    await p.keyboard.up(x);
    await p.keyboard.up(y);
    await p.keyboard.up('o');
    const front=(await wait(p,.18)).touchTargets.forehead;
    await down(front);
    for(const delay of [.08,.55]){
      const contact=await wait(p,delay);
      assert.equal(contact.contactDetail?.touch.region,'forehead');
      assert(!contact.contactDetail.touch.travel&&!contact.brush);
      const gap=Math.hypot(front.x-contact.feedback.x,front.y-contact.feedback.y)/front.scale;
      assert(gap<.13,tag+' · gant décalé après le jouet '+gap);
    }
    await shot(p,tag+'-'+width+'x'+height+'-main');
    await up();
  }
  await close();
  await cdp.detach();
  console.log(tag,'· rappel après la marche et jouets aux bords, front accessible, focale × '+zoom.toFixed(3));
}

const layouts=[[320,568],[390,844],[844,390],[768,1024],[1366,768],[1920,1080]];
async function layout(p,mobile,webgl){
  const {width:w,height:h}=p.viewportSize();
  const tag=(webgl?'webgl':'canvas')+'-'+w+'x'+h;
  const {down,move,up,cancel,close}=await pointer(p,mobile);
  async function visible(s,points){
    assert(!s.failed&&!s.fallen&&s.dt===1/800);
    for(const a of points){
      const gap=Math.min(a.x,w-a.x,a.y,h-a.y);
      assert(gap>=(a.radius??4),tag+' · hors cadre '+JSON.stringify(a));
    }
    const obstructed=await p.evaluate(points=>points.filter(({x,y})=>
      document.elementFromPoint(x,y)?.id!=='presence'),points);
    assert.deepEqual(obstructed,[],tag+' · une commande recouvre un point de prise');
  }
  const first=await state(p);
  await visible(first,[...Object.values(first.touchTargets),...first.hands,first.ball.screen]);
  await shot(p,tag+'-accueil');
  const zones=[['crown','crown',0],['leftCheek','cheek',1],['rightCheek','cheek',-1]];
  for(const [name,region,side] of zones){
    const a=(await state(p)).touchTargets[name];
    await down(a);
    const s=await wait(p,.18);
    const t=s.contactDetail?.touch;
    assert(t?.region===region&&t.side===side,tag+' · '+name+' '+JSON.stringify(t));
    assert(!t.travel&&t.force>0&&!s.brush);
    const gap=Math.hypot(s.feedback.x-a.x,s.feedback.y-a.y)/a.scale;
    assert(gap<.13,tag+' · '+name+' · déplacement du gant '+gap);
    await cancel();
    await wait(p,.32);
  }
  const point=(await state(p)).touchTargets.forehead;
  await down(point);
  for(let i=1;i<=5;i++)await move({x:point.x+.019*i*point.scale,y:point.y});
  const stroke=await wait(p,.46);
  assert(stroke.contactDetail?.touch.region==='forehead'&&stroke.brush?.count,
    tag+' · front '+JSON.stringify(stroke.contactDetail?.touch));
  await shot(p,tag+'-front');
  await up();
  await p.keyboard.press('Space');
  const still=await state(p);
  assert(still.paused&&still.brush?.count>0);
  const unchanged=async()=>{
    const q=await state(p);
    for(const key of ['t','steps','expression','brush','life','lastTouch'])assert.deepEqual(q[key],still[key],tag+' · '+key);
  };
  await p.keyboard.press('g');
  await p.locator('#display-jump').click();
  for(const option of ['light','fine','auto']){
    await p.locator('#fur').selectOption(option);
    assert.equal((await state(p)).fineFur,option==='fine'||option==='auto'&&!mobile);
    await unchanged();
  }
  await p.locator('#close').click();
  await p.setViewportSize({width:w+4,height:h+17});
  await p.waitForFunction(w=>document.querySelector('#presence').clientWidth===w,w+4);
  await unchanged();
  await p.setViewportSize({width:w,height:h});
  await p.waitForFunction(w=>document.querySelector('#presence').clientWidth===w,w);
  await unchanged();
  await shot(p,tag+'-pause');
  await p.locator('#pause').click();
  for(const kind of ['balloon','wobbler']){
    await choose(p,kind,mobile,kind==='balloon'?tag+'-jouets':null);
    const start=await wait(p,.26);
    await visible(start,start.toy.screen.parts);
    // Sur WebGL logiciel, encoder une grande capture peut couvrir tout
    // le renvoi. Viser l'image en cours et photographier la prise réelle.
    const a=(await state(p)).toy.screen;
    await down(a);
    assert.equal((await state(p)).contact,'toy',tag+' · '+kind);
    await move({x:a.x+.102*a.scale,y:a.y+.028*a.scale});
    const pull=await wait(p,.18);
    assert(pull.toy.target&&pull.feedback?.kind==='toy');
    await shot(p,tag+'-'+kind);
    await cancel();
    const end=await wait(p,.12);
    assert(!end.contact&&!end.toy.target&&!end.failed&&!end.ball);
    if(kind==='wobbler'&&w<h){
      // Sur téléphone et tablette la tête allait auparavant jusqu'à
      // sortir de l'écran avec le socle au bout du tapis.
      await p.keyboard.down('Shift');
      await p.keyboard.down('o');
      await p.keyboard.up('Shift');
      await p.keyboard.down('ArrowLeft');
      await wait(p,.87);
      await p.keyboard.up('ArrowLeft');
      await p.keyboard.up('o');
      await wait(p,.37);
      await p.keyboard.down('o');
      await p.keyboard.down('ArrowLeft');
      await p.keyboard.down('ArrowDown');
      const extreme=await wait(p,.64);
      assert(extreme.toy.axis[2]<.7);
      await visible(extreme,extreme.toy.screen.parts);
      await shot(p,tag+'-bascule');
      await p.keyboard.up('ArrowDown');
      await p.keyboard.up('ArrowLeft');
      await p.keyboard.up('o');
    }
  }
  assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  await close();
  console.log(tag,'· cibles accessibles, front et joues, deux qualités, pause, taille et jouets OK');
}

// « Accepter » doit rester un choix. Le jouet ne disparaît pas et ne
// glisse pas sous les commandes quand une proposition arrive ou expire.
async function offer(p,webgl){
  const kind=webgl?'wobbler':'balloon',tag=webgl?'webgl':'canvas';
  await choose(p,kind,true);
  const {down,up,close}=await pointer(p,true);
  async function propose(){
    await p.keyboard.press('g');
    await p.locator('[data-family="'+catalogue.get('invite').family+'"]').tap();
    const item=p.locator('[data-activity="invite"]');
    if(!await item.evaluate(d=>d.open))await item.locator('summary').tap();
    await item.locator('.begin').tap();
  }
  for(const [w,h] of [[568,320],[790,481],[390,844]]){
    await p.setViewportSize({width:w,height:h});
    const before=await wait(p,.65);
    await propose();
    const check=async s=>{
      assert(s.activity?.state==='invitation'&&s.toy?.kind===kind&&!s.attempt&&!s.ball);
      assert(Math.abs(s.camera.origin.scale/before.camera.origin.scale-1)<.01);
      assert(Math.hypot(s.camera.origin.x-before.camera.origin.x,s.camera.origin.y-before.camera.origin.y)<2);
      const clear=await p.evaluate(parts=>{
        const bars=['#hint','#atelier','#journal','#controls','#play-bar'].map(q=>
          document.querySelector(q).getBoundingClientRect());
        const buttons=[...document.querySelectorAll('#play-bar button')];
        return buttons.every(b=>b.offsetHeight>=44&&b.offsetWidth>=44&&b.scrollWidth<=b.offsetWidth+1)&&
          bars.every((b,i)=>b.top>=0&&b.left>=0&&b.bottom<=innerHeight&&b.right<=innerWidth&&
            bars.slice(i+1).every(r=>b.x>=r.right||b.right<=r.x||b.y>=r.bottom||b.bottom<=r.y)&&
            parts.every(({x,y,radius})=>Math.hypot(Math.max(0,b.left-x,x-b.right),Math.max(0,b.top-y,y-b.bottom))>radius));
      },s.toy.screen.parts);
      assert(clear,tag+' · accès au jouet et à la proposition · '+w);
    };
    const first=await wait(p,.7);
    await shot(p,tag+'-'+w+'-proposition');
    await check(first);
    await p.keyboard.press('v');
    const other=await wait(p,.32);
    assert.notEqual(other.activity.id,first.activity.id);
    await check(other);
    if(w>h){
      await p.keyboard.press('Space');
      const paused=await state(p);
      await check(paused);
      assert(paused.paused);
      await p.keyboard.press('Space');
      await down((await state(p)).toy.screen.parts.at(-1));
    }else await p.keyboard.down('o');
    const held=await wait(p,.08);
    assert(held.contact==='toy'&&held.toy.target&&!held.activity&&!held.attempt&&!held.life.rally);
    if(w>h)await up();
    else await p.keyboard.up('o');
    const free=await wait(p,.15);
    assert(!free.activity&&!free.toy.target&&Math.abs(free.camera.origin.scale/before.camera.origin.scale-1)<.01);
  }
  // La même main peut choisir d'accepter en touchant le coussinet.
  await propose();
  let ready=await state(p);
  for(let i=0;i<3&&!ready.activity.target.body;i++){
    await p.keyboard.press('v');
    ready=await state(p);
  }
  const {activity,hands}=await wait(p,1.63);
  const palm=hands.find(h=>h.body===activity.target.body);
  assert(palm&&activity.state==='invitation');
  await down(palm);
  assert.equal((await state(p)).contact,'hand');
  await up();
  const accepted=await wait(p,.23);
  assert(accepted.activity?.id===activity.id&&accepted.activity.state!=='invitation');
  assert(accepted.selection===kind&&!accepted.toy&&!accepted.ball&&!accepted.attempt);
  await close();
  console.log(tag,'· invitation, autre idée, reprise du jouet et accord de la paume sans changement de cadre pendant la proposition OK');
}

// Le carnet reste partagé. Les jouets, les prises et le sens des caresses
// appartiennent à leur seule page, même pendant un événement de stockage.
async function sessions(p,mobile){
  const key='laboratoire-humain/presence-v1';
  const read=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const start=async id=>{
    await p.keyboard.press('g');
    await p.locator('[data-family="'+catalogue.get(id).family+'"]').click();
    const item=p.locator('[data-activity="'+id+'"]');
    if(!await item.evaluate(d=>d.open))await item.locator('summary').click();
    await item.locator('.begin').click();
    const s=await state(p);
    assert(s.activity?.id===id&&!s.contact&&!s.feedback);
    return s;
  };
  await choose(p,'balloon',mobile);
  await p.keyboard.press('k');
  const first=await wait(p,1.1);
  assert(first.life.moments[0].kind==='stroke'&&first.selection==='balloon');
  const other=await p.context().newPage();
  other.setDefaultTimeout(90000);
  other.on('pageerror',error=>errors.push(error.message));
  await other.goto(p.url());
  await other.waitForFunction(()=>window.__lhPresence?.state?.t>1.3);
  const fresh=await state(other);
  assert(fresh.selection==='ball'&&!fresh.lastTouch&&!fresh.brush);
  assert.deepEqual(fresh.life.moments,first.life.moments);
  await choose(other,'wobbler',mobile);
  await other.keyboard.press('m');
  await other.waitForFunction(()=>window.__lhPresence.state.life.moments.length===2);
  await p.bringToFront();
  await p.waitForFunction(()=>window.__lhPresence.state.life.moments.length===2);
  const a=await state(p),b=await state(other);
  assert(a.selection==='balloon'&&b.selection==='wobbler'&&!a.contact&&!b.contact);
  assert(!a.life.rally&&!b.life.rally&&!a.life.achievements.length);
  const saved=await read(p);
  assert.deepEqual(saved.moments.map(m=>m.kind),a.life.moments.map(m=>m.kind));
  assert(!/balloon|wobbler|cheek|antenna|forehead|reversals|brush/.test(JSON.stringify(saved)));
  await other.close();
  await p.keyboard.down('o');
  assert((await state(p)).contact==='toy');
  const high=await start('highFive');
  await p.keyboard.up('o');
  assert(high.selection==='balloon'&&!high.toy&&!high.ball&&!high.attempt);
  await p.keyboard.press('o');
  assert(!(await state(p)).contact);
  await p.keyboard.press('Escape');
  const back=await wait(p,.14);
  assert(back.toy?.kind==='balloon'&&!back.toy.target&&!back.activity);
  for(const id of ['leftBall','cooperative']){
    await choose(p,'wobbler',mobile);
    const game=await start(id);
    assert(game.selection==='ball'&&game.ball?.screen&&!game.toy&&!game.attempt);
    await p.keyboard.press('Escape');
    await wait(p,.15);
  }
  console.log(first.renderer,'· deux onglets, mémoire partagée, sélection locale, activité et défi avec la balle OK');
}

// Le document autonome contient tout le jeu, y compris si le navigateur
// interdit le stockage pour les URL locales.
async function standalone(p,mobile,persistent){
  const {renderer,life}=await state(p);
  const tag=native?engineName+(mobile?'-tactile':'-bureau'):renderer==='WebGL2'?'webgl':'canvas';
  assert.equal(await p.evaluate(()=>navigator.onLine),false);
  assert(p.url().startsWith(fromDisk?'file:':'http://localhost/'));
  assert.equal(life.persistent,persistent);
  await p.keyboard.press('Shift+k');
  const rub=await wait(p,.4);
  assert(rub.brush.count&&rub.contactDetail.touch.side===1);
  await shot(p,tag+'-autonome-caresse');
  await wait(p,1.25);
  for(const kind of ['balloon','wobbler']){
    const ready=await choose(p,kind,mobile);
    await exchange(p,ready.t,tag+'-autonome-'+kind,'bat',ready.life.moments);
  }
  const recent=(await state(p)).life;
  assert.deepEqual(recent.moments.map(m=>m.kind),['stroke']);
  assert.equal(recent.rally,0);
  assert(!recent.achievements.length);
  // Aller-retour dans la pièce voisine. Suspendre le salut de l'Atelier
  // et vérifier sa relecture même après une nouvelle poussée du culbuto.
  await p.mouse.move(43,38);
  await p.locator('#atelier').click();
  const atelier=p.frameLocator('#visit[open] iframe');
  await atelier.locator('#pad:enabled').waitFor();
  const studio=p.frames().find(f=>f!==p.mainFrame());
  const suspended=await state(p);
  await studio.waitForFunction(()=>window.__lhMujoco.state.time>.7);
  await atelier.locator('#pause').click();
  await atelier.locator('#scrub').press('Home');
  await studio.waitForFunction(()=>window.__lhMujoco.state.replay);
  assert.equal((await state(p)).steps,suspended.steps);
  const read=()=>studio.evaluate(()=>{
    const {steps,qpos,paused,failed,measurement,grab,replay,shownTime,camera}=window.__lhMujoco.state;
    return {steps,qpos,paused,failed,measurement,grab,replay,shownTime,camera};
  });
  const initial=await read();
  assert(initial.paused&&!initial.failed&&!initial.measurement&&!initial.grab&&initial.replay,JSON.stringify(initial));
  await atelier.locator('#presence-link').click();
  await p.locator('#visit').waitFor({state:'hidden'});
  const back=await wait(p,.17);
  assert.equal(back.selection,'wobbler');
  assert.deepEqual(back.life.moments,suspended.life.moments);
  await p.keyboard.press('b');
  await wait(p,.23);
  assert.deepEqual(await read(),initial);
  await reloadRoom(p,engine);
  assert.equal(await p.evaluate(()=>navigator.onLine),false);
  await p.waitForFunction(()=>window.__lhPresence?.state?.t>.72);
  const fresh=await state(p);
  assert(fresh.selection==='ball'&&fresh.ball&&!fresh.toy&&!fresh.brush&&!fresh.lastTouch);
  assert.equal(fresh.life.persistent,persistent);
  assert.deepEqual(fresh.life.moments.map(m=>m.kind),persistent?['stroke']:[]);
  console.log(tag,renderer,'· document autonome',fromDisk?'sur disque':'en mémoire',
    '· hors connexion, deux renvois, Atelier indépendant et rechargement, stockage',
    persistent?'autorisé':'refusé');
}

const offline=process.argv.includes('--presence');
const engineName=process.argv.find(s=>s.startsWith('--browser='))?.slice(10)??'chromium';
const engine={chromium,firefox,webkit}[engineName],native=engine!==chromium;
assert(engine,'Navigateur inconnu · '+engineName);
const fromDisk=process.argv.includes('--file')||native;
const server=offline?null:spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','0'],{stdio:['ignore','pipe','inherit']});
const errors=[];
try{
  const file=offline?(await import('./build-offline.mjs')).offlinePath:null;
  const url=offline?(fromDisk?pathToFileURL(file).href:'http://localhost/presence.html'):
    (await once(server.stdout,'data'))[0].toString().trim().split(' ').at(-1)+'presence.html';
  const selected=process.argv.slice(2).filter(s=>!s.startsWith('--'));
  if(native)assert(offline&&selected.length===1&&selected[0]==='standalone',
    'Firefox et WebKit sont disponibles avec npm run test:presence:standalone');
  const tests=['coat','touch','toys','drag','passes','curiosity','tempo','framing','offer','sessions'];
  for(const name of selected)assert([...tests,'standalone','layouts'].includes(name),'Parcours inconnu · '+name);
  const wants=name=>!selected.length||selected.includes(name);
  for(const webgl of [true,false]){
    const browser=await engine.launch(native?{}:{executablePath:process.env.CHROMIUM_PATH||undefined,
      args:[webgl?'--enable-unsafe-swiftshader':'--disable-webgl','--disable-dev-shm-usage']});
    try{
      const routes=tests.filter(wants).map(name=>
        [name,...(name==='framing'?[640,280]:name==='offer'?[568,320]:webgl?[1366,768]:name==='drag'?[320,568]:[390,844])]);
      if(selected.includes('standalone'))routes.push(['standalone',...(webgl?[1060,760]:[390,844])]);
      if(selected.includes('layouts'))for(const size of layouts)routes.push(['layout',...size]);
      for(const [name,width,height] of routes){
        const mobile=width<=960;
        const context=await browser.newContext({offline:offline&&engine!==webkit,locale:'fr-FR',
          hasTouch:mobile,isMobile:mobile&&engine!==firefox,deviceScaleFactor:mobile?2:1,viewport:{width,height}});
        const p=await context.newPage();
        p.setDefaultTimeout(90000);
        p.on('pageerror',e=>errors.push(e.message));
        p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
        // Comme le parcours des 36 activités, fournir uniquement le HTML
        // en mémoire sur les postes qui interdisent file:// dans Chromium.
        if(offline)await p.route(/^https?:/,request=>{
          if(request.request().url()===url&&request.request().isNavigationRequest()&&request.request().frame()===p.mainFrame())
            return request.fulfill({path:file,contentType:'text/html;charset=utf-8'});
          errors.push(request.request().url());
          return request.abort();
        });
        if(name==='standalone'&&!webgl)await p.addInitScript(()=>{
          Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Refus','SecurityError')}});
        });
        await p.addInitScript(name=>{
          let seed=73;
          Math.random=name==='curiosity'||name==='passes'?()=>.37:name==='tempo'?()=>.21:()=>((seed=seed*16807%2147483647)/2147483647);
          if(name==='tempo'&&sessionStorage.getItem('energie-test')){
            const energy=Number(sessionStorage.getItem('energie-test'));
            localStorage.setItem('laboratoire-humain/presence-v1',JSON.stringify({
              saved:Date.now(),visits:2,paused:false,moments:[],
              traits:{trust:.58,play:.43,energy,joy:.56,alarm:0,preference:0}
            }));
          }
        },name);
        if(name==='passes'){
          const time=new Date();
          await p.clock.install({time});
          await p.clock.pauseAt(new Date(+time+1500));
        }
        await p.goto(url);
        if(engine===webkit)await context.setOffline(true);
        if(name==='passes'){
          await p.waitForFunction(()=>window.__lhPresence?.state?.t!=null,null,{polling:100});
          await p.clock.runFor(1792);
        }
        await p.waitForFunction(()=>window.__lhPresence?.state?.t>1.55);
        if(native)assert(['WebGL2','Canvas 2D'].includes((await state(p)).renderer));
        else assert.equal((await state(p)).renderer,webgl?'WebGL2':'Canvas 2D');
        if(name==='coat'){
          await p.keyboard.press('Space');
          await coatPixels(p,webgl);
          if(webgl)await toyPixels(p);
        }
        if(name==='touch')await touch(p,mobile);
        if(name==='toys')await toys(p,mobile);
        if(name==='drag')await drag(p,mobile);
        if(name==='passes')await passes(p,mobile);
        if(name==='curiosity')await curiosity(p,mobile);
        if(name==='tempo')await tempo(p,mobile);
        if(name==='framing')await framing(p,webgl);
        if(name==='offer')await offer(p,webgl);
        if(name==='sessions')await sessions(p,mobile);
        if(name==='standalone')await standalone(p,mobile,!mobile);
        if(name==='layout'){
          try{await layout(p,mobile,webgl)}
          catch(error){
            console.error(error.message);
            errors.push(error.message);
            await shot(p,(webgl?'webgl-':'canvas-')+width+'-erreur');
          }
        }else assert.deepEqual(errors,[]);
        await context.close();
      }
    }finally{await browser.close()}
  }
  assert.deepEqual(errors,[]);
}finally{server?.kill()}
