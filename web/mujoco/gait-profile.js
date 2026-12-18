// Courbes périodiques de développement. Ne dépend ni des poses BVH ni du
// jeu de validation. Les coefficients sont interpolés à vitesse mesurée.
import {skeleton} from './motion-reference.js';

const finite=Number.isFinite;
const close=(x,y)=>finite(x)&&finite(y)&&Math.abs(x-y)<1e-8;
const extra=['pelvisYaw','shoulderYaw','lean','pelvisHeight',
 'right_footPitch','left_footPitch','right_lift','left_lift','right_contact','left_contact'];
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const tuple=(a,n)=>Array.isArray(a)&&a.length===n&&Array.from(a).every(finite);

export function compatibleProfile(p,profile){
 const target=profile?.target;
 if(profile?.version!==1||profile.source!=='CMU'||!profile.id||typeof profile.id!=='string'||
    target?.skeleton!==skeleton||p.dt!==1/800||p.joints.length!==21||
    ![target.axes,target.ranges,target.directions].every(v=>Array.isArray(v)&&v.length===21)||
    !Number.isInteger(profile.harmonics)||profile.harmonics<1||profile.harmonics>8)return false;
 const {model:m,joints}=p;
 const keys=joints.map(j=>j.name).concat(extra);
 if(!Array.isArray(profile.channels)||profile.channels.length!==keys.length||
    !keys.every((name,i)=>name===profile.channels[i]))return false;
 for(const {a,j,name} of joints){
  if(target.axes?.[a]!==name||!tuple(target.ranges?.[a],2)||!tuple(target.directions?.[a],3))return false;
  if(!target.ranges[a].every((v,k)=>close(v,m.jnt_range[2*j+k]))||
     !target.directions[a].every((v,k)=>close(v,m.jnt_axis[3*j+k])))return false;
 }
 const length=(id,adjust=()=>0)=>Math.hypot(...[0,1,2].map(k=>m.body_pos[3*id+k]+adjust(k)));
 for(const [shin,foot,arm,hand,offset] of [[6,7,12,13,0],[9,10,15,16,6]]){
  const at=(a,k)=>m.jnt_pos[3*joints[a+offset].j+k];
  const leg=length(shin,k=>at(6,k))+length(foot,k=>at(8,k)-at(6,k));
  if(!close(target.legM,leg)||!close(target.armM,length(arm))||!close(target.forearmM,length(hand)))return false;
 }
 for(const group of [profile.walk,profile.run]){
  if(!finite(group?.minMS)||!finite(group.maxMS)||!(group.minMS>0&&group.maxMS>=group.minMS)||
     !Array.isArray(group.bins)||!group.bins.length)return false;
  let previous=0;
  for(const bin of group.bins){
   if(!finite(bin?.speedMS)||bin.speedMS<=previous||bin.speedMS<group.minMS||bin.speedMS>group.maxMS||
      !finite(bin.strideS)||bin.strideS<.35||bin.strideS>3.5||
      !Array.isArray(bin.curves)||bin.curves.length!==keys.length||
      !Array.from(bin.curves).every(a=>tuple(a,1+2*profile.harmonics)&&a.every(x=>Math.abs(x)<4)))return false;
   previous=bin.speedMS;
  }
 }
 return true;
}

function bracket(group,speed){
 const {bins}=group;
 let i=0;
 while(i+1<bins.length&&speed>bins[i+1].speedMS)i++;
 const a=bins[i],b=bins[i+1]??a;
 const u=a===b?0:clamp((speed-a.speedMS)/(b.speedMS-a.speedMS),0,1);
 return [a,b,u];
}
const mix=(x,y,t)=>x+t*(y-x);

export class GaitProfile {
 constructor(data){
  this.data=data;
  this.wave=new Float64Array(1+2*data.harmonics);
  this.wave[0]=1;
 }
 prepare(speed,run){
  const {walk,run:jog}=this.data;
  const [a,b,u]=bracket(walk,speed),[c,d,v]=bracket(jog,speed);
  this.a=a;this.b=b;this.c=c;this.d=d;
  this.u=u;this.v=v;this.run=clamp(run,0,1);
  this.strideS=mix(mix(a.strideS,b.strideS,u),mix(c.strideS,d.strideS,v),this.run);
 }
 sample(phase,result={}){
  const {a,b,c,d,u,v,run,data,wave}=this;
  for(let k=1;k<=data.harmonics;k++){
   const angle=2*Math.PI*k*phase;
   wave[2*k-1]=Math.cos(angle);
   wave[2*k]=Math.sin(angle);
  }
  for(let i=0;i<data.channels.length;i++){
   const A=a.curves[i],B=b.curves[i],C=c.curves[i],D=d.curves[i];
   let value=0;
   for(let j=0;j<wave.length;j++)value+=wave[j]*mix(mix(A[j],B[j],u),mix(C[j],D[j],v),run);
   const name=data.channels[i],limit=data.target.ranges[i];
   if(limit)value=clamp(value,limit[0],limit[1]);
   else if(name.endsWith('_contact'))value=clamp(value,0,1);
   else if(name.endsWith('_lift'))value=clamp(value,0,.24);
   result[name]=value;
  }
  return result;
 }
}
