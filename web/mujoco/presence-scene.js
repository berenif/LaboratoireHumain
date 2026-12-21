import {Matrix4,PerspectiveCamera,Scene,ShaderMaterial,Vector3,WebGLRenderer} from './vendor/three.module.min.js';
import {mannequin} from './mannequin.js';
import {humanGeometry} from './human.js';
import {humanRig} from './human-rig.js';
import {canvasHuman} from './human-canvas.js';
import {PresenceRoom} from './presence-room.js';

const distance=5,pitch=.165,cp=Math.cos(pitch),sp=Math.sin(pitch);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// Décliner seulement les tons de peau sur notre propre copie de la surface.
// Conserver les yeux, la bouche, les taches de rousseur et les antennes.
function blueSkin(simple){
  const g=humanGeometry(simple),t=g.attributes.tint;
  for(let i=0;i<t.count;i++){
    const r=t.getX(i),v=t.getY(i),b=t.getZ(i);
    if(v<=r||b<.58*v||v<.78*b)continue;
    const light=clamp((r/v-.26)*2,0,1),shade=v/(.80+.16*light);
    t.setXYZ(i,shade*(.175+.46*light),shade*(.49+.34*light),shade*(.89+.10*light));
  }
  return g;
}

const vertexShader=`
  #include <skinning_pars_vertex>
  attribute vec3 tint;
  varying vec3 base, surface, eye;
  varying float height;
  void main(){
    mat4 skin=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y);
    vec4 world=skin*vec4(position,1.);
    height=world.z=max(world.z,0.);
    vec4 view=modelViewMatrix*world;
    eye=-view.xyz;
    surface=normalMatrix*mat3(skin)*normal;
    base=tint;
    gl_Position=projectionMatrix*view;
  }
`;

// Un grand reflet doux du jour, une lisière satinée, un peu de lumière
// chaude renvoyée par le sol. La palette du maillage est déjà en sRGB.
const fragmentShader=`
  varying vec3 base, surface, eye;
  varying float height;
  void main(){
    vec3 n=normalize(surface), v=normalize(eye);
    vec3 light=normalize(vec3(-.84,.77,.44));
    float key=smoothstep(-.48,1.,dot(n,light));
    float gloss=pow(max(0.,dot(n,normalize(light+v))),16.);
    float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
    float fill=max(0.,dot(n,vec3(.79,.28,-.48)));
    float value=max(base.r,max(base.g,base.b));
    vec3 color=base*mix(vec3(.48,.54,.67),vec3(1.15,1.14,1.07),key);
    color+=value*(vec3(.20,.19,.175)*gloss+vec3(.115,.085,.056)*max(0.,-n.y));
    color+=value*(vec3(.20,.24,.29)*fill*fill+vec3(.33,.31,.25)*edge*(.29+key));
    color*=mix(.48,1.,smoothstep(-.012,.05,height));
    gl_FragColor=vec4(color,1.);
  }
`;

function renderer(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)return null;
  const webgl=new WebGLRenderer({canvas:target,context:gl,alpha:true,antialias:true});
  const scene=new Scene(),camera=new PerspectiveCamera(24,1,.05,30);
  camera.up.set(0,0,1);
  const detailed=blueSkin(false);
  const human=humanRig(detailed,new ShaderMaterial({vertexShader,fragmentShader}));
  scene.add(human.mesh);
  return {gl,target,scene,camera,webgl,human,detailed};
}

// Limiter la passe 3D à la silhouette. Le décor ne requiert ni tampon
// de profondeur ni anticrénelage multisample sur toute la fenêtre.
function drawSkin(s,frame,bounds){
  const rig=s.rig,{target,webgl,camera,human}=rig;
  const {w,cy,focal,center,eye,pose,tier}=s;
  const [left,top,width,height]=bounds;
  const x=Math.floor(left),y=Math.floor(top);
  const k=Math.min(s.maxRatio,Math.sqrt([1500000,810000,390000][tier]/(width*height)));
  const bw=Math.ceil(width*k/96)*96,bh=Math.ceil(height*k/96)*96;
  if(target.width!==bw||target.height!==bh)webgl.setSize(bw,bh,false);
  target.style.width=bw/k+'px';
  target.style.height=bh/k+'px';
  target.style.transform='translate('+x+'px,'+y+'px)';
  camera.position.fromArray(eye);
  camera.lookAt(...center);
  camera.fov=Math.atan(cy/focal)*360/Math.PI;
  camera.setViewOffset(w,2*cy,x,y,bw/k,bh/k);
  human.mesh.geometry=tier===2?(rig.simple??=blueSkin(true)):rig.detailed;
  human.update(pose,frame.morphology);
  s.fingers=human.fingers;
  webgl.render(rig.scene,camera);
}

function displayPose(frame){
  const pose=mannequin(frame);
  // Rotation autour de l'axe de l'avant-bras, au centre de la paume.
  // Les matrices de MuJoCo et les coordonnées de prise restent intactes.
  if(frame.wrist?.angle){
    const {body,angle}=frame.wrist;
    const hand=pose.matrices[body],pivot=new Vector3().setFromMatrixPosition(hand);
    const elbow=new Vector3().setFromMatrixPosition(pose.matrices[body-1]);
    const axis=pivot.clone().sub(elbow).normalize();
    hand.premultiply(new Matrix4().makeRotationAxis(axis,angle)).setPosition(pivot);
  }
  return pose;
}

