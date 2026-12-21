// Studio Z-up. The compact rig and the measured collision view share a camera.
import * as THREE from './vendor/three.module.min.js';
import {bodyMatrix,displayCom,mannequin} from './mannequin.js';
import {blockCenter,heightAt} from './terrain.js';
import {drawTerrain} from './terrain-view.js';

const TAU=2*Math.PI;
const V=(...xyz)=>new THREE.Vector3(...xyz);
const ZERO=[0,0,0], Z=[0,0,1];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const blue=0x2353cf, black=0x192539, steel=0x8190a8, ice=0xe1eafa, navy=0x0c2870;

class Shell {
  constructor(lod){this.lod=lod}
  positions=[];
  tints=[];
  indices=[];

  // Lathe in millimetres. Each profile row describes height, two radii,
  // optional offset along local X, and occlusion at an overlapping seam.
  loft(color,profile,origin=ZERO,axis=Z,sides=24,exponent=1){
    if(this.lod)sides=Math.max(6,Math.ceil(sides*.5));
    const W=V(...axis).normalize();
    const U=(Math.abs(W.x)>.95?V(0,1,0):V(1,0,0)).projectOnPlane(W).normalize();
    const B=V().crossVectors(W,U);
    const pow=x=>Math.sign(x)*Math.abs(x)**exponent;
    const c=[color>>16,(color>>8)&255,color&255];
    let row=0;
    for(const [z,rx,ry=rx,off=0,ao=1] of profile){
      const base=this.positions.length/3;
      for(let j=0;j<sides;j++){
        const a=TAU*j/sides,x=off+rx*pow(Math.cos(a)),y=ry*pow(Math.sin(a));
        this.positions.push((origin[0]+W.x*z+U.x*x+B.x*y)/1000,
          (origin[1]+W.y*z+U.y*x+B.y*y)/1000,(origin[2]+W.z*z+U.z*x+B.z*y)/1000);
        this.tints.push(c[0]*ao/255,c[1]*ao/255,c[2]*ao/255);
        if(row){
          const i=base+j,k=base+(j+1)%sides;
          this.indices.push(i-sides,k-sides,i,k-sides,k,i);
        }
      }
      row++;
    }
  }
  band(color,o,axis,r,lo,hi){
    if(this.lod)return this.loft(color,[[lo,0],[lo,r],[hi,r],[hi,0]],o,axis,14);
    const d=Math.min(2,(hi-lo)/3);
    this.loft(color,[[lo,0],[lo,r-d],[lo+d,r],[hi-d,r],[hi,r-d],[hi,0]],o,axis,14);
  }
  capsule(color,a,b,r){
    const dir=V(...b).sub(V(...a)),l=dir.length(),rows=[];
    const arcs=r<5?2:this.lod?3:5;
    for(let i=-arcs;i<=arcs;i++){
      const angle=Math.PI*i/(2*arcs);
      rows.push([(i>0?l:0)+r*Math.sin(angle),r*Math.cos(angle)]);
      if(i===0&&l)rows.push([l,r]);
    }
    this.loft(color,rows,a,l?dir.toArray():Z,r<5?8:l?24:16);
  }
  hinge(o,axis,r){
    this.capsule(black,o,o,r);
    for(const s of [-1,1]){
      const ax=axis.map(v=>s*v);
      this.band(steel,o,ax,.71*r,.62*r,.92*r);
      this.band(black,o,ax,.58*r,.9*r,1.01*r);
      this.band(ice,o,ax,.22*r,r,1.05*r);
    }
  }
  bake(){
    const geo=new THREE.BufferGeometry();
    geo.setIndex(this.indices);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    geo.setAttribute('tint',new THREE.Float32BufferAttribute(this.tints,3));
    geo.computeVertexNormals();
    return geo;
  }
}

