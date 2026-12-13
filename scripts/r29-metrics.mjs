// Relecture R29 hors moteur. Aucune commande, prédiction ou intégration nouvelle.
import fs from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [root,csv,...series]=process.argv.slice(2);
assert(root&&/\.csv$/i.test(csv)&&series.length,'node scripts/r29-metrics.mjs ../essais ../Metriques.csv A A2 B C D E');
const json=csv.slice(0,-4)+'.json';
assert(!fs.existsSync(csv)&&!fs.existsSync(json),'Choisir un nom de sortie neuf.');
assert.equal(new Set(series).size,series.length);
const hz=800,h=1/hz,N=4800,ms=1000*h,rad=180/Math.PI,mass=40.84402122162134,g=9.81;
const feet=[7,10],side=b=>b===7?'D':'G',load=(r,b)=>r.loads[b]??0;
const raw=f=>fs.readFileSync(f),sha=b=>createHash('sha256').update(b).digest('hex');
const xml=raw(new URL('../rust/crates/model/data/getup-humanoid.xml',import.meta.url)).toString()
  .replace(/<include\b[^>]*\/>/g,'').replace(/\s+material="[^"]*"/g,'');
const modelSHA=sha(xml);
assert.equal(modelSHA,'7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765');
const exclusions={'A/P-r28':'A2/P-r28','A/P-place':'A2/P-place','A/grand-r28':'A2/grand-r28','B/P':'C/B40'};
const zero=()=>[0,0,0],norm=a=>Math.hypot(...a),xy=a=>Math.hypot(a[0],a[1]);
const add=(a,b)=>a.map((v,k)=>v+b[k]),sub=(a,b)=>a.map((v,k)=>v-b[k]),mul=(a,d)=>a.map(v=>v*d);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
const duration=i=>i==null||i<0?null:i*ms;
const nonfoot=r=>r.points.some(p=>!feet.includes(p.body)&&p.load>.1);
const air=(r,b)=>load(r,b)<1&&r.side[b].clear>0;
const timeIndex=(a,f)=>{const n=a.findIndex(f);return n<0?null:n};

// Rotation d'un même point matériel entre deux poses, sans dériver le CoP.
const axes=[...xml.matchAll(/<joint name="([^"]+)"[^>]*axis="([^"]+)"/g)].map(([,name,s])=>{
 const a=s.split(/\s+/).map(Number);
 return {name,unit:mul(a,1/norm(a))};
});
assert.equal(axes.length,21);
const motors=[...xml.matchAll(/<motor name="([^"]+)"\s+gear="(\d+)"\s+joint="([^"]+)"/g)]
  .map(([,name,gear,joint])=>({name,gear:+gear,k:axes.findIndex(j=>j.name===joint)}));
assert.equal(motors.length,21);
assert(motors.every(m=>m.k>=0));
const qmul=([w,x,y,z],[a,b,c,d])=>[w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c+y*a+z*b-x*d,w*d+z*a+x*c-y*b];
const bias=mul([1,0,-.002,0],1/Math.hypot(1,.002));
const conjugate=([w,x,y,z])=>[w,-x,-y,-z];
function orientation(r,pelvisOK){
 const q=r.q;
 function hinge(v,k){
   const t=q[k+7]/2;
   return qmul(v,[Math.cos(t),...mul(axes[k].unit,Math.sin(t))]);
 }
 const waist=hinge(hinge(qmul(q.slice(3,7),bias),0),1),pelvis=hinge(qmul(waist,bias),2);
 if(pelvisOK)assert(Math.abs(1-2*(pelvis[1]**2+pelvis[2]**2)-Math.cos(r.pelvis))<1e-10,'rotation du bassin');
 const out={};
 for(const b of feet){
   const offset=b===7?3:9;
   let v=pelvis;
   for(let j=offset;j<offset+6;j++)v=hinge(v,j);
   const [w,x,y,z]=v,theta=r.side[b].yaw;
   const X=1-2*(y*y+z*z),Y=2*(x*y+w*z);
   assert(Math.abs(X*Math.sin(theta)-Y*Math.cos(theta))<1e-10&&
     X*Math.cos(theta)+Y*Math.sin(theta)>=-1e-12,'rotation du pied');
   out[b]=v;
 }
 return out;
}

