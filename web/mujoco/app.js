// Capsule projection and painter ordering adapted from rust/browser/minimal/app.js.
// Coordinates come exclusively from MuJoCo geom_xpos/geom_xmat; no pose animation.
import {Physics,add,sub,mul} from './engine.js';
import {Recovery} from './recovery.js';
import {AdaptiveRecovery} from './r28.js';
import {Decision} from './r29.js';
const $=s=>document.querySelector(s),canvas=$('#simulation'),ctx=canvas.getContext('2d');
const diagnostic=$('#diagnostic'),toggle=$('#diagnostic-toggle');
let recovery=null,trial=null;
const adaptive=()=>recovery instanceof AdaptiveRecovery||recovery instanceof Decision;
function trialTick(){
 // Only move the target of the existing physical spring. No state restore.
 const n=physics.steps-trial.start;
 if(n===8000){
  trial.point=physics.worldPoint(16,[0,0,0]);
  physics.beginGrab(16,trial.point);
 }
 if(n>=8000&&n<11040){
  const u=Math.min(1,(n-8000)/400);
  physics.moveGrab(add(trial.point,[(trial.distance??.25)*(u*u*u*(10+u*(6*u-15))),0,0]));
 }
 if(n===11040)physics.release();
}
let getup=null,getupBusy=false,getupLoading=false,getupStarted=false,getupModule=null;
let getupContinuationStarted=false;
const loopback=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const localGetup=document.documentElement.dataset.getup==='known-entry'||loopback&&new URLSearchParams(location.search).get('getup')==='local';
const checkpointContinuation=loopback&&localGetup&&new URLSearchParams(location.search).get('continue')==='checkpoint';
const getupAssets={assetBase:new URL('./getup-assets/',import.meta.url)};
let physics=null,paused=true,failed=false,yaw=.65,pitch=.28,zoom=1,last=performance.now(),accumulator=0,pointer=null,parts=[];
const vworld=p=>[p[0],p[2],-p[1]], fromView=p=>[p[0],-p[2],p[1]];
function project(p){const center=getup&&physics?physics.data.subtree_com.slice(3,5):[0,0];const v=vworld([p[0]-center[0],p[1]-center[1],p[2]]),c=Math.cos(yaw),s=Math.sin(yaw),x=v[0]*c-v[2]*s,z=v[0]*s+v[2]*c,y=(v[1]-.75)*Math.cos(pitch)-z*Math.sin(pitch),depth=z*Math.cos(pitch)+(v[1]-.75)*Math.sin(pitch),scale=Math.min(canvas.width/(canvas.clientWidth<500?2.5:4),canvas.height/2.7)*zoom*5/Math.max(1,5+depth);return {x:canvas.width/2+x*scale,y:canvas.height*.53-y*scale,scale,depth};}
function line(a,b,color,width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
function draw(){const ratio=Math.min(devicePixelRatio,2),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}ctx.fillStyle='#e7e3d8';ctx.fillRect(0,0,w,h);ctx.lineCap='round';for(let i=-6;i<=6;i++){line(project([i*.5,-3,0]),project([i*.5,3,0]),'#c7c9bb',ratio);line(project([-3,i*.5,0]),project([3,i*.5,0]),'#c7c9bb',ratio);}parts=[];if(!physics)return;
 for(const g of physics.geometries()){const a=project(g.a),b=project(g.b);parts.push({...g,pa:a,pb:b,r:g.radius*(a.scale+b.scale)/2,depth:(a.depth+b.depth)/2});}
 // Soft floor marks locate the real body; no effect on physics.
 for(const p of parts){const a=project([p.a[0],p.a[1],.001]),b=project([p.b[0],p.b[1],.001]);line(a,b,'#8b998833',p.r*1.7);}
 parts.sort((a,b)=>b.depth-a.depth);for(const p of parts){const active=physics.grab?.body===p.body;line(p.pa,p.pb,'#31554e',p.r*2+2*ratio);const color=active?'#e6b471':p.name.includes('head')?'#d8cbb1':p.name.includes('foot')?'#6d9481':'#a0c8bb';line(p.pa,p.pb,color,p.r*2);if(Math.hypot(p.pa.x-p.pb.x,p.pa.y-p.pb.y)<.1){ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.pa.x,p.pa.y,p.r,0,Math.PI*2);ctx.fill();}}
 if(recovery&&!physics.grab&&!physics.fallen){
  for(const p of parts.filter(p=>p.name.endsWith('_hand'))){
   ctx.strokeStyle='#a8521d';ctx.lineWidth=1.5*ratio;
   ctx.beginPath();ctx.arc(p.pa.x,p.pa.y,p.r+3*ratio,0,Math.PI*2);ctx.stroke();
  }
 }
 if(physics.grab){const a=project(physics.worldPoint(physics.grab.body,physics.grab.local)),b=project(physics.grab.target);line(a,b,'#b96e39',2*ratio);ctx.strokeStyle='#b96e39';ctx.beginPath();ctx.arc(b.x,b.y,5*ratio,0,Math.PI*2);ctx.stroke();}
 if(toggle.checked&&recovery?.state)drawRecovery(recovery.state,ratio);
}

