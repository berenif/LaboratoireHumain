// One closed, continuous surface from the hem to the crown. Coordinates in
// mm, +X forward, +Z up. The portrait uses the same profile as the pelt.
import {Float32BufferAttribute,Vector3} from './vendor/three.module.min.js';
import {Surface,rgb,mix,smooth,gauss} from './human-rig.js';
import {companionFace} from './companion-face.js';

const {sin,cos,abs,sqrt,max,min,PI}=Math;
const blue=rgb(0x5192ed),deep=rgb(0x346cc6),pale=rgb(0x8bc1ff),white=rgb(0xfff9f4);
const shade=(color,k)=>color.map(x=>k*x);

// Altitude, half depth, half width, forward offset. The hanging bib
// flattens at the floor and rolls under, completely covering the knees.
const profile=[
  [-676,0,0,-12],[-672,116,132,-12],[-659,213,238,-12],[-628,293,330,-10],
  [-580,355,414,-9],[-521,398,474,-7],[-452,430,512,-5],[-373,444,528,-4],
  [-297,440,523,-4],[-215,426,504,-5],[-145,417,484,-5],[-88,417,478,-4],
  [-27,422,481,-2],[36,426,478,0],[106,419,460,1],[176,395,428,3],
  [244,351,387,1],[301,298,334,-2],[348,235,266,-6],[387,148,174,-9],
  [405,83,98,-10],[413,0,0,-10]
];

function section(z){
  let i=1;
  while(i<profile.length-1&&profile[i][0]<z)i++;
  const a=profile[i-1],b=profile[i],prev=profile[max(0,i-2)],next=profile[min(profile.length-1,i+1)];
  const span=b[0]-a[0],t=(z-a[0])/span;
  return [1,2,3].map(j=>{
    const start=span*(b[j]-prev[j])/(b[0]-prev[0]);
    const end=span*(next[j]-a[j])/(next[0]-a[0]);
    return a[j]+(b[j]-a[j])*t*t*(3-2*t)+t*(1-t)*((1-t)*start-t*end);
  });
}
// Cache the meridian at quarter-millimetre intervals so blinking costs
// two linear interpolations instead of a spline search for each vertex.
const meridian=Array.from({length:2002},(_,i)=>section(i*.25-130));
function face(y,z,lift=0){
  const u=(z+130)*4,i=Math.floor(u),a=meridian[i],b=meridian[i+1];
  const rx=a[0]+(b[0]-a[0])*(u-i),ry=a[1]+(b[1]-a[1])*(u-i),cx=a[2]+(b[2]-a[2])*(u-i);
  return [cx+rx*sqrt(max(0,1-(y/ry)**2))+lift,y,z];
}

// Store a comb vector on each patch, in the bind frame. Its magnitude is
// the length of the fibres, zero on the eyes, mouth and soles.
class Coat extends Surface {
  comb=[];
  vertex(p,tint,skin,finish=1,flow=[0,0,0]){
    this.comb.push(...flow);
    return super.vertex(p,tint,skin,finish);
  }
  geometry(){
    const g=super.geometry();
    g.setAttribute('comb',new Float32BufferAttribute(this.comb,3));
    // Blend the normals at buried roots into the surrounding pelt.
    // A continuous highlight connects each overlapping sweep to the face.
    const {position,normal,finish}=g.attributes;
    const a=new Vector3(),b=new Vector3();
    for(let i=0;i<position.count;i++){
      if(finish.getX(i)!==6)continue;
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const h=max(0,z-.03);
      const d=(x/.428)**2+(y/.48)**2+(h/.39)**2;
      if(d>1.47)continue;
      a.set(x*1.12,y,h*1.35).normalize();
      b.fromBufferAttribute(normal,i).lerp(a,.9*smooth((1.47-d)/.45)).normalize();
      normal.setXYZ(i,b.x,b.y,b.z);
    }
    return g;
  }
}