// Distance signée à la frontière du polygone. Les contacts ponctuels et
// segments ne peuvent procurer aucune marge intérieure strictement positive.
function margin(points,xi){
 if(!points.length)return [null,0];
 const z=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const p=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
    .filter((a,i,u)=>!i||a[0]!==u[i-1][0]||a[1]!==u[i-1][1]);
 if(p.length===1)return [-1000*xy(sub(xi,p[0])),1];
 const half=a=>{
   const h=[];
   for(const v of a){
     while(h.length>1&&z(h.at(-2),h.at(-1),v)<=0)h.pop();
     h.push(v);
   }
   h.pop();return h;
 };
 const hull=half(p).concat(half(p.reverse()));
 let inside=hull.length>=3,dist=Infinity;
 for(let j=0;j<hull.length;j++){
    const a=hull[j],b=hull[(j+1)%hull.length];
    if(z(a,b,xi)<0)inside=false;
    const dx=b[0]-a[0],dy=b[1]-a[1],x=xi[0]-a[0],y=xi[1]-a[1];
    const u=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy)));
    dist=Math.min(dist,Math.hypot(x-u*dx,y-u*dy));
 }
 return [(inside?1000:-1000)*dist,hull.length];
}
assert.deepEqual(margin([], [0,0]),[null,0]);
assert.deepEqual(margin([[1,0],[1,0]], [0,0]),[-1000,1]);
assert.deepEqual(margin([[0,0],[1,0],[2,0]], [1,1]),[-1000,2]);
assert.deepEqual(margin([[0,0],[2,0],[0,2],[2,2]], [1,1]),[1000,4]);
assert.equal(margin([[0,0],[2,0],[0,2],[2,2]], [3,3])[0],-1000*Math.SQRT2);

function episodes(rows,limit,trigger){
 const out=[];
 for(const b of feet){
   for(let i=0;i<rows.length;){
     if(!air(rows[i],b)){i++;continue}
     const start=i;
     let peak=0,streak=0,high=0,otherMin=Infinity;
     while(i<N&&air(rows[i],b)){
       const r=rows[i++],clear=r.side[b].clear*1000;
       peak=Math.max(peak,clear);
       high=Math.max(high,streak=clear>=8?streak+1:0);
       otherMin=Math.min(otherMin,load(r,17-b));
     }
     const end=i,delta=mul(sub(rows[i-1].side[b].pos,rows[start].side[b].pos),1000);
     const projected=trigger!=null?dot(delta,rows[trigger].force)/xy(rows[trigger].force):null;
     let u=start,k=0,received=null;
     while(u>0&&load(rows[u-1],b)<15&&load(rows[u-1],17-b)>100)u--;
     for(let j=end;j<limit&&!air(rows[j],b);j++){
       k=load(rows[j],b)>30?k+1:0;
       if(k===40){received=j+1;break}
     }
     // Événement de foulée indépendamment du verdict de stabilité.
     const step=received!==null&&start-u>=60&&high>=40&&xy(delta)>=30&&otherMin>=1;
     out.push({foot:side(b),start,end,takeoffMs:duration(start),flightMs:duration(end-start),
       unloadMs:duration(start-u),peakMM:peak,highMs:duration(high),horizontalMM:xy(delta),
       projectedMM:projected,deltaMM:delta,oppositeMinN:otherMin,receptionMs:duration(received),
       step,beforeFall:end<=limit});
   }
 }
 return out.sort((a,b)=>a.start-b.start);
}

