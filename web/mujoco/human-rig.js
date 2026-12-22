// The mesh is drawn in millimetres, facing +X with the arms at the sides.
// These are the bind pivots relative to the chest, in MuJoCo body order.
import {heightAt} from './terrain.js';
import {Bone,BufferGeometry,Float32BufferAttribute,Matrix4,Quaternion,Skeleton,
  SkinnedMesh,Uint16BufferAttribute,Vector3} from './vendor/three.module.min.js';

export const armLength=180*Math.sqrt(3);
export const pivots=[null,[0,0,0],[0,0,190],[-10,0,-260],[-10,0,-425]];
for(const s of [-1,1])pivots.push([-10,100*s,-465],[-10,90*s,-868],[-10,90*s,-1258]);
for(const s of [-1,1])for(let i=0;i<3;i++)pivots.push([0,170*s,60-i*armLength]);

// Rotate the bind arm onto each diagonal MJCF axis. Local +X is the inside
// of the elbow. Both halves share the same hinge axis (local Y).
function inverseBind([x,y,z],id){
  const m=new Matrix4().makeTranslation(-x/1000,-y/1000,-z/1000);
  if(id<11)return m;
  const s=id<14?-1:1,upper=id===11||id===14;
  const forward=new Vector3(upper?2:-2,-s,1).normalize();
  const hinge=new Vector3(0,1,s).normalize();
  return m.premultiply(new Matrix4().makeBasis(forward,hinge,new Vector3().crossVectors(forward,hinge)));
}
const inverse=pivots.map((p,id)=>p&&inverseBind(p,id));

// The middle row at a deep bend must rotate, not collapse onto the hinge.
// Each auxiliary skin transform bisects the two measured rotations about
// the joint. There are still only sixteen inputs, no animation state or IK.
const bends=[[4,5],[5,6],[4,8],[8,9],[1,11],[11,12],[1,14],[14,15]];
const hinges=bends.map(([,child])=>{
  const v=new Vector3(...pivots[child]);
  if(child===6||child===9)v.z+=20;
  return v.multiplyScalar(.001);
});

export const tau=2*Math.PI;
export const clamp=x=>Math.min(1,Math.max(0,x));
export const smooth=x=>clamp(x)**2*(3-2*clamp(x));
export const gauss=x=>Math.exp(-x*x);
export const rgb=(hex,k=1)=>[(hex>>16)*k/255,((hex>>8)&255)*k/255,(hex&255)*k/255];
export const mix=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));

// Both renderers use the same local deformations, recomputed from one
// recorded expression. The rigid collision view never reads this buffer.
const expressions=new WeakMap();
function express(geometry,expression){
  const features=expressions.get(geometry);
  if(!features?.length)return;
  const position=geometry.attributes.position;
  const e=expression||{};
  for(const [i,sample] of features){
    const p=sample(e);
    position.setXYZ(i,p[0]/1000,p[1]/1000,p[2]/1000);
  }
  const first=features[0][0];
  position.clearUpdateRanges();
  position.addUpdateRange(first*3,3*(features.at(-1)[0]-first+1));
  position.needsUpdate=true;
}

// Indexed rings let adjoining patches share vertices, normals and weights.
// Skin is either a body ID or [proximal body, distal body, distal weight].
export class Surface {
  constructor(simple,compact){this.simple=simple;this.compact=compact}
  positions=[];
  tints=[];
  indices=[];
  joints=[];
  weights=[];
  parts=[];
  features=[];

  feature(color,sample){
    const i=this.vertex(sample({}),color,2);
    this.features.push([i,sample]);
    return i;
  }

  vertex(p,color,skin){
    const i=this.positions.length/3;
    this.positions.push(p[0]/1000,p[1]/1000,p[2]/1000);
    this.tints.push(...color);
    let [a,b,t]=typeof skin==='number'?[skin,skin,0]:skin;
    this.parts.push(t<.5?a:b);
    const bend=bends.findIndex(pair=>pair[0]===a&&pair[1]===b);
    if(bend>=0){
      if(t<.5){b=17+bend;t*=2}
      else {a=17+bend;t=2*t-1}
    }
    this.joints.push(a,b,0,0);
    this.weights.push(1-t,t,0,0);
    return i;
  }
  ring(n,sample){
    return Array.from({length:n},(_,i)=>sample(tau*i/n,i));
  }
  join(a,b,closed=true){
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length;
      this.indices.push(a[i],a[j],b[i],a[j],b[j],b[i]);
    }
    return b;
  }
  // Sweep a round or elliptical cross-section along a curved centre line.
  tube(path,color,skin,sides=8,axis=[0,1,0]){
    if(this.simple)sides=Math.max(4,sides>>1);
    let last,u=new Vector3(...axis);
    for(let i=0;i<path.length;i++){
      const [x,y,z,r,d=r]=path[i];
      const tangent=new Vector3(...path[Math.min(i+1,path.length-1)])
        .sub(new Vector3(...path[Math.max(0,i-1)])).normalize();
      u.projectOnPlane(tangent).normalize();
      const v=new Vector3().crossVectors(tangent,u);
      const row=this.ring(sides,a=>{
        const w=r*Math.cos(a),h=d*Math.sin(a);
        return this.vertex([x+w*u.x+h*v.x,y+w*u.y+h*v.y,z+w*u.z+h*v.z],color,skin);
      });
      if(last)this.join(last,row);
      last=row;
    }
  }
  // A clump of fur is a short tapered sweep buried in its parent surface.
  // Bake the shadow at the root and a lighter ridge along the swept edge.
  // Only the two existing skin weights travel to the renderer.
  tuft(path,color,skin,axis=[1,0,0]){
    const first=this.tints.length;
    this.tube(path,color,skin,10,axis);
    const sides=this.simple?5:10;
    for(let i=first;i<this.tints.length;i+=3){
      const index=(i-first)/3;
      const t=Math.floor(index/sides)/(path.length-1);
      const shade=.81+.29*smooth(t*1.6)+.06*Math.cos(tau*index/sides);
      for(let j=0;j<3;j++)this.tints[i+j]*=shade;
    }
  }
  geometry(){
    const g=new BufferGeometry();
    g.setIndex(this.indices);
    for(const [name,list,width] of [['position',this.positions,3],['tint',this.tints,3],
      ['part',this.parts,1],['skinWeight',this.weights,4]])
      g.setAttribute(name,new Float32BufferAttribute(list,width));
    g.setAttribute('skinIndex',new Uint16BufferAttribute(this.joints,4));
    g.computeVertexNormals();
    expressions.set(g,this.features);
    return g;
  }
}