// Draw a plumb line from the measured COM and the applied traction vector.
// The orange arrow is independent of the thin line to the pointer target.
function drawRecovery({com,force},ratio){
 if(com){
  const a=project(com),b=project([com[0],com[1],0]);
  ctx.setLineDash([3*ratio,4*ratio]);line(a,b,'#964117',1.5*ratio);ctx.setLineDash([]);
  for(const pt of [a,b]){
   ctx.beginPath();ctx.arc(pt.x,pt.y,4*ratio,0,Math.PI*2);
   ctx.fillStyle='#b25218';ctx.fill();ctx.strokeStyle='#fff9ec';ctx.stroke();
  }
 }
 const grab=physics.grab;
 if(grab&&force){
  const point=physics.worldPoint(grab.body,grab.local),a=project(point),b=project(add(point,mul(force,.007)));
  const size=Math.hypot(b.x-a.x,b.y-a.y),angle=Math.atan2(b.y-a.y,b.x-a.x);
  if(size<2*ratio)return;
  line(a,b,'#a7460c',2.5*ratio);
  for(const side of [-.5,.5]){
   const length=Math.min(size/2,9*ratio);
   line(b,{x:b.x-length*Math.cos(angle+side),y:b.y-length*Math.sin(angle+side)},'#a7460c',2.5*ratio);
  }
 }
}
function statusText(){
 if(failed)return 'Simulation arrêtée';
 if(getupLoading)return 'Chargement GetUp…';
 if(getup){
  const name=getup.continuation?'Suite SLOW':'Essai GetUp';
  if(getup.done)return name+' · terminé en pause';
  if(paused)return name+' · en pause';
  if(getup.continuation)return 'Suite SLOW · observation';
  return getup.phase==='passive-fall'?'Essai GetUp · chute passive':
   getup.phase==='SLOW-moving'?'Essai GetUp · relevage':'Essai GetUp · réception';
 }
 if(paused)return physics.grab?'En pause · démarrez avant de tirer':adaptive()?'Décision d’appui · en pause':recovery?'Rattrapage · en pause':'En pause';
 if(trial&&physics.steps-trial.start<8000)return 'Station · traction à 10 s';
 if(recovery&&physics.grab&&pointer?.type==='grab'){
  const cm=100*Math.hypot(...sub(physics.grab.target,pointer.start));
  return recovery.state.phase+' · '+Math.round(cm)+' cm';
 }
 if(recovery)return physics.fallen?'Chute · commande relâchée':recovery.state?.phase||'Rattrapage · expérimental';
 if(physics.grab)return 'Membre saisi';
 if(physics.fallen)return 'Chute · commande relâchée';
 return physics.mode==='balance'?'Commande équilibre':'Passif';
}

// Wall-clock samples over active frames only. Keep the last complete window
// while paused. The frame-rate denominator includes frame stalls, even when
// the simulation accumulator caps the amount of time it can catch up.
let perf=null,windowSample=null;
function restartSample(){
 windowSample={frames:0,wall:0,sim:0,ms:0,calls:0};
}
function recordFrame(wall,sim,ms,calls){
 const s=windowSample;
 s.frames++;s.wall+=wall;s.sim+=sim;s.ms+=ms;s.calls+=calls;
 if(s.wall>=.5){
  perf={fps:s.frames/s.wall,physicsMsPerFrame:s.ms/s.frames,hz:s.calls/s.wall,ratio:s.sim/s.wall};
  restartSample();
 }
}