function body(m){
  let last;
  const levels=profile.flatMap(([z],i)=>i&&!m.simple?[.5*(profile[i-1][0]+z),z]:[z]);
  for(const z of levels){
    const [rx,ry,cx]=section(z);
    const ring=m.ring(m.simple?36:60,a=>{
      const c=cos(a),s=sin(a),x=cx+rx*c,y=ry*s;
      const front=smooth(c*2),side=abs(s);
      // Spread the same tilt over more of the flank than the short
      // distance between the mouth and the bib, avoiding a waist crease.
      const bend=smooth((z+633)/(515+222*s*s+90*(1-front)));
      const skin=bend<.29?[4,3,bend/.29]:bend<.65?[3,1,(bend-.29)/.36]:[1,2,(bend-.65)/.35];
      // A warm, wide patch growing out from the chest. Let the tufts
      // carry the colour across the border rather than outlining it.
      const bib=((z+423)/314)**2+(y/455)**2+.013*sin(.04*y+.026*z);
      const snow=front*smooth((1.16-bib)/.38);
      const orbit=gauss((abs(y)-153)/127)*gauss((z-142)/128)*front;
      const dimples=gauss((abs(y)-326)/120)*gauss((z-5)/102)*front;
      const collar=gauss((z+105-61*side)/54);
      let color=mix(blue,deep,.19*(1-c)+.08*sin(4*a+z*.004));
      color=mix(color,pale,.28*dimples+.10*front*gauss((z-232)/184));
      color=mix(color,white,snow);
      const k=1-.28*orbit-.057*collar-.105*gauss((z+652)/73)
        -.31*front*gauss((abs(y)-373)/99)*gauss((z+191)/124)
        -.24*front*gauss((y+38)/83)*gauss((z-332)/61)
        -.10*front*gauss(y/86)*gauss((z+49)/54);
      const cheek=gauss((z-45)/145)*smooth(side*1.6);
      const outward=side*(.56+.48*front+.28*snow)+cheek*1.9;
      const curl=11*sin(6*a+.016*z)+6*cos(11*a-.03*z)+3*cos(18*a-.03*z);
      const flow=[-c*(side*45+20),Math.sign(y)*outward*49+curl,-100+112*cheek+8*snow];
      const length=(1-.84*orbit)*(1-.90*front*gauss(y/118)*gauss((z+1)/96));
      return m.vertex([x,y,z],shade(color,k),skin,1,flow.map(d=>d*length));
    });
    if(last)m.join(last,ring);
    last=ring;
  }
}

// Catmull-Rom sweep, with a transported elliptical cross section. Roots
// overlap deep inside the coat, the hairs follow the curl out to its tip.
function lock(m,path,color,axis=[1,0,0]){
  const crest=path[0][2]>300;
  const n=crest?(m.simple?11:16):(m.simple?8:12);
  const steps=crest?(m.simple?9:14):(m.simple?7:11);
  const point=t=>{
    const s=t*(path.length-1),i=Math.min(path.length-2,Math.floor(s)),u=s-i;
    const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
    return b.map((v,k)=>v+.5*u*(c[k]-a[k]+u*(2*a[k]-5*v+4*c[k]-d[k]+u*(-a[k]+3*v-3*c[k]+d[k]))));
  };
  const u=new Vector3(...axis);
  let last;
  for(let i=0;i<=steps;i++){
    const t=i/steps,[x,y,z,r,h]=point(t);
    const tangent=new Vector3(...point(min(1,t+.01))).sub(new Vector3(...point(max(0,t-.01)))).normalize();
    u.projectOnPlane(tangent).normalize();
    const v=new Vector3().crossVectors(tangent,u);
    const row=m.ring(n,a=>{
      const q=cos(a),w=sin(a);
      const p=new Vector3(x,y,z).addScaledVector(u,r*q).addScaledVector(v,h*w);
      const flow=tangent.clone().multiplyScalar(122-56*t).addScaledVector(u,-q*23*t).addScaledVector(v,-w*14*t);
      const k=.85+.13*smooth(t*2)+.032*q+.04*sin(a*3+1.5*t)
        -(crest?.09*w+.08*(1-t):0);
      return m.vertex(p.toArray(),shade(color,k),2,6,flow.toArray());
    });
    if(last)m.join(last,row);
    last=row;
  }
}

