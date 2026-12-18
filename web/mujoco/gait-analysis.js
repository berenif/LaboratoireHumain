// Les poses viennent de l'état intégré. Ce module ne lit jamais les cibles
// du contrôleur pour décider qu'il y a eu un pas ou une phase de vol.
import {MovementObserver} from './movement-observer.js';
import {Coordination,normalizeCycles,skeleton} from './motion-reference.js';

const hz=800,windowTicks=4*hz;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const finite=Number.isFinite;
const absolute=(a,b)=>finite(a)&&finite(b)?Math.abs(a-b):null;
export const matching=Object.freeze({
 excludeStartS:1.5,minFlightS:.02,speedToleranceMS:.15,minSubjects:3,minHumanCycles:10,minPairedCycles:10
});

export function describeCycle({angles:a}){
 const armLeg=new Coordination(),rotation=new Coordination();
 for(let i=0;i<a.shoulderYaw.length;i++){
  armLeg.add(a.right_shoulder2[i],a.left_shoulder2[i],a.right_hip_y[i],a.left_hip_y[i]);
  rotation.add(a.shoulderYaw[i],0,a.pelvisYaw[i],0);
 }
 return {armLeg:armLeg.value(),shoulderPelvis:rotation.value()};
}

// Les deux essais doivent être proches du MÊME cycle humain. Au plus un
// cycle par sujet pour une paire et aucune recherche d'alignement de phase.
export function matchCycles(bank,first,second=first,criteria=matching){
 if(!bank||bank.skeleton!==skeleton||first.gait!==second.gait||first.foot!==second.foot||
    !finite(first.speedMS)||!finite(second.speedMS)||!finite(first.phase)||!finite(second.phase))return [];
 const selected=new Map(),speed=(first.speedMS+second.speedMS)/2;
 for(const c of bank.cycles){
  if(c.gait!==first.gait||c.foot!==first.foot||
     Math.max(Math.abs(c.speedMS-first.speedMS),Math.abs(c.speedMS-second.speedMS))>criteria.speedToleranceMS)continue;
  const last=selected.get(c.subject);
  if(!last||Math.abs(c.speedMS-speed)<Math.abs(last.speedMS-speed))selected.set(c.subject,c);
 }
 return Array.from(selected.values());
}

export class CycleErrors {
 pairs=0;
 observed=0;
 subjects=new Set();
 references=new Set();
 duration=0;
 armLeg=0;
 arms=0;
 shoulderPelvis=0;
 rotations=0;
 constructor(axes){this.axes=axes;this.sums=axes.map(()=>0)}
 add(cycle,humans){
  if(!humans.length)return;
  this.observed++;
  const actual=describeCycle(cycle);
  for(const reference of humans){
   this.pairs++;
   this.subjects.add(reference.subject);
   this.references.add([reference.id,reference.foot,reference.start].join('/'));
   this.duration+=Math.abs(cycle.duration-reference.duration);
   const human=describeCycle(reference);
   const arm=absolute(actual.armLeg,human.armLeg);
   const rotation=absolute(actual.shoulderPelvis,human.shoulderPelvis);
   if(arm!==null){this.armLeg+=arm;this.arms++}
   if(rotation!==null){this.shoulderPelvis+=rotation;this.rotations++}
   for(let j=0;j<this.axes.length;j++){
    const name=this.axes[j],x=cycle.angles[name],y=reference.angles[name];
    for(let i=0;i<=100;i++)this.sums[j]+=(x[i]-y[i])**2;
   }
  }
 }
 snapshot(criteria=matching){
  const n=this.pairs,subjects=this.subjects.size,humanCycles=this.references.size,pairedCycles=this.observed;
  const sufficient=subjects>=criteria.minSubjects&&humanCycles>=criteria.minHumanCycles&&pairedCycles>=criteria.minPairedCycles;
  const mse=n?this.sums.map(s=>s/(n*101)):null;
  return {sufficient,subjects,humanCycles,pairedCycles,pairs:n,
   rmseRad:n?Math.sqrt(mean(mse)):null,
   jointRmseRad:n?Object.fromEntries(this.axes.map((k,i)=>[k,Math.sqrt(mse[i])])):null,
   durationErrorS:n?this.duration/n:null,armLegError:this.arms?this.armLeg/this.arms:null,
   shoulderPelvisError:this.rotations?this.shoulderPelvis/this.rotations:null};
 }
}

export function validBank(bank,axes){
 const valid=x=>Array.isArray(x)&&x.length===101&&Array.from(x).every(finite);
 return !!bank&&bank.split==='validation'&&bank.skeleton===skeleton&&Array.isArray(bank.axes)&&
  bank.axes.length===21&&axes.length===21&&axes.every((name,i)=>name===bank.axes[i])&&
  Array.isArray(bank.cycles)&&bank.cycles.length>0&&Array.from(bank.cycles).every(c=>
   c?.split==='validation'&&Number.isSafeInteger(c.subject)&&c.subject>0&&typeof c.id==='string'&&c.id.length>0&&
   finite(c.start)&&c.start>=0&&c.phase>0&&c.phase<1&&finite(c.phase)&&
   ['right','left'].includes(c.foot)&&['walk','run'].includes(c.gait)&&c.speedMS>0&&finite(c.speedMS)&&
   c.duration>0&&finite(c.duration)&&[...axes,'shoulderYaw','pelvisYaw'].every(k=>valid(c.angles?.[k])));
}

const rotation=(m,b)=>Math.atan2(-m[9*b+1],m[9*b+4]);
function unwrap(last,value){
 const d=value-(last??value);
 return (last??value)+Math.atan2(Math.sin(d),Math.cos(d));
}