// Monotone chain on actual contact points in world XY. A point or segment
// is kept as such; there is no invented footprint under an airborne foot.
function supportHull(points){
 const sorted=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const unique=sorted.filter((p,i)=>!i||p[0]!==sorted[i-1][0]||p[1]!==sorted[i-1][1]);
 if(unique.length<3)return unique;
 function half(list){
  const chain=[];
  for(const p of list){
   while(chain.length>=2){
    const b=chain.at(-1),a=chain.at(-2);
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
    chain.pop();
   }
   chain.push(p);
  }
  return chain.slice(0,-1);
 }
 return [...half(unique),...half(unique.reverse())];
}
function drawMap({com,points=[]}){
 const hull=supportHull(points),centroid=[0,1].map(i=>points.length?points.reduce((s,p)=>s+p[i],0)/points.length:com[i]);
 const extent=[...points,com],scale=Math.min(300,...extent.flatMap(p=>[
  67/Math.abs(p[0]-centroid[0]),36/Math.abs(p[1]-centroid[1])
 ]));
 const x=p=>80+(p[0]-centroid[0])*scale,y=p=>46-(p[1]-centroid[1])*scale;
 $('#support-hull').setAttribute('d',hull.length>1?'M'+hull.map(p=>x(p)+' '+y(p)).join('L')+(hull.length>2?'Z':''):'');
 $('#support-points').setAttribute('d',points.map(p=>'M'+x(p)+' '+y(p)+'h0').join(' '));
 $('#support-com').setAttribute('cx',x(com));$('#support-com').setAttribute('cy',y(com));
 $('#map-scale').setAttribute('d','M7 82v3h'+(scale*.1)+'v-3');
}
function put(id,text){
 const el=$('#'+id);if(el.textContent!==text)el.textContent=text;
}
const decimal=(n,d=0)=>n.toFixed(d).replace('.',',');
const vector=(v,scale=1)=>v?Array.from(v,x=>decimal(x*scale,scale===1?1:0)).join(' / '):'—';
function refreshDiagnostic(){
 diagnostic.hidden=!toggle.checked;
 if(diagnostic.hidden)return;
 const state=recovery?.state,loads=physics.reactions.normalLoads;
 const left=loads[10]??0,right=loads[7]??0;
 const share=!loadsPanel.hidden&&left+right>0?Math.round(100*left/(left+right)):null;
 put('phase',state?.event||state?.phase||statusText());
 put('share-left',share===null?'G —':'G '+share+' %');
 put('share-right',share===null?'D —':'D '+(100-share)+' %');
 $('#load-track').hidden=share===null;
 if(share!==null)$('#load-bar').style.width=share+'%';
 put('target-foot',state?.support===7?'Porteur visé · droit':state?.support===10?'Porteur visé · gauche':'');
 put('com',vector(state?.com??physics.data.subtree_com.slice(3,6),1000));
 put('velocity',vector(state?.velocity??physics.balance?.velocity,1000));
 put('traction-vector',vector(physics.grab?state?.force:[0,0,0]));
 $('#support-figure').hidden=!state?.com;
 if(state?.com)drawMap(state);
 put('sample-window',paused?'· en pause':'');
 put('fps',perf?decimal(perf.fps,1)+' FPS':'—');
 put('physics-ms',perf?decimal(perf.physicsMsPerFrame,2)+' ms/image':'—');
 put('hz-label',getup?'Décisions GetUp':'Commande');
 put('hz',perf?decimal(perf.hz)+' Hz':'—');
 put('ratio',perf?decimal(perf.ratio,2)+' ×':'—');
}
toggle.onchange=()=>refresh();

