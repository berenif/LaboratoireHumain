// Lecture pure, 800 Hz. L est la normale du porteur, F celle de l'autre
// pied. i=0 correspond à la saisie. Aucune entrée de commande de tâche,
// de nom de phase, de côté de main, d'amplitude ou de cible de ressort.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {transferWindow,stableTail} from './reprise-verdict.mjs';

const hz=800, h=1/hz, ms=1000*h, deg=180/Math.PI, eps=128*Number.EPSILON;
const near=(x,y)=>Math.abs(x-y)<=eps*Math.max(1,Math.abs(x),Math.abs(y));
const vec=(a,n)=>a?.length===n&&a.every(Number.isFinite);
const distance=(a,b)=>1000*Math.hypot(a[0]-b[0],a[1]-b[1]);
const air=r=>r.F<1&&r.clear>0;

// Normes horizontales, avec mouvement dans le demi-plan tiré. Les seuils
// 8 N, 20 mm/s et 8 mm viennent du déclencheur d'observation de R26.
export function detectResponse(rows){
  const origin=rows[0].c;
  return rows.findIndex(({force:[fx,fy],v:[vx,vy],c:[x,y,z]})=>{
    if(Math.hypot(fx,fy)<=8)return false;
    const responds=(a,b,min)=>a*fx+b*fy>0&&Math.hypot(a,b)>min;
    const tau=Math.sqrt(z/9.81);
    return responds(vx,vy,.02)||responds(x-origin[0]+tau*vx,y-origin[1]+tau*vy,.008);
  });
}

// Vitesse positive vers le porteur. Une pointe isolée ou un signe final
// positif ne démontrent rien. Rechercher une baisse soutenue depuis une
// vitesse positive ou un changement de sens sur la courbe elle-même.
function braking(v,i){
  const peak=Math.max(...v), peakAt=i+v.indexOf(peak);
  let start=0, drop=0, from=null, to=null, negative=null, reversal=null;
  for(let k=0;k<v.length;k++){
    if(v[k]<=-.001)negative??=k;
    if(negative!==null&&v[k]>=.001)reversal??=[i+negative,i+k];
    if(k&&v[k]>=v[k-1])start=k;
    if(k-start>=8&&v[start]>0&&v[start]-v[k]>drop){
      drop=v[start]-v[k];from=i+start;to=i+k;
    }
  }
  return {peak,peakAt,drop,from,to,reversal,passed:drop>=.001||reversal!==null};
}

export function physicalTransfer(rows,i,sign,prior=[]){
  // Une force imposée peut susciter une réponse dès les premières 50 ms.
  // Le premier échantillon de la moyenne peut donc précéder la saisie.
  const history=i>=0&&i<40?prior.slice(i-40):[];
  const u=history.length?transferWindow(history.concat(rows),history.length+i,sign)
    :transferWindow(rows,i,sign);
  if(!u)return {passed:false,i,issues:['fenêtre de transfert absente']};
  const curve=rows.slice(i,i+401),yaw=rows[i].yaw;
  const world=braking(curve.map(r=>sign*r.v[1]),i);
  const relative=braking(curve.map(({v,fv})=>sign*((v[1]-fv[1])*Math.cos(yaw)-(v[0]-fv[0])*Math.sin(yaw))),i);
  const issues=[];
  if(u.mm<5||u.relMM<5)issues.push('progression latérale');
  if(u.v<0||u.relV<0)issues.push('vitesses finales');
  if(u.N<=u.N0||u.N<=u.freeN)issues.push('charge porteuse');
  if(u.deg>u.deg0||u.omega>.2)issues.push('tronc');
  if(!world.passed||!relative.passed)issues.push('freinage');
  return {...u,i,world,relative,issues,passed:u.terminal&&!issues.length};
}

