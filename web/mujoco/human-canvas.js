// WebGL may be disabled or temporarily lost. Project the same posed skin
// into a small depth buffer so crossed limbs still hide one another.
import {Vector3} from './vendor/three.module.min.js';
import {humanSkins} from './human.js';
import {grainTile,groom} from './companion-fur.js';
import {brushAt} from './companion-brush.js';
import {smooth} from './human-rig.js';

// Nine repeats around the body. The angular map keeps the grain
// tangential to both flanks, without a pinch at a side projection.
const tileSize=128,circumference=9*tileSize,density=465;

// Interpolate roots on the already skinned triangles, including moving
// antennae. Only the short tangent needs a separate transform.
function paintCoat(geometry,simple){
  const locks=[];
  const joints=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
  groom(geometry,simple,({j,k,l,x,y,z,n,p,flow,size,width,depth,curl,material})=>{
    const i=x>y&&x>z?j:y>z?k:l;
    const bone=weights.getX(i)>.5?joints.getX(i):joints.getY(i);
    const dir=flow.clone().addScaledVector(n,depth+.15).normalize();
    const root=bone<=4?p.clone():null;
    locks.push({a:j*6,b:k*6,c:l*6,x,y,z,n:n.clone(),dir,bone,size,width,curl,root,moving:material===4||material===5});
  },true);
  // Coordinates in the undeformed coat. The same four directional
  // grain channels as WebGL, sampled at the Canvas pixel budget.
  const {comb,position,finish,part}=geometry.attributes;
  const uv=new Float32Array(3*position.count);
  const diagonal=Math.tan(Math.PI/8);
  for(let i=0;i<position.count;i++){
    const f=finish.getX(i);
    if(f!==1&&f<4){uv[3*i+2]=-1;continue}
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const fx=comb.getX(i),fy=comb.getY(i),fz=comb.getZ(i);
    let s=y+.36*x,t=z-.31*x,dx=fy+.36*fx,dy=fz-.31*fx;
    if(f===1&&part.getX(i)<=4){
      const theta=Math.atan2(y,x);
      // A slight sweep towards the back below the cheek, fading
      // gradually into the chest and back to keep the fibres parallel.
      const sweep=.22*Math.sin(theta)**3;
      s=theta*circumference/(density*2*Math.PI)+sweep*z+.002*Math.sin(32*z-21*y);
      t=z+.002*Math.cos(23*x+21*y);
      dx=fy*Math.cos(theta)-fx*Math.sin(theta)+sweep*fz;
      dy=fz*(1+.58*smooth((-z-.19)/.39));
    }
    uv[3*i]=circumference+density*s;
    uv[3*i+1]=4*tileSize+density*t;
    uv[3*i+2]=Math.abs(dx)<diagonal*Math.abs(dy)?1:Math.abs(dy)<diagonal*Math.abs(dx)?0:dx*dy>0?2:3;
  }
  return {locks,uv,rest:uv,clearance:new Float32Array(position.count)};
}

