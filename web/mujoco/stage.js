// Both the humanoid and the measured collision view share a Z-up camera.
import * as THREE from './vendor/three.module.min.js';
import {mannequin} from './mannequin.js';
import {humanSkins} from './human.js';
import {humanMaterial,softwareRendering} from './human-material.js';
import {canvasHuman} from './human-canvas.js';
import {blockCenter,heightAt} from './terrain.js';
import {paintRoom,mat,phoneCamera} from './playroom.js';
import {drawTerrain} from './terrain-view.js';

const TAU=2*Math.PI;
const V=(...xyz)=>new THREE.Vector3(...xyz);
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

function rig(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
  if(!gl)return null;
  const renderer=new THREE.WebGLRenderer({canvas:target,context:gl,alpha:true,antialias:false});
  renderer.setClearColor(0,0);
  const scene=new THREE.Scene();
  const software=softwareRendering(gl);
  const human=humanSkins(humanMaterial(software));
  const capsules=new THREE.Group(),light=new THREE.DirectionalLight(0xfffaff,2.2);
  light.position.set(1,-2,3);
  scene.add(human.mesh,capsules,new THREE.HemisphereLight(0xffffff,0xacc6fa,1.8),light);
  const camera=new THREE.PerspectiveCamera(26,1,.05,60);
  camera.up.set(0,0,1);
  // Hide limbs behind obstacles already drawn on the 2D background.
  const masks=new THREE.Group();
  scene.add(masks);
  return {renderer,scene,human,software,capsules,camera,target,gl,masks,box:new THREE.BoxGeometry(),
    depth:new THREE.MeshBasicMaterial({colorWrite:false})};
}

// The G view uses exactly the recorded capsules, including both per foot.
// Reuse the geometry while lengths and radii are invariant within a run.
function collision(rig,frame,selected,highlight){
  const group=rig.capsules;
  if(rig.body!==frame.morphology?.id){
    for(const m of group.children){m.geometry.dispose();m.material.dispose()}
    group.clear();
    rig.body=frame.morphology?.id;
  }
  const up=V(0,1,0),axis=V(),start=V();
  for(const [i,{a,b,body,radius}] of frame.geometries.entries()){
    axis.fromArray(b).sub(start.fromArray(a));
    const length=axis.length();
    let m=group.children[i];
    if(!m){
      const shape=length?new THREE.CapsuleGeometry(radius,length,6,20):new THREE.SphereGeometry(radius,24,16);
      m=new THREE.Mesh(shape,new THREE.MeshLambertMaterial());
      group.add(m);
    }
    m.position.fromArray(a).addScaledVector(axis,.5);
    if(length)m.quaternion.setFromUnitVectors(up,axis.normalize());
    m.material.color.setHex(body===highlight?0xff932d:body===selected?0x00b8ed:body===7||body===10?0x253654:0x2353cf);
  }
}

