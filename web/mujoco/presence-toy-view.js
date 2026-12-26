import {BufferAttribute,BufferGeometry,Mesh,ShaderMaterial,Vector3,Quaternion} from './vendor/three.module.min.js';
import {clamp,lateral,shoulder,spread} from './presence-toy.js';

// Le décalage graphique commun à toutes les primitives garde un culbuto
// rigide. À la traversée du buste, dégager le jouet devant la fourrure.
// Les positions physiques restent disponibles pour le raccord des pattes.
export function dressToy(scene,frame){
  const {toy}=frame;
  const {space}=toy,p=toy.pivot??toy.point;
  const {a,b}=space,[u,v]=scene.u,side=lateral(space,p);
  const x=p[0]-scene.follow[0],y=p[1]-scene.follow[1];
  const near=clamp((1.45-Math.hypot(x,y))/.57,0,1);
  const pad=near*(spread*clamp(side/shoulder,-1,1)-.155*(a*u+b*v));
  const front=near*(.4+.33*(1-clamp(Math.abs(side)/shoulder,0,1)**2)-x*v+y*u);
  const move=point=>[point[0]+u*pad+v*front,point[1]+v*pad-u*front,point[2]];
  const parts=(toy.spheres??[toy]).map(({point,radius})=>({point:move(point),source:point,radius}));
  const display={parts,eye:scene.eye,origin:move(p),axis:toy.axis??[-.11*toy.velocity[0],-.11*toy.velocity[1],1]};
  return {...frame,display};
}

export function projectToy(scene,frame){
  const {display}=frame;
  const parts=display.parts.map(({point,radius},part)=>{
    const p=scene.project(point);
    return {...p,radius:radius*p.scale,part};
  });
  return {...parts.at(-1),parts};
}

// Ellipsoïdes en millimètres, du fond vers l'avant pour le dessin 2D.
// Un seul maillage par jouet côté WebGL, construit à la première sortie.
const bird=[
  [0,0,53,154,154,211,0x289e90,0,-.224],
  [0,-112,82,110,51,144,0xffedc6],
  [0,0,270,91,93,76,0x27978b],
  [0,0,419,121,117,146,0x2d9e91],
  [-37,-73,418,73,53,97,0xfff0cc],
  [37,-73,418,73,53,97,0xfff0cc],
  [0,-90,374,83,41,69,0xfff0cc],
  [-119,-55,129,42,49,116,0x16786f,.22],
  [119,-55,129,42,49,116,0x16786f,-.22],
  [0,-5,275,111,113,34,0xf07434],
  [0,-6,291,111,110,27,0xffac43],
  [48,-111,220,24,14,66,0xf78a37,-.29],
  [61,-109,268,31,24,24,0xffb945],
  [-22,-4,561,17,14,33,0x206e6e,-.45],
  [9,0,560,16,13,28,0x268476,.25],
  [0,-128,403,28,30,18,0xed822b],
  [0,-127,409,29,30,15,0xffc442]
];
for(const s of [-1,1]){
  bird.push([s*43,-122,441,14,11,18,0x1d3143],
    [s*43-4,-131,448,5,4,6,0xfffefa],[s*75,-114,405,18,8,11,0xf48e79]);
}
const balloon=[
  [0,0,0,124,124,138,0xfe525f,0,.19],
  [0,0,-137,10,10,7,0xae3046],
  [0,0,-145,12,11,7,0xf84a5a]
];
// Petit ruban recourbé au nœud. Il se replie au sol avec le ballon.
for(let i=0;i<18;i++)balloon.push([7*Math.sin(i*.32),0,-150-i*3.6,2.1,2.1,3.8,0xbd4554]);
const partsOf=kind=>kind==='balloon'?balloon:bird;

