// Rejouer les huit paires sans serveur. Mesurer à nouveau les deux versions
// et refuser le fichier en cas d’écart avec les journaux complets à 800 Hz.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {writeArtifact} from './write-movement-file.mjs';
import {balanceLab} from './check-balance.mjs';
import {measureGesture} from './check-pad.mjs';
import {gestureJobs,readReport} from './movement-report.mjs';
import {verifyCampaign} from './verify-movement.mjs';
import {evidenceDir} from './verify-movement-evidence.mjs';
import {inverseRotate} from '../web/dist/engine.js';

const hz=800,period=8;
const tick=s=>Math.round(hz*s);
const asURL=(mime,bytes)=>'data:'+mime+';base64,'+Buffer.from(bytes).toString('base64');

// Les capsules sont rigides dans le repère de leur segment. Conserver
// leurs extrémités locales une fois pour toutes, ainsi que les rayons exacts.
function capsules(p){
 const {xpos,xmat}=p.data;
 return p.geometries().map(({body,id,a,b,radius})=>{
  const local=point=>inverseRotate(xmat.subarray(9*body,9*body+9),point.map((x,k)=>x-xpos[3*body+k]));
  return {id,body,a:local(a),b:local(b),radius};
 });
}

export function record(lab,job,adaptiveRecovery){
 const start=tick(job.start),end=tick(job.duration)+4*hz;
 assert.equal(end%period,0);
 let geometry,stride,frames;
 class Replay extends lab.Controller {
  constructor(p,o){
   super(p,o);
   assert.equal(p.model.nbody,17);
   geometry=capsules(p);
   stride=p.data.xpos.length+p.data.xmat.length+12;
   frames=new Float32Array((end/period+1)*stride);
  }
  pose(t){
   const p=this.p,{xpos,xmat,xipos,subtree_com:com}=p.data;
   const loads=p.reactions.normalLoads;
   let j=t/period*stride;
   frames.set(xpos,j);j+=xpos.length;
   frames.set(xmat,j);j+=xmat.length;
   frames.set(com.subarray(3,6),j);j+=3;
   frames.set(xipos.subarray(3,6),j);j+=3;
   frames[j++]=loads[10]??0;
   frames[j++]=loads[7]??0;
   return j;
  }
  step(inspect){
   const t=this.p.steps-start;
   // Pose et charges disponibles à l’entrée, puis effort effectivement
   // reçu pendant le même intervalle. Aucune réintégration dans le lecteur.
   const j=t>=0&&t%period===0?this.pose(t):null;
   super.step(inspect);
   if(j!=null){
    frames.set(this.p.data.xfrc_applied.subarray(6,9),j);
    const r=this.memory.adaptive;
    frames[j+3]=this.getup?5:this.p.fallen?4:r?.lateral&&r.steps?3:r?2:this.memory.swing?1:0;
   }
   if(t===end-1)this.pose(end);
  }
 }
 const result=measureGesture({...lab,Controller:Replay},job,false,{diagnostics:true,trajectory:true,adaptiveRecovery});
 assert.equal(stride,216);
 assert(frames.every(Number.isFinite));
 for(let t=0;t<=end;t+=period){
  const j=(t/period+1)*stride;
  const [x,y,z]=frames.subarray(j-4,j-1);
  const prompt=t<tick(job.duration)?job.force:0;
  assert(Math.abs(Math.hypot(x,y,z)-prompt)<1e-5);
  if(prompt)assert(Math.abs((t<tick(job.delay)?x:Math.sign(job.to)*y)-prompt)<1e-5);
 }
 // Les valeurs du rapport gardent la précision originale. Seules les
 // matrices d’affichage sont quantifiées sur 32 bits.
 const data=Buffer.from(frames.buffer);
 if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1)data.swap32();
 return {geometry,result,frames:gzipSync(data,{level:6}).toString('base64')};
}

export function replayPage(payload){
 const bytes=f=>readFileSync(new URL('../web/dist/'+f,import.meta.url));
 const imports={};
 for(const path of ['stage.js','mannequin.js','vendor/three.module.min.js','vendor/three.core.min.js']){
  const source=bytes(path).toString().replaceAll("'./vendor/three.module.min.js'","'lh/three'")
   .replaceAll("'./mannequin.js'","'lh/mannequin'").replaceAll('"./three.core.min.js"','"lh/core"');
  const name=path.startsWith('vendor/')?(path.includes('core')?'core':'three'):path.split('.')[0];
  imports['lh/'+name]=asURL('text/javascript',source);
 }
 const licenses=['credits.txt','LICENSE-MuJoCo.txt','vendor/inter-LICENSE.txt','vendor/three-LICENSE.txt','vendor/lucide-LICENSE.txt']
  .map(path=>bytes(path).toString()).join('\n\n');
 return readFileSync(new URL('./turns-player.html',import.meta.url),'utf8')
  .replace('/*font*/',()=>asURL('font/woff2',bytes('vendor/inter.woff2')))
  .replace('<!--modules-->',()=>JSON.stringify({imports}))
  .replace('<!--data-->',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
  .replace('about:licences',()=>asURL('text/plain;charset=utf-8',licenses));
}

export function metrics(result){
 const {movement:m,measurement:b,trajectorySHA256}=result;
 const {physical:p,quality:q,behaviour:{force:f},turns:[event]}=m;
 return {trajectorySHA256,passed:result.ok,fall:b.fall,peak:p.peakSlipMm,saturation:p.saturationFraction,
  coordination:q.armLegCorrelation,stable:event.stableSupportS,placements:event.placements,
  ticks:f.appliedTicks,error:f.maxErrorN,impulse:f.deliveredNs};
}

export function checkedPair(id,job,raw,journals){
 const runs=raw.map(({frames,result},i)=>{
  const original=journals[i].rows.find(r=>!r.assist&&r.id===id);
  assert(original);
  const {id:key,assist,job:input,observerOffSHA256,...reference}=original;
  assert.deepEqual(job,input,key+' · entrée incompatible');
  // Les propriétés facultatives non définies sont absentes du JSONL.
  // Comparer la même représentation, empreinte des Float64 comprise.
  assert.deepEqual(JSON.parse(JSON.stringify(result)),reference,key+' · trajectoire ou mesure divergente');
  assert.equal(result.movement.behaviour.force.maxErrorN,0);
  return {frames,...metrics(result)};
 });
 return {id,delay:job.delay,to:job.to,runs};
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const [target,dir=evidenceDir]=process.argv.slice(2);
 assert(target,'Indiquer le fichier HTML de sortie');
 const journals=['avant','apres'].map(name=>readReport(join(dir,name)));
 for(const j of journals)verifyCampaign(j);
 const [initial,adaptive]=journals.map(t=>t.report);
 assert(!initial.adaptiveRecovery&&adaptive.adaptiveRecovery&&initial.inputsSHA256===adaptive.inputsSHA256);
 const lab=await balanceLab(),cases=[];
 let geometry;
 for(const {id,job} of gestureJobs('highlights')){
  const raw=[false,true].map(active=>record(lab,job,active));
  geometry??=raw[0].geometry;
  for(const r of raw)assert.deepEqual(r.geometry,geometry);
  cases.push(checkedPair(id,job,raw,journals));
  console.log(id,'· deux trajectoires et bilans identiques aux journaux');
 }
 const payload={geometry,cases,initial:initial.revision,revision:adaptive.revision,inputs:adaptive.inputsSHA256,physics:adaptive.physics};
 writeArtifact(target,replayPage(payload));
}