function drawRig(rig,stage,frame,{raw,selected,highlight}){
  const {target,camera,renderer,scene,human}=rig;
  const {w,h,eye,center,ctx,focal,pose}=stage;
  let minX=w,minY=h,maxX=0,maxY=0;
  for(const g of pose?.coat?.bounds??pose?.geometries??frame.geometries)for(const xyz of g.b?[g.a,g.b]:[g.a]){
    const radius=g.radius+(g.body===2?.095:.055);
    const extent=pose?.coat?g.radius:radius;
    const {x,y,scale}=stage.project(xyz),rad=extent*scale*1.14;
    minX=Math.min(minX,x-rad); minY=Math.min(minY,y-rad);
    maxX=Math.max(maxX,x+rad); maxY=Math.max(maxY,y+rad);
  }
  minX=Math.floor(Math.max(minX,0));minY=Math.floor(Math.max(minY,0));
  const width=Math.ceil(Math.min(maxX,w)-minX),height=Math.ceil(Math.min(maxY,h)-minY);
  if(width<=0||height<=0)return;
  // Bucket the backing resolution to avoid allocating a new depth buffer
  // for every small motion. View offsets stay in unrounded CSS coordinates.
  const pixels=rig.software&&pose?.coat?[232000,195000,152000]:[720000,305000,152000];
  const budget=stage.inspectFur?720000:pixels[stage.tier];
  const scale=Math.min(stage.maxRatio,Math.sqrt(budget/(width*height)));
  const bw=Math.ceil(width*scale/96)*96,bh=Math.ceil(height*scale/96)*96;
  if(target.width!==bw||target.height!==bh)renderer.setSize(bw,bh,false);
  camera.position.fromArray(eye);
  camera.lookAt(...center);
  camera.fov=Math.atan(stage.viewHeight/(2*focal))*360/Math.PI;
  camera.setViewOffset(w,stage.viewHeight,minX,minY,bw/scale,bh/scale);
  if(rig.terrain!==frame.terrain){
    rig.terrain=frame.terrain;
    rig.masks.clear();
    for(const b of frame.terrain?.blocks??[]){
      const mesh=new THREE.Mesh(rig.box,rig.depth);
      mesh.scale.set(b.length,b.width,b.height);
      mesh.position.fromArray(blockCenter(b));
      mesh.rotation.y=-b.angle;
      mesh.renderOrder=-1;
      rig.masks.add(mesh);
    }
  }
  rig.capsules.visible=!!raw;
  human.mesh.visible=!raw;
  if(raw)collision(rig,frame,selected,highlight);
  else{
    human.update(pose,frame.morphology,pose.coat?!stage.fineFur:stage.tier>0);
    stage.fingers=human.fingers;
    const u=human.mesh.material.uniforms;
    u.floorZ.value=frame.terrain?.base??0;
    u.selected.value=selected??0;
    u.highlight.value=highlight??0;
  }
  renderer.render(scene,camera);
  ctx.drawImage(target,minX,minY,bw/scale,bh/scale);
}

// Painter order is an approximation in this fallback only.
function drawCapsules(stage,geometries,{selected,highlight}){
  const {ctx}=stage;
  const parts=geometries.map(g=>{
    const a=stage.project(g.a),b=stage.project(g.b);
    return {a,b,id:g.body,r:g.radius*(a.scale+b.scale)*.5,d:a.depth+b.depth};
  }).sort((a,b)=>b.d-a.d);
  ctx.lineCap='round';
  for(const {a,b,id,r} of parts){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const ux=len?dy/len:1,uy=len?-dx/len:0;
    const g=ctx.createLinearGradient(a.x-ux*r,a.y-uy*r,a.x+ux*r,a.y+uy*r);
    const colors=id===highlight?['#aa4800','#ff9338','#ffd9a8']:
      id===selected?['#0063a2','#00a4de','#b9efff']:
      id===7||id===10?['#142039','#394763','#8d9bb4']:
      ['#102d79','#2353cf','#7eacff'];
    for(const [t,i] of [[0,0],[.4,1],[.78,2],[1,1]])g.addColorStop(t,colors[i]);
    ctx.strokeStyle=g;ctx.lineWidth=r*2;ctx.beginPath();
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x+.001,b.y);ctx.stroke();
  }
}