// Sleeves start at the joint centre. The side-specific axes follow the two
// elbow, knee and ankle joint orientations.
function shell(id,expressive=false,lod=false){
  const m=new Shell(lod),s=id<=7||id===11||id===12||id===13?-1:1;
  const side=[0,s,0];
  switch(id){
    case 1:
      m.band(black,ZERO,Z,42,37,155);
      m.band(steel,ZERO,Z,44,84,98);
      m.band(black,ZERO,Z,52,-206,-138);
      m.loft(blue,[[-179,0],[-177,50,91,-7,.6],[-160,61,103,-7,.9],
        [-104,66,117,-5],[-10,84,150,0],[22,81,161,0],[44,73,159],
        [60,64,127],[74,47,63],[76,0]],ZERO,Z,32,.81);
      m.loft(ice,[[-157,62.5,105,-7],[-149,63.2,107,-6.6]],ZERO,Z,32,.81);
      // Small registration mark, matching the LH monogram on the toolbar.
      for(const [a,b] of [
        [[-13,6],[-13,-20]],[[-13,-20],[1,-20]],[[1,6],[1,-5]],
        [[1,-5],[13,-5]],[[13,6],[13,-20]],[[1,-13],[1,-13]]
      ])m.capsule(ice,[84,a[0],1.5*a[1]],[84,b[0],1.5*b[1]],3.2);
      break;
    case 2:
      m.loft(blue,[[-104,0],[-101,37,39,19,.58],[-83,58,56,12],[-40,81,81,4],
        [6,91,88],[40,85,81,-2],[67,66,64,-4],[83,45,43,-5],[92,21,21,-4],[93,0]],ZERO,Z,32,.90);
      if(expressive){
        // The visor is a rounded rectangle lofted forwards along X.
        const centre=[0,0,-6],front=[1,0,0];
        m.loft(steel,[[14,72,29],[22,86,36],[28,88,39],[32,84,36]],centre,front,48,.62);
        const start=m.positions.length/3;
        m.loft(black,[[22,78,32],[29,86,38],[38,87,41],[52,84,43],[69,78,43],
          [84,66,42],[94,53,40],[100,39,36],[103,22,25],[104,0,0]],centre,front,48,.58);
        m.visor=[start,m.positions.length/3];
      }else{
        m.loft(black,[[-39,20,47,42],[-24,47,78,43],[0,52,80,42],[13,50,72,41],[15,26,54,32]],ZERO,Z,32,.68);
        m.loft(ice,[[13,47,68,43],[18,46,68,43]],ZERO,Z,32,.7);
      }
      for(const j of [-1,1]){
        m.band(steel,[0,0,-12],[0,j,0],27,74,89);
        m.band(navy,[0,0,-12],[0,j,0],20,88,92);
      }
      break;
    case 3:
      // The waist sockets are visible when the chest rises or twists.
      m.loft(black,[[-120,0],[-120,42,68],[-92,51,84],[-40,55,93],[65,52,88],[94,48,68],[94,0]]);
      for(const z of [-75,-55,45,66])
        m.loft(steel,[[z,54,90],[z+5,55,93],[z+8,55,90]]);
      m.loft(blue,[[-53,43,78,0,.4],[-44,58,105,0,.7],[-18,65,112],[21,66,111],[39,58,104],[50,44,78,0,.5]],ZERO,Z,24,.82);
      break;
    case 4:
      m.loft(blue,[[-91,13,51,-13,.48],[-72,61,102,-14,.72],[-30,84,137,-13],
        [5,86,148,-11],[51,72,137,-9],[66,67,113,-7],[69,53,87,-6]],ZERO,Z,32,.84);
      m.loft(black,[[48,74,138,-10],[64,72,134,-9],[76,63,106,-6]],ZERO,Z,32,.84);
      break;
    case 5: case 8:
      m.hinge(ZERO,side,68);
      m.loft(blue,[[-218,33,32,0,.5],[-207,54,55,1,.78],[-190,61,61,3],[-132,73,69,2],
        [-82,79,73,-3],[-62,74,69,-4,.85],[-41,58,56,-2,.54],[-40,0]],ZERO,Z,28,.84);
      m.loft(ice,[[-197,59.5,60,2.2],[-190,62.4,62.4,3]],ZERO,Z,28,.84);
      break;
    case 6: case 9:
      m.hinge(ZERO,side,60);
      m.band(black,ZERO,Z,36,-220,-166);
      m.loft(blue,[[-194,31,31,0,.42],[-184,46,45,1,.8],[-148,54,53,-3],
        [-100,62,62,-6],[-71,65,64,-6],[-51,59,58,0,.95],[-37,45,45,0,.62],[-36,0]],ZERO,Z,28,.86);
      m.band(steel,ZERO,Z,41,-202,-190);
      m.loft(ice,[[-184,47.4,46.4,1],[-176,49.2,48.2,.1]],ZERO,Z,28,.86);
      break;
    case 7: case 10: {
      const shoe=[0,10*s,0];
      m.hinge([0,0,54],side,42);
      m.band(black,ZERO,Z,28,12,66);
      // The boot flares above the two original load-bearing capsules.
      m.capsule(black,[-70,20*s,0],[140,40*s,0],27);
      m.capsule(black,[-70,0,0],[140,-20*s,0],27);
      m.loft(black,[[-14,0],[-14,118,44,35,.6],[-8,134,59,35],[0,138,62,35],
        [11,137,61,35],[17,130,57,35],[17,0]],shoe,Z,40,.44);
      m.loft(steel,[[10,138,62,35],[15,135,60,35]],shoe,Z,40,.44);
      m.loft(blue,[[15,133,58,35,.76],[27,129,57,35],[40,115,53,30],[49,86,47,19],
        [58,56,41,3],[60,0]],shoe,Z,40,.49);
      break;
    }
    case 11: case 14: {
      const arm=[1,s,-1];
      m.hinge(ZERO,side,66);
      m.band(black,ZERO,arm,30,160,197);
      m.loft(blue,[[34,0],[42,46,46,0,.55],[64,59],[93,59],[147,51],[169,47],
        [181,36,36,0,.65],[182,0]],ZERO,arm,24,.87);
      m.loft(ice,[[151,52],[159,50]],ZERO,arm,24,.87);
      break;
    }
    case 12: case 15: {
      const forearm=[1,-s,1];
      m.hinge(ZERO,[0,-1,-s],50);
      m.loft(blue,[[27,0],[34,42,42,0,.62],[58,54],[93,55],[141,48],[157,44],
        [168,34,34,0,.56],[169,0]],ZERO,forearm,24,.85);
      m.band(black,ZERO,forearm,32,159,192);
      m.loft(ice,[[151,47],[159,44]],ZERO,forearm,24,.85);
      break;
    }
    case 13: case 16:
      m.capsule(blue,ZERO,ZERO,41);
      m.band(black,ZERO,side,22,32,40);
      m.band(ice,ZERO,side,12,39,42);
      break;
  }
  const geometry=m.bake();
  if(m.visor){
    // Map a 200 mm square over the glass. Leave (0,0) for the opaque shell.
    const p=geometry.getAttribute('position');
    const uv=new THREE.BufferAttribute(new Float32Array(2*p.count),2);
    for(let i=m.visor[0];i<m.visor[1];i++)uv.setXY(i,.5+p.getY(i)/.2,.5+p.getZ(i)/.2);
    geometry.setAttribute('uv',uv);
  }
  return geometry;
}


