// Calcul commun, accumulateurs distincts pour le bilan et l’observateur.
// Les vues WASM restent locales à l’intervalle physique.
import {origin,sole} from './recovery.js';

const hz=800,windowSize=hz/2;

export class LoadedFoot {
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
 updateSlip(p,trial){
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
  return {to,load,i,loads};
 }
 snapshot(){
  const {peak,total,copX,impulse}=this;
  return {peak,peakTime:this.peakTime??null,peakBase:this.peakBase??null,copX,total,impulse,loaded:this.loaded/hz,
   net:Math.hypot(this.netX,this.netY),speed:this.loaded?total*hz/this.loaded:null};
 }
}

export function readContacts({mj,model:m,data:d,contactBuffer},feet,other){
 const contacts=d.contact;
 try{
  for(let j=0;j<d.ncon;j++){
   const c=contacts.get(j);
   try{
    const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
    const foot=!(a&&b)&&feet.find(f=>f.id===(a||b));
    if(!foot&&!other)continue;
    mj.mj_contactForce(m,d,j,contactBuffer);
    const weight=contactBuffer.GetView()[0];
    if(foot&&weight>0)foot.contacts.push({point:c.pos.slice(),weight});
    if(!foot&&weight>.1)other(a,b,weight);
   }finally{c.delete()}
  }
 }finally{contacts.delete()}
}
