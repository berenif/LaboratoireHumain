import {BufferAttribute,BufferGeometry,Mesh,ShaderMaterial,Vector3,Quaternion} from './vendor/three.module.min.js';
import {smooth} from './human-rig.js';
import {clamp,lateral,playDepth,shoulder,spread} from './presence-toy.js';

// Le décalage graphique commun à toutes les primitives garde un culbuto
// rigide. À la traversée du buste, dégager le jouet devant la fourrure.
// Les positions physiques restent disponibles pour le raccord des pattes.
export function dressToy(scene,frame){
  const {toy}=frame;
  const {space,shift}=toy,p=toy.pivot??toy.point;
  const {a,b}=space,[u,v]=scene.u,side=clamp(lateral(space,p)/shoulder,-1,1);
  const x=p[0]-scene.follow[0],y=p[1]-scene.follow[1];
  const near=clamp((1.45-Math.hypot(x,y))/.57,0,1);
  let across=spread*side-playDepth*(a*u+b*v),middle=1-side*side;
  if(shift){
    const {from,progress}=shift,w=1-smooth(progress);
    const old=clamp(lateral(from,p)/shoulder,-1,1);
    across+=w*(spread*old-playDepth*(from.a*u+from.b*v)-across);
    middle+=w*(side*side-old*old);
  }
  const pad=near*across,front=near*(.4+.33*middle-x*v+y*u);
  const move=point=>[point[0]+u*pad+v*front,point[1]+v*pad-u*front,point[2]];
  const parts=(toy.spheres??[toy]).map(({point,radius})=>({point:move(point),source:point,radius}));
  const lean=toy.axis?0:-.11*smooth((p[2]-.19)/.115);
  const display={parts,eye:scene.eye,origin:move(p),axis:toy.axis??[lean*toy.velocity[0],lean*toy.velocity[1],1]};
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

// Ellipsoïdes en millimètres. Un seul maillage par jouet, construit à
// la première sortie et partagé par les deux moteurs de rendu.
const bird=[
  [0,0,53,154,154,211,0x289e90,0,-.224],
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

const shapes={};
function shapeFor(kind){
  if(shapes[kind])return shapes[kind];
  const position=[],color=[],normal=[],index=[];
  let shell;
  for(const [x,y,z,rx,ry,rz,rgb,angle=0,taper=0] of partsOf(kind)){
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
    if(first===0)shell=position.length/3;
  }
  const geo=new BufferGeometry();
  geo.userData.shell=shell;
  geo.setIndex(index);
  for(const [key,data] of Object.entries({position,color,normal}))
    geo.setAttribute(key,new BufferAttribute(new Float32Array(data),3));
  return shapes[kind]=geo;
}

function meshFor(kind){
  const shape=shapeFor(kind);
  const material=new ShaderMaterial({
    vertexColors:true,
    defines:{GLOSS:kind==='balloon'?1:0,SHELL:shape.userData.shell},
    uniforms:kind==='balloon'?{ribbon:{value:new Vector3()}}:{},
    vertexShader:`
      varying vec3 surface,paint,view,local;
      #if GLOSS
        uniform vec3 ribbon;
      #endif
      void main(){
        vec3 n=normal;
        local=position;
        #if GLOSS
          if(gl_VertexID>=SHELL&&ribbon.y>0.){
            mat2 turn=mat2(ribbon.x,-ribbon.y,ribbon.y,ribbon.x);
            vec2 hinge=vec2(0.,-ribbon.z);
            local.xz=hinge+turn*(local.xz-hinge);
            n.xz=turn*n.xz;
          }
        #endif
        surface=normalMatrix*n;
        paint=color;
        vec4 p=modelViewMatrix*vec4(local,1.);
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
          if(local.y<-.042&&paint.g>.48&&paint.r<.4)tint=mix(tint,vec3(1.,.945,.799),bib);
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
  return new Mesh(shape,material);
}
const vertical=new Vector3(0,0,1),axis=new Vector3(),turn=new Quaternion();
function orient(q,scene,display){
  const [a,b]=scene.u;
  return q.setFromUnitVectors(vertical,axis.fromArray(display.axis).normalize())
    .multiply(turn.setFromAxisAngle(vertical,Math.atan2(b,a)));
}
// La coque ne s'aplatit qu'au contact du tapis. Le nœud et le ruban
// pivotent ensemble au bas de la sphère physique (rayon de 124 mm).
// La tangente du demi-angle passe de 0 à 1 sur les derniers 118 mm
// de hauteur libre. Réserver 10 mm pour les boucles du ruban couché.
function fold(height,ribbon){
  const squash=clamp(height/.138,.6,1);
  const t=clamp((.252-height/squash)/.118,0,1),k=1/(1+t*t);
  ribbon.set((1-t*t)*k,2*t*k,.124);
  return squash;
}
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
  orient(prop.quaternion,scene,display);
  if(toy.kind==='balloon')prop.scale.z=fold(toy.point[2],prop.material.uniforms.ribbon.value);
}

// Le plastron du culbuto et le reflet de la fenêtre sur le ballon sont
// plus fins que les triangles. Le tampon « spot » décrit leur ellipse
// et la différence de couleur sur la seule coque principale.
function softwareShape(kind){
  const shape=shapeFor(kind),{position,color,normal}=shape.attributes;
  const tint=color.array,spot=new Float32Array(6*shape.userData.shell);
  if(kind==='wobbler'){
    for(let i=0;i<shape.userData.shell;i++){
      spot[6*i]=position.getX(i)/.101;
      spot[6*i+1]=(position.getZ(i)-.079)/.144;
      spot[6*i+2]=position.getY(i)+.042;
    }
  }
  const decal=kind==='balloon'?{spot,edge:.19**2,range:.19**2-.115**2}:{spot,edge:1.03,range:.06};
  return {indices:shape.index.array,points:position.array,normals:normal.array,tint,decal,
    vertices:new Float32Array(6*position.count)};
}

// Évaluer les reflets par sommet dans Canvas. Les trois axes de vue
// exprimés dans le repère de l'objet permettent de projeter toute la
// coque sans allouer de points et sans aplatir un basculement vers nous.
const inverse=new Quaternion(),u=new Vector3(),v=new Vector3(),back=new Vector3();
const ribbon=new Vector3();
const light=new Vector3(-.69,.88,.62).normalize();
const fourth=x=>x*x*(x*x);
export function canvasToy(scene,{display,toy},scale){
  const {kind}=toy,gloss=kind==='balloon',squash=gloss?fold(toy.point[2],ribbon):1;
  scene.props2d??={};
  const object=scene.props2d[kind]??=softwareShape(kind);
  const {points,normals,tint,vertices:out,decal:{spot}}=object;
  const start=gloss&&ribbon.y>0?spot.length:Infinity;
  const origin=scene.project(display.origin);
  const ox=(origin.x-scene.cx)/origin.scale,oy=(scene.cy-origin.y)/origin.scale;
  orient(inverse,scene,display).invert();
  u.fromArray(scene.u).applyQuaternion(inverse);
  v.fromArray(scene.v).applyQuaternion(inverse);
  back.fromArray(scene.back).applyQuaternion(inverse);
  for(let i=0,j=0;i<points.length;i+=3,j+=6){
    let px=points[i],pz=points[i+2],ax=normals[i],az=normals[i+2];
    const py=points[i+1],ay=normals[i+1];
    if(j>=start){
      const {x:c,y:s,z:h}=ribbon;
      px=c*px+s*(pz+h);
      pz=c*(pz+h)-s*points[i]-h;
      ax=c*ax+s*az;
      az=c*az-s*normals[i];
    }
    pz*=squash;
    az/=squash;
    const x=ox+(px*u.x+py*u.y+pz*u.z),y=oy+(px*v.x+py*v.y+pz*v.z);
    const z=origin.depth-(px*back.x+py*back.y+pz*back.z);
    const k=scene.focal/Math.max(.05,z);
    // Le centre d'un pixel WebGL se trouve au demi-entier.
    out[j]=(scene.cx+k*x)*scale-.5;
    out[j+1]=(scene.cy-k*y)*scale-.5;
    out[j+2]=z;
    const m=squash===1?1:1/Math.sqrt(ax*ax+ay*ay+az*az);
    const nx=m*(ax*u.x+ay*u.y+az*u.z),ny=m*(ax*v.x+ay*v.y+az*v.z);
    const nz=m*(ax*back.x+ay*back.y+az*back.z);
    const view=1/Math.sqrt(x*x+y*y+z*z);
    const facing=(nz*z-nx*x-ny*y)*view;
    const diffuse=nx*light.x+ny*light.y+nz*light.z;
    const shade=smooth((diffuse+.78)/1.74),rim=(1-clamp(facing,0,1))**2;
    const spec=Math.max(0,(diffuse+facing)/Math.sqrt(2+2*(light.z*z-light.x*x-light.y*y)*view));
    const warm=smooth((-.42-ny)/.53);
    let r=.11*warm,g=.065*warm,b=.016*warm;
    let red=tint[i],green=tint[i+1],blue=tint[i+2];
    const sr=255*(.58+.51*shade),sg=255*(.52+.52*shade),sb=255*(.62+.38*shade);
    if(gloss){
      const shine=fourth(spec),sparkle=shine*shine*shine;
      if(j<spot.length){
        spot[j]=(2*facing*nx+x*view+.52)*1.7;
        spot[j+1]=(2*facing*ny+y*view-.62)*.86;
        spot[j+3]=255*.66;spot[j+4]=255*.62;spot[j+5]=255*.56;
      }
      const edge=.17*fourth(Math.max(0,nx))**2;
      r+=.22*sparkle+.68*rim+edge;
      g+=.15*sparkle+.42*rim+edge;
      b+=.12*sparkle+.29*rim+edge;
    }else{
      if(j<spot.length){
        const weight=smooth((points[i+2]+.116)/.084);
        spot[j+3]=(1-red)*sr*weight;
        spot[j+4]=(.945-green)*sg*weight;
        spot[j+5]=(.799-blue)*sb*weight;
        red=.095+(red-.095)*weight;
        green=.396+(green-.396)*weight;
        blue=.382+(blue-.382)*weight;
      }
      const sparkle=fourth(fourth(spec))**2;
      r+=.22*sparkle+.10*rim;
      g+=.20*sparkle+.12*rim;
      b+=.16*sparkle+.13*rim;
    }
    out[j+3]=red*sr+255*r;
    out[j+4]=green*sg+255*g;
    out[j+5]=blue*sb+255*b;
  }
  return object;
}
