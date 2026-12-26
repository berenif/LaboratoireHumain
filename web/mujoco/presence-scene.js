import {Matrix4,Mesh,PerspectiveCamera,Scene,ShaderMaterial,SphereGeometry,Vector3,WebGLRenderer} from './vendor/three.module.min.js';
import {mannequin} from './mannequin.js';
import {humanSkins} from './human.js';
import {humanMaterial,softwareRendering} from './human-material.js';
import {canvasHuman} from './human-canvas.js';
import {PresenceRoom} from './presence-room.js';
import {phoneCamera} from './playroom.js';
import {drawContact} from './contact-feedback.js';
import {gloveFrame,drawSleeve,drawGlove} from './glove.js';
import {armCues,drawBadges,projectTargets} from './presence-field.js';
import {projectTouch} from './presence-touch.js';
import {dressToy,canvasToy,projectToy,showToy} from './presence-toy-view.js';
import {projectLight,drawLight} from './presence-firefly.js';

const distance=5;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

function renderer(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
  if(!gl)return null;
  const webgl=new WebGLRenderer({canvas:target,context:gl,alpha:true,antialias:false});
  const scene=new Scene(),camera=new PerspectiveCamera(24,1,.05,30);
  camera.up.set(0,0,1);
  const software=softwareRendering(gl);
  const human=humanSkins(humanMaterial(software));
  const ball=new Mesh(new SphereGeometry(1,48,32),new ShaderMaterial({
    vertexShader:`
      varying vec3 surface, local;
      void main(){
        surface=normalMatrix*normal;
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 surface, local;
      void main(){
        vec3 n=normalize(surface),light=normalize(vec3(-.72,.92,.57));
        float shade=smoothstep(-.72,1.,dot(n,light));
        float gloss=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),15.);
        float band=abs(local.z);
        float edge=max(.006,fwidth(band));
        float seam=1.-smoothstep(.043-edge,.043+edge,abs(band-.23));
        vec3 color=mix(vec3(.71,.18,.07),vec3(1.,.61,.14),shade);
        color=mix(color,vec3(1.,.94,.76)*(.53+.5*shade),seam);
        color+=vec3(.30,.26,.20)*gloss+vec3(.08,.063,.04)*max(0.,-n.y);
        color+=.15*pow(1.-clamp(n.z,0.,1.),3.);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  scene.add(human.mesh,ball);
  return {gl,target,scene,camera,webgl,human,ball,software};
}

// Limiter la passe 3D à la silhouette. Le décor ne requiert ni tampon
// de profondeur ni anticrénelage multisample sur toute la fenêtre.
function drawSkin(s,frame,bounds){
  const rig=s.rig,{target,webgl,camera,human}=rig;
  const {w,cy,focal,center,eye,pose,tier}=s;
  const [left,top,width,height]=bounds;
  const x=Math.floor(left),y=Math.floor(top);
  const pixels=rig.software&&pose.coat?[422000,310000,226000]:[1500000,810000,390000];
  const budget=s.inspectFur?Math.max(810000,pixels[tier]):pixels[tier];
  const k=Math.min(s.maxRatio,Math.sqrt(budget/(width*height)));
  const bw=Math.ceil(width*k/96)*96,bh=Math.ceil(height*k/96)*96;
  if(target.width!==bw||target.height!==bh)webgl.setSize(bw,bh,false);
  target.style.width=bw/k+'px';
  target.style.height=bh/k+'px';
  target.style.transform='translate('+x+'px,'+y+'px)';
  camera.position.fromArray(eye);
  camera.lookAt(...center);
  camera.fov=Math.atan(cy/focal)*360/Math.PI;
  camera.setViewOffset(w,2*cy,x+w/2-s.cx,y,bw/k,bh/k);
  human.update(pose,frame.morphology,pose.coat?!s.fineFur:tier>0);
  s.fingers=human.fingers;
  rig.ball.visible=!!s.ball;
  if(frame.toy||rig.prop)showToy(rig,s,frame);
  if(s.ball){
    const {point,anchor,radius}=frame.prop??frame.ball;
    rig.ball.position.fromArray(point);
    rig.ball.scale.setScalar(radius);
    rig.ball.quaternion.setFromUnitVectors(new Vector3(0,0,1),
      new Vector3().fromArray(anchor).sub(rig.ball.position).normalize());
  }
  webgl.render(rig.scene,camera);
}

function displayPose(frame){
  const pose=mannequin(frame);
  // Rotation autour de l'axe de l'avant-bras, au centre de la paume.
  // Les matrices de MuJoCo et les coordonnées de prise restent intactes.
  if(!pose.coat&&(frame.wrist?.angle||frame.wrist?.open)){
    const {body,angle}=frame.wrist;
    const hand=pose.matrices[body],pivot=new Vector3().setFromMatrixPosition(hand);
    const elbow=new Vector3().setFromMatrixPosition(pose.matrices[body-1]);
    const axis=pivot.clone().sub(elbow).normalize();
    hand.premultiply(new Matrix4().makeRotationAxis(axis,angle));
    if(frame.wrist.open){
      // La main est une sphère de contact. Ouvrir le poignet autour de
      // ce centre fixe pour présenter les doigts vers le haut.
      const bend=new Vector3(axis.y,-axis.x,0);
      if(bend.lengthSq()>1e-6){
        const tilt=Math.min(.99,Math.acos(clamp(axis.z,-1,1)))*frame.wrist.open;
        hand.premultiply(new Matrix4().makeRotationAxis(bend.normalize(),tilt));
      }
    }
    hand.setPosition(pivot);
  }
  return pose;
}

// Keep the toy beside the wider cheeks. Apply a single translation to
// the whole pendulum (including a target hoop), preserving its trajectory
// relative to the hook. Fade the padding as the walker leaves the toy.
function dressBall(scene,frame){
  if(!frame.ball||frame.morphology?.id!=='compact')return frame;
  const {ball,activity}=frame,{anchor,point}=ball;
  const dx=anchor[0]-scene.follow[0],dy=anchor[1]-scene.follow[1];
  const lateral=dx*scene.u[0]+dy*scene.u[1];
  const near=clamp((1.06-Math.hypot(dx,dy))/.45,0,1);
  const outward=.342*clamp(lateral/.22,-1,1);
  const shift=p=>p.map((x,i)=>i===2?x:x+near*(outward*scene.u[i]+.127*scene.back[i]));
  const prop={...ball,anchor:shift(anchor),point:shift(point)};
  const target=activity?.target,hoop=target?.hoop;
  if(!hoop)return {...frame,prop};
  return {...frame,prop,activity:{...activity,target:{...target,hoop:{...hoop,center:shift(hoop.center)}}}};
}

export class PresenceScene {
  room=new PresenceRoom();
  hands=[];
  constructor(canvas,controls,layer){
    this.canvas=canvas;
    this.controls=controls;
    this.handheld=phoneCamera(canvas.clientWidth,canvas.clientHeight);
    this.ctx=canvas.getContext('2d',{willReadFrequently:true});
    this.overlay=layer.getContext('2d');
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
  reset(place){
    this.recentHands=[];
    this.yaw=(place?.yaw??0)-.52;
    this.follow=place?[...place.feet]:[0,0];
    this.time=0;
    this.lastPaint=0;
    this.zoom=1;
    this.resetBallView();
  }
  // Le décalage d'un échange appartient à la balle suspendue. La place
  // réservée à sa course ne suit pas le prochain jouet sur le tapis.
  resetBallView(){
    this.playUntil=-Infinity;
    this.playView=0;
    this.playSide=1;
  }
  track(frame,axis,returning=false,playing=false,holdingBall=false,hand=13,game=false){
    const sign=hand===13?1:-1;
    const dt=frame.t-this.time;
    this.time=frame.t;
    // Suivre la direction des appuis, sans transmettre les oscillations
    // du torse ni les petits transferts de poids à la caméra.
    if(axis){
      const angle=Math.atan2(axis[1],axis[0])-this.yaw;
      const delta=Math.atan2(Math.sin(angle),Math.cos(angle));
      // Pendant le trajet du treuil, retrouver le trois-quarts qui
      // dégage la paume et la balle, même sur un écran très étroit.
      const face=returning||game;
      this.yaw+=(delta-(face?sign*.52:clamp(delta,-.52,.52)))*-Math.expm1(-dt/(face?.76:.22));
    }
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw);
    this.u=[-b,a,0];
    const [x,y,z]=frame.com;
    const drift=Math.hypot(x-this.follow[0],y-this.follow[1]);
    // Laisser 4 cm de jeu autour du dernier arrêt, où qu'il se trouve.
    const gain=(1-.04/Math.max(.04,drift))*-Math.expm1(-dt/.18);
    for(let i=0;i<2;i++)this.follow[i]+=(frame.com[i]-this.follow[i])*gain;
    // Au téléphone, préparer de la place à gauche avant l'impulsion.
    // Garder ce cadre d'un échange à l'autre, sans suivre chaque oscillation.
    if(playing)this.playUntil=frame.t+2.35;
    const active=frame.t<this.playUntil&&!returning&&!frame.grab;
    const size=this.size=frame.morphology?.id==='compact'?.80:1;
    const margin=this.span?clamp((.96-.5*this.w/this.span)/.35,0,1):0;
    // Ne pas faire glisser la balle sous un doigt immobile. Pendant la
    // prise, élargir le cadre uniquement si elle atteint le bord gauche.
    const keep=holdingBall&&(!playing||this.ball&&
      (sign===1?this.ball.x:this.w-this.ball.x)>this.ball.radius+16);
    const amount=keep?this.playView:active?margin:0;
    this.playView+=(amount-this.playView)*-Math.expm1(-dt/(active?.155:.41));
    if(Math.abs(this.playView-amount)<.001)this.playView=amount;
    // Le changement de côté se fait pendant le voyage du chariot. Après
    // le dernier renvoi, garder le côté du tir jusqu'au retour du cadre.
    if(!this.playView)this.playSide=sign;
    else if(game)this.playSide+=(sign-this.playSide)*-Math.expm1(-dt/.24);
    const offset=-this.playSide*.19*this.playView*size;
    this.center=[this.follow[0]+.035*a+offset*this.u[0],this.follow[1]+.035*b+offset*this.u[1],
      (size<1?.695:.817)-.54*Math.max(0,.68*size-z)];
    this.aim();
    return this.eye;
  }
  aim(){
    const pitch=.165+this.handheld.lift,cp=Math.cos(pitch),sp=Math.sin(pitch);
    const [x,y]=this.u;
    this.v=[-sp*y,sp*x,cp];
    this.back=[cp*y,-cp*x,sp];
    this.eye=this.center.map((v,i)=>v+distance*this.back[i]);
  }
  project(p,out={}){
    // Canvas reprojette chaque sommet du pelage. Le tampon fourni dans
    // ce seul cas évite une paire d'allocations par sommet et par image.
    const x=p[0]-this.center[0],y=p[1]-this.center[1],z=p[2]-this.center[2];
    const {back,u,v}=this;
    const depth=distance-(x*back[0]+y*back[1]+z*back[2]);
    const scale=this.focal/Math.max(.05,depth);
    out.x=this.cx+scale*(x*u[0]+y*u[1]+z*u[2]);
    out.y=this.cy-scale*(x*v[0]+y*v[1]+z*v[2]);
    out.depth=depth;
    out.scale=scale;
    return out;
  }
  floorAt(x,y){
    // Le + flotte juste au-dessus du disque. Le toucher doit déposer le
    // repère au centre du disque, même sur une vue très rasante.
    const cursor=this.activity?.target?.cursor,badge=this.cursor;
    if(cursor&&badge&&Math.hypot(x-badge.x,y-badge.y)<=17)return cursor.slice();
    // Rayon de la caméra en perspective, intersection avec z = 0.
    const ray=this.u.map((u,k)=>u*(x-this.cx)+this.v[k]*(this.cy-y)-this.back[k]*this.focal);
    if(ray[2]>=0||y<.56*this.h)return null;
    return [0,1].map(k=>this.eye[k]-this.eye[2]*ray[k]/ray[2]);
  }
  layout(){
    const {canvas}=this;
    if(this.w!==canvas.clientWidth||this.h!==canvas.clientHeight)this.reframe=true;
    const w=this.w=canvas.clientWidth,h=this.h=canvas.clientHeight;
    if(!w||!h)return;
    this.recentHands=[];
    this.handheld=phoneCamera(w,h);
    if(this.center)this.aim();
    this.dpr=devicePixelRatio;
    const controls=this.controls.getBoundingClientRect();
    this.corners=['atelier','journal'].map(id=>document.getElementById(id).getBoundingClientRect());
    this.gloveObstacles=[...this.corners,controls];
    const style=getComputedStyle(canvas);
    const inset=side=>parseFloat(style.getPropertyValue('--safe-'+side))||0;
    this.gloveArea={left:inset('left')+3,right:w-inset('right')-3,
      top:inset('top')+3,bottom:h-inset('bottom')-3};
    let top=Math.max(h*.035,inset('top')+8);
    // En jeu libre, le rappel et le texte peuvent apparaître entre deux
    // contacts. Cadrer sur la barre fixe et une ligne de message, mais
    // conserver l'encombrement réel de l'ensemble pour le gant.
    const play=this.controls.querySelector('#play-bar');
    const free=play.hidden||play.classList.contains('with-toy');
    const bar=free?this.controls.querySelector('#controls').getBoundingClientRect():controls;
    const side=bar.left>w*.64||free&&bar.left>=w/2+.26*h;
    this.toyEdge=w;
    if(free&&bar.left>w/2){
      const hint=getComputedStyle(this.controls.querySelector('#hint'));
      this.toyEdge=bar.right-Math.max(bar.width,parseFloat(hint.maxWidth)||0);
    }
    const reserve=free?parseFloat(getComputedStyle(this.controls).rowGap)
      +parseFloat(getComputedStyle(this.controls.querySelector('#prompt')).minHeight):0;
    // En paysage, la barre d'accueil reste sous les pieds même lorsque
    // les commandes sont décalées sur le côté.
    const bottom=side?Math.max(.055*h,inset('bottom')+8):Math.max(h*.1,h-bar.top+reserve+6);
    // Sur les écrans étroits, le bord intérieur de Souvenirs ou
    // d’Atelier peut passer devant une antenne. Réserver la place des
    // boutons dès le cadrage initial, sans suivre chaque hochement.
    const available=()=>Math.min((h-top-bottom)/2.19,w/1.42);
    const span=available();
    const crown=(h+top-bottom)/2-1.04*span;
    for(const button of this.corners){
      if(button.right<w/2-.32*span||button.left>w/2+.32*span)continue;
      if(button.bottom+6>crown)top=Math.max(top,button.bottom+6);
    }
    this.cy=this.restCy=(h+top-bottom)/2;
    this.floorLimit=h-bottom;
    this.span=available();
    const wall=Math.min(devicePixelRatio,2,Math.sqrt(3000000/(w*h)));
    // Réserver le sol sous les pieds quand les commandes sont empilées
    // en bas d'un petit écran. La limite reste fixe si le texte change.
    const base=side?.605:clamp(1-245/h,.36,Math.min(.605,.37+.25*w/h-.15*this.handheld.lift));
    this.room.resize(canvas,Math.round(w*wall),Math.round(h*wall),base,this.illustration);
    const layer=this.overlay.canvas;
    layer.width=Math.round(w*wall);
    layer.height=Math.round(h*wall);
    this.overlay.setTransform(layer.width/w,0,0,layer.height/h,0,0);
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
    const {w,h,pose}=this;
    this.cx=w/2;
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    const marker=frame.activity?.target;
    const floor=!!marker?.markers;
    const hoop=!!marker?.hoop;
    const narrow=this.span>.56*w;
    this.focal=distance*this.span/this.size*(1-.185*this.playView)*(floor?(narrow?.72:.90):hoop&&narrow?.80:1);
    this.cy=this.restCy;
    if(frame.toy&&this.toyEdge<w){
      // Le ballon peut monter aux deux extrémités du tapis. Dégager les
      // boutons du haut avant le lancer, sans recadrer sur sa trajectoire.
      const top=this.corners[0].bottom+6,bottom=this.gloveArea.bottom-5;
      this.cy=(top+bottom)/2;
      this.focal=distance*(bottom-top)/(2.19*this.size);
    }
    if(floor||hoop){
      // Conserver dans le cadre le curseur et le point à atteindre. Au
      // placement, inclure aussi les autres étapes, même en portrait.
      const goals=hoop?[marker.hoop.center]:
        (marker.placing?[...marker.markers,marker.cursor]:[marker.point]).map(q=>[...q,0]);
      const aiming=hoop&&frame.prop&&!frame.prop.reeling;
      const margin=aiming?.12:hoop?.15:marker.tiles?.21:.16;
      let horizontal=1,vertical=1;
      // Sur téléphone le cerceau est tout près du bord. Réserver sa
      // place à partir du crochet fixe, sinon la caméra annule presque
      // chaque petit déplacement du doigt en reculant du même côté.
      if(aiming){
        const {anchor,length}=frame.prop;
        const hook=this.project([anchor[0],anchor[1],anchor[2]-length]);
        if(hook.depth>.5)horizontal=Math.abs(hook.x-w/2)+.29*hook.scale;
      }
      for(const point of goals){
        const p=this.project(point);
        if(p.depth<.5)continue;
        horizontal=Math.max(horizontal,Math.abs(p.x-w/2)+margin*p.scale);
        vertical=Math.max(vertical,p.y-this.cy+margin*p.scale*.4);
      }
      this.focal*=Math.min(1,(w*.5-10)/horizontal,Math.max(1,this.floorLimit-this.cy-5)/vertical);
    }
    if(marker&&(floor||hoop||marker.hand)){
      // Sur un écran haut, le recul de la caméra ne doit pas faire
      // remonter les appuis et les dalles au-dessus de la plinthe.
      const base=this.project([...this.follow,0]);
      const aim=Math.min(.71*h,this.floorLimit-35);
      this.cy+=Math.max(0,aim-base.y);
    }
    const cy=this.cy;
    for(const g of pose.coat?.bounds??pose.geometries)for(const p of g.b?[g.a,g.b]:[g.a]){
      const {x,y,scale}=this.project(p);
      const r=(pose.coat?g.radius:g.radius+.058)*scale;
      left=Math.min(left,x-r);top=Math.min(top,y-r);
      right=Math.max(right,x+r);bottom=Math.max(bottom,y+r);
    }
    let fit=Math.min(1,.466*w/Math.max(w/2-left,right-w/2),.98*cy/(cy-top),.98*(h-cy)/(bottom-cy));
    // Retain a finger-width of breathing room around the hanging toy
    // in portrait. Use its fixed hook so swings do not pump the camera.
    if(frame.prop){
      const {anchor,point,radius}=frame.prop;
      const hook=this.project([anchor[0],anchor[1],point[2]]);
      const span=Math.abs(hook.x-w/2)+radius*hook.scale;
      if(span<.79*w)fit=Math.min(fit,(w/2-12)/span);
    }
    // Apply after the pendulum fit so the ball also clears the edge.
    fit*=this.handheld.scale;
    let toyExtent=0;
    if(frame.toy){
      // Cadre fixe pendant le lancer. Garder la place des deux côtés
      // sans poursuivre le ballon ni compenser le balancement du socle.
      // Inclure le rayon du ballon près des coins avant, où un ricochet
      // peut le déporter au-delà de la limite de la prise.
      const span=frame.toy.pivot?1.39:1.33;
      toyExtent=span*this.focal/(distance-.4);
      const width=this.toyEdge<w?this.toyEdge-this.gloveArea.left:w;
      fit=Math.min(fit,(width*.5-6)/toyExtent);
    }
    // Sur un écran court, les doigts tendus ne doivent pas passer sous
    // Atelier ou Souvenirs. Ne reculer que si la main rejoint un bouton.
    let lower=0;
    if(frame.wrist?.open){
      const p=this.project(pose.geometries.find(g=>g.body===frame.wrist.body).a);
      const x=w/2+fit*(p.x-w/2),r=Math.max(18,.09*p.scale);
      for(const button of this.corners){
        if(x+r<button.left||x-r>button.right||p.y-r>button.bottom+5)continue;
        const start=button.bottom+5;
        fit=Math.min(fit,Math.max(.5,(this.floorLimit-start)/(bottom-p.y+r)));
        lower=Math.max(lower,start-cy+fit*(cy-p.y+r));
      }
    }
    this.cy+=lower;
    const dt=frame.t-(this.lastPaint??0);
    this.lastPaint=frame.t;
    this.zoom=dt<0||this.reframe?fit:Math.min(fit,this.zoom+(fit-this.zoom)*-Math.expm1(-dt/.46));
    this.reframe=false;
    const z=this.zoom;
    this.focal*=z;
    // En paysage, cadrer le jeu à gauche de la colonne de commandes.
    // Même centre optique pour les deux rendus et les rayons du doigt.
    if(toyExtent)this.cx=Math.min(w/2,this.toyEdge-6-toyExtent*z);
    left=this.cx+(left-w/2)*z;
    right=this.cx+(right-w/2)*z;
    top=this.cy+(top-cy)*z;
    bottom=this.cy+(bottom-cy)*z;
    // Étendre le tampon de rendu à la balle, sans dézoomer pendant la
    // marche. Elle reste suspendue à son point de départ dans la pièce.
    this.ball=null;
    this.toy=null;
    if(frame.display){
      this.toy=projectToy(this,frame);
      for(const p of this.toy.parts){
        const r=p.radius*(frame.toy.pivot?1.34:1.8);
        left=Math.min(left,Math.max(0,p.x-r-5));
        right=Math.max(right,Math.min(w,p.x+r+5));
        top=Math.min(top,Math.max(0,p.y-r-5));
        bottom=Math.max(bottom,Math.min(h,p.y+r+5));
      }
    }else if(frame.ball){
      const p=this.project((frame.prop??frame.ball).point),r=p.scale*frame.ball.radius;
      if(p.depth>frame.ball.radius&&p.x+r>0&&p.x-r<w&&p.y+r>0&&p.y-r<h){
        this.ball={...p,radius:r};
        left=Math.min(left,Math.max(0,p.x-r-5));
        right=Math.max(right,Math.min(w,p.x+r+5));
        top=Math.min(top,Math.max(0,p.y-r-5));
        bottom=Math.max(bottom,Math.min(h,p.y+r+5));
      }
    }
    return [left,top,right-left,bottom-top];
  }
  render(frame,tier,fineFur=tier===0,paused=false,illustration=null){
    this.fineFur=fineFur;
    const useWebGL=this.rig&&!this.rig.gl.isContextLost();
    const changed=this.tier!==tier||this.useWebGL!==useWebGL||this.illustration!==illustration;
    this.illustration=illustration;
    this.useWebGL=useWebGL;
    this.tier=tier;
    if(changed||!this.w||!this.h||this.dpr!==devicePixelRatio)this.layout();
    if(!this.w||!this.h)return;
    // En pause, laisser les poils fins occuper deux pixels par point
    // CSS, même si les dernières images animées étaient sous-échantillonnées.
    this.inspectFur=paused&&fineFur&&frame.morphology?.id==='compact'&&devicePixelRatio>1;
    this.maxRatio=this.inspectFur?2:[2,1.65,1][tier];
    frame=frame.toy?dressToy(this,frame):dressBall(this,frame);
    this.activity=frame.activity;
    if(this.activity)this.armGuide=null;
    this.pose=displayPose(frame);
    const bounds=this.fit(frame);
    this.room.draw(this,frame);
    if(useWebGL){
      drawSkin(this,frame,bounds);
    }else{
      const behind=this.ball?.depth>distance;
      if(behind)this.drawBall();
      this.ctx.save();
      (this.drawHuman??=canvasHuman())(this,frame,{prop:this.toy?canvasToy:null});
      this.ctx.restore();
      if(!behind&&this.ball)this.drawBall();
    }
    Object.assign(this,projectTargets(this,frame));
    this.firefly=projectLight(this,frame);
    // Au sortir d'une poussée, à faible cadence, une paume peut avoir
    // traversé tout le doigt entre deux affichages. Garder brièvement la
    // trace réellement dessinée. Jamais de tolérance pendant un jeu.
    if(frame.bracing){
      this.recentHands=this.recentHands.filter(entry=>frame.t-entry.t<.26&&entry.t<frame.t).slice(-16);
      this.recentHands.push({t:frame.t,hands:this.hands});
    }else if(this.recentHands.length)this.recentHands=[];
  }
  // Le calque est au-dessus de la peau WebGL comme du dessin de secours.
  // Reprojeter la même capsule (le torse en a deux), jamais le doigt.
  contactPoint({kind,body,fraction,location,part},{geom,k}={}){
    if(kind==='ball')return this.ball;
    if(kind==='toy')return this.toy?.parts[part]??this.toy;
    if(location&&this.pose.coat)return projectTouch(this,body,location);
    if(kind==='hand'){
      const p=this.hands.find(h=>h.body===body);
      return {...p,radius:p.reach*p.scale};
    }
    const a=(body>=5?this.limbs:this.contacts).find(g=>geom!=null?g.geom===geom:g.body===body&&g.kind===kind);
    if(!a)return null;
    k??=fraction!=null?(fraction-a.from)/(a.to-a.from):.5;
    return {...a,x:a.x+k*(a.tip.x-a.x),y:a.y+k*(a.tip.y-a.y)};
  }
  drawFeedback(live,anchor,hint,discover){
    const c=this.overlay;
    if(this.marked)c.clearRect(0,0,this.w,this.h);
    this.feedback=null;
    if(!live?.pose)gloveFrame(this,null);
    const target=this.activity?.target;
    this.marked=!!(this.firefly||live||this.armGuide||hint?.kind||discover||target?.body!=null||target?.hands||this.badges?.length);
    if(!this.marked)return;
    drawBadges(this);
    if(this.firefly&&!live)drawLight(c,this.firefly);
    const face=this.contacts.find(g=>g.kind==='head');
    if(live){
      const point=this.contactPoint(live,anchor??{});
      if(!point)return;
      const {x,y,radius,scale}=point,{kind,body,load}=live;
      const force=Math.hypot(...load);
      // Composantes dans le plan de la caméra courante. Une pression
      // normale n'a pas de sens privilégié dans ce plan.
      const dx=dot(load,this.u)*scale/120,dy=-dot(load,this.v)*scale/120;
      const vector=kind!=='head'&&Math.hypot(dx,dy)>.1*force*scale/120;
      this.feedback={active:true,kind,body,x,y,radius,force,dx,dy,vector};
      if(live.pose){
        Object.assign(this.feedback,{pose:live.pose,scale});
        const glove=gloveFrame(this,{...this.feedback,motion:live.motion,localized:!!live.location},
          anchor,this.time*1000,this.gloveObstacles);
        Object.assign(this.feedback,{x:glove.x,y:glove.y});
        drawSleeve(c,glove);
        drawGlove(c,glove);
        return;
      }
      const pointer=body>=5||!body?anchor?.pointer:null;
      // À petite échelle, une main peut passer devant la poitrine et les
      // deux tenir dans le même anneau. Préciser la paume effectivement prise.
      const precise=kind==='hand'&&radius<10&&this.contacts.some(a=>
        a.kind==='torso'&&Math.hypot(a.x-x,a.y-y)<23+a.radius);
      const finger=anchor?.touch?anchor.pointer:null;
      drawContact(c,{...this.feedback,face,pointer,finger,precise,reserved:this.gloveObstacles});
      return;
    }
    const available=hit=>{
      const point=this.contactPoint(hit,hit);
      if(point)drawContact(c,{...point,kind:hit.kind,active:false,face});
    };
    const cues=armCues(this);
    for(const {x,y,part} of cues){
      drawContact(c,{...part,x,y,face,active:false});
      c.save();
      c.beginPath();c.arc(x,y,5,0,Math.PI*2);
      c.fillStyle='#ffcb53';c.fill();
      c.strokeStyle='#754820';c.lineWidth=2;c.stroke();
      c.strokeStyle='#fff9e6';c.lineWidth=1;c.stroke();
      c.restore();
    }
    if(cues.length)return;
    if(hint?.kind)available(hint);
    else if(target?.body!=null||target?.hands){
      const body=target.body;
      if(target.hands)for(const h of this.hands)available({kind:'hand',body:h.body});
      else if(body===0)available({kind:'ball'});
      else if([13,16].includes(body))available({kind:'hand',body});
      else if(body===2)available(face);
      else if(body===1)available({kind:'torso',body:1});
      else{
        const elbow=this.activity.id==='elbow';
        const part=this.limbs.find(a=>a.body===body&&(!elbow||a.kind==='upper'));
        if(part)available({...part,k:elbow?.86:.5});
      }
    }else if(discover){
      for(const {body} of this.hands)available({kind:'hand',body});
      available(face);
      // La main passe devant la poitrine à l'arrivée. Dégager son contour
      // en indiquant le bas du tronc, lui aussi sensible à la pression.
      available({kind:'torso',body:3});
      available({kind:this.toy?'toy':'ball'});
    }
  }
  drawBall(){
    const {ctx:c,ball:{x,y,radius:r}}=this;
    const light=c.createRadialGradient(x-.39*r,y-.5*r,.04*r,x,y,r);
    light.addColorStop(0,'#ffde8a');light.addColorStop(.32,'#ffa22d');
    light.addColorStop(.77,'#e66522');light.addColorStop(1,'#b9431a');
    c.save();
    c.fillStyle=light;
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    c.strokeStyle='#ffedbd';c.lineWidth=.083*r;
    for(const dy of [-.23,.23]){
      c.beginPath();
      c.ellipse(x,y+dy*r,r*.963,r*.12,0,0,Math.PI);
      c.stroke();
    }
    c.restore();
  }
}
