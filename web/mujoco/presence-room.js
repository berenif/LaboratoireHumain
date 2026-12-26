import {paintRoom,mat} from './playroom.js';
import {drawField} from './presence-field.js';

// Le décor lointain est peint une fois par format. L'empreinte du cercle,
// les appuis et les ombres sont reprojetés en mètres à chaque image.
function layer(width,height=width){
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  return c;
}

function gradient(g,...stops){
  for(const [at,color] of stops)g.addColorStop(at,color);
  return g;
}

// Plusieurs grains de chaux superposés. Un générateur local garde la même
// matière au redimensionnement, indépendamment des choix du personnage.
function plaster(){
  const tile=layer(512),ctx=tile.getContext('2d');
  ctx.fillStyle='#808080';ctx.fillRect(0,0,512,512);
  let seed=127;
  for(const n of [8,16,32,64,128,256,512]){
    const src=layer(n+1),c=src.getContext('2d'),image=c.createImageData(n,n);
    for(let i=0;i<image.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      image.data[i]=image.data[i+1]=image.data[i+2]=seed>>>24;
      image.data[i+3]=255;
    }
    c.putImageData(image,0,0);
    c.drawImage(src,0,0,n,1,0,n,n,1);
    c.drawImage(src,0,0,1,n+1,n,0,1,n+1);
    ctx.globalAlpha=n===512?.31:.21;
    ctx.drawImage(src,0,0,512+512/n,512+512/n);
  }
  return tile;
}

function backdrop(w,h,tile,corner,illustration){
  const canvas=layer(w,h),c=canvas.getContext('2d',{willReadFrequently:true});
  if(illustration){
    paintRoom(c,illustration,w,h,corner(0));
    return canvas;
  }
  const half=w/(2*h);
  c.translate(w/2,0);
  c.scale(h,h);
  function wash(fill){
    c.fillStyle=fill;
    c.fillRect(-half,0,2*half,1);
  }
  function ground(){
    c.beginPath();
    c.moveTo(-half,corner(-half));c.lineTo(half,corner(half));
    c.lineTo(half,1);c.lineTo(-half,1);c.closePath();
  }
  wash(gradient(c.createLinearGradient(-.68,.04,.69,.19),
    [0,'#e6d8c6'],[.47,'#ddcdb9'],[1,'#c7b59f']));
  wash(gradient(c.createRadialGradient(-.21,.38,0,-.21,.38,.86),
    [0,'#fff5dc88'],[.56,'#ffeaca43'],[1,'#fff0d600']));
  // Lumière réfléchie du sol minéral et occlusion à la jonction.
  const atBase=()=>c.createLinearGradient(0,corner(0),.034,corner(0)+1);
  wash(gradient(c.createLinearGradient(0,corner(0),-.034,corner(0)-1),
    [0,'#7d5c3c4d'],[.008,'#815f4033'],[.045,'#a5846015'],[.154,'#bc9e7a00']));
  c.save();
  ground();
  c.clip();
  wash(gradient(atBase(),[0,'#b29b82'],[.006,'#cbb49a'],[.075,'#d7c2a9'],[.37,'#e0cdb8']));
  wash(gradient(c.createLinearGradient(-.6,.68,.67,.95),[0,'#fff0cd5e'],[.55,'#ffecce26'],[1,'#81634e29']));
  c.restore();

  // Grande baie hors champ à gauche. Couper les côtés des vitres à leur
  // intersection avec le sol avant de rabattre le reste vers nous.
  // Sans filtre Canvas, l'interpolation d'un petit masque adoucit les bords.
  const resolution='filter' in c?480:28;
  const light=layer(Math.ceil((2*half+.2)*resolution),Math.ceil(resolution*1.2));
  const l=light.getContext('2d');
  l.translate(light.width/2,resolution*.1);
  l.scale(resolution,resolution);
  function pane(left,right,top,bottom){
    const along=(x,y)=>[x,y+.39*x];
    const points=[along(left,top),along(right,top),along(right,bottom),along(left,bottom)];
    l.beginPath();
    for(let i=0;i<4;i++){
      const [x,y]=points[i],[nextX,nextY]=points[(i+1)%4];
      const d=y-corner(x),end=nextY-corner(nextX);
      l.lineTo(x-1.75*Math.max(0,d),y-.47*Math.max(0,d));
      if(d*end<0){
        const cross=x+(nextX-x)*d/(d-end);
        l.lineTo(cross,corner(cross));
      }
    }
    l.fill();
  }
  l.fillStyle='#fff9e7';
  for(const [a,b] of [[-1.14,-.452],[-.41,.226]]){
    pane(a,b,-.32,.254);
    pane(a,b,.306,.992);
  }
  c.save();
  c.resetTransform();
  c.globalAlpha=.64;
  if('filter' in c)c.filter='blur('+Math.max(3,.017*h)+'px)';
  c.drawImage(light,-.1*h,-.1*h,w+.2*h,1.2*h);
  c.restore();
  wash(gradient(c.createRadialGradient(-.57,.49,.01,-.57,.49,.99),
    [0,'#fffcec72'],[.65,'#fff3d91a'],[1,'#fff0d600']));
  wash(gradient(c.createRadialGradient(0,.39,.39,0,.39,Math.max(.78,half+.31)),
    [0,'#56382900'],[1,'#5b402c3a']));
  c.resetTransform();
  c.globalCompositeOperation='overlay';
  c.globalAlpha=.115;
  c.fillStyle=c.createPattern(tile,'repeat');
  c.fillRect(0,0,w,h);
  return canvas;
}

