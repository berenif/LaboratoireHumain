// Lecture en ligne pour l'atelier. Aucune commande, aucun accès au calendrier
// de la poussée. Le banc Node reste une vérification indépendante des valeurs.
import {origin,sole,tilt,vec} from './recovery.js';

const hz=800,windowSize=hz/2;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const along=(a,b,axis)=>(a[0]-b[0])*axis[0]+(a[1]-b[1])*axis[1];
const center=p=>vec(p.data.subtree_com,3);

// Les lignes du bilan et le verdict doivent toujours utiliser les mêmes
// valeurs, avant arrondi. Une poussée libre n'a pas d'axe de marche imposé.
export function balanceCriteria(m){
 const w=m.walking;
 return {
  walk:w&&{
   uninterrupted:!w.interrupted,advancing:w.advancing>=4,alternating:w.alternating,
   gap:w.maxGap<=1.5,progress:m.progress>=.20,left:w.left>=.10,right:w.right>=.10,
  },
  stop:{
   upright:!m.fall&&!m.other,calm:m.calm>=1,drift:m.drift<=.05,postDrift:m.postDrift<=.05,
   excursion:m.excursion<=.35,lastLift:m.lastLift==null||m.lastLift<=1.5,
  },
 };
}

class Foot {
 contacts=[];
 ring=new Float64Array(windowSize);
 sum=0;
 peak=null;
 total=0;
 netX=0;
 netY=0;
 impulse=0;
 loaded=0;
 copX=null;
 drift=0;
 postDrift=0;

 constructor(p,id){
  this.id=id;
  this.start=origin(p,id);
 }
 before(p){
  this.from=origin(p,this.id);
  this.rotation=p.data.xmat.slice(9*this.id,9*this.id+9);
  this.z=sole(p,this.id);
  this.contacts.length=0;
 }
 // Déplacement du même point matériel entre les deux poses, raméné à sa
 // part de la charge normale. Le changement de centre de pression ne glisse pas.
 travel(to,m,load){
  const u=this.rotation,i=9*this.id;
  let mm=0,sx=0,sy=0,cop=0;
  for(const {point,weight} of this.contacts){
   const x=point[0]-this.from[0],y=point[1]-this.from[1],z=point[2]-this.from[2];
   const a=u[0]*x+u[3]*y+u[6]*z,b=u[1]*x+u[4]*y+u[7]*z,c=u[2]*x+u[5]*y+u[8]*z;
   const dx=to[0]+m[i]*a+m[i+1]*b+m[i+2]*c-point[0];
   const dy=to[1]+m[i+3]*a+m[i+4]*b+m[i+5]*c-point[1];
   mm+=weight*Math.hypot(dx,dy);
   sx+=weight*dx;
   sy+=weight*dy;
   cop+=weight*a;
  }
  const scale=1000/load;
  this.copX=cop*scale;
  this.netX+=sx*scale;
  this.netY+=sy*scale;
  this.total+=mm*scale;
  this.loaded++;
  this.impulse+=load/hz;
  return mm*scale;
 }
 after(p,trial){
  const loads=p.reactions.normalLoads,load=loads[this.id]??0;
  const to=origin(p,this.id),i=trial.ticks,slot=i%windowSize;
  this.copX=null;
  const mm=load>30?this.travel(to,p.data.xmat,load):0;
  this.sum-=this.ring[slot];
  this.ring[slot]=mm;
  this.sum+=mm;
  if(i+1>=windowSize&&this.sum>(this.peak??-1)){
   this.peak=this.sum;
   this.peakBase=this.total-this.sum;
   this.peakTime=trial.start+(i+1-windowSize)/hz;
  }
  if(load>30){
   this.anchor??=this.from;
   this.drift=Math.max(this.drift,distance(to,this.anchor));
   if(trial.released!=null){
    this.post??=this.from;
    this.postDrift=Math.max(this.postDrift,distance(to,this.post));
   }
  }else this.anchor=this.post=null;

  // N'inscrire un pas qu'après une vraie séparation, au moins 50 ms de
  // garde à 8 mm puis 50 ms de reprise de charge. La phase peut se tromper.
  if(trial.fall||trial.other)return;
  if(this.z>0&&load<1){
   const air=this.air??={from:this.from,lift:i,high:0,clear:false,supported:true,opposite:0};
   this.pending=null;
   air.high=this.z>=.008?air.high+1:0;
   air.clear||=air.high>=40;
   air.supported&&=loads[17-this.id]>1;
   // En traction libre, la suspension peut précéder et suivre l'appui
   // opposé. Exiger tout de même 50 ms de charge sur l'autre jambe.
   air.opposite=loads[17-this.id]>30?air.opposite+1:0;
   if(trial.pull&&air.opposite>=40)air.relay=true;
   air.to=this.from;
  }else{
   if(this.air){
    const a=this.air;
    if(a.clear&&(a.supported||a.relay)&&distance(a.to,a.from)>=.03)this.pending=a;
    this.air=null;
    this.reload=0;
   }
   if(this.pending){
    this.reload=load>30?this.reload+1:0;
    if(this.reload===40){
     trial.step(this.id,this.pending);
     this.pending=null;
    }
   }
  }
 }
 snapshot(){
  const {peak,total,copX,impulse}=this;
  return {peak,peakTime:this.peakTime??null,peakBase:this.peakBase??null,copX,total,impulse,loaded:this.loaded/hz,
   net:Math.hypot(this.netX,this.netY),speed:this.loaded?total*hz/this.loaded:null};
 }
}

