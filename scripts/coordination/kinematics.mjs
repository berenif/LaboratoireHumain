// Géométrie du squelette CMU 2010 et du modèle GetUp. Matrices par
// lignes, vecteurs colonnes, angles en radians et distances en mètres.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import load from '../../web/dist/vendor/mujoco.js';
import {Physics} from '../../web/dist/engine.js';
import {skeleton} from '../../web/dist/motion-reference.js';
import {sha} from './bvh.mjs';

export async function humanoid(){
  const xml=readFileSync('rust/crates/model/data/getup-humanoid.xml');
  const p=new Physics(await load(),readFileSync('web/dist/humanoid.xml','utf8'));
  try{
    const {joints,model:m}=p;
    const pos=(a,k)=>m.jnt_pos[3*joints[a].j+k];
    const length=(id,adjust=()=>0)=>Math.sqrt([0,1,2].reduce((s,k)=>s+(m.body_pos[3*id+k]+adjust(k))**2,0));
    const legM=length(6,k=>pos(6,k))+length(7,k=>pos(8,k)-pos(6,k));
    const list=(array,size)=>joints.map(({j})=>Array.from(array.slice(j*size,(j+1)*size)));
    return {skeleton,modelSHA256:sha(xml),legM,armM:length(12),forearmM:length(13),
      axes:joints.map(j=>j.name),ranges:list(m.jnt_range,2),directions:list(m.jnt_axis,3)};
  }finally{p.dispose()}
}

const {sin,cos,atan2,asin,acos,hypot}=Math;
const degree=Math.PI/180,scale=.0254/.45;
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const mean=(a,b)=>mul(add(a,b),.5);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=v=>mul(v,1/hypot(...v));
const clamp=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(x,hi));
const angle=(a,b)=>acos(clamp(dot(unit(a),unit(b))));
const transpose=a=>[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]];
const apply=(m,[x,y,z])=>[m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
function product(a,b){
  const m=Array(9);
  for(let i=0;i<9;i+=3)for(let k=0;k<3;k++)m[i+k]=a[i]*b[k]+a[i+1]*b[k+3]+a[i+2]*b[k+6];
  return m;
}
const rx=t=>[1,0,0,0,cos(t),-sin(t),0,sin(t),cos(t)];
const ry=t=>[cos(t),0,sin(t),0,1,0,-sin(t),0,cos(t)];
// Composition ZYX dans le repère du BVH, puis permutation Z,X,Y.
// Garder le produit dans cet ordre pour les derniers bits de la vitesse.
function joint(z,y,x){
  const u=z*degree/2,v=y*degree/2,w=x*degree/2;
  const a=cos(u),b=cos(v),c=cos(w),d=sin(u),e=sin(v),f=sin(w);
  return [a*c*b+d*(f*e),d*(b*c)-a*(e*f),a*(b*f)-d*(e*c),a*(e*c)+d*(b*f)];
}
function compose([w,x,y,z],[a,b,c,d]){
  return [w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c-x*d+y*a+z*b,w*d+x*c-y*b+z*a];
}
function rotate([w,x,y,z],[a,b,c]){
  const i=2*(y*c-z*b),j=2*(z*a-x*c),k=2*(x*b-y*a);
  return [a+w*i+y*k-z*j,b+w*j+z*i-x*k,c+w*k+x*j-y*i];
}
function matrix([w,x,y,z]){
  return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),
    2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),
    2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)];
}
const basis=(x,y,z)=>transpose([...x,...y,...z]);
function frame(lateral,up){
  const x=unit(cross(lateral,up)),y=unit(lateral);
  return basis(x,y,cross(x,y));
}
export function unwrap(previous,yaw){
  if(previous==null)return yaw;
  const delta=yaw-previous;
  return previous+atan2(sin(delta),cos(delta));
}