function softDisk(){
  const disk=layer(96),c=disk.getContext('2d');
  const falloff=c.createRadialGradient(48,48,0,48,48,48);
  for(let i=0;i<=16;i++)falloff.addColorStop(i/16,'rgba(49,33,30,'+(Math.exp(-5*(i/16)**2)-.0068)+')');
  c.fillStyle=falloff;
  c.fillRect(0,0,96,96);
  return disk;
}


function circle(scene){
  const {ctx,focal}=scene;
  const center=scene.project([0,0,0]);
  const radius=.68;
  if(center.depth<=radius||center.y<horizon(scene))return;
  function trace(size){
    ctx.beginPath();
    for(let i=0;i<=160;i++){
      const a=2*Math.PI*i/160;
      const p=scene.project([size*radius*Math.cos(a),size*radius*Math.sin(a),0]);
      ctx.lineTo(p.x,p.y);
    }
    ctx.closePath();
  }
  ctx.lineWidth=Math.max(.85,.0048*focal/center.depth);
  ctx.strokeStyle='rgba(255,251,231,.49)';
  ctx.globalAlpha=Math.min(1,(center.y-horizon(scene))/(.11*scene.h));
  if(scene.room.illustration)mat(ctx,trace,center.scale);
  else{trace(1);ctx.stroke()}
  ctx.globalAlpha=1;
}

const horizon=scene=>(scene.room.base+.005)*scene.h;

// Conserver le grain minéral sous les pas, même après la sortie du cercle.
// Au voisinage des appuis, les deux tangentes de la projection donnent la
// rotation et le raccourcissement du motif de 2 m posé dans le plan z = 0.
function floor(scene,pattern){
  const {ctx,center:[x,y],u,eye,w,h,room:{corner}}=scene;
  const p=scene.project([x,y,0]);
  const k=p.scale*2/512,q=k*eye[2]/p.depth;
  const half=w/(2*h);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0,h*corner(-half));ctx.lineTo(w,h*corner(half));
  ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();
  ctx.transform(k*u[0],q*u[1],k*u[1],-q*u[0],
    p.x-p.scale*(x*u[0]+y*u[1]),p.y-p.scale*eye[2]/p.depth*(x*u[1]-y*u[0]));
  ctx.fillStyle=pattern;
  ctx.globalAlpha=.08;
  ctx.fill();
  ctx.restore();
}

