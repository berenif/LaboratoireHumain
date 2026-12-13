// Read-only R26 review. No WASM import, engine calls or writes.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import {checkBundle,ends} from './reprise-evidence.mjs';

const Hz=800, h=1/Hz, ms=1000*h, deg=180/Math.PI, eps=128*Number.EPSILON;
const normalRelease=3040, samples=4800, start=8000;
const scenario=new Map([[0,'station'],[.05,'faible'],[.15,'transfert'],[.25,'pas'],[1.8,'chute']]);
const sha=x=>createHash('sha256').update(x).digest('hex');
const near=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=eps*Math.max(1,Math.abs(x),Math.abs(y));
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const drift=(a,b)=>1000*Math.hypot(a[0]-b[0],a[1]-b[1]);
const elapsed=(from,to)=>(to-from)*ms;
const stopped=(issues,info={})=>({...info,passed:false,objectiveMet:false,verdict:'INCONCLUSIVE',issues});

export function transferWindow(rows,i,sign) {
  const a=rows[i], b=rows[i+400];
  if(i==null||i<40||!b)return null;
  const lateral=(x,y)=>sign*(Math.cos(a.yaw)*y-Math.sin(a.yaw)*x);
  const rel=r=>lateral(r.c[0]-r.foot[0],r.c[1]-r.foot[1]);
  function mean(end,key){
    let total=0;
    for(let n=end-40;n<end;n++)total+=rows[n][key];
    return total/40;
  }
  const g={i,mm:sign*(b.c[1]-a.c[1])*1000,relMM:(rel(b)-rel(a))*1000,v:sign*b.v[1],
    relV:lateral(b.v[0]-b.fv[0],b.v[1]-b.fv[1]),deg0:a.tilt*deg,deg:b.tilt*deg,omega:b.omega,
    N0:mean(i,'L'),N:mean(i+400,'L'),freeN:mean(i+400,'F')};
  g.terminal=g.mm>=5&&g.relMM>=5&&g.v>=0&&g.relV>=0&&b.tilt<=a.tilt&&g.omega<=.2&&g.N>g.N0&&g.N>g.freeN;
  return g;
}

// Require one continuous flight spanning the transport. Travel starts on
// the first separated sample and ends before contact, excluding any slide.
export function assessStep(rows,trigger,releaseAt=normalRelease) {
  const first=phase=>rows.findIndex(r=>r.phase===phase);
  const flex=first('Flexion'), move=first('Avancée'), lower=first('Pose'), back=first('Retour');
  const result={passed:false,flex,move,lower,back,unloadMs:0,clearMs:0,clearMM:0,advanceMM:0,receptionMs:0};
  if(!Number.isInteger(trigger)||trigger<0||!(trigger<flex && flex<move && move<lower && lower<back))return result;
  const exit=rows.findIndex((r,i)=>i>back&&r.phase!=='Retour');
  const sequence=[[trigger,flex,'Transfert'],[flex,move,'Flexion'],[move,lower,'Avancée'],[lower,back,'Pose'],[back,exit,'Retour']];
  if(exit<0||!sequence.every(([a,b,label])=>rows.slice(a,b).every(r=>r.phase===label)))return result;
  const until=(at,limit,ok)=>{while(at>limit && ok(rows[at-1]))at--;return at};
  const unload=until(flex,trigger,r=>r.F<15 && r.L>100);
  const inFlight=r=>r.clear>0 && r.F<1;
  const firstAir=until(move,trigger,inFlight);
  let endAir=move;
  while(endAir<back&&inFlight(rows[endAir]))endAir++;
  const reception=until(back,endAir,r=>r.F>30);
  Object.assign(result,{unloadMs:elapsed(unload,flex),transferMs:elapsed(trigger,flex),liftMs:elapsed(flex,move),
    transportMs:elapsed(move,lower),landingMs:elapsed(lower,back),returnMs:elapsed(back,exit),
    receptionMs:elapsed(reception,back),takeoff:firstAir,contact:endAir,flightMs:elapsed(firstAir,endAir)});
  if(endAir<=lower||firstAir===move)return result;
  result.preFlightReloadN=Math.max(0,...rows.slice(flex,firstAir).map(r=>r.F));
  let clear=0;
  for(let i=firstAir;i<endAir;i++){
    const r=rows[i];
    result.clearMM=Math.max(result.clearMM,r.clear*1000);
    clear=r.clear>=.008?clear+1:0;
    result.clearMs=Math.max(result.clearMs,clear*ms);
    if(clear===40)result.clearAt??=i;
  }
  result.advanceMM=1000*(rows[endAir-1].free[0]-rows[firstAir].free[0]);
  result.minLoadAfterReception=Math.min(...rows.slice(back).map(r=>r.F));
  result.passed=firstAir>=flex && flex<releaseAt && flex-trigger<=1840 && result.unloadMs>=75 && move-flex<=560
    && result.clearAt<move && result.clearMs>=50 && result.advanceMM>=30 && lower-move<=480
    && back-lower<=640 && result.receptionMs>=50 && exit-back<=480;
  return result;
}