// Jalons physiques remplaçant les intervalles nommés du contrôleur.
// Une garde ou un transport significatif engage le verdict du pas.
// On ne recolle jamais deux vols, même séparés par un seul sous-pas.
export function physicalStep(rows,trigger,releaseAt){
  const result={passed:false,attempted:false,episodes:0,significant:0,
    unloadMs:0,clearMs:0,clearMM:0,advanceMM:0,receptionMs:0,issues:[]};
  const {issues}=result;
  let first=-1;
  for(let k=0;k<rows.length;){
    if(!air(rows[k])){k++;continue}
    const a=k;
    let height=0,excursion=0;
    while(k<rows.length&&air(rows[k])){
      height=Math.max(height,1000*rows[k].clear);
      excursion=Math.max(excursion,distance(rows[k].free,rows[a].free));
      k++;
    }
    result.episodes++;
    if(height>=8||excursion>=30){
      result.significant++;
      if(first===-1){
        first=a;
        Object.assign(result,{takeoff:a,contact:k,flightMs:(k-a)*ms,clearMM:height,
          priorFlights:result.episodes-1});
      }
    }
  }
  if(first===-1)return result;
  result.attempted=true;
  const {takeoff,contact}=result;
  if(trigger<0||trigger>=takeoff){issues.push('aucune réponse avant le vol');return result}
  if(result.priorFlights||result.significant!==1)issues.push('vol interrompu ou multiple');
  let unload=takeoff;
  while(unload>trigger&&rows[unload-1].F<15&&rows[unload-1].L>100)unload--;
  const lift=unload+60;
  result.unloadMs=(takeoff-unload)*ms;
  result.transferMs=(lift-trigger)*ms;
  if(lift>takeoff||lift>=releaseAt||lift-trigger>1840)issues.push('décharge');
  const [fx,fy]=rows[trigger].force, norm=Math.hypot(fx,fy);
  const [x,y]=rows[takeoff].free;
  let n=0,cleared=null,moved=null;
  for(let k=takeoff;k<contact;k++){
    const r=rows[k];
    n=r.clear>=.008?n+1:0;
    result.clearMs=Math.max(result.clearMs,n*ms);
    if(n===40)cleared??=k+1;
    const dx=r.free[0]-x,dy=r.free[1]-y;
    result.advanceMM=1000*(dx*fx+dy*fy)/norm;
    result.dxMM=1000*dx;result.dyMM=1000*dy;
    if(result.advanceMM>=30)moved??=k+1;
  }
  if(cleared===null||cleared-lift>560)issues.push('garde');
  if(!(result.advanceMM>=30)||cleared===null||moved===null||moved<cleared||moved-cleared>480)
    issues.push('transport');
  let landed=null;n=0;
  for(let k=contact;k<rows.length&&!air(rows[k]);k++){
    n=rows[k].F>30?n+1:0;
    result.receptionMs=Math.max(result.receptionMs,n*ms);
    if(n===40){landed=k+1;break}
  }
  if(landed===null||moved===null||landed-moved>640)issues.push('réception');
  const back=landed===null?null:landed+480;
  if(back===null||!(rows[back]?.L>30&&rows[back]?.F>30))issues.push('retour des appuis');
  return {...result,lift,cleared,moved,landed,back,passed:!issues.length};
}