function plumes(m){
  for(const s of [-1,1]){
    const curl=(path,color)=>lock(m,path.map(([x,y,z,r,h])=>[x,y*s,z,r,h]),color);
    curl([[-10,264,100,238,116],[-34,422,92,190,94],[-78,522,103,122,66],
      [-106,568,139,61,34],[-144,595,193,0,0]],rgb(0x599aee));
    curl([[36,304,33,197,92],[33,419,13,157,72],[26,527,5,111,56],
      [9,595,31,53,32],[-28,626,77,0,0]],rgb(0x5696ec));
    curl([[-32,342,-32,178,78],[-47,427,-51,165,73],[-43,513,-65,114,50],
      [-62,561,-57,49,26],[-99,598,-16,0,0]],rgb(0x4f8edf));
    curl([[144,292,40,118,90],[167,381,12,89,59],[159,467,4,50,33],[92,555,43,0,0]],rgb(0x66a4f3));
  }
  // The lifted crest and the little hook over the brow curve in opposite
  // directions. Neither ends in a flat triangular spike in profile.
  lock(m,[[-18,39,353,98,86],[-13,-11,413,82,74],[-29,-71,452,61,50],
    [-60,-147,470,32,28],[-97,-202,510,0,0]],rgb(0x81bafa));
  lock(m,[[47,60,359,78,74],[90,8,398,85,58],[112,-77,415,78,50],
    [112,-152,402,41,33],[103,-202,373,0,0]],rgb(0x72adf6),[0,0,1]);
  lock(m,[[76,45,343,94,72],[131,20,382,76,71],[198,-37,371,63,59],
    [246,-61,349,51,43],[296,-54,315,31,26],[313,-8,300,0,0]],rgb(0x77b1fc),[0,1,0]);
}

// Rounded pads with overlapping lobes. The hands, toes and their sleeves
// have local bind frames mapped to the measured joints by companionPose.
function pad(m,id,center,radii,color,sides,rows,nap=34){
  let last;
  const [x,y,z]=center,[rx,ry,rz]=radii;
  for(let i=0;i<=rows;i++){
    const t=PI*(i/rows-.5),h=sin(t),r=cos(t);
    const row=m.ring(sides,a=>{
      const u=r*cos(a),w=r*sin(a);
      const k=.77+.215*smooth((u+.3)*.84)+.091*h;
      return m.vertex([x+rx*u,y+ry*w,z+rz*h],shade(color,k),id,1,[-nap*.7,nap*.28*w,nap*(.65*h-.55)]);
    });
    if(last)m.join(last,row);
    last=row;
  }
}
// A single soft sleeve. The two bones overlap across the middle so
// the elbow stays round when a paw unfolds to reach the pendulum.
function arm(m,hand){
  const count=m.simple?12:16,color=mix(blue,deep,.09);
  let last;
  for(let i=0;i<=count;i++){
    const t=i/count,z=194-258*cos(PI*t);
    const r=sin(PI*t)**.77*(105+12*sin(PI*t*2)-9*cos(PI*t));
    const skin=[hand-2,hand-1,smooth((z-76)/248)];
    const row=m.ring(m.simple?9:12,a=>{
      const c=cos(a),s=sin(a);
      const flow=[-23*s+9*c,23*c+9*s,71-14*cos(PI*t*2)];
      return m.vertex([r*c,r*s,z],shade(color,.86+.13*t+.042*c),skin,1,flow);
    });
    if(last)m.join(last,row);
    last=row;
  }
}
function limbs(m,s){
  const hand=s<0?13:16,foot=s<0?7:10;
  const n=m.simple?10:15,rows=m.simple?6:9;
  for(const id of [foot-2,foot-1]){
    const shin=id===foot-1;
    pad(m,id,[0,0,shin?86:100],[77,77,shin?92:147],mix(blue,deep,.16),m.simple?9:10,m.simple?6:8,49);
  }
  arm(m,hand);
  pad(m,hand,[0,0,0],[93,98,93],blue,n+2,rows+1,47);
  const digit=mix(blue,pale,.33);
  for(const i of [-1,0,1]){
    const r=i===0?48:44;
    pad(m,hand,[56,s*(i===0?66:34),55*i],[53,r,r],digit,n,rows,53);
  }
  pad(m,hand,[73,-s*24,13],[49,45,52],mix(blue,pale,.35),n,rows,54);
  pad(m,foot,[42,0,31],[154,96,58],mix(blue,deep,.22),n,rows+1,36);
  for(const i of [-1,0,1]){
    const cx=156-abs(i)*15,cy=56*i;
    pad(m,foot,[cx,cy,14],[69,40,41],mix(blue,pale,.32),n,rows,31);
  }
}

export function companionGeometry(simple){
  const m=new Coat(simple,true);
  body(m);
  plumes(m);
  for(const s of [-1,1])limbs(m,s);
  companionFace(m,face);
  return m.geometry();
}