export function stableTail(rows,releaseAt=normalRelease) {
  let count=0;
  for(let i=rows.length-1;i>=releaseAt;i--){
    const r=rows[i];
    if(!(r.L>30&&r.F>30&&r.tilt<.2&&Math.hypot(...r.v)<.03))break;
    count++;
  }
  return count;
}

function joints(xml){
  // Model hash fixed below. XML joint order differs from motor order.
  const motors=[...xml.matchAll(/<motor name="([^"]+)"\s+gear="(\d+)"\s+joint="([^"]+)"/g)];
  const links=[...xml.matchAll(/<joint name="([^"]+)"[^>]*range="(-?\d+) (-?\d+)"/g)];
  assert.equal(links.length,21);assert.equal(motors.length,21);
  return links.map(([,name,lo,hi],i)=>{
    const a=motors.findIndex(m=>m[3]===name);
    assert(a>=0);
    return {name,q:i+7,v:i+6,a,gear:Number(motors[a][2]),lo:lo*Math.PI/180,hi:hi*Math.PI/180};
  });
}

function loadEvidence(dir,config,summary) {
  const get=name=>fs.readFileSync(join(dir,name));
  const unpack=name=>JSON.parse(gunzipSync(get(name)));
  const xml=fs.readFileSync(new URL('../rust/crates/model/data/getup-humanoid.xml',import.meta.url),'utf8')
    .replace(/<include\b[^>]*\/>/g,'').replace(/\s+material="[^"]*"/g,'');
  assert.equal(sha(xml),'7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765');
  assert.equal(config.sources['web/dist/humanoid.xml'],sha(xml));
  assert.equal(config.sources['web/mujoco/recovery.js'],sha(get('controller.js')));
  const endpoints=fs.readdirSync(dir).filter(f=>/^trace-\d+\.json\.gz$/.test(f))
    .map(f=>Number(f.split('-')[1].split('.')[0])).sort((a,b)=>a-b);
  assert.deepEqual(endpoints,ends,'incomplete checkpoints');
  const rows=[];
  let cp,next;
  for(const end of endpoints){
    const chunk=unpack('trace-'+end+'.json.gz');
    assert(chunk.length>0&&rows.length+chunk.length===end,'trace gap, overlap or decimation');
    if(next){
      assert.deepEqual(chunk[0].q,next.q);
      assert.deepEqual(chunk[0].dq,next.dq);
    }
    rows.push(...chunk);
    cp=unpack('checkpoint-'+end+'.json.gz');
    assert.equal(cp.steps,end); assert.deepEqual(cp.config,config);
    const bytes=Buffer.from(cp.native,'base64');
    assert.equal(bytes.length,233*8);
    const state=Array.from({length:233},(_,i)=>bytes.readDoubleLE(8*i));
    assert(state.every(Number.isFinite)&&state[0]===rows.at(-1).t+h,'checkpoint state or clock');
    next={q:state.slice(1,29).map(x=>x||0),dq:state.slice(29,56).map(x=>x||0)};
  }
  assert.equal(rows.length,start+samples);
  assert.equal(sha(cp.native),summary.finalSHA);
  assert.equal(cp.grab,null);
  assert.equal(cp.fallen,summary.fallen);
  const f=summary.finalPose;
  assert(f?.i===samples&&[f.c,f.v,f.foot,f.free].every(x=>vector(x,3))&&vector(f.fv,2)
    &&[f.clear,f.tilt,f.yaw,f.omega].every(Number.isFinite),'invalid terminal pose');
  assert(near(Math.cos(f.tilt),1-2*(next.q[4]**2+next.q[5]**2))&&near(f.omega,Math.hypot(...next.dq.slice(3,6))),
    'terminal pose inconsistent with native state');
  return {rows,terminal:{...summary.finalPose,...next},links:joints(xml.toString())};
}