// Anneau borné de quatre secondes, y compris les poses précédant la
// confirmation du contact. Le rapport en direct n'accumule pas les poses.
export class GaitObserver extends MovementObserver {
 history=[];
 contacts=[];
 cycles=[];
 activeTicks=0;
 rotation=new Coordination();
 constructor(p,{reference=null,bank=null,keepCycles=false,controller=null}={}){
  super(p,{reference});
  this.controller=controller?.controllerName??'Balance';
  this.profile=controller?.profileId??null;
  this.fallback=controller?.fallback??null;
  this.axes=this.joints.map(j=>j.name);
  this.signals=[...this.axes,'shoulderYaw','pelvisYaw'];
  this.keepCycles=keepCycles;
  this.bank=bank;
  this.errors={walk:new CycleErrors(this.axes),run:new CycleErrors(this.axes)};
 }
 before(p,c,request){
  super.before(p,c,request);
  if(!this.held||this.falls)return;
  const {qpos,xmat,subtree_com:center}=p.data;
  const slot=this.ticks%windowTicks;
  const entry=this.history[slot]??={angles:{}};
  entry.time=this.ticks/hz;
  entry.x=center[3];entry.y=center[4];
  for(const j of this.joints)entry.angles[j.name]=qpos[j.q];
  entry.angles.shoulderYaw=this.shoulder=unwrap(this.shoulder,rotation(xmat,1));
  entry.angles.pelvisYaw=this.pelvis=unwrap(this.pelvis,rotation(xmat,4));
  this.rotation.add(this.shoulder,0,this.pelvis,0);
  this.current=entry;
 }
 after(p,c){
  const loads=p.reactions.normalLoads,r=loads[7]??0,l=loads[10]??0;
  this.leftShare=l+r>1?l/(l+r):null;
  if(this.current)this.current.flight=r<1&&l<1&&this.feet.every(f=>f.z>0);
  this.current=null;
  this.guidance=c?.coordination?.state??null;
  if(this.guidance?.weight>0)this.activeTicks++;
  super.after(p,c);
 }
 placed(placement){
  super.placed(placement);
  if(this.released!=null&&placement.time>=this.released/hz)return;
  const {foot,time}=placement;
  const previous=this.contacts.findLast(c=>c.foot===foot);
  this.contacts.push({foot,time});
  if(this.contacts.length>6)this.contacts.shift();
  if(!previous)return;
  const from=Math.round(previous.time*hz),to=Math.round(time*hz);
  if(to<=from||this.ticks-from>=windowTicks)return;
  const samples=[],contacts=this.contacts.filter(c=>c.time>=previous.time);
  let flight=0,longest=0;
  for(let i=from;i<=to;i++){
   const entry=this.history[i%windowTicks];
   if(!entry||entry.time!==i/hz)return;
   samples.push(entry);
   if(i<to){
    flight=entry.flight?flight+1:0;
    longest=Math.max(flight,longest);
   }
  }
  const normalized=normalizeCycles({samples,contacts},this.signals)[foot][0];
  if(!normalized)return;
  const a=samples[0],b=samples.at(-1);
  const speedMS=Math.hypot(b.x-a.x,b.y-a.y)/normalized.duration;
  const gait=longest/hz>=matching.minFlightS?'run':'walk';
  const cycle={...normalized,foot,speedMS,gait,flightS:longest/hz};
  if(this.keepCycles)this.cycles.push(cycle);
  if(cycle.phase==null)return;
  this.strideS=cycle.duration;
  this.lastGait=gait;
  this.lastSpeed=speedMS;
  if(cycle.start>=matching.excludeStartS)this.errors[gait].add(cycle,matchCycles(this.bank,cycle));
 }
 snapshot(detail=true){
  const result=super.snapshot(detail);
  const last=this.contacts.at(-1),elapsed=last?this.ticks/hz-last.time:Infinity;
  const phase=this.strideS&&elapsed<this.strideS?((last.foot==='left'?.5:0)+elapsed/this.strideS)%1:null;
  result.controller=this.controller;
  result.profile=this.profile;
  result.coordination={gait:this.lastGait??null,speedMS:this.lastSpeed??null,fallback:this.fallback,
   phase:this.guidance?.phase??phase,leftShare:this.leftShare??null,
   weight:this.guidance?.weight??0,activeTicks:this.activeTicks,reason:this.guidance?.reason??null,
   shoulderPelvisCorrelation:this.rotation.value()};
  result.human={source:this.bank?.split??null,protocolSHA256:this.bank?.protocolSHA256??null,
   criteria:matching,walk:this.errors.walk.snapshot(),run:this.errors.run.snapshot()};
  return result;
 }
}

// Comparer uniquement les cycles présents des deux côtés d'une paire.
// L'indice est défini avant l'exclusion du démarrage, pour qu'un pas
// supplémentaire ne décale pas discrètement toute la comparaison.
export function pairedCycles(bank,first,second,gait,from=matching.excludeStartS,criteria=matching){
 const result=[];
 for(const foot of ['right','left']){
  const a=first.filter(c=>c.foot===foot),b=second.filter(c=>c.foot===foot);
  for(let i=0;i<Math.min(a.length,b.length);i++){
   const x=a[i],y=b[i];
   if(x.start<from||y.start<from||x.gait!==gait||y.gait!==gait)continue;
   const humans=matchCycles(bank,x,y,criteria);
   if(humans.length)result.push({foot,index:i,x,y,humans});
  }
 }
 return result;
}
