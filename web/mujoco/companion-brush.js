// Courtes empreintes dans le repère du pelage, en mètres. Même noyau
// compact pour les rubans WebGL, le grain et les brins du dessin Canvas.
// À chaque passage le nouveau sens remplace le précédent sous le doigt.
import {smooth} from './human-rig.js';

export const brushLimit=10;
const lifetime=2;

function buffer(){
  return {count:0,bounds:new Float32Array(4),
    centres:new Float32Array(4*brushLimit),flows:new Float32Array(4*brushLimit)};
}

export class StrokeField {
  slots=Array.from({length:brushLimit},()=>({}));
  count=0;
  next=0;
  stroke(touch){
    if(!touch.localized||touch.travel<.008||!touch.speed)return;
    const {at,point,previous,direction,speed,region}=touch;
    const [x,y,z]=point,[a,b,c]=direction;
    const distance=Math.hypot(x-previous[0],y-previous[1],z-previous[2]);
    const size=region==='antenna'?.086:.148+.035*smooth(speed/1.3);
    const strength=.57+.43*smooth(speed/1.35);
    const steps=Math.min(4,Math.ceil(distance/.065));
    for(let i=1;i<=steps;i++){
      const d=(1-i/steps)*distance;
      const px=x-d*a,py=y-d*b,pz=z-d*c;
      // Remplacer les petits échantillons successifs, garder la trace
      // d'un geste lent aussi longtemps que celle d'un passage rapide.
      let mark=this.slots[(this.next+brushLimit-1)%brushLimit];
      if(!this.count||at-mark.at>.21||(px-mark.x0)**2+(py-mark.y0)**2+(pz-mark.z0)**2>.048**2){
        mark=this.slots[this.next];
        this.next=(this.next+1)%brushLimit;
        this.count=Math.min(this.count+1,brushLimit);
        mark.x0=px;mark.y0=py;mark.z0=pz;
      }
      mark.x=px;mark.y=py;mark.z=pz;mark.at=at;
      mark.a=a*strength;mark.b=b*strength;mark.c=c*strength;
      mark.inverse=1/(size*size);
    }
  }
  // Le rendu direct ne garde qu'une image et réutilise ses uniformes.
  // sample() sans tampon reste une copie indépendante pour les mesures.
  capture(now){return this.sample(now,this.live??=buffer())}
  sample(now,out){
    if(!this.count||now-this.slots[(this.next+brushLimit-1)%brushLimit].at>=lifetime)return;
    out??=buffer();
    const {centres:p,flows:v,bounds:b}=out;
    const old=out.count;
    out.count=0;
    let x=0,y=0,z=0;
    for(let n=this.count;n>0;n--){
      const m=this.slots[(this.next+brushLimit-n)%brushLimit],age=now-m.at;
      if(age>=lifetime||age<0)continue;
      const i=4*out.count++;
      x+=m.x;y+=m.y;z+=m.z;
      p[i]=m.x;p[i+1]=m.y;p[i+2]=m.z;p[i+3]=m.inverse;
      v[i]=m.a;v[i+1]=m.b;v[i+2]=m.c;v[i+3]=1-smooth(age/lifetime);
    }
    if(old>out.count){
      p.fill(0,4*out.count,4*old);
      v.fill(0,4*out.count,4*old);
    }
    if(!out.count)return;
    // Éliminer d'un seul test les mèches hors de la zone caressée.
    // La sphère englobe aussi le rayon d'action de chaque empreinte.
    b[0]=x/out.count;b[1]=y/out.count;b[2]=z/out.count;
    let radius=0;
    for(let i=0;i<4*out.count;i+=4){
      const d=Math.hypot(p[i]-b[0],p[i+1]-b[1],p[i+2]-b[2]);
      radius=Math.max(radius,d+1/Math.sqrt(p[i+3]));
    }
    b[3]=radius*radius+.000001;
    return out;
  }
}

// Écrire dans le même vecteur de travail pour tous les sommets.
export function brushAt(field,x,y,z,out){
  const {count,centres:p,flows:v,bounds}=field;
  if((x-bounds[0])**2+(y-bounds[1])**2+(z-bounds[2])**2>=bounds[3])return out.set(0,0,0);
  let a=0,b=0,c=0;
  for(let i=0;i<4*count;i+=4){
    const u=x-p[i],s=y-p[i+1],t=z-p[i+2];
    const d=(u*u+s*s+t*t)*p[i+3];
    if(d>=1)continue;
    const w=(1-d)*(1-d),fade=v[i+3];
    a+=(v[i]*fade-a)*w;b+=(v[i+1]*fade-b)*w;c+=(v[i+2]*fade-c)*w;
  }
  return out.set(a,b,c);
}

export const brushShader=`
  uniform int brushCount;
  uniform vec4 brushBounds;
  uniform vec4 centres[${brushLimit}],flows[${brushLimit}];
  vec3 brushAt(vec3 p){
    vec3 q=p-brushBounds.xyz;
    if(dot(q,q)>=brushBounds.w)return vec3(0.);
    vec3 v=vec3(0.);
    for(int i=0;i<${brushLimit};i++){
      if(i>=brushCount)break;
      vec3 delta=p-centres[i].xyz;
      float w=max(0.,1.-dot(delta,delta)*centres[i].w);
      v=mix(v,flows[i].xyz*flows[i].w,w*w);
    }
    return v;
  }
`;