export class BalanceMeter {
 ticks=0;
 steps=0;
 calm=0;
 excursion=0;
 released=null;
 fall=false;
 other=false;
 lastLift=null;
 advancing=0;
 activeSteps=0;
 interrupted=false;
 previousLift=0;
 maxGap=0;
 alternate=true;
 waiting=false;
 waitingTicks=0;
 solver={unavailable:0,retries:0,saturated:0};
 constructor(p,axis=null,assist=null){
  this.start=p.data.time;
  this.startCOM=center(p);
  this.feet=[new Foot(p,7),new Foot(p,10)];
  this.axis=axis; // Uniquement pour la marche rectiligne de l'essai guidé.
  this.assist=assist; // Seulement pour le disque. Les essais guidés sont directs.
 }
 get complete(){return this.released!=null&&this.ticks-this.released===4*hz}
 before(p,holding=!!(p.push||p.grab)){
  if(p.grab?.pace)this.pull??={peakSpeed:0,flights:0};
  this.waiting=holding&&!p.push&&!p.grab;
  if(this.waiting)this.waitingTicks++;
  if(!holding&&this.released==null){
   this.released=this.ticks;
   this.atRelease=center(p);
   if(this.axis){
    this.progress=along(this.atRelease,this.startCOM,this.axis);
    this.footAdvance=this.feet.map(f=>along(origin(p,f.id),f.start,this.axis));
   }
  }
  for(const foot of this.feet)foot.before(p);
 }
 // Recovery.step appelle ce lecteur après résolution et avant la mise à jour
 // des positions. Ne conserver aucune vue du tas WASM dans une image.
 inspect({mj,model:m,data:d,contactBuffer}){
  const contacts=d.contact;
  try{
   for(let j=0;j<d.ncon;j++){
    const c=contacts.get(j);
    try{
     const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
     if(a&&b)continue;
     const foot=this.feet.find(f=>f.id===(a||b));
     if(!foot)continue;
     mj.mj_contactForce(m,d,j,contactBuffer);
     const weight=contactBuffer.GetView()[0];
     if(weight>0)foot.contacts.push({point:c.pos.slice(),weight});
    }finally{c.delete()}
   }
  }finally{contacts.delete()}
 }
 step(id,{from,to,lift}){
  this.steps++;
  this.lastLift=lift;
  if(!this.axis||this.released!=null&&lift>=this.released)return;
  this.activeSteps++;
  this.alternate&&=this.previousFoot!==id;
  this.previousFoot=id;
  if(along(to,from,this.axis)>=.02){
   this.advancing++;
   this.maxGap=Math.max(this.maxGap,lift-this.previousLift);
   this.previousLift=lift;
  }
 }
 after(p,c){
  const d=p.data,loads=p.reactions.normalLoads;
  if(c.state.phase==='Appui indisponible')this.solver.unavailable++;
  if(p.balance?.retried)this.solver.retries++;
  if(p.balance?.saturated?.length)this.solver.saturated++;
  const other=p.reactions.supportedBodies.some(b=>b!==7&&b!==10);
  this.other||=other;
  this.fall||=!!c.getup||d.xpos[8]<.9&&(other||d.xmat[17]<.5);
  if(this.released==null&&(this.fall||this.other))this.interrupted=true;
  if(this.pull&&this.released==null&&!this.interrupted){
   // Écarter la descente initiale. Après un premier appui, compter les
   // suspensions sur les contacts réels, quelle que soit la phase affichée.
   this.grounded||=loads[7]>30||loads[10]>30;
   const air=this.grounded&&this.feet.every(f=>f.z>0&&(loads[f.id]??0)<1);
   this.flight=air?(this.flight??0)+1:0;
   if(this.flight===.020*hz)this.pull.flights++;
   const v=d.subtree_linvel;
   this.pull.peakSpeed=Math.max(this.pull.peakSpeed,Math.hypot(v[3],v[4]));
  }
  for(const foot of this.feet)foot.after(p,this);
  if(this.released!=null){
   this.excursion=Math.max(this.excursion,distance(center(p),this.atRelease));
   const quiet=!c.getup&&!other&&d.xpos[8]>1.4&&tilt(p)<.2&&loads[7]>30&&loads[10]>30
    &&Math.hypot(...vec(d.subtree_linvel,3))<.03;
   this.calm=quiet?this.calm+1:0;
  }
  this.ticks++;
 }
 snapshot(){
  const {start,steps,fall,other,excursion,complete}=this;
  const feet={7:this.feet[0].snapshot(),10:this.feet[1].snapshot()};
  const id=feet[7].peak>=feet[10].peak?7:10;
  const {peak,peakTime}=feet[id];
  const drift=Math.max(...this.feet.map(f=>f.drift));
  const postDrift=Math.max(...this.feet.map(f=>f.postDrift));
  const end=this.released,steady=this.calm>=hz;
  const lastLift=end==null||this.lastLift==null?null:(this.lastLift-end)/hz;
  const walking=complete&&this.axis?{
   interrupted:this.interrupted,advancing:this.advancing,alternating:this.activeSteps>=2&&this.alternate,
   maxGap:Math.max(this.maxGap,end-this.previousLift)/hz,right:this.footAdvance[0],left:this.footAdvance[1],
  }:null;
  const m={start,steps,feet,peak,peakFoot:peak==null?null:id,peakTime,
   assist:this.assist,waiting:this.waiting,waitingTime:this.waitingTicks/hz,
   rightSlip:peak==null?null:this.feet[0].sum,leftSlip:peak==null?null:this.feet[1].sum,
   release:end==null?null:start+end/hz,calm:this.calm/hz,quiet:steady?(this.ticks-end-this.calm)/hz:null,
   fall,other,drift,postDrift,excursion,lastLift,walking,stop:null,walk:null,progress:this.progress,complete,
   solver:{...this.solver}};
  if(this.pull)m.pull={...this.pull};
  if(complete){
   const {stop,walk}=balanceCriteria(m);
   m.stop=Object.values(stop).every(Boolean);
   if(walk)m.walk=Object.values(walk).every(Boolean);
  }
  return m;
 }
}