// The collision view is generated once from MuJoCo's actual capsule endpoints,
// transformed back into local body axes. The geometry is invariant during a run.
function collision(frame,id){
  const m=new Shell(),k=id*9;
  const local=p=>{
    const d=p.map((v,i)=>v-frame.xpos[3*id+i]),r=frame.xmat;
    return [0,1,2].map(j=>1000*(d[0]*r[k+j]+d[1]*r[k+3+j]+d[2]*r[k+6+j]));
  };
  for(const g of frame.geometries) if(g.body===id)
    m.capsule(id===7||id===10?black:blue,local(g.a),local(g.b),g.radius*1000);
  return m.bake();
}

// Studio light rig, camera-relative in view space. tint is authored in display
// values. The large softboxes and edge light are analytical, no environment map.
const vertexShader=`
  attribute vec3 tint;
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  #ifdef HELMET
    varying vec2 visor;
  #endif
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.0);
    eye=-p.xyz;
    n=normalMatrix*normal;
    c=tint;
    #ifdef HELMET
      visor=uv;
    #endif
    gl_Position=projectionMatrix*p;
  }
`;
const fragmentShader=`
  uniform float focus;
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  #ifdef HELMET
    varying vec2 visor;
    uniform vec3 expression;
    uniform vec4 reaction;
    float ink(float distanceToEdge){
      float aa=max(.02,.55*fwidth(distanceToEdge));
      return 1.-smoothstep(-aa,aa,distanceToEdge);
    }
    vec3 face(vec3 glass){
      float gaze=expression.x,open=expression.y,worry=expression.z;
      float surprise=reaction.x,ready=reaction.y*(1.-surprise),relief=reaction.z;
      vec2 p=(visor-.5)*200.-vec2(6.*gaze,-12.);
      vec2 q=vec2(abs(p.x)-31.,p.y);
      // Round startled eyes, a forward squint, then soft crescent lids.
      float lift=27.+3.*worry+5.*surprise-4.*ready-3.*relief;
      float slope=.28+.23*worry-.38*surprise-.49*ready-.25*relief;
      float brow=q.y-lift+slope*q.x+(.01+.011*surprise)*q.x*q.x;
      float arch=length(vec2(max(0.,abs(q.x)-13.),brow))-2.8;
      float smile=smoothstep(.35,.68,relief);
      float h=mix(2.,16.,open)*(1.-.65*smile);
      float curve=max(0.,1.-open)*(.02*q.x*q.x+2.)+smile*(.03*q.x*q.x-3.);
      float outline=length(vec2(q.x,q.y+curve)/vec2(14.5+3.5*surprise,h))-1.;
      vec2 pupil=vec2(p.x-sign(p.x)*31.-3.5*gaze,q.y-1.5-4.*reaction.w);
      pupil*=1.+.23*surprise;
      vec3 iris=mix(vec3(.36,.86,1.),vec3(.94,1.,1.),smoothstep(-15.,10.,q.y));
      vec3 core=mix(vec3(.015,.07,.17),vec3(.09,.42,.71),smoothstep(0.,9.,-pupil.y));
      core=mix(core,vec3(1.),ink(length(pupil-vec2(-3.,4.))-4.));
      core=mix(core,vec3(.9,1.,1.),ink(length(pupil-vec2(3.5,-5.))-1.8));
      iris=mix(iris,core,ink(length(pupil/vec2(9.5,11.6))-1.)*smoothstep(.2,.8,open)*(1.-smile));
      vec3 screen=glass*.56+vec3(.01,.12,.17)*exp(-1.6*max(0.,outline));
      screen=mix(screen,iris,ink(outline));
      return mix(screen,vec3(.65,.94,1.),ink(arch));
    }
  #endif
  void main(){
    vec3 N=normalize(n),V=normalize(eye);
    vec3 R=reflect(-V,N);
    float edge=pow(max(0.,1.0-abs(dot(N,V))),3.0);
    float key=clamp(dot(N,vec3(-.57,.79,.38)),0.0,1.0);
    float rim=max(dot(N,vec3(.85,.28,-.48)),0.0);
    float broad=pow(max(0.0,dot(R,vec3(-.69,.67,.27))),5.0);
    float strip=pow(max(0.0,dot(R,vec3(.87,.41,-.27))),14.0);
    float sheen=smoothstep(.70,.77,R.y)*(1.0-smoothstep(.83,.95,R.y))*.18;
    vec3 base=c;
    if(focus==1.0) base=mix(c,vec3(.14,.80,.99),.65);
    if(focus==2.0) base=mix(c,vec3(1.,.51,.10),.77);
    vec3 color=base*(.49+.62*key+.15*N.y+.18*rim)+vec3(.01,.015,.04);
    color+=vec3(.46,.51,.58)*(broad*.8+strip*.77+sheen+edge*.55);
    color+=vec3(.27,.40,.56)*pow(rim,2.0);
    color+=vec3(.08,.10,.13)*max(0.,-N.y);
    #ifdef HELMET
      if(expression.y>=0. && visor.x>0.)color=face(color);
    #endif
    gl_FragColor=vec4(color,1.);
  }
`;