// Project straight grid lines onto a static offscreen layer. The scale of the
// minor grid is 25 cm. The two circular rules are printed on the flat floor.
function backdrop(stage,grid){
  const {w,h,canvas,terrain}=stage;
  const base=terrain?.base??0;
  const layer=stage.floor;
  if(layer.width!==canvas.width||layer.height!==canvas.height){
    layer.width=canvas.width;layer.height=canvas.height;
  }
  const ctx=stage.floorContext;
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  ctx.globalAlpha=1;
  const room=stage.illustration;
  const [cx,cy]=stage.center;
  const ground=stage.project([cx,cy,base]);
  const baseboard=clamp(ground.y/h-.26,.15,.62);
  if(room){
    paintRoom(ctx,room,w,h,baseboard);
  }else{
    const grad=ctx.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#e6ecf4');
    grad.addColorStop(.38,'#f1f5fa');
    grad.addColorStop(1,terrain?.surface==='ice'?'#abd8f3':terrain?.surface==='slick'?'#c5dee9':'#dbe4f0');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    const sky=ctx.createRadialGradient(w*.5,h*.47,0,w*.5,h*.47,h*.8);
    sky.addColorStop(0,'rgba(255,255,255,.62)');
    sky.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  }
  const finish=()=>{
    drawTerrain(ctx,terrain,p=>stage.project(p),stage.eye,grid);
    return layer;
  };
  if(!grid)return finish();
  // Follow long runs with a window of world-space grid lines. Only the
  // visible range and the fade move with the camera, never the markings.
  if(room){
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,h*(baseboard+.02),w,h);
    ctx.clip();
  }
  const fog=ctx.createRadialGradient(ground.x,ground.y,0,ground.x,ground.y,Math.max(h*.7,w*.52));
  fog.addColorStop(0,room?'#8f5e3596':'rgba(79,106,142,.31)');
  fog.addColorStop(.82,room?'#87583932':'rgba(79,106,142,.12)');
  fog.addColorStop(1,room?'#87583916':'rgba(79,106,142,.06)');
  ctx.strokeStyle=fog;
  const {eye,back}=stage;
  for(let j=-40;j<=40;j++)for(let axis=0;axis<2;axis++){
    const center=stage.center[1-axis];
    const i=Math.round(center*4)+j,u=i*.25;
    const start=axis?[u,cy-35,base]:[cx-35,u,base],end=axis?[u,cy+35,base]:[cx+35,u,base];
    const d0=dot(eye,back)-dot(start,back),d1=dot(eye,back)-dot(end,back);
    if(Math.max(d0,d1)<.25)continue;
    if(d0<.25)start[axis]=end[axis]-70*(d1-.25)/(d1-d0);
    if(d1<.25)end[axis]=start[axis]+70*(d0-.25)/(d0-d1);
    const a=stage.project(start),b=stage.project(end);
    ctx.globalAlpha=Math.min(1,1.3/(1+Math.abs(u-center)*.42));
    if(Math.min(a.y,b.y)>(h+1)||Math.max(a.y,b.y)<-1)continue;
    ctx.lineWidth=i===0?1.1:i%4===0?.85:.56;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  ctx.globalAlpha=1;
  // Haze at grazing angles makes the horizon disappear into the wall.
  const horizon=stage.viewHeight*.5-stage.focal*Math.tan(stage.pitch);
  if(room)ctx.restore();
  else if(horizon+h*.65>0){
    const haze=ctx.createLinearGradient(0,horizon,0,horizon+h*.65);
    haze.addColorStop(0,'#f1f5fa');
    haze.addColorStop(.15,'rgba(241,245,250,.92)');
    haze.addColorStop(1,'rgba(241,245,250,0)');
    ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
  }
  // The starting circle stays at the world origin, even after a turn.
  if(terrain?.blocks.length||dot(eye,back)<.9)return finish();
  const polar=(r,a)=>stage.project([r*Math.cos(a),r*Math.sin(a),0]);
  function rule(radius){
    ctx.beginPath();
    for(let i=0;i<=240;i++){
      const p=polar(radius,TAU*i/240);ctx.lineTo(p.x,p.y);
    }
    ctx.closePath();
  }
  if(room){
    // Leave the grid legible under the pale floor marker.
    ctx.globalAlpha=.72;
    mat(ctx,r=>rule(.81*r),ground.scale);
    ctx.globalAlpha=1;
  }
  for(const radius of [.71,.81]){
    rule(radius);
    ctx.lineWidth=radius>.75?1.1:.7;
    ctx.strokeStyle=room?'#b98054a8':'rgba(77,107,153,.42)';ctx.stroke();
    if(!room&&radius>.75){
      ctx.fillStyle='rgba(210,223,246,.13)';ctx.fill();
    }
  }
  ctx.strokeStyle=room?'#885637c9':'rgba(68,95,142,.53)';
  for(let i=0;i<120;i++){
    const a=i*TAU/120,r=polar(i%10===0?.72:i%5===0?.75:.775,a),t=polar(.8,a);
    ctx.lineWidth=i%10===0?1.6:.8;
    ctx.beginPath();ctx.moveTo(r.x,r.y);ctx.lineTo(t.x,t.y);ctx.stroke();
  }
  return layer;
}