// Separate from the in-engine audit. The free joint uses local angular velocity.
export function rotationContinuous(q,v,next){
  const [w,x,y,z]=q.slice(3,7),speed=Math.hypot(...v.slice(3,6)),a=speed*h/2;
  const s=speed?Math.sin(a)/speed:h/2,c=Math.cos(a),u=v[3]*s,t=v[4]*s,r=v[5]*s;
  return near(Math.hypot(w,x,y,z),1)&&near(Math.hypot(...next.slice(3,7)),1)&&
    [w*c-x*u-y*t-z*r,w*u+x*c+y*r-z*t,w*t+y*c+z*u-x*r,w*r+z*c+x*t-y*u]
      .every((e,k)=>near(e,next[3+k]));
}

const numericKeys=['velocityErrorUpper','velocityRatio','inverseDefect','conditionUpper',
  'implicitResidualUpper','massResidualUpper','massBackwardError','constraintResidualUpper',
  'constraintBackwardError','positionError','quaternionError','frameError','timeError'];
function numericPass(c) {
  return c?.passed===true && numericKeys.every(k=>Number.isFinite(c[k])&&c[k]>=0)
    && c.velocityRatio<=1 && c.inverseDefect<1 && c.conditionUpper>=1
    && c.massBackwardError<=eps && c.constraintBackwardError<=eps && c.frameError<=eps
    && c.quaternionError<=eps && c.positionError===0 && c.timeError===0;
}