export function canvasHuman(){
  const coats=new WeakMap();
  const rig=humanSkins(undefined,(g,simple)=>coats.set(g,paintCoat(g,simple)));
  let vertices,grain,coat;
  const p=new Vector3(),n=new Vector3(),v=new Vector3(),view=new Vector3();
  const flow=new Vector3(),root=new Vector3();
  const world=[0,0,0],screen={};
  const layer=document.createElement('canvas'),ctx=layer.getContext('2d');
  let pixels,depth,width,height;

  function project(stage,scale,{selected,highlight}){
    const {part,position,normal,tint,skinWeight,skinIndex,finish}=rig.mesh.geometry.attributes;
    const field=stage.pose.coat?.brush;
    if(coat){
      coat.uv=field?(coat.bent??=new Float32Array(coat.rest.length)):coat.rest;
      if(field)coat.uv.set(coat.rest);
    }
    const ground=stage.terrain?.base??0,heights=coat?.clearance;
    if(!vertices||vertices.length<6*position.count)vertices=new Float32Array(6*position.count);
    const bones=rig.mesh.skeleton.bones;
    view.fromArray(stage.back);
    const light=new Vector3().fromArray(stage.u).multiplyScalar(-.5)
      .addScaledVector(v.fromArray(stage.v),.68).addScaledVector(v.fromArray(stage.back),.54);
    for(let i=0;i<position.count;i++){
      const id=part.getX(i);
      p.fromBufferAttribute(position,i);
      let shine=1;
      if(field&&id<=4&&coat.uv[3*i+2]>=0){
        brushAt(field,p.x,p.y,p.z,flow);
        if(flow.lengthSq()>0){
          flow.projectOnPlane(n.fromBufferAttribute(normal,i));
          // Shift the same bind-space grain under the new lay. The
          // angular map follows both cheeks without a seam on the nose.
          const across=finish.getX(i)===1?
            (p.x*flow.y-p.y*flow.x)/Math.max(.09,Math.hypot(p.x,p.y)):flow.y+.36*flow.x;
          coat.uv[3*i]-=density*.026*across;
          coat.uv[3*i+1]-=density*.026*(flow.z-.31*flow.x);
          shine+=.13*flow.z-.10*across;
        }
      }
      const a=bones[skinIndex.getX(i)].matrixWorld,b=bones[skinIndex.getY(i)].matrixWorld,t=skinWeight.getY(i);
      v.copy(p).applyMatrix4(b);
      p.applyMatrix4(a).lerp(v,t);
      p.z=Math.max(p.z,ground);
      if(heights)heights[i]=p.z-ground;
      n.fromBufferAttribute(normal,i).transformDirection(a).lerp(v.fromBufferAttribute(normal,i).transformDirection(b),t);
      const {x,y,depth:z}=stage.project(p.toArray(world),screen);
      const k=6*i,material=finish.getX(i);
      const key=Math.max(0,.24+.78*n.dot(light));
      const shade=255*(material===3?1:material===2?.82+.2*key:.56+.58*key);
      // Approximate the soft edge light once per vertex in software.
      const fluffy=material===1||material>=4;
      const rim=fluffy?68*(1-Math.abs(n.dot(view)))**2:0;
      vertices[k]=x*scale;
      vertices[k+1]=y*scale;
      vertices[k+2]=z;
      const color=id===highlight?[1,.51,.10]:id===selected?[.14,.80,.99]:null;
      const foot=fluffy ? .37+.63*smooth((p.z+.015)/.13) : 1;
      for(let j=0;j<3;j++){
        const channel=color?color[j]:tint.array[3*i+j];
        if(fluffy){
          const soft=255*(.573+.474*key+(j-1)*.061*(1-key));
          vertices[k+3+j]=shine*foot*(soft*channel+8+rim);
        }else vertices[k+3+j]=shade*channel+6;
      }
    }
  }

  function sampleGrain(x,y,d){
    const i=x|0,j=y|0,f=x-i,g=y-j;
    const mask=tileSize-1,a=4*(i&mask)+d,b=4*((i+1)&mask)+d;
    const j0=(j&mask)*4*tileSize,j1=((j+1)&mask)*4*tileSize;
    return (grain[j0+a]*(1-f)+grain[j0+b]*f)*(1-g)+(grain[j1+a]*(1-f)+grain[j1+b]*f)*g;
  }

  function triangle(a,b,c,decal){
    const u=vertices,ax=u[a],ay=u[a+1],bx=u[b],by=u[b+1],cx=u[c],cy=u[c+1];
    const area=(cx-ax)*(by-ay)-(bx-ax)*(cy-ay);
    if(area<=0)return;
    // Choose the brush before sorting. Turning the camera around a
    // lock must never switch the grain to another direction.
    // Six projected components per vertex, three in the UV buffer.
    const channel=coat?coat.uv[(a>>1)+2]:-1;
    if(channel>=0){
      if(by<ay&&by<=cy)return textured(b,c,a,area,channel);
      if(cy<ay)return textured(c,a,b,area,channel);
      return textured(a,b,c,area,channel);
    }
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.max(ax,bx,cx));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.max(ay,by,cy));
    const data=pixels.data,spot=decal&&a<decal.spot.length?decal.spot:null;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const j=((cx-ax)*(y-ay)-(cy-ay)*(x-ax))/area;
      const k=((by-ay)*(x-ax)-(bx-ax)*(y-ay))/area;
      const i=1-j-k;
      if(i<0||j<0||k<0)continue;
      const idx=y*width+x,z=i*u[a+2]+j*u[b+2]+k*u[c+2];
      if(z>=depth[idx])continue;
      depth[idx]=z;
      let gain=0;
      if(spot&&i*spot[a+2]+j*spot[b+2]+k*spot[c+2]<=0){
        const s=i*spot[a]+j*spot[b]+k*spot[c],t=i*spot[a+1]+j*spot[b+1]+k*spot[c+1];
        gain=smooth((decal.edge-s*s-t*t)/decal.range);
      }
      for(let d=3;d<6;d++){
        let value=i*u[a+d]+j*u[b+d]+k*u[c+d];
        if(gain)value+=gain*(i*spot[a+d]+j*spot[b+d]+k*spot[c+d]);
        data[4*idx+d-3]=value;
      }
      data[4*idx+3]=255;
    }
  }

  // The fur covers most of the projected area. Walk only the spans
  // inside the triangle and interpolate all six attributes along each
  // row. The top vertex is a, the left and right edges start at ab/ac.
  function textured(a,b,c,area,d){
    const u=vertices,data=pixels.data,uv=coat.uv;
    const ax=u[a],ay=u[a+1],bx=u[b],by=u[b+1],cx=u[c],cy=u[c+1];
    const y0=Math.max(0,Math.ceil(ay)),y1=Math.min(height,Math.max(by,cy));
    const ab=by===ay?0:(bx-ax)/(by-ay),ac=cy===ay?0:(cx-ax)/(cy-ay);
    const bc=cy===by?0:(cx-bx)/(cy-by);
    const dj=(ay-cy)/area,dk=(by-ay)/area,di=-dj-dk;
    const A=a>>1,B=b>>1,C=c>>1;
    const dz=di*u[a+2]+dj*u[b+2]+dk*u[c+2],dr=di*u[a+3]+dj*u[b+3]+dk*u[c+3];
    const dg=di*u[a+4]+dj*u[b+4]+dk*u[c+4],db=di*u[a+5]+dj*u[b+5]+dk*u[c+5];
    // Unwrap only those triangles that straddle the back meridian.
    const ua=uv[A],ub=uv[B]-circumference*Math.round((uv[B]-ua)/circumference);
    const uc=uv[C]-circumference*Math.round((uv[C]-ua)/circumference);
    const du=di*ua+dj*ub+dk*uc,dv=di*uv[A+1]+dj*uv[B+1]+dk*uv[C+1];
    for(let y=y0;y<y1;y++){
      const left=y<by?ax+(y-ay)*ab:bx+(y-by)*bc;
      const right=y<cy?ax+(y-ay)*ac:cx+(y-cy)*bc;
      const x0=Math.max(0,Math.ceil(left)),x1=Math.min(width,right);
      if(x0>=x1)continue;
      const j=dj*(x0-ax)+(cx-ax)*(y-ay)/area,k=dk*(x0-ax)-(bx-ax)*(y-ay)/area,i=1-j-k;
      let z=i*u[a+2]+j*u[b+2]+k*u[c+2],r=i*u[a+3]+j*u[b+3]+k*u[c+3];
      let g=i*u[a+4]+j*u[b+4]+k*u[c+4],blue=i*u[a+5]+j*u[b+5]+k*u[c+5];
      let xTex=i*ua+j*ub+k*uc,yTex=i*uv[A+1]+j*uv[B+1]+k*uv[C+1];
      for(let x=x0;x<x1;x++){
        const idx=y*width+x;
        if(z<depth[idx]){
          depth[idx]=z;
          const light=sampleGrain(xTex,yTex,d),p=4*idx;
          data[p]=r*light;data[p+1]=g*light;data[p+2]=blue*light;data[p+3]=255;
        }
        z+=dz;r+=dr;g+=dg;blue+=db;xTex+=du;yTex+=dv;
      }
    }
  }

  const u=new Vector3(),up=new Vector3(),dir=new Vector3();
  function fur(stage,scale){
    if(!coat)return;
    const field=stage.pose.coat?.brush,position=rig.mesh.geometry.attributes.position;
    const {locks,clearance}=coat;
    const {bones}=rig.mesh.skeleton;
    const {width:w,height:h}=layer;
    const data=pixels.data;
    let r,g,b;
    function put(i,z,alpha){
      if(alpha<=0||z>depth[i]+.002)return;
      const k=4*i;
      let t=alpha;
      if(data[k+3]!==255){
        const a=alpha+(1-alpha)*data[k+3]/255;
        t=alpha/a;
        data[k+3]=255*a;
      }
      data[k]+=(r-data[k])*t;
      data[k+1]+=(g-data[k+1])*t;
      data[k+2]+=(b-data[k+2])*t;
    }
    u.fromArray(stage.u);
    up.fromArray(stage.v);
    for(const strand of locks){
      const matrix=bones[strand.bone].matrixWorld;
      n.copy(strand.n).transformDirection(matrix);
      const facing=n.dot(view);
      if(facing<-.3)continue;
      const {a,b:second,c,x,y,z,size,curl}=strand;
      let bent=0;
      if(field&&strand.root){
        root.copy(strand.root);
        if(strand.moving){
          root.fromBufferAttribute(position,a/6).multiplyScalar(x)
            .addScaledVector(v.fromBufferAttribute(position,second/6),y)
            .addScaledVector(v.fromBufferAttribute(position,c/6),z);
        }
        brushAt(field,root.x,root.y,root.z,flow);
        if(flow.lengthSq()>0){
          flow.projectOnPlane(strand.n);
          bent=Math.min(1,flow.length());
        }
      }
      if(facing>.43&&!bent)continue;
      const sample=k=>x*vertices[a+k]+y*vertices[second+k]+z*vertices[c+k];
      const px=sample(0),py=sample(1),pz=sample(2);
      const zoom=stage.focal?scale*stage.focal/pz:scale*stage.project([0,0,0]).scale;
      const length=.71*size*zoom;
      if(px<-length||px>=w+length||py<-length||py>=h+length)continue;
      if(px>=0&&px<w&&py>=0&&py<h&&depth[Math.floor(py)*w+Math.floor(px)]+size<pz)continue;
      dir.copy(strand.dir);
      if(bent)dir.multiplyScalar(1-.84*bent).addScaledVector(flow,1.08).addScaledVector(strand.n,.21*bent);
      dir.transformDirection(matrix);
      // Fold the tips along the floor, just as on the WebGL ribbons.
      const height=x*clearance[a/6]+y*clearance[second/6]+z*clearance[c/6];
      dir.z=Math.max(dir.z,-height/(.71*size));
      const dx=dir.dot(u)*length,dy=-dir.dot(up)*length,dz=-dir.dot(view)*size;
      const span=Math.hypot(dx,dy);
      if(span<1)continue;
      const normalX=dy/span,normalY=-dx/span,vertical=Math.abs(dx)<Math.abs(dy);
      const opacity=.56*smooth((facing+.3)/.3)*Math.max(smooth((.43-facing)/.26),.91*bent);
      const spread=strand.width*zoom;
      const cr=sample(3),cg=sample(4),cb=sample(5);
      // Include front-facing strands under the fingertip. The depth
      // test still protects the eyes, mouth and raised paws.
      const hairs=stage.fineFur?10:8;
      for(let j=0;j<hairs;j++){
        const shift=(j/(hairs-1)-.5)*spread*.58;
        const bend=(curl*.71+shift/(length+1)*.46)*length;
        const life=.66+.29*Math.sin(j*3.8+curl*12);
        const steps=Math.ceil(span*life),step=1/steps;
        const light=1.064+(.133+.12*bent)*Math.cos(j*2.7+curl*10);
        r=cr*light;g=cg*light;b=cb*light;
        for(let i=0;i<steps;i++){
          const f=i*step,t=f*life;
          const offset=shift*Math.min(.16+6*t,1-.49*t)+bend*t*(1-t);
          const sx=px+dx*t+normalX*offset,sy=py+dy*t+normalY*offset;
          if(sx<0||sx>=w-1||sy<0||sy>=h-1)continue;
          const z=pz+dz*t-.29*size*facing*t*(1-t);
          const alpha=opacity*Math.min(1,.54+5*f,1.8*(1-f));
          // Antialias across the strand, testing each pixel against the
          // solid surface so rear hairs never appear over a foreground paw.
          const d=vertical?sx-(sx|0):sy-(sy|0),idx=(sy|0)*w+(sx|0);
          put(idx,z,alpha*(1-d));
          if(d>.001)put(idx+(vertical?1:w),z,alpha*d);
        }
      }
    }
  }

  function drawTriangles(indices,decal){
    for(let i=0;i<indices.length;i+=3)triangle(6*indices[i],6*indices[i+1],6*indices[i+2],decal);
  }
  return (stage,frame,options)=>{
    const {w,h}=stage;
    const limit=stage.pose.coat?(stage.fineFur?600000:415000):1000000;
    const scale=Math.min(stage.maxRatio,Math.sqrt(limit/(w*h)));
    width=Math.ceil(w*scale);
    height=Math.ceil(h*scale);
    if(!pixels||layer.width!==width||layer.height!==height){
      layer.width=width;layer.height=height;
      depth=new Float32Array(width*height);
      pixels=ctx.createImageData(width,height);
    }
    depth.fill(Infinity);
    pixels.data.fill(0);
    // Un objet peut passer entre deux pattes. Utiliser le même tampon
    // de profondeur pour ses faces, la peau et les pointes des mèches.
    if(options.prop){
      const object=options.prop(stage,frame,scale),skin=vertices;
      vertices=object.vertices;
      coat=null;
      drawTriangles(object.indices,object.decal);
      vertices=skin;
    }
    rig.update(stage.pose,frame.morphology,!stage.pose.coat||!stage.fineFur);
    const triangles=rig.mesh.geometry.index.array;
    coat=coats.get(rig.mesh.geometry);
    if(coat)grain??=Float32Array.from(grainTile(tileSize),value=>1+.158*(value/255-.5));
    stage.fingers=rig.fingers;
    project(stage,scale,options);
    drawTriangles(triangles);
    fur(stage,scale);
    ctx.putImageData(pixels,0,0);
    stage.ctx.drawImage(layer,0,0,width/scale,height/scale);
  };
}