// La base BVH (X,Y,Z) devient (Z,X,Y). Permutation directe, sans miroir.
const permute=([x,y,z])=>[z,x,y];
export function forward({nodes,values,width,frames}){
  const expected={0:'Hips',2:'LeftUpLeg',3:'LeftLeg',4:'LeftFoot',5:'LeftToeBase',
    7:'RightUpLeg',8:'RightLeg',9:'RightFoot',10:'RightToeBase',
    18:'LeftArm',19:'LeftForeArm',20:'LeftHand',25:'RightArm',26:'RightForeArm',27:'RightHand'};
  for(const [i,name] of Object.entries(expected))assert.equal(nodes[i]?.name,name);
  const offsets=nodes.map(n=>permute(n.offset)),poses=[];
  for(let i=0;i<frames;i++){
    const start=i*width,position=[],orientation=[];
    for(const {index:j,column,up} of nodes){
      const k=start+column;
      const q=joint(values[k],values[k+1],values[k+2]);
      if(up<0){
        position[j]=permute(values.subarray(start,start+3));
        orientation[j]=q;
      }else{
        position[j]=add(position[up],rotate(orientation[up],offsets[j]));
        orientation[j]=compose(orientation[up],q);
      }
    }
    for(let j=0;j<position.length;j++)position[j]=mul(position[j],scale);
    const center=mean(position[2],position[7]);
    poses.push({position,rotation:orientation.map(matrix),center});
  }
  return {offsets,poses};
}

const quantile=(values,q)=>values.slice().sort((a,b)=>a-b)[Math.floor((values.length-1)*q)];
function marker(path,dt){
  const floor=quantile(path.map(p=>p[2]),.03);
  return path.map((p,i)=>{
    const left=Math.max(0,i-2),right=Math.min(i+2,path.length-1);
    const speed=hypot(...sub(path[right],path[left]))/((right-left)*dt);
    return {height:p[2]-floor,speed};
  });
}

// Confirmer une charge sur 4 trames et une décharge sur 8. La date
// retenue est toujours celle de la première trame de la nouvelle phase.
export function support(raw){
  const contact=[],landings=[];
  let loaded=false,streak=0;
  for(let i=0;i<raw.length;i++){
    contact.push(loaded);
    streak=raw[i]===loaded?0:streak+1;
    if(streak<(loaded?8:4))continue;
    const start=i+1-streak;
    loaded=!loaded;
    contact.fill(loaded,start);
    if(loaded&&start>=9)landings.push(start);
    streak=0;
  }
  return {contact,landings};
}

const vertical=[0,0,1];
function soleFrame(toe,up){
  // Estimer séparément le tangage du segment cheville–orteil et
  // le roulis autour de celui-ci pendant les poses à plat.
  const forward=unit(toe),left=unit(cross(vertical,forward)),top=cross(forward,left);
  const pitch=up.length?quantile(up.map(v=>-asin(clamp(dot(v,forward)))),.5):0;
  const roll=up.length?quantile(up.map(v=>atan2(dot(v,left),dot(v,top))),.5):0;
  const y=add(mul(left,cos(roll)),mul(top,-sin(roll)));
  const z=add(mul(forward,-sin(pitch)),mul(cross(forward,y),cos(pitch)));
  return basis(cross(y,z),y,z);
}
export function footTrack({poses,offsets},foot,dt){
  const j=foot==='right'?9:4;
  const path=k=>marker(poses.map(p=>p.position[k]),dt);
  const heel=path(j),toe=path(j+1),flat=[],lift=[];
  const phases=support(heel.map((a,i)=>a.height<.037&&a.speed<.8||toe[i].height<.029&&toe[i].speed<.72));
  for(const [i,{rotation}] of poses.entries()){
    const a=heel[i],b=toe[i];
    lift.push(Math.max(0,Math.min(a.height,b.height)));
    if(phases.contact[i]&&a.height<.025&&b.height<.018)flat.push(rotation[j].slice(6));
  }
  const calibration=soleFrame(offsets[j+1],flat);
  return {foot,...phases,calibration,flat:flat.length,lift};
}