// Last solved ground reactions. A mode, a geometric contact or an unloaded
// foot alone cannot establish balance, flight or a successful step.
const loadsPanel=$('#foot-loads'),loadHint=$('#scene-hint');
const leftLoad=$('#left-load'),rightLoad=$('#right-load'),support=$('#support');
const forceLabel=f=>f>0&&f<3?'< 3 N':Math.round(f)+' N';
function refreshLoads(){
 const {normalLoads:loads,atTime}=physics.reactions;
 const measured=atTime>0&&Number.isFinite(atTime);
 const available=measured&&!failed&&Object.values(loads).every(f=>Number.isFinite(f)&&f>=0);
 loadsPanel.hidden=!available;
 loadHint.hidden=measured||failed||getupLoading;
 if(!available)return;
 // Same 3 N display threshold and body IDs as the GetUp observer.
 const left=loads[10]??0,right=loads[7]??0;
 const other=Object.entries(loads).some(([id,f])=>id!=='7'&&id!=='10'&&f>=3);
 const label=other?'Autre appui':left>=3&&right>=3?'Deux pieds':
  left>=3?'Pied gauche':right>=3?'Pied droit':'Pieds déchargés';
 const leftText=forceLabel(left),rightText=forceLabel(right);
 if(leftLoad.textContent!==leftText)leftLoad.textContent=leftText;
 if(rightLoad.textContent!==rightText)rightLoad.textContent=rightText;
 if(support.textContent!==label)support.textContent=label;
}
function refresh(){
 if(!physics)return;
 refreshGetup();
 refreshLoads();
 refreshDiagnostic();
 $('#recovery-tip').hidden=!recovery;
 $('#calibrated-tip').hidden=adaptive();
 $('#adaptive-tip').hidden=!adaptive();
 put('decision',adaptive() ? recovery.state?.decision||'' : '');
 $('#trial').disabled=!!trial||!!getup||failed||getupLoading||physics.data.time!==0||!paused;
 $('#decide').disabled=$('#step-test').disabled=$('#trial').disabled;
 const m=recovery?.state?.margin,q=recovery?.state?.reserve;
 $('#forecast').hidden=!(recovery instanceof Decision&&physics.grab&&Number.isFinite(m));
 if(!$('#forecast').hidden)put('forecast','À 100 ms · marge '+(m<=-1?'indéfinie':decimal(m*1000)+' mm')+' · réserve estimée '+decimal(q,1)+' N·m');
 $('#trial').textContent=trial?'Traction calibrée en cours':adaptive()?'Essai de référence R26 · 25 cm':'Essai de traction · 25 cm';
 $('#pause').textContent=paused?'Démarrer / reprendre':'Pause';
 const status=statusText();
 if($('#status').textContent!==status)$('#status').textContent=status;
 $('#time').textContent=physics.data.time.toFixed(2)+' s';
 $('#contacts').textContent=physics.data.ncon;
 $('#force').textContent=physics.lastForce.toFixed(0)+' N';
}
function fail(e){if(getup&&!getup.done)getup.finish('Erreur — arrêt de l’essai : '+String(e));failed=true;paused=true;physics?.release();$('#error').hidden=false;$('#error').textContent=String(e);refresh();}
function release(){trial=null;if(pointer&&canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id);pointer=null;physics?.release();canvas.classList.remove('grabbing');}
function xy(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
function hit(x,y){
 const front=[...parts].reverse();
 if(recovery){
  // The hand and forearm can overlap. Use the nearest hand centre among
  // actual sphere hits before applying the ordinary capsule hit tolerance.
  const distance=p=>Math.hypot(x-p.pa.x,y-p.pa.y);
  const hand=front.filter(p=>p.name.endsWith('_hand')&&distance(p)<=p.r)
   .sort((a,b)=>distance(a)-distance(b))[0];
  if(hand)return {p:hand,t:0};
 }
 for(const p of front){
  const dx=p.pb.x-p.pa.x,dy=p.pb.y-p.pa.y;
  const t=Math.max(0,Math.min(1,((x-p.pa.x)*dx+(y-p.pa.y)*dy)/(dx*dx+dy*dy||1)));
  if(Math.hypot(x-p.pa.x-t*dx,y-p.pa.y-t*dy)<=p.r+5)return {p,t};
 }
 return null;
}
canvas.addEventListener('pointerdown',e=>{if(!physics||failed||getupLoading||trial||pointer||e.button>0)return;e.preventDefault();const [x,y]=xy(e),h=getup?null:hit(x,y);canvas.setPointerCapture(e.pointerId);canvas.classList.add('grabbing');if(h){const point=add(h.p.a,mul(sub(h.p.b,h.p.a),h.t));const toward=fromView([-Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]);const surface=recovery&&h.p.name.endsWith('_hand')?point:add(point,mul(toward,h.p.radius));physics.beginGrab(h.p.body,surface);pointer={id:e.pointerId,type:'grab',x,y,start:surface,scale:project(surface).scale};}else pointer={id:e.pointerId,type:'orbit',x,y};refresh();});
canvas.addEventListener('pointermove',e=>{
 if(!pointer||e.pointerId!==pointer.id)return;
 const [x,y]=xy(e);
 if(pointer.type==='orbit'){
  yaw+=(x-pointer.x)*.008;
  pitch=Math.max(-.1,Math.min(1.1,pitch+(y-pointer.y)*.005));
  pointer.x=x;pointer.y=y;
 }else{
  const dx=(x-pointer.x)/pointer.scale,dy=-(y-pointer.y)/pointer.scale;
  // Only R26 overrides the camera's right vector at its exact starting yaw.
  const right=recovery&&!adaptive()&&yaw===.15?[1,0,0]:fromView([Math.cos(yaw),0,-Math.sin(yaw)]);
  const up=fromView([-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)]);
  physics.moveGrab(add(pointer.start,add(mul(right,dx),mul(up,dy))));
 }
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(trial)return;pointer=null;physics?.release();canvas.classList.remove('grabbing');refresh();});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.5,Math.min(2.5,zoom*Math.exp(-e.deltaY*.001)));},{passive:false});
function resetCamera(){yaw=adaptive() ? 0 : recovery ? .15 : .65;pitch=.28;zoom=1;}
function leaveRecovery(){
 if(recovery){recovery.dispose();recovery=null;resetCamera();}
 perf=null;restartSample();
}
function setCommand(reset=false){
 const mode=$('#mode').value;
 leaveRecovery();
 const Controller=mode.startsWith('r29')?Decision:mode==='r28'?AdaptiveRecovery:mode==='recovery'?Recovery:null;
 physics.setMode(Controller?'balance':mode);
 if(reset)physics.reset();
 if(Controller){
  recovery=new Controller(physics,{action:mode==='r29-step'?'step':'auto'});
  resetCamera();
 }
}
$('#zoom-in').onclick=()=>zoom=Math.min(2.5,zoom*1.15);$('#zoom-out').onclick=()=>zoom=Math.max(.5,zoom/1.15);$('#camera-reset').onclick=resetCamera;
$('#pause').onclick=()=>{
 if(!physics||failed||getupLoading||getupBusy||getup?.done)return;
 paused=!paused;release();accumulator=0;restartSample();last=performance.now();refresh();
};
$('#trial').onclick=()=>{
 if(!physics||$('#trial').disabled)return;
 release();$('#mode').value='recovery';setCommand();toggle.checked=true;
 trial={start:physics.steps};paused=false;accumulator=0;last=performance.now();refresh();
};
for(const [id,mode] of [['decide','r29'],['step-test','r29-step']])$('#'+id).onclick=()=>{
 if(!physics||$('#'+id).disabled)return;
 release();$('#mode').value=mode;setCommand();toggle.checked=true;
 trial={start:physics.steps,distance:.33};paused=false;accumulator=0;last=performance.now();refresh();
};
$('#mode').onchange=()=>{
 if(!physics||getup||getupLoading||failed)return;
 try{release();setCommand();refresh();}catch(e){fail(e);}
};
$('#small-push').onclick=()=>{if(!physics||failed||getup||getupLoading)return;physics.smallPush($('#push-direction').value);paused=false;refresh();};
$('#push').onclick=()=>{if(!physics||failed||getup||getupLoading)return;physics.pushBody();paused=false;refresh();};
$('#reset').onclick=()=>{
 if(!physics||getupBusy||getupLoading)return;
 if(getup){
  if(!getup.done)getup.finish('Arrêt demandé — retour au MVP');
  getup.dispose();getup=null;physics.model.opt.timestep=.00125;
 }
 try{release();setCommand(true);}catch(e){fail(e);return;}
 paused=true;failed=false;accumulator=0;
 // An explicit reset starts a new interactive session. Audit runs and
 // checkpoint restores keep their one-shot guards and recorded reports.
 if(!window.__lhGetupAudit&&!checkpointContinuation){
  getupStarted=false;getupContinuationStarted=false;
  for(const id of ['getup-previous','getup-result']){
   const output=$('#'+id);output.hidden=true;output.textContent='';
  }
 }
 $('#error').hidden=true;$('#error').textContent='';
 refresh();
};
window.addEventListener('blur',()=>{release();paused=true;accumulator=0;refresh();});document.addEventListener('visibilitychange',()=>{if(document.hidden){release();paused=true;accumulator=0;refresh();}});
window.addEventListener('keydown',e=>{if(e.target.matches('input,select,button'))return;if(e.code==='Space'){e.preventDefault();$('#pause').click();}if(e.code==='KeyP')$('#push').click();if(e.code==='KeyR')$('#reset').click();});
// During the local cycle, this is the ONLY stepping path. Physics.step()/balance
// never run alongside SLOW; drawing and read-only diagnostics do not call forward.
async function frame(now){
 const wall=Math.max(0,(now-last)/1000),elapsed=Math.min(.05,wall);last=now;
 try{
  if(physics&&!paused&&!failed&&!document.hidden){
   const before=physics.data.time;
   let ms=0,calls=0;
   accumulator=Math.min(.05,accumulator+elapsed);
   if(getup){
    if(accumulator>=.025&&!getup.done){
     getupBusy=true;
     await window.__lhGetupAudit?.({kind:'reserve',ticks:getup.ticks,pending:getup.nextTicks});
     const decisions=getup.decisions,start=performance.now();
     const row=getup.advance();
     ms=performance.now()-start;calls=getup.decisions-decisions;
     await window.__lhGetupAudit?.({kind:'sample',row,summary:getup.summary()});
     accumulator-=.025;
     if(getup.done){paused=true;accumulator=0;await window.__lhGetupAudit?.({kind:'final',summary:getup.summary(),state:getup.stateVector(),spec:getup.assets.entry.spec});}
    }
   }else{
    const start=performance.now();
    while(accumulator>=physics.dt){
     if(trial)trialTick();
     if(recovery)recovery.step();else physics.step();
     if(physics.mode==='balance')calls++;
     accumulator-=physics.dt;
     if(trial&&physics.steps-trial.start===12800){trial=null;paused=true;accumulator=0;break;}
    }
    if(!recovery)physics.forward();
    ms=performance.now()-start;
   }
   recordFrame(wall,physics.data.time-before,ms,calls);
  }else if(windowSample?.frames){restartSample();}
  draw();
 }catch(e){fail(e);if(getup?.continuation){try{await window.__lhGetupAudit?.({kind:'final',summary:getup.summary(),state:getup.stateVector(),spec:getup.assets.entry.spec});}catch(auditError){console.error('Sauvegarde finale non confirmée',auditError);}}}finally{getupBusy=false;refresh();requestAnimationFrame(frame);}
}requestAnimationFrame(frame);
try{physics=await Physics.create();setCommand();for(const id of ['pause','push','small-push','reset'])$('#'+id).disabled=false;refresh();}catch(e){fail(e);}
// Read-only diagnostics for browser acceptance; physical interactions use UI handlers.
window.__lhMujoco={get state(){return physics?{...physics.state(),paused,failed,camera:{yaw,pitch,zoom},geometries:physics.geometries(),getup:getup?.summary()||null,
 recovery:recovery?.state??null,perf:perf&&{...perf},
 screen:parts.map(p=>({body:p.body,name:p.name,scale:p.pa.scale*canvas.clientWidth/canvas.width,x:(p.pa.x+p.pb.x)/2/canvas.width*canvas.clientWidth,y:(p.pa.y+p.pb.y)/2/canvas.height*canvas.clientHeight}))}:null;}};