// Même modèle et mêmes limites que le lecteur historique. La permutation
// XML des moteurs et des coordonnées est importante aux chevilles.
function readJoints(){
  const xml=readFileSync(new URL('../rust/crates/model/data/getup-humanoid.xml',import.meta.url),'utf8')
    .replace(/<include\b[^>]*\/>/g,'').replace(/\s+material="[^"]*"/g,'');
  assert.equal(createHash('sha256').update(xml).digest('hex'),
    '7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765');
  const motors=[...xml.matchAll(/<motor name="[^"]+"\s+gear="(\d+)"\s+joint="([^"]+)"/g)];
  const links=[...xml.matchAll(/<joint name="([^"]+)"[^>]*range="(-?\d+) (-?\d+)"/g)];
  assert.equal(links.length,21);assert.equal(motors.length,21);
  return links.map(([,name,lo,hi],i)=>{
    const a=motors.findIndex(m=>m[2]===name);
    assert(a>=0);
    return {name,q:i+7,v:i+6,a,gear:Number(motors[a][1]),lo:lo*Math.PI/180,hi:hi*Math.PI/180};
  });
}
const joints=readJoints();
const keys=['velocityErrorUpper','velocityRatio','inverseDefect','conditionUpper',
  'implicitResidualUpper','massResidualUpper','massBackwardError','constraintResidualUpper',
  'constraintBackwardError','positionError','quaternionError','frameError','timeError'];
function validAudit(c){
  return c.passed===true&&keys.every(k=>Number.isFinite(c[k])&&c[k]>=0)
    &&c.velocityRatio<=1&&c.inverseDefect<1&&c.conditionUpper>=1
    &&c.massBackwardError<=eps&&c.constraintBackwardError<=eps&&c.frameError<=eps
    &&c.quaternionError<=eps&&c.positionError===0&&c.timeError===0;
}

// Contrôle de la preuve au pas physique. Le dernier état (après intégration)
// est obligatoire, y compris pour la dernière vérification d'amplitude.
export function reviewPhysical(rows,{support,releaseAt=3040,terminal}){
  assert([7,10].includes(support));
  const start=rows.findIndex(r=>r.i===0);
  assert(start>=0&&Number.isInteger(releaseAt)&&releaseAt>=0&&releaseAt<rows.length-start);
  const trial=rows.slice(start), ref=trial[0];
  const issues=[],violations={};
  const fault=key=>{if(!issues.includes(key))issues.push(key)};
  const fail=(key,i)=>{violations[key]??=i};
  const numeric={passed:false,failed:0,missing:0,maxRatio:0,first:null};
  const extrema={peakForce:0,maxTilt:0,maxDrift:0,maxFreeDrift:0,minROMdeg:Infinity,maxSaturationMs:0,
    maxLostMs:0,minSupportN:Infinity,maxSupportN:0,minFreeN:Infinity,maxFreeN:0,maxTorqueNm:0,maxControl:0,
    maxNonfootN:0,maxFrictionRatio:0,initialMinROMdeg:Infinity,initialPeakControl:0,maxAsymmetryMs:0};
  let saturation=0,lost=0,asymmetry=0,releasePeak=0,fallenAt=null,nonfootAt=null;
  let clock=rows[0].t;
  const poseShape={q:28,dq:27,c:3,v:3,foot:3,free:3};
  const shape={...poseShape,torque:27,ctrl:21,force:3,fv:2};
  for(const [key,n] of Object.entries(poseShape))assert(vec(terminal?.[key],n),'terminal '+key);
  assert(Number.isFinite(terminal.tilt));
  if(!near(Math.cos(terminal.tilt),1-2*(terminal.q[4]**2+terminal.q[5]**2)))fault('terminal frame');
  for(let k=0;k<rows.length;k++){
    const r=rows[k],post=rows[k+1]??terminal,i=k-start;
    assert(r.i===i&&Number.isFinite(clock)&&r.t===clock,'missing or reordered sample '+i);clock+=h;
    for(const [name,n] of Object.entries(shape))assert(vec(r[name],n),'invalid '+name+' at '+i);
    assert([r.yaw,r.clear,r.tilt,r.omega,r.F,r.L].every(Number.isFinite));
    if(!r.check)numeric.missing++;
    else{
      if(!validAudit(r.check)){numeric.failed++;numeric.first??=i+1}
      if(Number.isFinite(r.check.velocityRatio))numeric.maxRatio=Math.max(numeric.maxRatio,r.check.velocityRatio);
    }
    const up=1-2*(r.q[4]**2+r.q[5]**2);
    if(!near(Math.cos(r.tilt),up)||!near(r.omega,Math.hypot(...r.dq.slice(3,6))))fault('torso frame');
    if(r.t>.5&&(r.q[2]<.65||up<.4))fallenAt??=i;
    if(fallenAt!==null&&r.ctrl.some(x=>x!==0))fault('active motors after fall');
    if(r.torque.slice(0,6).some(x=>x!==0))fault('root actuation');
    for(let j=0;j<3;j++)if(post.q[j]!==r.q[j]+h*post.dq[j])fault('base translation continuity');
    const force=Math.hypot(...r.force);
    if(force>180*(1+eps))fault('force cap');
    if(r.unassisted!==true||!vec(r.external,6)||!r.force.every((x,j)=>x===r.external[j])
        ||r.external.slice(3).some(x=>x!==0))fault('external wrench');
    if((i<0||i>=releaseAt)&&force!==0)fault('unrequested traction');
    if(i>=releaseAt)releasePeak=Math.max(releasePeak,force);
    let rom=Infinity,joint;
    for(const j of joints){
      const q=post.q[j.q],v=post.dq[j.v],margin=Math.min(q-j.lo,j.hi-q);
      if(margin<rom){rom=margin;joint=j.name}
      if(q!==r.q[j.q]+h*v)fault('joint continuity');
      if(k>=hz&&margin < -eps*Math.max(1,Math.abs(q),Math.abs(v)))fail('ROM-'+j.name,i+1);
      const torque=r.torque[j.v];
      if(Math.abs(r.ctrl[j.a])>1||Math.abs(torque)>j.gear||!near(r.ctrl[j.a]*j.gear,torque))
        fault('motor cap or mapping');
      if(k>=hz)extrema.maxTorqueNm=Math.max(extrema.maxTorqueNm,Math.abs(torque));
    }
    if(r.nextROM!==undefined&&!near(r.nextROM,rom))fault('post-step joint margin');
    let L=0,F=0,other=0;
    for(const pt of r.points){
      assert(vec(pt.forceWorld,3)&&pt.load>0&&Number.isFinite(pt.friction[0])&&pt.friction[0]>0);
      if(!near(pt.forceWorld[2],pt.load))fault('normal load');
      const ratio=Math.hypot(pt.forceWorld[0],pt.forceWorld[1])/(pt.load*pt.friction[0]);
      if(ratio>1+eps)fail('friction',i);
      extrema.maxFrictionRatio=Math.max(extrema.maxFrictionRatio,ratio);
      if(pt.body===support)L+=pt.load;
      else if(pt.body===17-support)F+=pt.load;
      else other=Math.max(other,pt.load);
    }
    if(L!==r.L||F!==r.F)fault('load aggregation');
    const control=Math.max(...r.ctrl.map(Math.abs));
    if(k<hz){
      extrema.initialMinROMdeg=Math.min(extrema.initialMinROMdeg,rom*deg);
      extrema.initialPeakControl=Math.max(extrema.initialPeakControl,control);
      continue;
    }
    if(rom*deg<extrema.minROMdeg){extrema.minROMdeg=rom*deg;extrema.minJoint=joint}
    extrema.maxControl=Math.max(extrema.maxControl,control);
    extrema.maxNonfootN=Math.max(extrema.maxNonfootN,other);
    if(other>.1){fail('nonfoot',i);nonfootAt??=i}
    if(fallenAt!==null)fail('fall',i);
    const tilt=post.tilt*deg;
    extrema.maxTilt=Math.max(extrema.maxTilt,tilt);
    if(tilt>=20)fail('tilt',i+1);
    lost=L<1?lost+1:0;
    saturation=control>=1?saturation+1:0;
    extrema.maxSaturationMs=Math.max(extrema.maxSaturationMs,saturation*ms);
    extrema.maxLostMs=Math.max(extrema.maxLostMs,lost*ms);
    if(lost>=20)fail('support',i+1);
    if(saturation>=200)fail('saturation',i+1);
    if(i<0){if(L<=1||F<=1)fail('stance',i);continue}
    const d=distance(post.foot,ref.foot);
    extrema.maxDrift=Math.max(extrema.maxDrift,d);
    extrema.maxFreeDrift=Math.max(extrema.maxFreeDrift,distance(post.free,ref.free));
    if(d>=25)fail('drift',i+1);
    extrema.peakForce=Math.max(extrema.peakForce,force);
    extrema.minSupportN=Math.min(extrema.minSupportN,L);extrema.maxSupportN=Math.max(extrema.maxSupportN,L);
    extrema.minFreeN=Math.min(extrema.minFreeN,F);extrema.maxFreeN=Math.max(extrema.maxFreeN,F);
    asymmetry=L>.7*(L+F)?asymmetry+1:0;
    extrema.maxAsymmetryMs=Math.max(extrema.maxAsymmetryMs,asymmetry*ms);
  }
  if(clock>.5&&(terminal.q[2]<.65||Math.cos(terminal.tilt)<.4)){
    fallenAt??=trial.length;fail('fall',fallenAt);
  }
  const full=start===8000&&trial.length===4800&&rows[0].t===0;
  numeric.passed=full&&!numeric.missing&&!numeric.failed;
  const release={at:releaseAt,peakN:releasePeak,passed:releasePeak===0};
  const fall={fallenAt,nonfootAt,observed:fallenAt!==null&&nonfootAt!==null};
  const trigger=detectResponse(trial);
  const transfer=physicalTransfer(trial,trigger,support===7?-1:1,rows.slice(0,start));
  if(transfer.passed&&Object.values(violations).some(i=>i<=trigger+400)){
    transfer.passed=false;transfer.issues.push('limite avant la fin du transfert');
  }
  const step=physicalStep(trial,trigger,releaseAt);
  const station={loaded:extrema.minSupportN>1&&extrema.minFreeN>1,
    drift:Math.max(extrema.maxDrift,extrema.maxFreeDrift)};
  station.passed=station.loaded&&station.drift<25;
  const final={stableMs:stableTail(trial,releaseAt)*ms,speed:Math.hypot(...terminal.v)};
  final.passed=final.stableMs>=1000&&final.speed<.03&&terminal.tilt<.2;
  // La perturbation peut translater le CDM sans véritable report de poids.
  // Une asymétrie soutenue ou une perte de contact impose l'audit du transfert.
  const attempted=step.attempted?'pas':transfer.passed||extrema.maxAsymmetryMs>=75||!station.loaded?'transfert':'station';
  const actionOK=attempted==='pas'?step.passed&&transfer.passed
    :attempted==='transfert'?transfer.passed&&station.drift<25:station.passed;
  const kind=actionOK?attempted:'incomplet';
  const reasons=[];
  if(attempted!=='station'&&!transfer.passed)reasons.push(...transfer.issues);
  if(attempted==='pas')reasons.push(...step.issues);
  else if(station.drift>=25)reasons.push('dérive en double appui');
  if(!final.passed)reasons.push('calme final');
  const physicalPassed=start>=hz&&actionOK&&final.passed&&release.passed&&!issues.length&&!Object.keys(violations).length;
  const passed=physicalPassed&&numeric.passed;
  const verdict=!numeric.passed||issues.length?'INCONCLUSIVE':passed?'PASS':'FAIL';
  return {support,trigger,kind,attempted,physicalPassed,passed,verdict,reasons,issues,violations,numeric,
    station,transfer,step,final,release,fall,extrema};
}