function shadows(scene,disk){
  const {ctx,eye,u}=scene;
  function mark(x,y,r,alpha){
    const p=scene.project([x,y,0]);
    const rx=p.scale*r,ry=rx*eye[2]/p.depth;
    ctx.globalAlpha=alpha;
    ctx.drawImage(disk,p.x-rx,p.y-ry,2*rx,2*ry);
  }
  ctx.save();
  for(const {a,b,radius:r} of scene.pose.geometries){
    const n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/.043));
    for(let i=0;i<n;i++){
      const t=(i+.5)/n;
      const x=a[0]+t*(b[0]-a[0]),y=a[1]+t*(b[1]-a[1]);
      const z=Math.max(0,a[2]+t*(b[2]-a[2])-r);
      // L'ombre de contact est diffuse à mesure que le pied se soulève.
      if(z<.42){
        mark(x,y,3*r+.64*z,.31/(1+70*z));
        mark(x,y,.23+.7*z,.059/(1+12*z));
      }
      const dx=.8*u[0]-.53*u[1],dy=.8*u[1]+.53*u[0];
      mark(x+dx*z,y+dy*z,.048+1.7*r+.22*z,.085/(1+2.25*z));
    }
  }
  ctx.restore();
}

export class PresenceRoom {
  tile=plaster();
  disk=softDisk();
  resize(canvas,width,height,base,illustration){
    if(this.wall?.width===width&&this.wall.height===height&&this.base===base&&this.illustration===illustration)return;
    this.illustration=illustration;
    this.base=base;
    this.corner=illustration?()=>base:x=>base-.034*x;
    this.wall?.remove();
    this.wall=backdrop(width,height,this.tile,this.corner,illustration);
    this.wall.className='plaster';
    this.wall.setAttribute('aria-hidden','true');
    canvas.before(this.wall);
  }
  draw(scene,frame){
    const {ctx,w,h}=scene;
    ctx.clearRect(0,0,w,h);
    floor(scene,this.pattern??=ctx.createPattern(this.tile,'repeat'));
    circle(scene);
    drawField(scene,frame.activity);
    shadows(scene,this.disk);
    if(scene.toy){
      const {origin:p}=frame.display;
      const foot=scene.project([p[0],p[1],0]);
      const high=frame.toy.pivot?0:Math.max(0,p[2]-frame.toy.radius);
      const r=frame.toy.radius*foot.scale;
      ctx.save();
      ctx.globalAlpha=.52/(1+high*5);
      ctx.drawImage(this.disk,foot.x-1.6*r,foot.y-.53*r,3.2*r,1.06*r);
      ctx.globalAlpha=.24/(1+high*1.6);
      ctx.drawImage(this.disk,foot.x-1.35*r+high*foot.scale*.4,foot.y-.7*r,4.2*r,1.33*r);
      ctx.restore();
    }
    if(scene.ball){
      const {x,y,radius}=scene.ball;
      const {point,anchor}=frame.prop??frame.ball;
      const hook=scene.project(anchor),foot=scene.project([point[0],point[1],0]);
      const [u,v]=scene.u;
      const z=point[2],shade=scene.project([point[0]+z*(.8*u-.53*v),point[1]+z*(.8*v+.53*u),0]);
      ctx.save();
      ctx.globalAlpha=.23/(1+z*.8);
      ctx.drawImage(this.disk,shade.x-2.6*radius,shade.y-radius,5.2*radius,2*radius);
      ctx.globalAlpha=.36/(1+z*13);
      ctx.drawImage(this.disk,foot.x-2*radius,foot.y-.65*radius,4*radius,1.3*radius);
      ctx.globalAlpha=1;
      ctx.strokeStyle='#69422591';
      ctx.lineWidth=Math.max(1,radius*.047);
      const slack=Math.max(0,frame.ball.length-Math.hypot(...point.map((x,k)=>x-anchor[k])));
      ctx.beginPath();
      ctx.moveTo(hook.x,Math.min(0,hook.y));
      ctx.lineTo(hook.x,hook.y);
      ctx.quadraticCurveTo(.5*(x+hook.x)+slack*radius*4,.5*(y+hook.y)+slack*radius*10,x,y);
      ctx.stroke();
      if(hook.y>0){
        ctx.fillStyle='#755639';
        ctx.beginPath();
        ctx.arc(hook.x,hook.y,Math.max(2,radius*.14),0,2*Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
