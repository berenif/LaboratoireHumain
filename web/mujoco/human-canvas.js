// WebGL may be disabled or temporarily lost. Project the same mobile skin
// into a small depth buffer so crossed limbs still hide one another.
import {Vector3} from './vendor/three.module.min.js';
import {humanSkins} from './human.js';

export function canvasHuman(){
  const rig=humanSkins();
  let vertices;
  const p=new Vector3(),n=new Vector3(),v=new Vector3(),view=new Vector3();
  const layer=document.createElement('canvas'),ctx=layer.getContext('2d');
  let pixels,depth;

  function project(stage,scale,{selected,highlight}){
    const {part,position,normal,tint,skinWeight,skinIndex,finish}=rig.mesh.geometry.attributes;
    if(!vertices||vertices.length<6*position.count)vertices=new Float32Array(6*position.count);
    const bones=rig.mesh.skeleton.bones;
    view.fromArray(stage.back);
    const light=new Vector3().fromArray(stage.u).multiplyScalar(-.5)
      .addScaledVector(v.fromArray(stage.v),.68).addScaledVector(v.fromArray(stage.back),.54);
    for(let i=0;i<position.count;i++){
      const id=part.getX(i);
      p.fromBufferAttribute(position,i);
      const a=bones[skinIndex.getX(i)].matrixWorld,b=bones[skinIndex.getY(i)].matrixWorld,t=skinWeight.getY(i);
      v.copy(p).applyMatrix4(b);
      p.applyMatrix4(a).lerp(v,t);
      p.z=Math.max(p.z,stage.terrain?.base??0);
      n.fromBufferAttribute(normal,i).transformDirection(a).lerp(v.fromBufferAttribute(normal,i).transformDirection(b),t);
      const {x,y,depth:z}=stage.project(p.toArray());
      const k=6*i,material=finish.getX(i);
      const key=Math.max(0,.24+.78*n.dot(light));
      const shade=255*(material===3?1:material===2?.82+.2*key:.56+.58*key);
      // Approximate the soft edge light once per vertex in software.
      const rim=material===1?52*(1-Math.abs(n.dot(view)))**2:0;
      vertices[k]=x*scale;
      vertices[k+1]=y*scale;
      vertices[k+2]=z;
      const color=id===highlight?[1,.51,.10]:id===selected?[.14,.80,.99]:null;
      for(let j=0;j<3;j++)vertices[k+3+j]=shade*(color?color[j]:tint.array[3*i+j])+6+rim;
    }
  }

  function triangle(a,b,c){
    const u=vertices,ax=u[a],ay=u[a+1],bx=u[b],by=u[b+1],cx=u[c],cy=u[c+1];
    const area=(cx-ax)*(by-ay)-(bx-ax)*(cy-ay);
    if(area<=0)return;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(layer.width-1,Math.max(ax,bx,cx));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(layer.height-1,Math.max(ay,by,cy));
    const data=pixels.data;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const j=((cx-ax)*(y-ay)-(cy-ay)*(x-ax))/area;
      const k=((by-ay)*(x-ax)-(bx-ax)*(y-ay))/area;
      const i=1-j-k;
      if(i<0||j<0||k<0)continue;
      const idx=y*layer.width+x,z=i*u[a+2]+j*u[b+2]+k*u[c+2];
      if(z>=depth[idx])continue;
      depth[idx]=z;
      for(let d=0;d<3;d++)data[4*idx+d]=i*u[a+3+d]+j*u[b+3+d]+k*u[c+3+d];
      data[4*idx+3]=255;
    }
  }

  return (stage,frame,options)=>{
    const {w,h}=stage;
    const scale=Math.min(stage.maxRatio,Math.sqrt(1000000/(w*h)));
    const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
    if(!pixels||layer.width!==width||layer.height!==height){
      layer.width=width;layer.height=height;
      depth=new Float32Array(width*height);
      pixels=ctx.createImageData(width,height);
    }
    depth.fill(Infinity);
    pixels.data.fill(0);
    rig.update(stage.pose,frame.morphology,true);
    const triangles=rig.mesh.geometry.index.array;
    stage.fingers=rig.fingers;
    project(stage,scale,options);
    for(let i=0;i<triangles.length;i+=3)triangle(6*triangles[i],6*triangles[i+1],6*triangles[i+2]);
    ctx.putImageData(pixels,0,0);
    stage.ctx.drawImage(layer,0,0,width/scale,height/scale);
  };
}