function penumbra(){
  const stamp=document.createElement('canvas');stamp.width=stamp.height=128;
  const c=stamp.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
  for(let i=0;i<=16;i++)g.addColorStop(i/16,'rgba(24,46,87,'+Math.max(0,Math.exp(-5*(i/16)**2)-.007)+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  return stamp;
}

function shadows(stage,geometries){
  const {ctx,stamp}=stage;
  ctx.save();
  for(const {a,b,radius} of geometries){
    for(let i=0;i<3;i++){
      const t=i*.5,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;
      const ground=heightAt(stage.terrain,x,y);
      const z=Math.max(0,a[2]+(b[2]-a[2])*t-radius-ground);
      for(const directional of [true,false]){
        if(!directional&&z>.45)continue;
        if(directional&&i!==1)continue;
        const px=x+(directional ? .39*z:0),py=y+(directional ? .34*z:0);
        const p=stage.project([px,py,heightAt(stage.terrain,px,py)]);
        const rx=p.scale*(directional ? .21+.3*z:2.9*radius+.35*z);
        const ry=rx*Math.min(1,Math.max(.06,(stage.eye[2]-ground)/p.depth));
        ctx.globalAlpha=directional ? .165/(1+2*z):.55/(1+65*z);
        ctx.drawImage(stamp,p.x-rx,p.y-ry,2*rx,2*ry);
      }
    }
  }
  ctx.restore();
}

// En relecture, cadrer toute la fenêtre d’un seul coup. Si la caméra
// suivait le pied à chaque image, le sol semblerait glisser à sa place.
export function footFraming(frames){
  const soles=frames.flatMap(f=>f.geometries.filter(g=>g.body===7||g.body===10));
  if(!soles.length)return null;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const g of soles)for(const x of [g.a,g.b])for(let i=0;i<3;i++){
    lo[i]=Math.min(lo[i],x[i]-g.radius);
    hi[i]=Math.max(hi[i],x[i]+g.radius);
  }
  const center=lo.map((n,i)=>(n+hi[i])/2);
  center[2]+=.085;
  return {center,soles};
}

