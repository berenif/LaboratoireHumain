// Wide cheeks, asymmetric eyes and two pliable, light-tipped feelers.
// The face points down +X. All features use the same head-local coordinates.
import {pivots,rgb,mix,smooth,gauss} from './human-rig.js';

const {cos,sin,abs,sqrt,max,PI}=Math;
const [,,headZ]=pivots[2];
const ink=rgb(0x10213c),paper=rgb(0xfff9e8),skin=rgb(0x39d0bb);
const at=(x,y,z)=>[x,y,z+headZ];
const width=z=>124*(1-.17*z);
const depth=z=>98*(1-.07*z);
function face(y,z,lift=0){
  const u=(z-12)/106;
  const x=depth(u)*sqrt(max(0,1-u*u-(y/width(u))**2));
  return at(x+lift,y,z);
}

function head(m){
  const n=m.simple?40:80,rows=n/2;
  let last;
  for(let i=0;i<=rows;i++){
    const a=PI*(i/rows-.5),u=sin(a),r=cos(a);
    const row=m.ring(n,b=>{
      const x=depth(u)*r*cos(b),y=width(u)*r*sin(b),z=12+106*u;
      const front=smooth(x/45);
      const orbit=gauss((abs(y)-42)/39)*gauss((z-13)/42)*front;
      const cheek=gauss((abs(y)-82)/24)*gauss((z+19)/21)*front;
      let c=mix(skin,rgb(0x128ca6),.32*(1-front)+.16*max(0,u));
      c=mix(c,rgb(0x80e8bf),cheek);
      c=mix(c,rgb(0x078a99),.7*orbit);
      return m.vertex(at(x,y,z),c,2);
    });
    if(last)m.join(last,row);
    last=row;
  }
  for(const s of [-1,1]){
    const sides=14;
    const spots=[[78,-19,6],[91,-11,4.2],[94,-25,3.2]];
    for(const [cy,cz,r] of spots){
      const color=rgb(0xe4f485);
      const spot=m.ring(sides,a=>m.vertex(face(s*cy+r*cos(a),cz+r*sin(a),1.6),color,2,3));
      m.join(spot,m.ring(sides,()=>m.vertex(face(s*cy,cz,2),color,2,3)));
    }
  }
}