function measure(series,run,rows,end){
 const {spec,report,timing,id}=run;
 const key=series+'/'+id,correctedBy=exclusions[key]??null;
 const pelvisOK=!['A','A2'].includes(series);
 const first=rows[0],limit=Math.min(timeIndex(rows,nonfoot)??N,report.fall.fallenAt??N);
 const trigger=timeIndex(rows,r=>{
   const f=r.force.slice(0,2),v=r.v.slice(0,2);
   const xi=add(sub(r.c,first.c),mul(r.v,Math.sqrt(r.c[2]/g))).slice(0,2);
   return norm(f)>8&&((dot(f,v)>0&&norm(v)>.02)||(dot(f,xi)>0&&norm(xi)>.008));
 });
 assert.equal(trigger??-1,report.trigger,key+' réponse incohérente');
 const flights=episodes(rows,limit,trigger);
 const firstHigh=flights.find(e=>e.start<limit&&(e.peakMM>=8||e.horizontalMM>=30));
 const stance={oneMs:0,twoMs:0,neitherMs:0,otherMs:0,beforeFallMs:duration(limit)};
 const soles=feet.map(b=>({foot:side(b),minN:Infinity,maxN:0,meanN:0,loadedMs:0,
   driftMM:0,slipMM:0,netSlipMM:[0,0],maxClearanceMM:-Infinity}));
 const motorWork=axes.map(j=>({joint:j.name,netJ:0,positiveJ:0,negativeJ:0}));
 const saturation=motors.map(({name})=>({name,totalMs:0,longestMs:0,peak:0}));
 const streaks=motors.map(()=>0);
 const total=r=>r.energy[0]+r.energy[1];
 const energy={initialJ:total(first),finalJ:total(end),minJ:total(first),maxJ:total(first),
   deltaJ:total(end)-total(first),peakKineticJ:first.energy[1],handJ:0};
 let impulse=zero(),moment=zero(),handImpulse=zero(),handMoment=zero();
 let rmsP=0,rmsH=0,peakForce=0,peakMoment=0,peakH=0,peakGround=0,peakSat=0,sat=0,
   satMs=0,trunk=first.tilt,pelvis=first.pelvis,peakFriction=0,peakTorque=0;
 let outside=0,failedChecks=0;
 const margins=[];
 let Q=orientation(first,pelvisOK);
 const dcm={minMM:null,atMs:null,endMM:null,noPointMs:0,pointMs:0,segmentMs:0,outsideMs:0,
   longestOutsideMs:0,minPolygonMM:null,minSnapshot:null};
 for(let i=0;i<N;i++){
   const r=rows[i],next=rows[i+1]??end,nextQ=orientation(next,pelvisOK);
   assert(r.i===i&&next.i===i+1&&r.t+h===next.t&&r.unassisted&&r.torque.slice(0,6).every(x=>x===0),key+' discontinuité '+i);
   assert(r.force.every((x,j)=>r.external[j]===x)&&r.external.slice(3).every(x=>x===0));
   if(!r.check?.passed)failedChecks++;
   const counts=feet.filter(b=>load(r,b)>=3).length;
   if(nonfoot(r))stance.otherMs+=ms;
   else stance[['neitherMs','oneMs','twoMs'][counts]]+=ms;
   let ground=zero(),hand=cross(sub(r.point,r.c),r.force),M=hand;
   const points=[];
   for(const p of r.points){
     const F=p.forceWorld;
     ground=add(ground,F);M=add(M,cross(sub(p.position,r.c),F));
     assert(p.load>0&&p.friction[0]>0&&p.dim===3);
     peakFriction=Math.max(peakFriction,xy(F)/(p.load*p.friction[0]));
     if(feet.includes(p.body)&&p.load>.1)points.push(p.position);
   }
   if(i<limit){
      const xi=add(r.c,mul(r.v,Math.sqrt(r.c[2]/g)));
      const [m,n]=margin(points,xi);
      margins.push(m);
      outside=m!=null&&m<0?outside+ms:0;
      dcm.longestOutsideMs=Math.max(dcm.longestOutsideMs,outside);
      if(!n)dcm.noPointMs+=ms;
      else{
        if(n===1)dcm.pointMs+=ms;
        if(n===2)dcm.segmentMs+=ms;
        if(n>2)dcm.minPolygonMM=Math.min(dcm.minPolygonMM??Infinity,m);
        if(m<0)dcm.outsideMs+=ms;
        if(m<(dcm.minMM??Infinity)){
          dcm.minMM=m;dcm.atMs=duration(i);
          dcm.minSnapshot={i,xi:xi.slice(0,2),c:r.c,v:r.v,vertices:n,points,loads:r.loads};
        }
      }
      if(i===N-1)dcm.endMM=m;
   }
   for(const [j,b] of feet.entries()){
     const f=soles[j],s=r.side[b],t=next.side[b],L=load(r,b);
     f.minN=Math.min(f.minN,L);f.maxN=Math.max(f.maxN,L);f.meanN+=L/N;
     f.maxClearanceMM=Math.max(f.maxClearanceMM,1000*s.clear);
     f.driftMM=Math.max(f.driftMM,1000*xy(sub(t.pos,first.side[b].pos)));
     if(L<1)continue;
     f.loadedMs+=ms;
     const rot=qmul(nextQ[b],conjugate(Q[b])),inv=conjugate(rot),move=sub(t.pos,s.pos);
     for(const p of r.points)if(p.body===b){
       const v=sub(p.position,s.pos);
       const rotated=qmul(qmul(rot,[0,...v]),inv).slice(1);
       const delta=mul(add(move,sub(rotated,v)),1000*p.load/L);
       f.slipMM+=xy(delta);
       f.netSlipMM[0]+=delta[0];f.netSlipMM[1]+=delta[1];
     }
   }
   Q=nextQ;
   const F=add(add(ground,r.force),[0,0,-mass*g]);
   impulse=add(impulse,mul(F,h));moment=add(moment,mul(M,h));
   handImpulse=add(handImpulse,mul(r.force,h));handMoment=add(handMoment,mul(hand,h));
   rmsP+=norm(sub(mul(sub(next.v,r.v),mass),mul(F,h)))**2;
   rmsH+=norm(sub(sub(next.H,r.H),mul(M,h)))**2;
   peakForce=Math.max(peakForce,norm(r.force));peakMoment=Math.max(peakMoment,norm(hand));
   peakGround=Math.max(peakGround,norm(ground));peakH=Math.max(peakH,norm(r.H),norm(next.H));
   trunk=Math.max(trunk,next.tilt);pelvis=Math.max(pelvis,next.pelvis);
   energy.handJ+=dot(r.force,sub(next.point,r.point));
   energy.minJ=Math.min(energy.minJ,total(next));energy.maxJ=Math.max(energy.maxJ,total(next));
   energy.peakKineticJ=Math.max(energy.peakKineticJ,next.energy[1]);
   let clipped=false;
   for(let k=0;k<21;k++){
     const a=motorWork[k],w=r.torque[6+k]*(next.q[7+k]-r.q[7+k]);
     a.netJ+=w;a.positiveJ+=Math.max(w,0);a.negativeJ+=Math.min(w,0);
     const u=Math.abs(r.ctrl[k]),s=saturation[k];
     const drive=motors[k],torque=r.torque[6+drive.k];
     assert(Math.abs(drive.gear*r.ctrl[k]-torque)<1e-10&&u<=1,'Moteur hors domaine '+key);
     peakTorque=Math.max(peakTorque,Math.abs(torque));
     s.peak=Math.max(s.peak,u);
     streaks[k]=u>=1?streaks[k]+ms:0;
     s.longestMs=Math.max(s.longestMs,streaks[k]);
     if(u>=1){s.totalMs+=ms;clipped=true}
   }
   sat=clipped?sat+ms:0;peakSat=Math.max(peakSat,sat);if(clipped)satMs+=ms;
 }
 for(const e of flights){
    e.marginTakeoffMM=margins[e.start]??null;
    e.marginContactMM=margins[e.end]??null;
    e.marginReceptionMM=e.receptionMs==null?null:margins[e.receptionMs/ms-1]??null;
    const tail=margins.slice(e.end,e.end+480).filter(x=>x!=null);
    e.postSamples=tail.length;e.marginPostMinMM=tail.length?Math.min(...tail):null;
 }
 assert.equal(report.numeric.failed,failedChecks,key+' comptage des contrôles numériques');
 assert(Math.abs(timing.ms*timing.rtf-6000)<1e-8);
 assert(Math.abs(peakForce-report.extrema.peakForce)<1e-8||run.transformed);
 assert(stance.oneMs+stance.twoMs+stance.neitherMs+stance.otherMs===6000);
 energy.motorJ=motorWork.reduce((sum,w)=>sum+w.netJ,0);
 energy.positiveJ=motorWork.reduce((sum,w)=>sum+w.positiveJ,0);
 energy.negativeJ=motorWork.reduce((sum,w)=>sum+w.negativeJ,0);
 energy.remainingJ=energy.deltaJ-energy.handJ-energy.motorJ;
 const linearResidual=sub(mul(sub(end.v,first.v),mass),impulse);
 const angularResidual=sub(sub(end.H,first.H),moment);
 const momentum={impulse,handImpulse,handMoment,moment,linearResidual,angularResidual,
    rmsDeltaP:Math.sqrt(rmsP/N),rmsDeltaH:Math.sqrt(rmsH/N),peakH};
 const rtf=timing.rtf;
 const summary={
  'Série':series,'Essai':id,'Politique':spec.policy,'Essai invalide':!!correctedBy,'Remplacé par':correctedBy,
  'Sans préfixe au verdict':run.transformed,'Verdict brut':report.verdict,'Geste observé':report.kind,
  'Critères physiques':report.physicalPassed,'Audit numérique':report.numeric.passed,
  'Défauts numériques':report.numeric.failed,'Rapport numérique max':report.numeric.maxRatio,
  'Chute':report.fall.observed,'Chute ms':duration(report.fall.fallenAt),'Autre appui ms':duration(report.fall.nonfootAt),
  'Main':(spec.hand??'L')==='L'?'G':'D','Cible cm':spec.cm,'Force nominale N':spec.force,'Direction °':spec.deg??0,
  'Supplément N ou cm':spec.pulse?.[0],'Début supplément s':spec.pulse?.[1],
  'Rampe supplément s':spec.pulse?.[2],'Début retrait supplément s':spec.pulse?.[3],
  'Rampe s':spec.ramp??.5,'Lâcher s':spec.release??3.8,'Lacet initial °':spec.yaw??0,'Translation Y m':spec.dy??0,
  'µ imposé':spec.mu,'Pic main N':peakForce,'Moment main max N·m':peakMoment,'Impulsion main norme N·s':norm(handImpulse),
  'Pic résultante sol N':peakGround,'Réponse ms':duration(trigger),'Début 1re séparation ms':flights[0]?.takeoffMs,
  'Épisodes séparés':flights.length,'Pas physiques complets':flights.filter(e=>e.step).length,
  'Critère de pas R28':report.step.passed,'Appui simple ms':stance.oneMs,'Double appui ms':stance.twoMs,
  'Pieds déchargés ms':stance.neitherMs,'Contact hors pieds ms':stance.otherMs,
  'Décollage principal ms':firstHigh?.takeoffMs,'Pied principal':firstHigh?.foot,'Décharge ms':firstHigh?.unloadMs,
  'Vol principal ms':firstHigh?.flightMs,'Hauteur mm':firstHigh?.peakMM,'Distance horizontale mm':firstHigh?.horizontalMM,
  'Avance projetée mm':firstHigh?.projectedMM,'Réception confirmée ms':firstHigh?.receptionMs,
  'Marge DCM à réception mm':firstHigh?.marginReceptionMM,'Marge DCM min après contact mm':firstHigh?.marginPostMinMM,
  'Calme final ms':report.final.stableMs,'Vitesse finale mm/s':report.final.speed*1000,
  'Marge DCM min mm':dcm.minMM,'Marge DCM finale mm':dcm.endMM,'Marge sur polygone min mm':dcm.minPolygonMM,
  'DCM hors appuis ms':dcm.outsideMs,'DCM hors appuis max continu ms':dcm.longestOutsideMs,
  'DCM indisponible ms':dcm.noPointMs,'Appui ponctuel ms':dcm.pointMs,'Appui segment ms':dcm.segmentMs,
  'Tronc max °':trunk*rad,'Bassin max °':pelvisOK?pelvis*rad:null,
  'Tronc final °':end.tilt*rad,'Bassin final °':pelvisOK?end.pelvis*rad:null,
  'Marge frottement relative min':1-peakFriction,'Couple max N·m':peakTorque,
  'Marge articulaire min °':report.extrema.minROMdeg,'Saturation continue max ms':peakSat,'Saturation cumulée ms':satMs,
  'Travail main J':energy.handJ,'Travail moteurs J':energy.motorJ,'Travail positif moteurs J':energy.positiveJ,
  'Travail négatif moteurs J':energy.negativeJ,'Variation énergie J':energy.deltaJ,'Énergie cinétique max J':energy.peakKineticJ,
  'Moment cinétique max kg·m²/s':peakH,'Résidu linéaire norme N·s':norm(linearResidual),'Résidu angulaire norme N·m·s':norm(angularResidual),
  'RMS linéaire N·s':momentum.rmsDeltaP,'RMS angulaire N·m·s':momentum.rmsDeltaH,
  'Médiane µs':timing.quantilesUs[0],'P95 µs':timing.quantilesUs[1],'P99 µs':timing.quantilesUs[2],
  'Calcul ms':timing.ms,'Rapport simulé/calcul':rtf
 };
 for(const s of soles){
   const b=s.foot;
   summary['Charge '+b+' min N']=s.minN;summary['Charge '+b+' max N']=s.maxN;summary['Charge '+b+' moyenne N']=s.meanN;
   summary['Dérive '+b+' mm']=s.driftMM;summary['Glissement '+b+' cumulé mm']=s.slipMM;
   summary['Glissement '+b+' net mm']=xy(s.netSlipMM);
 }
 const {initialSHA,finalSHA,forceSHA}=run;
 return {key,spec,summary,correctedBy,initialSHA,finalSHA,forceSHA,report,timing,flights,stance,soles,dcm,energy,motorWork,saturation,momentum};
}