export class Stage {
  constructor(canvas){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.floor=document.createElement('canvas');
    this.stamp=penumbra();
    try { this.rig=rig(); }
    catch(error){
      console.warn('WebGL indisponible, rendu du personnage en 2D.',error);
      this.rig=null;
    }
    // The camera follows the walker, so the floor is repainted every frame.
    // Avoid sending hundreds of short grid strokes through a software GPU.
    // Keep hardware acceleration for the figure and the main canvas.
    this.floorContext=this.floor.getContext('2d',{willReadFrequently:!this.rig||this.rig.software});
    this.reset();
  }
  get camera(){return {yaw:this.yaw,pitch:this.pitch,zoom:this.zoom,pan:[...this.shift],feet:this.feet};}
  restore({yaw,pitch,zoom,pan,feet}){
    this.autoPitch=false;
    this.yaw=yaw;this.pitch=pitch;this.zoom=zoom;this.feet=feet;
    this.shift=[...pan];
    this.background=null;
  }
  get right(){return [Math.cos(this.yaw),Math.sin(this.yaw),0];}
  get up(){
    const t=-Math.sin(this.pitch);
    return [t*Math.sin(this.yaw),-t*Math.cos(this.yaw),Math.cos(this.pitch)];
  }
  get backend(){return this.rig&&!this.rig.gl.isContextLost()?'WebGL2':'Canvas 2D';}
  reset(view='iso'){
    this.autoPitch=view==='iso';
    this.feet=view==='feet';
    if(view==='course'){
      this.yaw=-.48;this.pitch=.31;this.zoom=.84;
      this.shift=[.28,0,-.06];this.background=null;
      return;
    }
    this.yaw=view==='front'?Math.PI/2:view==='iso'||this.feet ? .94 : view==='left' ? Math.PI : 0;
    // Look under the bib in the close-up. The measured support polygon
    // and both physical sole capsules stay at their recorded coordinates.
    const solePitch=this.pose?.coat ? .15 : .44;
    this.pitch=view==='top'?Math.PI/2-.0001:this.feet?solePitch:view==='iso' ? .185:.045;
    this.zoom=1;
    this.shift=[0,0,0];
    this.background=null;
  }
  orbit(dx,dy){
    if(dy)this.autoPitch=false;
    this.yaw+=dx*.008;
    this.pitch=clamp(this.pitch+dy*.006,.015,Math.PI/2-.0001);
    this.background=null;
  }
  pan(dx,dy){
    const right=this.right,up=this.up,k=5/(this.focal||1);
    this.shift=this.shift.map((v,i)=>clamp(v+k*(dy*up[i]-dx*right[i]),-2,2));
    this.background=null;
  }
  magnify(factor){
    this.zoom=clamp(this.zoom*factor,.45,4);
    this.background=null;
  }
  project(p){
    const x=p[0]-this.center[0],y=p[1]-this.center[1],z=p[2]-this.center[2];
    const depth=5-(this.back[0]*x+this.back[1]*y+this.back[2]*z);
    const scale=this.focal/Math.max(.2,depth);
    return {x:this.w*.5+scale*(this.u[0]*x+this.u[1]*y),
      y:this.viewHeight*.5-scale*(this.v[0]*x+this.v[1]*y+this.v[2]*z),depth,scale};
  }
  render(frame,options={}){
    const {canvas,ctx}=this;
    const w=canvas.clientWidth,h=canvas.clientHeight,grid=options.grid!==false;
    if(!w||!h||!frame)return;
    this.tier=options.tier??0;
    this.fineFur=options.fineFur??this.tier===0;
    // Réserver les pixels supplémentaires à la pause, y compris pour
    // un arrêt sur image du film. Le budget du mouvement reste intact.
    this.inspectFur=options.still&&this.fineFur&&!options.raw&&frame.morphology?.id==='compact'&&devicePixelRatio>1;
    this.maxRatio=this.inspectFur?2:[2,1.5,1][this.tier];
    const ratio=Math.min(devicePixelRatio,this.maxRatio,Math.sqrt(3000000/(w*h)));
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
      ctx.setTransform(width/w,0,0,height/h,0,0);
      this.background=null;
    }
    this.w=w;this.h=h;
    const handheld=phoneCamera(window.innerWidth,window.innerHeight);
    if(this.autoPitch)this.pitch=.185+handheld.lift;
    this.u=this.right;this.v=this.up;
    const cp=Math.cos(this.pitch);
    this.back=[cp*this.u[1],-cp*this.u[0],Math.sin(this.pitch)];
    // Keep the grid still during quiet stance. Outside the central zone,
    // follow the mass and fit all projected endpoints (also in replay).
    // Manual pan/zoom are offsets from this framing, never pose changes.
    const com=frame.com;
    const [cx,cy,cz]=com,drift=Math.hypot(cx,cy);
    // Keep an outstretched hand and the leading foot clear of the mobile
    // controls when a pull accelerates into a run.
    const close=frame.measurement?.pull&&w<600;
    const margin=close ? .08 : .25;
    const follow=drift>margin?1-margin/drift:0;
    const offset=close ? .055*(1-follow) : .055;
    const feet=this.feet&&(options.framing??footFraming([frame]));
    // Keep the framing continuous as the body crosses a gap or a riser.
    // Ignore small contact deflections so a stationary figure can reuse the floor.
    const base=frame.terrain?.blocks.length?
      clamp(Math.min(frame.xpos[23],frame.xpos[32])-.027+.005,frame.terrain.base,0):0;
    // Garder de la place autour des pieds en paysage, dès la première
    // image. Une prise ne doit pas recadrer le corps.
    const short=h<=208&&!options.bottomSpace;
    const compact=frame.morphology?.id==='compact';
    const scale=compact?.80:1;
    const centerZ=base+(short?.78:.854)*scale-.67*Math.max(0,.68*scale-cz+base);
    const center=feet?feet.center:[offset+follow*cx,follow*cy,centerZ];
    this.center=center.map((v,i)=>v+this.shift[i]);
    this.eye=this.center.map((v,i)=>v+5*this.back[i]);
    this.pose=options.raw?null:mannequin(frame,{expressive:options.expressive,eye:this.eye});
    const geometries=this.pose?.geometries??frame.geometries;
    // Fit the lower edge of the body above the load display. Reuse the
    // natural margin on tall screens and keep one projection for picking,
    // the floor, the contact markers and both body renderers.
    const halfHeight=feet ? .32 : short ? .47 : .435;
    const viewHeight=clamp((h-(options.bottomSpace||0))/(.5+halfHeight),h*.8,h);
    if(viewHeight!==this.viewHeight)this.background=null;
    this.viewHeight=viewHeight;
    let focal=feet?5*Math.min(viewHeight/.58,w/.80):5*Math.min(viewHeight/(scale*(short?1.94:2.09)),w/(scale*1.26));
    if(this.pose?.coat&&!feet){
      // In profile the padded palm is closer to the camera. Reserve
      // room for the complete forward pull before a finger meets the edge.
      const side=Math.abs(this.u[0])**6;
      focal=5*Math.min(viewHeight/(short?1.86:1.83),w/(1.61+.56*side));
    }
    const du=dot(center,this.u),dv=dot(center,this.v),depth=5+dot(center,this.back);
    for(const g of feet?feet.soles:this.pose?.coat?.bounds??geometries)for(const p of g.b?[g.a,g.b]:[g.a]){
      const d=depth-dot(p,this.back);
      // The outer toes sit 14 cm farther from the midline than the
      // measured feet. Keep one margin over the whole sliding interval.
      const extent=feet&&this.pose?.coat ? .15 : [13,16].includes(g.body) ? .056 : 0;
      const radius=g.body===2?(compact?.448:.203*(frame.morphology?.spine??1)):g.radius+extent;
      if(this.pose?.coat&&!feet){
        focal=Math.min(focal,.437*w*d/(Math.abs(dot(p,this.u)-du)+radius),
          (short?.415:.449)*viewHeight*d/(Math.abs(dot(p,this.v)-dv)+radius));
        continue;
      }
      if(short&&!feet&&[2,7,10].includes(g.body)){
        const margin=Math.min(29,.18*viewHeight);
        focal=Math.min(focal,(viewHeight*.5-margin)*d/Math.abs(dot(p,this.v)-dv));
      }
      focal=Math.min(focal,(feet ? .37 : .425)*w*d/(Math.abs(dot(p,this.u)-du)+radius),
        halfHeight*viewHeight*d/(Math.abs(dot(p,this.v)-dv)+radius));
    }
    this.focal=focal*this.zoom*(feet?1:handheld.scale);
    if(this.lastFocal!==this.focal||this.center.some((v,i)=>v!==this.lastCenter[i])){
      this.background=null;
      this.lastFocal=this.focal;
      this.lastCenter=this.center;
    }
    if(this.terrain!==frame.terrain){this.terrain=frame.terrain;this.background=null}
    // A flat illustration cannot represent a raised or slippery surface,
    // the overhead camera, or the close-up of foot contacts.
    const room=!options.raw&&!this.feet&&this.pitch<.38+handheld.lift*.4&&!frame.terrain?.blocks.length&&
      (!frame.terrain||frame.terrain.surface==='normal')?options.illustration:null;
    if(this.illustration!==room){this.illustration=room;this.background=null}
    if(!this.background||grid!==this.grid)this.background=backdrop(this,grid);
    this.grid=grid;
    ctx.drawImage(this.background,0,0,w,h);
    shadows(this,geometries);
    if(frame.waiting){
      ctx.save();
      for(const [id,load] of [[7,frame.right],[10,frame.left]]){
        if(!(load>0))continue;
        const p=this.project([frame.xpos[id*3],frame.xpos[id*3+1],0]);
        const pulse=Math.sin(Math.PI*Math.min(1,frame.t/1.35));
        ctx.globalAlpha=.24*pulse*Math.min(1,load/220);
        ctx.fillStyle='#00bdd6';
        const radius=p.scale*(.12+.05*pulse);
        ctx.beginPath();
        ctx.ellipse(p.x,p.y,radius,radius*Math.max(.06,this.eye[2]/p.depth),0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
    }
    this.fingers=null;
    if(this.backend==='WebGL2')drawRig(this.rig,this,frame,options);
    else if(options.raw)drawCapsules(this,geometries,options);
    else (this.drawHuman??=canvasHuman())(this,frame,options);
  }
}