function meshFor(kind){
  const position=[],color=[],normal=[],index=[];
  for(const [x,y,z,rx,ry,rz,rgb,angle=0,taper=0] of partsOf(kind)){
    if(rgb===0xffedc6)continue; // plastron peint directement sur la coque
    const c=Math.cos(angle),s=Math.sin(angle),first=position.length/3;
    const steps=rx<6?5:rx<38?9:rx>111?22:14,around=steps*2;
    const red=(rgb>>16)/255,green=((rgb>>8)&255)/255,blue=(rgb&255)/255;
    for(let i=0;i<=steps;i++){
      const lat=Math.PI*(i/steps-.5),h=Math.sin(lat),width=Math.cos(lat);
      const r=1+taper*h;
      for(let j=0;j<around;j++){
        const lon=2*Math.PI*j/around,a=width*Math.cos(lon),b=width*Math.sin(lon);
        position.push(.001*(x+c*rx*a*r+s*rz*h),.001*(y+ry*b*r),.001*(z+c*rz*h-s*rx*a*r));
        const nx=a/rx,ny=b/ry,nz=(r*h-taper*width*width)/rz;
        const length=Math.hypot(nx,ny,nz);
        normal.push((c*nx+s*nz)/length,ny/length,(c*nz-s*nx)/length);
        color.push(red,green,blue);
        if(i===steps)continue;
        const from=first+i*around+j,to=first+i*around+(j+1)%around;
        index.push(from,to,from+around,to,to+around,from+around);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setIndex(index);
  for(const [key,data] of Object.entries({position,color,normal}))
    geo.setAttribute(key,new BufferAttribute(new Float32Array(data),3));
  const material=new ShaderMaterial({
    vertexColors:true,
    defines:{GLOSS:kind==='balloon'?1:0},
    vertexShader:`
      varying vec3 surface,paint,view,local;
      void main(){
        surface=normalMatrix*normal;
        local=position;
        paint=color;
        vec4 p=modelViewMatrix*vec4(position,1.);
        view=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 surface,paint,view,local;
      void main(){
        vec3 n=normalize(surface),v=normalize(view),l=normalize(vec3(-.69,.88,.62));
        float shade=smoothstep(-.78,.96,dot(n,l));
        float rim=1.-clamp(dot(n,v),0.,1.);
        float spec=max(0.,dot(n,normalize(l+v)));
        vec3 tint=paint;
        #if !GLOSS
          vec2 uv=(local.xz-vec2(0.,.079))/vec2(.101,.144);
          float bib=1.-smoothstep(.97,1.03,dot(uv,uv));
          if(local.y<-.042&&paint.g>0.48)tint=mix(tint,vec3(1.,.945,.799),bib);
          tint=mix(vec3(.095,.396,.382),tint,smoothstep(-.116,-.032,local.z));
        #endif
        vec3 base=tint*mix(vec3(.58,.52,.62),vec3(1.09,1.04,1.),shade);
        base+=vec3(.11,.065,.016)*smoothstep(.42,.95,-n.y);
        #if GLOSS
          vec3 ray=reflect(-v,n);
          vec2 offset=(ray.xy-vec2(-.52,.62))*vec2(1.7,.86);
          float window=1.-smoothstep(.115,.19,length(offset));
          base+=vec3(.22,.15,.12)*pow(spec,12.)+vec3(.66,.62,.56)*window;
          base+=vec3(.68,.42,.29)*rim*rim+.17*pow(max(0.,n.x),8.);
        #else
          base+=vec3(.22,.20,.16)*pow(spec,32.)+vec3(.10,.12,.13)*rim*rim;
        #endif
        gl_FragColor=vec4(base,1.);
      }`
  });
  return new Mesh(geo,material);
}
const vertical=new Vector3(0,0,1),axis=new Vector3(),turn=new Quaternion();
export function showToy(rig,scene,frame){
  const {display,toy}=frame;
  if(rig.prop&&rig.prop.name!==toy?.kind){
    rig.scene.remove(rig.prop);
    rig.prop=null;
  }
  if(!display)return;
  if(!rig.prop){
    rig.props??={};
    const mesh=rig.prop=rig.props[toy.kind]??=meshFor(toy.kind);
    mesh.name=toy.kind;
    rig.scene.add(mesh);
  }
  const {prop}=rig;
  prop.position.fromArray(display.origin);
  const [a,b]=scene.u;
  prop.quaternion.setFromUnitVectors(vertical,axis.fromArray(display.axis).normalize())
    .multiply(turn.setFromAxisAngle(vertical,Math.atan2(b,a)));
  if(toy.kind==='balloon')prop.scale.z=clamp(toy.point[2]/.218,.62,1);
}

function tone(hex,k){
  return 'rgb('+[hex>>16,(hex>>8)&255,hex&255].map(n=>Math.round(n*k)).join(',')+')';
}
export function drawToy(scene,frame){
  const {ctx:c}=scene,{display:d,toy}=frame;
  const origin=scene.project(d.origin),tip=scene.project(d.origin.map((x,i)=>x+.45*d.axis[i]));
  const scale=origin.scale*.001;
  c.save();
  c.translate(origin.x,origin.y);
  c.rotate(Math.atan2(tip.x-origin.x,origin.y-tip.y));
  c.scale(scale,-scale*(toy.kind==='balloon'?clamp(toy.point[2]/.218,.62,1):
    Math.hypot(tip.x-origin.x,tip.y-origin.y)/(.45*origin.scale)));
  for(const [x,y,z,rx,,rz,rgb,angle=0,taper] of partsOf(toy.kind)){
    c.save();
    c.translate(x,z+y*.15);
    c.rotate(angle);
    c.scale(rx,rz);
    if(rx>6){
      const g=c.createRadialGradient(-.36,.51,0,-.22,.19,1.3);
      g.addColorStop(0,tone(rgb,1.27));g.addColorStop(.45,tone(rgb,1.04));
      g.addColorStop(.87,tone(rgb,.69));g.addColorStop(1,tone(rgb,.98));
      c.fillStyle=g;
    }else c.fillStyle=tone(rgb,1);
    c.beginPath();
    if(taper>0){
      c.moveTo(0,-1);
      c.bezierCurveTo(-.6,-.94,-1.03,-.33,-1,.21);
      c.bezierCurveTo(-.98,1.27,.98,1.27,1,.21);
      c.bezierCurveTo(1.03,-.33,.6,-.94,0,-1);
      c.closePath();
    }else if(taper<0){
      c.moveTo(0,1);
      c.bezierCurveTo(-.57,.96,-1.03,.22,-1.02,-.24);
      c.bezierCurveTo(-1.01,-1.25,1.01,-1.25,1.02,-.24);
      c.bezierCurveTo(1.03,.22,.57,.96,0,1);
      c.closePath();
    }else c.arc(0,0,1,0,Math.PI*2);
    c.fill();
    if(taper>0){
      c.fillStyle='#ffebd9ce';
      c.beginPath();c.ellipse(-.41,.54,.097,.215,-.57,0,Math.PI*2);c.fill();
      c.fillStyle='#ffffffaa';
      c.beginPath();c.arc(-.59,.23,.053,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  c.restore();
}