function refreshGetup(){
 const locked=!!getup||getupLoading||failed||!!trial;
 $('#getup-start').disabled=locked||getupBusy||getupStarted||checkpointContinuation;
 for(const id of ['mode','push','small-push','push-direction'])$('#'+id).disabled=locked;
 $('#reset').disabled=getupBusy||getupLoading;$('#pause').disabled=failed||getupBusy||getupLoading||!!getup?.done;
 $('#getup-continue').disabled=failed||getupContinuationStarted||getupBusy||getupLoading||!(checkpointContinuation&&!getup||getup?.done&&!getup.continuation&&getup.summary().observedHold);
 if(!getup)return;
 const s=getup.summary(),o=s.last,labels={'passive-fall':'Chute passive','SLOW-moving':'Relevage SLOW','SLOW-holding':'Réception et observation','SLOW-continuation':'Continuation SLOW · maintien et poussée prévue'};
 $('#getup-result').hidden=false;
 if(getup.continuation){
  $('#getup-result').textContent=`${getup.done?'EN PAUSE · '+getup.reason:labels[getup.phase]}\nDepuis ${getup.origin} · ${s.ticks} / 4 000 pas · t=${physics.data.time.toFixed(3)} s\n${o?.bilateral?'Deux pieds chargés':'Appuis à examiner'} · calme continu : ${s.calmSeconds.toFixed(3)} s\nPoussée torse +X : 15 N · ${s.pushAppliedTicks} / 120 pas (150 ms prévus après 1 s calme)\n${getup.done?(s.observedHold?'Poussée traversée et dernière seconde calme observée sur ce cas.':'Critères de continuation non tous observés.'):'Caméra et pause disponibles. Pas de traction ou autre poussée pendant la mesure.'}\n${getup.done?'Fin en pause explicite. Aucun relais vers Équilibre.':''}`;
  return;
 }
 $('#getup-result').textContent=`${getup.done?'EN PAUSE · '+getup.reason:labels[getup.phase]}\n${s.ticks} / 10 200 pas · t=${physics.data.time.toFixed(3)} s\n${o?.air?'En vol':o?.bilateral?'Deux pieds chargés':o?.feet.some(f=>f>=3)?'Un pied chargé':'Autres contacts'} · ${s.receptionTime===null?'réception non encore observée':'réception observée à '+s.receptionTime.toFixed(3)+' s'}\nCalme continu : ${s.calmSeconds.toFixed(3)} s · nouveaux envols après réception : ${s.newFlightSamples} échantillons\n${getup.done?(s.observedHold?'Réception et calme observés sur ce cas uniquement.':'Critères de réception calme non tous observés.'):'Traction, poussées et sélection de commande indisponibles pendant le scénario.'}\n${getup.done?'Aucune intégration après ce bilan. Recommencer quitte cet essai et réinitialise explicitement le MVP.':''}`;
}
if(localGetup){
 document.body.classList.add('local-getup');
 $('#getup-panel').hidden=false;
 if(checkpointContinuation){$('#getup-start').disabled=true;$('#getup-continue').textContent='Restaurer la fin enregistrée puis continuer SLOW';}
 $('#getup-start').onclick=async()=>{
  if(!physics||failed||getup||checkpointContinuation||getupStarted||getupBusy||getupLoading)return;
  paused=true;release();leaveRecovery();getupLoading=true;refresh();
  try{
   getupModule=await import('./local-getup/cycle.js');
   const assets=await getupModule.loadCycleAssets(getupAssets);
   const nextPhysics=new Physics(physics.mj,assets.xml);
   const nextCycle=new getupModule.GetUpCycle(nextPhysics,assets);
   physics.dispose();physics=nextPhysics;getup=nextCycle;getupStarted=true;
   await window.__lhGetupAudit?.({kind:'start',row:getup.last,summary:getup.summary(),identities:assets.identities});
   accumulator=0;last=performance.now();failed=false;paused=false;
  }catch(e){fail(e);}finally{getupLoading=false;refresh();}
 };
 $('#getup-continue').onclick=async()=>{
  if(!physics||failed||getupContinuationStarted||getupBusy||getupLoading||!(checkpointContinuation&&!getup||getup?.done&&!getup.continuation&&getup.summary().observedHold))return;
  paused=true;release();leaveRecovery();getupLoading=true;refresh();
  try{
   const {SlowContinuation,loadFinalCheckpoint,FINAL_STATE_SHA}=await import('./local-getup/continuation.js');
   let assets=getup?.assets,checkpoint=null,nextPhysics=physics;
   const previousSummary=getup?.summary();
   if(!getup){
    getupModule=await import('./local-getup/cycle.js');assets=await getupModule.loadCycleAssets(getupAssets);checkpoint=await loadFinalCheckpoint();
    nextPhysics=new Physics(physics.mj,assets.xml);nextPhysics.model.opt.timestep=.00125;
   }
   const next=new SlowContinuation(nextPhysics,assets,{checkpoint,previousSummary});
   getup?.dispose();if(nextPhysics!==physics)physics.dispose();physics=nextPhysics;getup=next;getupContinuationStarted=true;
   $('#getup-previous').hidden=false;$('#getup-previous').textContent=`Bilan du cycle conservé : ${next.previousSummary.ticks} pas, calme final ${next.previousSummary.calmSeconds.toFixed(3)} s. Historique af04325 FAIL inchangé. Cette continuation est une observation distincte.`;
   await window.__lhGetupAudit?.({kind:'start',row:getup.last,summary:getup.summary(),identities:{...assets.identities,checkpoint:checkpoint?FINAL_STATE_SHA:null},initialState:getup.initialState});
   if(getup.done)await window.__lhGetupAudit?.({kind:'final',summary:getup.summary(),state:getup.stateVector(),spec:getup.assets.entry.spec});
   accumulator=0;last=performance.now();failed=false;paused=getup.done;
  }catch(e){fail(e);}finally{getupLoading=false;refresh();}
 };
}