export function review(dir) {
  const read=name=>JSON.parse(fs.readFileSync(join(dir,name),'utf8'));
  const ledger=read('ledger.json'), config=ledger.config;
  const {amp,side,mode,releaseAt=normalRelease}=config, {live,predictions}=ledger;
  const info={scenario:scenario.get(amp),amp,side,mode,live,predictions};
  if(ledger.complete!==true||ledger.resume!==null||ledger.error!==undefined||ledger.cap!==config.end
    ||config.spec!==16383||config.tolerance!==1e-14||mode!=='recovery'||!/^v\d+\.\d+\.\d+$/.test(config.node)
    ||config.start!==start||config.end!==start+samples||live!==config.end
    ||predictions!==0||config.engine!=='3.17.0'||!['L','R'].includes(side)||!info.scenario)
    return stopped(['Full 800 Hz trajectory required from reset through 16 s, no resume'],info);
  const historical=checkBundle(dir,ledger);
  const cancel=releaseAt===1280;
  if(releaseAt!==normalRelease){
    assert(amp===.25&&[1280,1760].includes(releaseAt),'Undeclared release protocol');
    info.scenario=cancel?'lâcher avant flexion':'lâcher en vol';
  }
  const summary=read('summary.json');
  assert(summary.partial===false&&typeof summary.fallen==='boolean'&&Number.isFinite(summary.finalSpeed)
    &&Number.isFinite(summary.elapsed)&&summary.elapsed>0&&summary.elapsed<=ledger.deadlineSeconds
    &&ledger.deadlineSeconds===90&&Object.getPrototypeOf(summary.failures)===Object.prototype,
    'invalid or partial summary');
  if(!historical)assert(summary.qualified===false&&summary.requiresReview===true,'self qualification');
  const {rows,terminal,links}=loadEvidence(dir,config,summary);
  const trial=rows.slice(start), ref=trial[0], support=side==='L'?7:10, sign=support===7?-1:1;
  const issues=[], violations={}, phases=[], limits=[];
  const problem=key=>{if(!issues.includes(key))issues.push(key)};
  const fail=(key,i)=>{violations[key]??=i};
  const numeric={passed:true,failed:0,maxima:{}};
  const extrema={peakForce:0,maxTilt:0,maxDrift:0,minROMdeg:Infinity,maxSaturationMs:0,maxLostMs:0,
    minSupportN:Infinity,maxSupportN:0,minFreeN:Infinity,maxFreeN:0,maxTorqueNm:0,maxControl:0,
    maxNonfootN:0,maxFrictionRatio:0,initialMinROMdeg:Infinity,initialPeakControl:0};
  let trigger=null,fallenAt=null,nonfootAt=null,saturation=0,lost=0,clock=0,releasePeak=0,missingExternal=0;
  for(let k=0;k<rows.length;k++){
    const r=rows[k], i=k-start, post=rows[k+1]??terminal;
    assert(r.i===i && r.t===clock,'missing or reordered sample at '+i);clock+=h;
    for(const [key,n] of Object.entries({q:28,dq:27,torque:27,ctrl:21,c:3,v:3,force:3,foot:3,free:3,fv:2}))
      assert(vector(r[key],n),'invalid '+key+' at '+i);
    assert([r.yaw,r.clear,r.tilt,r.omega,r.F,r.L,r.nextROM??r.rom].every(Number.isFinite));
    if(r.phase!==phases.at(-1)?.phase)phases.push({n:i,phase:r.phase});
    if(!numericPass(r.check)){numeric.failed++;fail('numeric',i+1)}
    for(const key of numericKeys)if(Number.isFinite(r.check?.[key]))numeric.maxima[key]=Math.max(numeric.maxima[key]??0,r.check[key]);
    if(!near(r.omega,Math.hypot(...r.dq.slice(3,6))))problem('torso speed');
    if(!rotationContinuous(r.q,post.dq,post.q))problem('base rotation continuity');
    for(let j=0;j<3;j++)if(post.q[j]!==r.q[j]+h*post.dq[j])problem('base translation continuity');
    const up=1-2*(r.q[4]**2+r.q[5]**2);
    if(!near(Math.cos(r.tilt),up))problem('torso frame');
    if(r.t>.5&&(r.q[2]<.65||up<.4))fallenAt??=i;
    if(fallenAt!==null&&r.ctrl.some(x=>x!==0))problem('active motors after fall');
    if(r.torque.slice(0,6).some(x=>x!==0))problem('root actuation');
    const force=Math.hypot(...r.force);
    if(force>180*(1+eps))problem('force cap');
    if(r.unassisted===undefined||!r.external)missingExternal++;
    else if(r.unassisted!==true||!vector(r.external,6)||!r.force.every((x,j)=>x===r.external[j])
      ||r.external.slice(3).some(x=>x!==0))problem('external wrench');
    if(i>=releaseAt)releasePeak=Math.max(releasePeak,force);
    if(i>=0&&i<releaseAt&&amp){
      const {target,point,local}=r.grab;
      assert([target,point,local].every(x=>vector(x,3)),'invalid grab geometry');
      const prev=i?rows[k-1].grab.point:point, u=Math.min(i/400,1);
      const goal=ref.grab.point[0]+amp*u*u*u*(10+u*(6*u-15));
      if(!near(target[0],goal)||target[1]!==ref.grab.point[1]||target[2]!==ref.grab.point[2]||local.some(x=>x!==0))
        problem('target or material point');
      const raw=point.map((x,j)=>120*(target[j]-x)-12*((x-prev[j])*Hz));
      const factor=Math.min(1,180/Math.hypot(...raw));
      if(!raw.every((x,j)=>near(factor*x,r.force[j])))problem('spring force');
    }else if(r.grab!==null||force!==0)problem('unrequested traction');
    if(i>=0 && trigger===null && r.force[0]>8 && r.force[0]>Math.abs(r.force[1])
      && (r.v[0]>.02 || r.c[0]-ref.c[0]+r.v[0]*Math.sqrt(r.c[2]/9.81)>.008))trigger=i;
    let rom=Infinity, joint;
    for(const j of links){
      const q=post.q[j.q],v=post.dq[j.v],margin=Math.min(q-j.lo,j.hi-q);
      if(margin<rom){rom=margin;joint=j.name}
      if(q!==r.q[j.q]+h*v)problem('joint continuity');
      if(k>=Hz && margin < -eps*Math.max(1,Math.abs(q),Math.abs(v)))fail('ROM-'+j.name,i+1);
      const transmitted=r.torque[j.v];
      if(Math.abs(r.ctrl[j.a])>1||Math.abs(transmitted)>j.gear||!near(r.ctrl[j.a]*j.gear,transmitted))problem('motor cap or mapping');
      if(k>=Hz)extrema.maxTorqueNm=Math.max(extrema.maxTorqueNm,Math.abs(transmitted));
    }
    if(!near(r.nextROM??r.rom,rom))problem('post-step joint margin');
    let L=0,F=0,other=0;
    for(const pt of r.points){
      assert(vector(pt.forceWorld,3)&&Number.isFinite(pt.load)&&pt.load>0&&vector(pt.friction,5)
        &&pt.friction[0]===1&&pt.dim===3&&vector(pt.position,3)&&vector(pt.normal,3)
        &&pt.normal[2]===1&&Number.isInteger(pt.body)&&pt.body>0&&pt.body<=16,'invalid contact');
      if(!near(pt.forceWorld[2],pt.load))problem('normal load');
      const tangential=Math.hypot(...pt.forceWorld.slice(0,2)),limit=pt.load*pt.friction[0];
      if(tangential>limit*(1+eps))problem('friction cone');
      extrema.maxFrictionRatio=Math.max(extrema.maxFrictionRatio,tangential/limit);
      if(pt.body===support)L+=pt.load;
      else if(pt.body===17-support)F+=pt.load;
      else other=Math.max(other,pt.load);
    }
    if(L!==r.L||F!==r.F)problem('load aggregation');
    const control=Math.max(...r.ctrl.map(Math.abs));
    if(k<Hz){
      extrema.initialMinROMdeg=Math.min(extrema.initialMinROMdeg,rom*deg);
      extrema.initialPeakControl=Math.max(extrema.initialPeakControl,control);
      continue;
    }
    if(rom*deg<extrema.minROMdeg){extrema.minROMdeg=rom*deg;extrema.minJoint=joint}
    extrema.maxControl=Math.max(extrema.maxControl,control);
    extrema.maxNonfootN=Math.max(extrema.maxNonfootN,other);
    if(other>.1){fail('nonfoot',i);nonfootAt??=i}
    if(fallenAt!==null)fail('fall',i);
    const tilt=(post.tilt??r.tilt)*deg;
    extrema.maxTilt=Math.max(extrema.maxTilt,tilt);
    if(tilt>=20)fail('tilt',i+1);
    lost=L<1?lost+1:0; saturation=control===1?saturation+1:0;
    extrema.maxSaturationMs=Math.max(extrema.maxSaturationMs,saturation*ms);
    extrema.maxLostMs=Math.max(extrema.maxLostMs,lost*ms);
    if(lost>=20)fail('support',i+1);
    if(saturation>=200)fail('saturation',i+1);
    if((i<0||amp<=.05)&&(L<=1||F<=1))fail('stance',i);
    if(i<0)continue;
    const d=drift(post.foot??r.foot,ref.foot);
    extrema.maxDrift=Math.max(extrema.maxDrift,d);
    if(d>=25)fail('drift',i+1);
    extrema.peakForce=Math.max(extrema.peakForce,force);
    extrema.minSupportN=Math.min(extrema.minSupportN,L);extrema.maxSupportN=Math.max(extrema.maxSupportN,L);
    extrema.minFreeN=Math.min(extrema.minFreeN,F);extrema.maxFreeN=Math.max(extrema.maxFreeN,F);
  }
  numeric.passed=numeric.failed===0;
  if(summary.failures.numeric!==violations.numeric)problem('numeric failure index');
  if(numeric.failed&&!fs.existsSync(join(dir,'numeric-fault.json.gz')))problem('missing numeric evidence');
  if(!numeric.failed&&fs.existsSync(join(dir,'numeric-fault.json.gz')))problem('unexplained numeric fault');
  if(missingExternal)limits.push('Missing per-sample external wrench assertion on '+missingExternal+' rows');
  if(!summary.finalPose)limits.push('Terminal pose metrics from summary only');
  if(!isDeepStrictEqual(phases,summary.events)||trigger!==summary.trigger)problem('event summary');
  if(!isDeepStrictEqual(numeric.maxima,summary.audits))problem('numeric summary');
  if(!Object.entries({amp,side,mode,live,predictions}).every(([k,v])=>summary[k]===v))problem('run identity');
  const transfer=transferWindow(trial,trigger,sign);
  if(transfer){
    transfer.passed=transfer.terminal && Object.values(violations).every(i=>i>trigger+400);
    if(!Object.entries(transfer).every(([k,v])=>typeof v==='number'?near(v,summary.transfer?.[k]):v===summary.transfer?.[k]))
      problem('transfer summary');
  }else if(summary.transfer!==null)problem('missing trigger');
  const stable=stableTail(trial,releaseAt),speed=terminal.v?Math.hypot(...terminal.v):summary.finalSpeed;
  if(stable!==summary.stable||!near(speed,summary.finalSpeed))problem('stability summary');
  const final={stableMs:stable*ms,speed,passed:stable>=Hz&&speed<.03&&(terminal.tilt??trial.at(-1).tilt)<.2};
  const step=assessStep(trial,trigger,releaseAt);
  const release={passed:releasePeak===0&&!issues.includes('unrequested traction'),peakN:releasePeak,at:amp?releaseAt:null};
  const fall={observed:fallenAt!==null&&nonfootAt!==null&&summary.fallen===true,fallenAt,nonfootAt};
  const intact=issues.length===0&&limits.length===0&&numeric.passed&&release.passed;
  const common=intact&&final.passed&&!Object.keys(violations).length&&!Object.keys(summary.failures).length;
  const goal=cancel?transfer?.passed&&step.flex<0&&trial[releaseAt].phase==='Retour':
    releaseAt===1760?transfer?.passed&&step.passed&&step.takeoff<=releaseAt&&releaseAt<step.contact:
    amp<=.05?trigger===null&&step.flex<0:amp===.15?transfer?.passed&&step.flex<0:amp===.25?transfer?.passed&&step.passed:false;
  const passed=Boolean(common&&goal);
  const objectiveMet=amp===1.8?intact&&fall.observed:passed;
  const verdict=!intact?'INCONCLUSIVE':passed?'PASS':objectiveMet?'FALL_OBSERVED':'FAIL';
  return {...info,passed,objectiveMet,verdict,issues,limits,violations,phases,numeric,transfer,step,release,fall,final,extrema};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {
    const result=review(process.argv[2]);
    console.log(JSON.stringify(result,null,2));
    if(result.objectiveMet!==true)process.exitCode=1;
  }
  catch(error){console.log(JSON.stringify(stopped([String(error)]),null,2));process.exitCode=1}
}
