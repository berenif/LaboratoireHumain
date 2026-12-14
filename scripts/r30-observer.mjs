import {origin,sole,tilt,vec} from '../web/dist/recovery.js';
import {auditEuler} from './reprise-numeric.mjs';

// Le repère temporel part de la saisie. Les épisodes [début,fin[ ne sont
// jamais recollés. Un intervalle isolé reste visible dans la sortie.
const ms=1.25, feet=[7,10];
const horizontal=(to,from)=>1000*Math.hypot(to[0]-from[0],to[1]-from[1]);
const round=n=>Math.round(n*1e5)/1e5;
const nload=(loads,b)=>loads[b]??0;
const observeFoot=(p,b)=>({pos:origin(p,b),z:sole(p,b)});

export function poseBefore(p){
 const d=p.data;
 return {time:d.time,qpos:d.qpos.slice(),qvel:d.qvel.slice(),
   feet:{7:observeFoot(p,7),10:observeFoot(p,10)}};
}

// Audit avant le rafraîchissement cinématique. Les réactions et la garde
// de départ concernent le même intervalle du solveur.
export function checkStep(p,before,counts){
 const check=auditEuler(p,before);
 counts.checked++;
 if(!check.passed){
  counts.rejected++;
  counts.first??=p.steps;
 }
 counts.maxRatio=Math.max(counts.maxRatio,check.velocityRatio??0);
}

export class ReleaseObserver {
 flights=[];
 loaded=[];
 phases=[];
 current={};
 count=0;
 calm=0;
 saturation=0;
 peakSaturation=0;
 drift=0;
 peakTilt=0;
 peakForce=0;
 impulse=0;
 peakLoad=0;
 rom=0;
 margins=[];
 numeric={checked:0,rejected:0,first:null,maxRatio:0};

 constructor(axis,release){
  this.axis=axis;
  this.release=release;
 }
 update(p,c,before){
  const i=this.count++,a=c.memory,d=p.data,L=p.reactions.normalLoads;
  if(!Object.values(L).every(x=>Number.isFinite(x)&&x>=0))throw Error('Charge non valide');
  if(i===0)this.start=before.feet;
  if(i===this.release)this.releasePhase=this.phases.at(-1)?.name;
  if(a.phase!==this.phases.at(-1)?.name)this.phases.push({i,name:a.phase});
  if(p.fallen)this.fall??=i+1;
  if(a.abort)this.cut??={i,reason:a.abort};
  const nonFoot=p.reactions.supportedBodies.find(b=>!feet.includes(b));
  if(nonFoot)this.other??={i,body:nonFoot};
  const angle=tilt(p),speed=Math.hypot(...vec(d.subtree_linvel,3));
  if(!Number.isFinite(angle+speed+p.lastForce))throw Error('Mesure non finie');
  const both=nload(L,7)>30&&nload(L,10)>30;
  this.calm=i>=this.release&&both&&angle<.2&&speed<.03?this.calm+1:0;
  if(both){
   const last=this.loaded.at(-1);
   if(last?.end===i)last.end++;
   else this.loaded.push({start:i,end:i+1});
  }
  for(const b of feet){
   const {pos,z}=before.feet[b];
   if(z>0&&nload(L,b)<1){
    const flight=this.current[b]??={body:b,start:i,from:pos,peakMM:0};
    flight.end=i+1;
    flight.peakMM=Math.max(flight.peakMM,1000*z);
    flight.advanceMM=1000*((pos[0]-flight.from[0])*this.axis[0]+(pos[1]-flight.from[1])*this.axis[1]);
    flight.travelMM=horizontal(pos,flight.from);
    if(flight.start===i)this.flights.push(flight);
   }else this.current[b]=null;
  }
  this.porter??=a.support;
  if(this.porter){
   const b=this.porter;
   this.drift=Math.max(this.drift,horizontal(origin(p,b),this.start[b].pos));
  }
  for(const j of p.joints){
   const q=d.qpos[j.q],limits=p.model.jnt_range;
   const violation=Math.max(limits[2*j.j]-q,q-limits[2*j.j+1]);
   if(violation>this.rom){this.rom=violation;this.joint=j.name}
  }
  this.saturation=d.ctrl.some(x=>Math.abs(x)>=1)?this.saturation+1:0;
  this.peakSaturation=Math.max(this.peakSaturation,this.saturation);
  this.peakTilt=Math.max(this.peakTilt,angle);
  this.peakLoad=Math.max(this.peakLoad,...Object.values(L));
  this.peakForce=Math.max(this.peakForce,p.lastForce);
  this.impulse+=p.lastForce*.00125;
  if(c.pressure&&a.cop&&p.command.length)this.margins.push(horizontal(c.pressure,a.cop));
  return [i,nload(L,10),nload(L,7),before.feet[10].z,before.feet[7].z,
   ...before.feet[10].pos,...before.feet[7].pos,p.lastForce,angle,speed,this.saturation,
   c.pressure?.[0],c.pressure?.[1],p.command.length?a.cop?.[0]:null,p.command.length?a.cop?.[1]:null,
   ...vec(d.subtree_angmom,3),nonFoot??0,+p.fallen,a.phase];
 }
 summary(){
  const recovered=!(this.fall||this.cut||this.other)&&this.calm>=800;
  const ranges=this.loaded.filter(r=>r.end-r.start>=40);
  const flights=this.flights.map(({from,...f})=>{
   const range=ranges.find(r=>r.end-Math.max(r.start,f.end)>=40);
   return {...f,peakMM:round(f.peakMM),travelMM:round(f.travelMM),advanceMM:round(f.advanceMM),
     bothAt:range?Math.max(range.start,f.end)+40:null};
  });
  const norms=this.margins;
  return {recovered,conclusive:this.numeric.rejected===0,numeric:this.numeric,
   intervals:this.count,releaseAt:this.release,phase:this.releasePhase,phases:this.phases,
   flights,loads:ranges,porter:this.porter??null,fall:this.fall??null,
   cut:this.cut??null,other:this.other??null,quietMS:this.calm*ms,
   peakForceN:round(this.peakForce),integralNormNS:round(this.impulse),peakGroundN:round(this.peakLoad),
   tiltDeg:round(this.peakTilt*180/Math.PI),overrunDeg:round(this.rom*180/Math.PI),joint:this.joint??null,
   driftMM:this.porter?round(this.drift):null,saturationMS:this.peakSaturation*ms,
   pressureMAEMM:norms.length?round(norms.reduce((x,y)=>x+y,0)/norms.length):null,pressureSamples:norms.length};
 }
}