function rig(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
  if(!gl)return null;
  const renderer=new THREE.WebGLRenderer({canvas:target,context:gl,alpha:true,antialias:false});
  renderer.setClearColor(0,0);
  const scene=new THREE.Scene();
  const segments=Array.from({length:16},(_,i)=>{
    const mesh=new THREE.Mesh(shell(i+1),new THREE.ShaderMaterial({
      defines:i===1?{HELMET:1}:{},
      vertexShader,fragmentShader,uniforms:{focus:{value:0},expression:{value:V()},reaction:{value:new THREE.Vector4()}}
    }));
    mesh.matrixAutoUpdate=false;
    mesh.userData.shell=mesh.geometry;
    if(i===1)mesh.userData.helmet=shell(2,true);
    scene.add(mesh);
    return mesh;
  });
  const camera=new THREE.PerspectiveCamera(26,1,.05,60);
  camera.up.set(0,0,1);
  // Crop the WebGL framebuffer to the moving subject, keeping the expensive
  // antialiasing local to it even on a large display or a software GPU.
  // Le dessin du sol est déjà dans le fond 2D. Dans le cadre WebGL du
  // mannequin, masquer aussi les membres qui passent derrière un obstacle.
  const masks=new THREE.Group();
  scene.add(masks);
  return {renderer,scene,segments,camera,target,gl,masks,box:new THREE.BoxGeometry(),
    depth:new THREE.MeshBasicMaterial({colorWrite:false})};
}