function eye(m,s){
  const n=m.simple?20:36,cy=42*s,cz=17-s*3;
  const w=33-s*2,h=37-s*3;
  // The white, pupil and catchlight all sit on the same shallow dome.
  // When the eye closes, the dark rim remains as a bowed stroke.
  function lens(e,y,z,rim=0,lift=0){
    const amount=e.open??1;
    const open=Math.min(1.13,amount);
    const seam=cz+(1-open)*(4-7*(y/w)**2);
    const dome=16*open*max(0,1-(y/w)**2-(z/h)**2);
    return face(cy+y,seam+z*open+rim*(1-open),1.8+dome+lift);
  }
  let last;
  const white=paper;
  for(const [r,color] of [[1.10,ink],[1.01,ink],[1,white],[.79,white],[.57,white],[.33,white],[0,white]]){
    const row=m.ring(n,a=>{
      const y=w*r*cos(a),z=h*r*sin(a);
      const rim=max(0,r-1)*25*sin(a);
      return m.feature(color,e=>lens(e,y,z,rim));
    });
    if(last)m.join(last,row);
    last=row;
  }
  function dot(radius,dy,dz,lift,color){
    let last;
    const sides=m.simple?12:22;
    for(const k of [1,.48,0]){
      const row=m.ring(sides,a=>{
        const u=k*radius*cos(a)+dy-s*4,v=k*radius*sin(a)+dz;
        return m.feature(color,e=>{
          // Keep the pupil round as the lids descend, then clip to their arc.
          const open=e.open??1,shrink=1-.18*(e.surprise??0)+.16*(e.joy??0);
          const y=u*shrink+14*(e.gaze??0);
          const limit=.96*h*sqrt(max(0,1-(y/w)**2));
          const liftEyes=(e.liftEyes??0)-(e.wrist??0);
          const z=Math.min(limit,max(-limit,(v*shrink+9*liftEyes)/max(.35,open)));
          return lens(e,y,z,0,lift*smooth(open/.15));
        });
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
  dot(11,0,1,1.3,ink);
  dot(3.2,-3.3,5,1.9,rgb(0xffffff));
  last=null;
  for(const edge of [-1,0,1]){
    const row=Array.from({length:17},(_,i)=>{
      const t=i/8-1,y=cy+19*t;
      const thick=4.2*sqrt(max(0,1-t*t));
      const z=cz+h+14+5*(1-t*t)+5*t-s*3+edge*thick;
      return m.feature(ink,({worry=0,joy=0,tired=0})=>
        face(y,z+worry*(4-14*t*s)+joy*(5-3*s)-tired*10,2));
    });
    if(last)m.join(last,row,false);
    last=row;
  }
}

function smile(m){
  const n=m.simple?20:40;
  // Use one curved coordinate system for the mouth, tooth and tongue
  // so the grin can tense or open without exposing the underlying skin.
  function lip(t,v,lift){
    const arc=1-t*t;
    return ({worry=0,flinch=0,surprise=0,relief=0,joy=0,tired=0,comfort=0,alarm=0})=>{
      const stress=Math.min(1,max(0,worry+.29*flinch-.43*relief));
      const gasp=smooth((max(flinch,surprise)-.2)/.56);
      const y=4+(58-16*stress-18*gasp+8*joy-13*tired)*t;
      const curve=arc+(sqrt(arc)-arc)*gasp;
      const grin=-33+(9+11*joy)*t*t+6*t-28*stress*t*t;
      const top=grin+(-48+19*curve+2*t-grin)*gasp;
      const narrow=max(tired,comfort,.86*alarm)*(1-gasp);
      const gap=(30-6*stress+19*flinch+7*joy)*curve*(1+.21*t*(1-gasp))*(1-.79*narrow);
      return face(y,top-v*gap,lift);
    };
  }
  let last;
  for(const [v,color] of [[1,ink],[.86,ink],[.79,rgb(0x562541)],
    [.5,rgb(0x381d39)],[.18,rgb(0x23182e)],[0,ink]]){
    const row=Array.from({length:n+1},(_,i)=>m.feature(color,lip(i*2/n-1,v,2)));
    if(last)m.join(last,row,false);
    last=row;
  }
  for(const tongue of [true,false]){
    last=null;
    for(const v of [0,.5,1]){
      const row=Array.from({length:17},(_,i)=>{
        const u=i/8-1,t=tongue?.20+.48*u:-.27+.15*u;
        const h=tongue?.89-v*.36*(1-u*u):.08+(1-v)*.34*(1-u**6);
        const c=tongue?mix(rgb(0xd94e71),rgb(0xff9283),v):paper;
        return m.feature(c,lip(t,h,3.1));
      });
      if(last)m.join(last,row,false);
      last=row;
    }
  }
}

function feeler(m,s){
  const n=m.simple?10:20;
  // Two different lengths and curvatures, both bending from the root.
  let last;
  const profile=[[0,21],[.15,17],[.31,13],[.47,11],[.60,12],[.71,16],[.79,19],[.86,19],[.93,15],[.98,9],[1,0]];
  for(const [t,r] of profile){
    const y=s*(34+t*(18+35*t));
    const z=88+t*(s<0?97:76)-10*t*t;
    const x=-9-18*t+sin(t*PI)*13;
    const angle=s*(.10+.98*t);
    const bulb=t>=.63;
    const tint=mix(skin,rgb(0xe6f77f),smooth((t-.52)/.36));
    const row=m.ring(n,a=>{
      const px=x+r*cos(a),py=y+r*sin(a)*cos(angle),pz=z-r*sin(a)*sin(angle);
      return m.feature(tint,({gaze=0,worry=0,flinch=0,bob=0,step=0,joy=0,tired=0,alarm=0})=>{
        const wave=step-bob;
        return at(px-t*t*(17*flinch+12*wave+26*alarm-21*tired),
          py+t*t*(15*gaze+s*(13*worry+21*tired-11*joy)),
          pz+t*t*(17*wave-17*flinch-7*worry+15*joy-42*tired));
      },bulb?3:2);
    });
    if(last)m.join(last,row);
    last=row;
  }
}

export function portrait(m){
  head(m);
  for(const s of [-1,1]){
    eye(m,s);
    feeler(m,s);
  }
  smile(m);
}