// Hands are spheres in the simulation. As one bears weight, ease the
// fingers onto its contact plane, keeping the spring at the palm centre.
// Flex the wrist before compressing the soft tissue along the floor normal.
function fitPalm(matrix,id,pose,geometry,scale){
  const center=pose.matrices[id].elements;
  const height=center[14]-heightAt(pose.terrain,center[12],center[13]);
  if(height>.12*scale)return;
  const e=matrix.elements,{position,part}=geometry.attributes;
  const influence=smooth((.12-height/scale)/.06);
  const reach=new Vector3(0,id===13?.55:-.55,-.835).transformDirection(matrix);
  if(reach.z<-.35){
    const hinge=new Vector3(reach.y,-reach.x,0);
    const angle=(-Math.asin(reach.z)-.357)*smooth(hinge.length()/.26)*influence;
    const origin=new Vector3().fromArray(center,12);
    matrix.setPosition(new Vector3(e[12],e[13],e[14]).sub(origin));
    matrix.premultiply(new Matrix4().makeRotationAxis(hinge.normalize(),angle));
    matrix.setPosition(new Vector3(e[12],e[13],e[14]).add(origin));
  }
  let low=Infinity;
  for(let i=0;i<part.count;i++)if(part.getX(i)===id){
    low=Math.min(low,e[2]*position.getX(i)+e[6]*position.getY(i)+e[10]*position.getZ(i)+e[14]);
  }
  const span=center[14]-low;
  if(span<=0)return;
  const contact=Math.max(.012,Math.min(height,.04*scale));
  const k=1+influence*(Math.min(1.7,contact/span)-1);
  e[2]*=k;e[6]*=k;e[10]*=k;
  e[14]=center[14]+k*(e[14]-center[14]);
}

export function humanRig(geometry,material){
  const mesh=new SkinnedMesh(geometry,material);
  const bones=Array.from({length:17+bends.length},()=>{
    const b=new Bone();
    b.matrixAutoUpdate=false;
    mesh.add(b);
    return b;
  });
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled=false;
  const p=new Vector3(),q=new Vector3(),scale=new Vector3();
  const ra=new Quaternion(),rb=new Quaternion(),sb=new Vector3();
  const matrices=bones.map(b=>b.matrix);
  const fingers={};
  function update(pose,morphology){
    express(mesh.geometry,pose.expression);
    const {spine=1,legs=1,arms=1}=morphology??{};
    const compact=morphology?.id==='compact';
    for(let id=1;id<=16;id++){
      const m=matrices[id].copy(pose.matrices[id]);
      const k=id<=4?spine:id===7||id===10?1:id<=10?legs:arms;
      // Grow the cheeks around the measured head centre, leaving the
      // bind pivot and the vertical placement of the neck unchanged.
      if(compact&&id===2)scale.set(1.46*k,1.56*k,1.42*k);
      else scale.setScalar(k);
      m.scale(scale).multiply(inverse[id]);
    }
    for(const id of [13,16]){
      fitPalm(matrices[id],id,pose,mesh.geometry,arms);
      // A second pick target covers the curled fingers at high zoom.
      const [x,y,z]=pivots[id];
      fingers[id]=p.set(x,y-Math.sign(y)*(compact?26:34),z-(compact?57:55)).multiplyScalar(.001).applyMatrix4(matrices[id]).toArray();
    }
    for(const [i,[a,b]] of bends.entries()){
      const pivot=hinges[i],out=matrices[17+i];
      matrices[a].decompose(p,ra,scale);
      matrices[b].decompose(q,rb,sb);
      p.copy(pivot).applyMatrix4(matrices[a]).lerp(q.copy(pivot).applyMatrix4(matrices[b]),.5);
      out.compose(p,ra.slerp(rb,.5),scale.lerp(sb,.5));
      out.setPosition(p.sub(q.copy(pivot).multiply(scale).applyQuaternion(ra)));
    }
    mesh.updateMatrixWorld(true);
  }
  return {mesh,update,fingers};
}