export class PresenceScene {
  room=new PresenceRoom();
  hands=[];
  constructor(canvas,controls){
    this.canvas=canvas;
    this.controls=controls;
    this.ctx=canvas.getContext('2d',{willReadFrequently:true});
    try{
      this.rig=renderer();
      if(this.rig){
        this.rig.target.setAttribute('aria-hidden','true');
        canvas.after(this.rig.target);
      }
    }
    catch(error){console.warn('Rendu en 2D.',error)}
    this.reset();
  }
  reset(){
    this.yaw=-.52;
    this.follow=[0,0];
    this.time=0;
    this.zoom=1;
  }
  track(frame,axis){
    const dt=frame.t-this.time;
    this.time=frame.t;
    // Suivre la direction des appuis, sans transmettre les oscillations
    // du torse ni les petits transferts de poids à la caméra.
    if(axis){
      const angle=Math.atan2(axis[1],axis[0])-this.yaw;
      const delta=Math.atan2(Math.sin(angle),Math.cos(angle));
      this.yaw+=(delta-clamp(delta,-.52,.52))*-Math.expm1(-dt/.22);
    }
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw);
    this.u=[-b,a,0];
    this.v=[-sp*a,-sp*b,cp];
    this.back=[cp*a,cp*b,sp];
    const [x,y,z]=frame.com;
    const drift=Math.hypot(x-this.follow[0],y-this.follow[1]);
    // Laisser 4 cm de jeu autour du dernier arrêt, où qu'il se trouve.
    const gain=(1-.04/Math.max(.04,drift))*-Math.expm1(-dt/.18);
    for(let i=0;i<2;i++)this.follow[i]+=(frame.com[i]-this.follow[i])*gain;
    this.center=[this.follow[0]+.035*a,this.follow[1]+.035*b,.817-.54*Math.max(0,.68-z)];
    this.eye=this.center.map((v,i)=>v+distance*this.back[i]);
    return this.eye;
  }
  project(p){
    const v=[p[0]-this.center[0],p[1]-this.center[1],p[2]-this.center[2]];
    const depth=distance-dot(v,this.back);
    const scale=this.focal/Math.max(.05,depth);
    return {x:this.w/2+scale*dot(v,this.u),y:this.cy-scale*dot(v,this.v),depth,scale};
  }
  layout(){
    const {canvas}=this;
    const w=this.w=canvas.clientWidth,h=this.h=canvas.clientHeight;
    if(!w||!h)return;
    this.dpr=devicePixelRatio;
    const controls=this.controls.getBoundingClientRect();
    const style=getComputedStyle(canvas);
    const inset=side=>parseFloat(style.getPropertyValue('--safe-'+side))||0;
    const top=Math.max(h*.035,inset('top')+8);
    // En paysage, la barre d'accueil reste sous les pieds même lorsque
    // les commandes sont décalées sur le côté.
    const bottom=controls.left>w*.64?Math.max(.055*h,inset('bottom')+8):Math.max(h*.1,h-controls.top+6);
    this.cy=(h+top-bottom)/2;
    this.span=Math.min((h-top-bottom)/1.84,w/.96);
    const wall=Math.min(devicePixelRatio,2,Math.sqrt(3000000/(w*h)));
    this.room.resize(canvas,Math.round(w*wall),Math.round(h*wall));
    // Garder le détail de l'enduit fixe. Sur les appareils lents, limiter
    // la surface repeinte pour les ombres, sauf si elle porte aussi le corps.
    const ratio=this.useWebGL
      ?Math.min(wall,[2,1.5,1][this.tier],Math.sqrt([3000000,1200000,400000][this.tier]/(w*h)))
      :wall;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
      this.ctx.setTransform(width/w,0,0,height/h,0,0);
    }
  }
  fit(frame){
    const {w,h,cy,pose}=this;
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    this.focal=distance*this.span;
    for(const g of pose.geometries)for(const p of [g.a,g.b]){
      const {x,y,scale}=this.project(p);
      const r=(g.body===2?.205:g.radius+.058)*scale;
      left=Math.min(left,x-r);top=Math.min(top,y-r);
      right=Math.max(right,x+r);bottom=Math.max(bottom,y+r);
    }
    const fit=Math.min(1,.466*w/Math.max(w/2-left,right-w/2),.98*cy/(cy-top),.98*(h-cy)/(bottom-cy));
    const dt=frame.t-(this.lastPaint??0);
    this.lastPaint=frame.t;
    this.zoom=dt<=0?fit:Math.min(fit,this.zoom+(fit-this.zoom)*-Math.expm1(-dt/.46));
    const z=this.zoom;
    this.focal*=z;
    return [w/2+(left-w/2)*z,cy+(top-cy)*z,(right-left)*z,(bottom-top)*z];
  }
  render(frame,tier){
    const useWebGL=this.rig&&!this.rig.gl.isContextLost();
    const changed=this.tier!==tier||this.useWebGL!==useWebGL;
    this.useWebGL=useWebGL;
    this.tier=tier;
    if(changed||!this.w||!this.h||this.dpr!==devicePixelRatio)this.layout();
    if(!this.w||!this.h)return;
    this.maxRatio=[2,1.65,1][tier];
    this.pose=displayPose(frame);
    const bounds=this.fit(frame);
    this.room.draw(this);
    if(useWebGL){
      if(this.canvas.style.filter)this.canvas.style.filter='';
      drawSkin(this,frame,bounds);
    }else{
      const tint='hue-rotate(52deg) saturate(130%) brightness(92%)';
      this.ctx.save();
      if('filter' in this.ctx)this.ctx.filter=tint;
      else this.canvas.style.filter=tint;
      (this.drawHuman??=canvasHuman())(this,frame,{});
      this.ctx.restore();
    }
    this.hands=this.pose.geometries.filter(g=>g.body===13||g.body===16)
      .map(g=>({body:g.body,...this.project(g.a),tip:this.project(this.fingers[g.body])}));
  }
}