function drawRig(rig,stage,frame,{raw,hover,selected}){
  const {target,camera,renderer,scene,segments}=rig;
  const {w,h,eye,center,ctx,focal,pose}=stage;
  let minX=w,minY=h,maxX=0,maxY=0;
  for(const g of pose?.geometries??frame.geometries)for(const xyz of [g.a,g.b]){
    const {x,y,scale}=stage.project(xyz),rad=(g.radius+.055)*scale*1.14;
    minX=Math.min(minX,x-rad); minY=Math.min(minY,y-rad);
    maxX=Math.max(maxX,x+rad); maxY=Math.max(maxY,y+rad);
  }
  minX=Math.floor(Math.max(minX,0));minY=Math.floor(Math.max(minY,0));
  const width=Math.ceil(Math.min(maxX,w)-minX),height=Math.ceil(Math.min(maxY,h)-minY);
  if(width<=0||height<=0)return;
  // Bucket the backing resolution to avoid allocating a new depth buffer
  // for every small motion. View offsets stay in unrounded CSS coordinates.
  const scale=Math.min(stage.maxRatio,Math.sqrt([590000,305000,152000][stage.tier]/(width*height)));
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
  for(let i=1;i<=16;i++){
    const m=segments[i-1];
    if(m.userData.raw&&m.userData.body!==frame.morphology?.id){
      m.userData.raw.dispose();
      m.userData.raw=null;
    }
    m.userData.body=frame.morphology?.id;
    m.geometry=raw?(m.userData.raw??=collision(frame,i)):stage.tier===2?(m.userData.simple??=shell(i,false,true)):m.userData.shell;
    m.material.uniforms.focus.value=selected===i?2:hover===i?1:0;
    if(pose)m.matrix.copy(pose.matrices[i]);
    else bodyMatrix(m.matrix,frame,i);
    if(i===2){
      const eyes=m.material.uniforms.expression.value;
      if(pose?.expression){
        const {gaze,open,worry,surprise,anticipation,relief,liftEyes}=pose.expression;
        m.geometry=stage.tier===2?(m.userData.simpleHead??=shell(2,true,true)):m.userData.helmet;
        eyes.set(gaze,open,worry);
        m.material.uniforms.reaction.value.set(surprise,anticipation,relief,liftEyes);
      }else eyes.set(0,-1,0);
    }
    m.matrixWorldNeedsUpdate=true;
  }
  renderer.render(scene,camera);
  ctx.drawImage(target,minX,minY,bw/scale,bh/scale);
}