const results=[],interrupted=[];
function completeRuns(s,ledger){
 // Seule exception au plan intégral. Le renommage du journal Windows a
 // échoué après un bloc de J. Valider ce bloc et le journal séparément.
 if(s==='F'&&ledger.results.length<ledger.plan.cases.length){
   const bytes=raw(join(root,s,'registre.json.partial')),partial=JSON.parse(bytes);
   assert.equal(ledger.plan.cases.length,24);
   assert.equal(ledger.results.length,15);
   assert.equal(ledger.physical,14*N);
   assert.deepEqual(partial.plan,ledger.plan);
   assert.deepEqual(partial.results.slice(0,-1),ledger.results.slice(0,-1));
   const a=ledger.results.at(-1),b=partial.results.at(-1);
   assert(a.id==='J'&&!a.complete&&a.physical===0);
   assert(b.id==='J'&&!b.complete&&b.physical===800&&b.error.includes('EPERM'));
   assert.equal(partial.physical,ledger.physical+800);
   assert.deepEqual(a.spec,ledger.plan.cases[14]);
   assert.deepEqual(b.spec,a.spec);
   const block=raw(join(root,s,'J','trace-800.json.gz'));
   assert.equal(JSON.parse(gunzipSync(block)).length,800);
   if(series.includes('F2')){
     const next=JSON.parse(raw(join(root,'F2','registre.json')));
     assert.deepEqual(next.plan.cases,ledger.plan.cases.slice(14));
     assert.equal(next.sources['web/mujoco/r29.js'],ledger.sources['web/mujoco/r29.js']);
     assert.equal(next.prefixSHA,ledger.prefixSHA);
   }
   interrupted.push({key:'F/J',reason:'EPERM',physical:800,partialSHA:sha(bytes),blockSHA:sha(block),
     resumedBy:series.includes('F2')?'F2/J':null});
   console.log('F/J interrompu à 800 intervalles, exclu des métriques.');
   return ledger.results.slice(0,-1);
 }
 assert.equal(ledger.plan.cases.length,ledger.results.length);
 assert.equal(ledger.physical,ledger.results.length*N);
 return ledger.results;
}
for(const s of series){
 assert(/^[a-zA-Z0-9_-]+$/.test(s)&&s!=='A-interrompu');
 const file=raw(join(root,s,'registre.json')),ledger=JSON.parse(file);
 assert.equal(ledger.plan.id,s);
 assert.equal(ledger.sources['web/dist/humanoid.xml'],modelSHA);
 const runs=completeRuns(s,ledger);
 assert.equal(new Set(runs.map(r=>r.id)).size,runs.length);
 for(const [j,run] of runs.entries()){
   const id=run.id;
   assert(/^[a-zA-Z0-9_-]+$/.test(id)&&run.complete&&run.physical===N);
   assert.deepEqual(run.spec,ledger.plan.cases[j]);
   const hashes={'registre.json':sha(file)},get=f=>{
     const b=raw(join(root,s,id,f));
     hashes[f]=sha(b);
     return JSON.parse(f.endsWith('.gz')?gunzipSync(b):b);
   };
   assert.deepEqual(run,get('result.json'));
   const initial=get('initial.json');
   assert.deepEqual(initial.spec,run.spec);
   assert.equal(sha(initial.native),run.initialSHA);
   const rows=[];
   for(let n=800;n<=N;n+=800){
     rows.push(...get('trace-'+n+'.json.gz'));
     assert.equal(rows.length,n);
   }
   assert.equal(sha(Buffer.from(Float64Array.from(rows.flatMap(r=>r.force)).buffer)),run.forceSHA);
   const result=measure(s,run,rows,get('terminal.json'));
   results.push({...result,hashes});
 }
 console.log(s,runs.length);
}
const columns=Object.keys(results[0].summary);
const fmt=x=>{
 if(x==null)return '';
 if(typeof x==='boolean')return x?'oui':'non';
 if(typeof x==='number')return String(x).replace('.',',');
 const v=String(x);
 return /[";\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;
};
const lines=[columns,...results.map(r=>columns.map(c=>r.summary[c]))];
const obj={hz,mass,modelSHA,integrations:0,interrupted,results};
const body=JSON.stringify(obj,(_,v)=>{
 if(typeof v==='number')assert(Number.isFinite(v),'Résultat non fini');
 return v;
},2);
fs.writeFileSync(json,body+'\n',{flag:'wx'});
fs.writeFileSync(csv,'\ufeff'+lines.map(r=>r.map(fmt).join(';')).join('\r\n')+'\r\n',{flag:'wx'});
console.log({trajectoires:results.length,colonnes:columns.length,integrations:0});