const waist=2*Math.atan(.002),ankle=unit([1,0,.5]),side=cross([0,1,0],ankle);
const legAxis=Math.atan(.01/.383);
function leg({position:p,rotation:r},offsets,pelvis,{foot,calibration}){
  const right=foot==='right',i=right?7:2,s=right?1:-1;
  const h=offsets[i+1];
  const thigh=product(r[i],rx(atan2(h[1],-h[2])-s*legAxis));
  const m=product(transpose(pelvis),thigh);
  const bend=angle(sub(p[i+1],p[i]),sub(p[i+2],p[i+1]));
  const shin=product(thigh,ry(bend));
  const sole=product(r[i+2],calibration),relative=product(transpose(shin),sole);
  // Les axes Y et (1,0,0.5) sont orthogonaux. La projection de
  // l’axe oblique et celle de Y donnent les deux angles de cheville.
  const oblique=apply(relative,ankle);
  const ax=atan2(apply(relative,side)[1],relative[4]);
  const ay=atan2(dot(side,oblique),dot(ankle,oblique));
  return {joint:[s*atan2(m[7],m[4]),s*asin(clamp(-m[1])),atan2(m[2],m[0]),-bend,ax,ay],
    pitch:asin(clamp(-sole[6]))};
}
function arm(p,torso,s){
  const i=s===1?25:18;
  const upper=sub(p[i+1],p[i]),forearm=sub(p[i+2],p[i+1]);
  const v=apply(transpose(torso),unit(upper));
  const axis1=unit([2,s,1]),axis2=unit([0,-s,1]),rest=unit([1,-s,-1]);
  return [atan2(-s*dot(v,axis2),dot(v,rest)),asin(clamp(s*dot(v,axis1))),angle(upper,forearm)-acos(-1/3)];
}

export function capture(bvh,{axes,ranges,legM}){
  assert(bvh.frames>=5&&axes.length===21);
  const motion=forward(bvh),{poses,offsets}=motion;
  const sourceLegM=[3,4,8,9].reduce((sum,i)=>sum+hypot(...offsets[i])*scale,0)/2;
  const ratio=legM/sourceLegM;
  const feet=['right','left'].map(foot=>footTrack(motion,foot,bvh.dt));
  const clipped=Object.fromEntries(axes.map(k=>[k,0]));
  const contacts=feet.flatMap(({foot,landings})=>landings.map(i=>({foot,time:i*bvh.dt}))).sort((a,b)=>a.time-b.time);
  let shoulderYaw,pelvisYaw;
  const samples=poses.map((pose,i)=>{
    const {position:p,rotation:r,center}=pose;
    const pelvis=frame(sub(p[2],p[7]),[r[0][2],r[0][5],r[0][8]]);
    const torso=frame(sub(p[18],p[25]),sub(mean(p[18],p[25]),p[0]));
    const b=product(product(ry(waist),transpose(torso)),pelvis);
    const abdomen=[asin(clamp(-b[6]))+waist,atan2(b[3],b[0]),atan2(b[7],b[8])];
    const legs=feet.map(f=>leg(pose,offsets,pelvis,f));
    const angles={},values=[...abdomen,...legs[0].joint,...legs[1].joint,...arm(p,torso,1),...arm(p,torso,-1)];
    for(const [j,key] of axes.entries()){
      assert(Number.isFinite(values[j]),key);
      angles[key]=clamp(values[j],...ranges[j]);
      if(angles[key]!==values[j])clipped[key]++;
    }
    shoulderYaw=unwrap(shoulderYaw,atan2(-torso[1],torso[4]));
    pelvisYaw=unwrap(pelvisYaw,atan2(-pelvis[1],pelvis[4]));
    Object.assign(angles,{shoulderYaw,pelvisYaw,lean:asin(clamp(-torso[6])),pelvisHeight:center[2]*ratio});
    for(const [j,f] of feet.entries()){
      angles[f.foot+'_footPitch']=legs[j].pitch;
      angles[f.foot+'_lift']=f.lift[i]*ratio;
      angles[f.foot+'_contact']=Number(f.contact[i]);
    }
    return {time:i*bvh.dt,angles,center,flight:feet.every(f=>!f.contact[i])};
  });
  return {samples,contacts,feet,clipped};
}