// Canvas fallback. Project a strip around the sphere and stop at its visible
// horizon, so the far eye disappears when the player looks over a shoulder.
function drawVisor(stage,head,{gaze,open,worry,surprise,anticipation,relief,liftEyes}){
  const {ctx}=stage,eye=V(...stage.eye).applyMatrix4(head.clone().invert());
  const azimuth=Math.atan2(eye.y,eye.x);
  const lo=Math.max(-1.32,azimuth-Math.PI/2),hi=Math.min(1.32,azimuth+Math.PI/2);
  if(lo>=hi)return;
  const project=(angle,z)=>{
    const radius=Math.sqrt(.09**2-z*z);
    return stage.project(V(radius*Math.cos(angle),radius*Math.sin(angle),z).applyMatrix4(head).toArray());
  };
  ctx.save();
  ctx.beginPath();
  for(const sign of [1,-1])for(let i=0;i<=16;i++){
    const a=lo+(hi-lo)*(sign>0?i:16-i)/16;
    const p=project(a,sign*(.04-.012*(a/1.32)**8)-.006);
    ctx.lineTo(p.x,p.y);
  }
  ctx.fillStyle='#101e32';ctx.fill();ctx.clip();
  for(const sign of [-1,1]){
    const a=sign*.35+.07*gaze;
    if(a<=lo||a>=hi)continue;
    const o=project(a,-.012),u=project(a+.15,-.012),v=project(a,.004);
    ctx.save();
    ctx.transform(u.x-o.x,u.y-o.y,v.x-o.x,v.y-o.y,o.x,o.y);
    ctx.strokeStyle=ctx.fillStyle='#a5efff';ctx.lineWidth=.34;
    const ready=anticipation*(1-surprise);
    const top=1.64+.16*worry+.3*surprise-.25*ready-.2*relief;
    const slope=.24+.2*worry-.33*surprise-.43*ready-.22*relief;
    ctx.beginPath();ctx.moveTo(-sign,top+slope);
    ctx.quadraticCurveTo(0,top+.22+.26*surprise,sign,top-slope);ctx.stroke();
    const smile=THREE.MathUtils.smoothstep(relief,.35,.68);
    const h=(.14+.86*open)*(1-.65*smile);
    ctx.beginPath();
    for(let i=0;i<=32;i++){
      const angle=TAU*i/32,x=Math.cos(angle);
      ctx.lineTo((1+.24*surprise)*x,h*Math.sin(angle)+smile*(.15-.52*x*x));
    }
    ctx.fill();ctx.clip();
    if(open>.45){
      ctx.globalAlpha=1-smile;
      ctx.translate(.24*gaze,.09+.25*liftEyes);
      const size=1/(1+.23*surprise);
      ctx.scale(size,size);
      ctx.fillStyle='#122952';ctx.beginPath();ctx.ellipse(0,0,.65,.72,0,0,TAU);ctx.fill();
      ctx.fillStyle='white';ctx.beginPath();ctx.arc(-.2,.22,.27,0,TAU);ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// Painter order is an approximation in this fallback only.
function drawCapsules(stage,geometries,{hover,selected}){
  const {ctx,pose}=stage;
  if(pose){
    // Keep the neck, spine and shoulder joints connected behind the
    // capsules, including at the highest point of a step.
    const scale=stage.project(pose.com).scale;
    ctx.strokeStyle='#253654';
    for(const [width,...ids] of [[.10,2,1,3,4],[.076,11,1,14]]){
      ctx.beginPath();
      for(const id of ids){
        const p=stage.project(V().setFromMatrixPosition(pose.matrices[id]).toArray());
        ctx.lineTo(p.x,p.y);
      }
      ctx.lineWidth=width*scale;ctx.stroke();
    }
  }
  const parts=geometries.map(g=>{
    const a=stage.project(g.a),b=stage.project(g.b);
    return {a,b,id:g.body,r:g.radius*(a.scale+b.scale)*.5,d:a.depth+b.depth};
  }).sort((a,b)=>b.d-a.d);
  ctx.lineCap='round';
  for(const {a,b,id,r} of parts){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const ux=len?dy/len:1,uy=len?-dx/len:0;
    const g=ctx.createLinearGradient(a.x-ux*r,a.y-uy*r,a.x+ux*r,a.y+uy*r);
    const colors=id===selected?['#aa4800','#ff9338','#ffd9a8']:
      id===hover?['#0063a2','#00a4de','#b9efff']:
      id===7||id===10?['#142039','#394763','#8d9bb4']:
      ['#102d79','#2353cf','#7eacff'];
    for(const [t,i] of [[0,0],[.4,1],[.78,2],[1,1]])g.addColorStop(t,colors[i]);
    ctx.strokeStyle=g;ctx.lineWidth=r*2;ctx.beginPath();
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x+.001,b.y);ctx.stroke();
    if(pose?.expression&&id===2)drawVisor(stage,pose.matrices[2],pose.expression);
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
  const grad=ctx.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#e6ecf4');
  grad.addColorStop(.38,'#f1f5fa');
  grad.addColorStop(1,terrain?.surface==='ice'?'#abd8f3':terrain?.surface==='slick'?'#c5dee9':'#dbe4f0');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  const sky=ctx.createRadialGradient(w*.5,h*.47,0,w*.5,h*.47,h*.8);
  sky.addColorStop(0,'rgba(255,255,255,.62)');
  sky.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const finish=()=>{
    drawTerrain(ctx,terrain,p=>stage.project(p),stage.eye,grid);
    return layer;
  };
  if(!grid)return finish();
  // Follow long runs with a window of world-space grid lines. Only the
  // visible range and the fade move with the camera, never the markings.
  const [cx,cy]=stage.center;
  const ground=stage.project([cx,cy,base]);
  const fog=ctx.createRadialGradient(ground.x,ground.y,0,ground.x,ground.y,Math.max(h*.7,w*.52));
  fog.addColorStop(0,'rgba(79,106,142,.31)');
  fog.addColorStop(.82,'rgba(79,106,142,.12)');
  fog.addColorStop(1,'rgba(79,106,142,.06)');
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
  if(horizon+h*.65>0){
    const haze=ctx.createLinearGradient(0,horizon,0,horizon+h*.65);
    haze.addColorStop(0,'#f1f5fa');
    haze.addColorStop(.15,'rgba(241,245,250,.92)');
    haze.addColorStop(1,'rgba(241,245,250,0)');
    ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
  }
  // The starting circle stays at the world origin, even after a turn.
  if(terrain?.blocks.length||dot(eye,back)<.9)return finish();
  const polar=(r,a)=>stage.project([r*Math.cos(a),r*Math.sin(a),0]);
  for(const radius of [.71,.81]){
    ctx.beginPath();
    for(let i=0;i<=240;i++){
      const p=polar(radius,TAU*i/240);ctx.lineTo(p.x,p.y);
    }
    ctx.lineWidth=radius>.75?1.1:.7;
    ctx.strokeStyle='rgba(77,107,153,.42)';ctx.stroke();
    if(radius>.75){
      ctx.fillStyle='rgba(210,223,246,.13)';ctx.fill();
    }
  }
  ctx.strokeStyle='rgba(68,95,142,.53)';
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
      console.warn('WebGL indisponible, projection des capsules en 2D.',error);
      this.rig=null;
    }
    // The camera follows the walker, so the floor is repainted every frame.
    // Avoid sending hundreds of short grid strokes through a software GPU.
    // Keep hardware acceleration for the figure and the main canvas.
    const gl=this.rig?.gl,info=gl?.getExtension('WEBGL_debug_renderer_info');
    const software=!!info&&/swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    this.floorContext=this.floor.getContext('2d',{willReadFrequently:software});
    this.reset();
  }
  get camera(){return {yaw:this.yaw,pitch:this.pitch,zoom:this.zoom,pan:[...this.shift],feet:this.feet};}
  restore({yaw,pitch,zoom,pan,feet}){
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
    this.feet=view==='feet';
    if(view==='course'){
      this.yaw=-.48;this.pitch=.31;this.zoom=.84;
      this.shift=[.28,0,-.06];this.background=null;
      return;
    }
    this.yaw=view==='front'?Math.PI/2:view==='iso'||this.feet ? .94 : view==='left' ? Math.PI : 0;
    this.pitch=view==='top'?Math.PI/2-.0001:this.feet ? .44:view==='iso' ? .185:.045;
    this.zoom=1;
    this.shift=[0,0,0];
    this.background=null;
  }
  orbit(dx,dy){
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
    this.maxRatio=[2,1.5,1][this.tier];
    const ratio=Math.min(devicePixelRatio,this.maxRatio,Math.sqrt(3000000/(w*h)));
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
      ctx.setTransform(width/w,0,0,height/h,0,0);
      this.background=null;
    }
    this.w=w;this.h=h;
    this.u=this.right;this.v=this.up;
    const cp=Math.cos(this.pitch);
    this.back=[cp*this.u[1],-cp*this.u[0],Math.sin(this.pitch)];
    // Keep the grid still during quiet stance. Outside the central zone,
    // follow the mass and fit all projected endpoints (also in replay).
    // Manual pan/zoom are offsets from this framing, never pose changes.
    const com=options.raw?frame.com:displayCom(frame);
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
    const centerZ=base+(options.raw ? .837-.67*Math.max(0,.68-cz+base) : .67-.67*Math.max(0,.48-cz+base));
    const center=feet?feet.center:[offset+follow*cx,follow*cy,centerZ];
    this.center=center.map((v,i)=>v+this.shift[i]);
    this.eye=this.center.map((v,i)=>v+5*this.back[i]);
    this.pose=options.raw?null:mannequin(frame,{expressive:options.expressive,eye:this.eye,com});
    const geometries=this.pose?.geometries??frame.geometries;
    // Fit the lower edge of the body above the load display. Reuse the
    // natural margin on tall screens and keep one projection for picking,
    // the floor, the contact markers and both body renderers.
    const halfHeight=feet ? .32 : .435;
    const viewHeight=clamp((h-(options.bottomSpace||0))/(.5+halfHeight),h*.8,h);
    if(viewHeight!==this.viewHeight)this.background=null;
    this.viewHeight=viewHeight;
    let focal=feet?5*Math.min(viewHeight/.58,w/.80):5*Math.min(viewHeight/(this.pose?1.94:2.245),w/1.26);
    const du=dot(center,this.u),dv=dot(center,this.v),depth=5+dot(center,this.back);
    for(const g of feet?feet.soles:geometries)for(const p of [g.a,g.b]){
      const d=depth-dot(p,this.back);
      focal=Math.min(focal,(feet ? .37 : .425)*w*d/(Math.abs(dot(p,this.u)-du)+g.radius),
        halfHeight*viewHeight*d/(Math.abs(dot(p,this.v)-dv)+g.radius));
    }
    this.focal=focal*this.zoom;
    if(this.lastFocal!==this.focal||this.center.some((v,i)=>v!==this.lastCenter[i])){
      this.background=null;
      this.lastFocal=this.focal;
      this.lastCenter=this.center;
    }
    if(this.terrain!==frame.terrain){this.terrain=frame.terrain;this.background=null}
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
    if(this.backend==='WebGL2')drawRig(this.rig,this,frame,options);
    else drawCapsules(this,geometries,options);
  }
}
