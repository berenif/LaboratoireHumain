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
  const n=m.compact?(m.simple?32:64):m.simple?40:80,rows=n/2;
  let last;
  for(let i=0;i<=rows;i++){
    const a=PI*(i/rows-.5),u=sin(a),r=cos(a);
    const row=m.ring(n,b=>{
      const x=depth(u)*r*cos(b),y=width(u)*r*sin(b),z=12+106*u;
      const front=smooth(x/45);
      const cheek=gauss((abs(y)-82)/24)*gauss((z+19)/21)*front;
      const orbit=gauss((abs(y)-42)/39)*gauss((z-13)/42)*front;
      let c=mix(skin,rgb(0x128ca6),.32*(1-front)+.16*max(0,u));
      if(m.compact){
        // Frosted cheeks, a softly lit muzzle and a shaded hairline.
        const fur=gauss((abs(y)-82)/40)*gauss((z+30)/36)*front;
        const muzzle=gauss(y/68)*gauss((z+48)/39)*front;
        c=mix(c,rgb(0xbff5e7),Math.min(1,.95*fur+.82*muzzle));
        c=mix(c,rgb(0x1489a4),.26*gauss((z-90)/24)*front);
      }else c=mix(c,rgb(0x80e8bf),cheek);
      c=mix(c,rgb(0x078a99),.7*orbit);
      return m.vertex(at(x,y,z),c,2);
    });
    if(last)m.join(last,row);
    last=row;
  }
  if(m.compact){
    // Overlapping, swept locks. Keep the centre offset from the
    // feelers and the lowest point of the fringe above the brows.
    m.tuft([[-12,-27,285,23,26],[-5,-33,305,24,18],
      [-7,-41,315,14,9],[-17,-53,317,0]],rgb(0x4bd4bf),2);
    m.tuft([[6,25,281,33,26],[4,32,302,26,22],[2,38,311,15,12],
      [-6,54,313,0]],skin,2);
    m.tuft([[30,-5,275,26,27],[26,1,297,34,26],[20,5,315,24,17],
      [13,-4,327,14,9],[9,-19,335,0]],rgb(0x64dec6),2,[0,1,0]);
    m.tuft([[28,-6,282,30,18],[49,-15,286,23,14],[61,-22,278,15,9],
      [69,-29,268,0]],rgb(0x51d4bf),2,[0,1,0]);
  }
  for(const s of [-1,1]){
    if(m.compact){
      m.tuft([[1,104*s,195,34,26],[7,124*s,198,28,20],[9,138*s,204,17,11],
        [0,150*s,218,0]],rgb(0x4fd5bf),2);
      m.tuft([[14,98*s,174,36,23],[19,120*s,174,27,19],[15,139*s,177,16,12],
        [6,155*s,185,0]],rgb(0x74e4c9),2);
      m.tuft([[8,93*s,160,29,25],[11,115*s,153,23,16],[8,128*s,150,15,10],
        [-2,139*s,151,0]],rgb(0x5edbc9),2);
    }
    const sides=m.compact&&m.simple?8:14;
    for(const [cy,cz,r] of [[78,-19,6],[91,-11,4.2],[94,-25,3.2]]){
      const spot=m.ring(sides,a=>m.vertex(face(s*cy+r*cos(a),cz+r*sin(a),1.6),rgb(0xe4f485),2));
      m.join(spot,m.ring(sides,()=>m.vertex(face(s*cy,cz,2),rgb(0xe4f485),2)));
    }
  }
}

function eye(m,s){
  const {compact}=m;
  const n=m.simple?20:36,cy=42*s,cz=17-s*(compact?1:3);
  const w=compact?35-s:33-s*2,h=compact?39-s:37-s*3;
  // The white, pupil and catchlight all sit on the same shallow dome.
  // When the eye closes, the dark rim remains as a bowed stroke.
  function lens(e,y,z,rim=0,lift=0){
    const amount=e.open??1;
    const open=compact&&amount<.09?0:Math.min(1.13,amount);
    const seam=cz+(1-open)*(4-7*(y/w)**2);
    const dome=(compact?11:16)*open*max(0,1-(y/w)**2-(z/h)**2);
    return face(cy+y,seam+z*open+rim*(1-open),1.8+dome+lift);
  }
  let last;
  for(const [r,color] of [[compact?1.07:1.10,ink],[1.01,ink],[1,paper],[.79,paper],[.57,paper],[.33,paper],[0,paper]]){
    const row=m.ring(n,a=>{
      const y=w*r*cos(a),z=h*r*sin(a),rim=(r>1?(r-1)*(compact?47:25):0)*sin(a);
      return m.feature(color,e=>lens(e,y,z,rim));
    });
    if(last)m.join(last,row);
    last=row;
  }
  function dot(radius,dy,dz,lift,color){
    let last;
    const iris=compact&&radius>10;
    const rings=iris?[1,.86,.75,.41,0]:compact?[1,0]:[1,.48,0];
    const sides=compact&&!iris?(m.simple?7:13):m.simple?12:22;
    for(const k of rings){
      const row=m.ring(sides,a=>{
        const u=k*radius*cos(a)+dy-s*4,v=k*radius*sin(a)+dz;
        const tint=iris&&k===.86?mix(ink,rgb(0x3899fa),.18+.68*max(0,-sin(a))):color;
        return m.feature(tint,e=>{
          // Keep the pupil round as the lids descend, then clip to their arc.
          const open=e.open??1,shrink=1-.18*(e.surprise??0)+.16*(e.joy??0);
          const raw=u*shrink+14*(e.gaze??0);
          const y=compact?Math.min(.96*w,max(-.96*w,raw)):raw;
          const limit=.96*h*sqrt(max(0,1-(y/w)**2));
          const liftEyes=(e.liftEyes??0)-(e.wrist??0)*(compact?.56:1);
          const z=Math.min(limit,max(-limit,(v*shrink+9*liftEyes)/max(.35,open)));
          return lens(e,y,z,0,lift*smooth(open/.15));
        });
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
  if(compact){
    dot(27,0,1,1.9,rgb(0x081831));
    dot(7.5,-7,10,3.1,rgb(0xffffff));
    dot(3.2,8,-5,3.1,rgb(0xe6fcff));
  }else{
    dot(11,0,1,1.3,ink);
    dot(3.2,-3.3,5,1.9,rgb(0xffffff));
  }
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
  const {compact}=m;
  const n=m.simple?20:40;
  // Use one curved coordinate system for the mouth, tooth and tongue
  // so the grin can tense or open without exposing the underlying skin.
  function lip(t,v,lift){
    const arc=1-t*t;
    return ({worry=0,flinch=0,surprise=0,relief=0,joy=0,tired=0,comfort=0,alarm=0})=>{
      const stress=Math.min(1,max(0,worry+.29*flinch-.43*relief));
      const gasp=smooth((max(flinch,surprise)-.2)/.56);
      const y=compact?1+(34-6*stress-6*gasp+9*joy-6*tired)*t:4+(58-16*stress-18*gasp+8*joy-13*tired)*t;
      const curve=arc+(sqrt(arc)-arc)*gasp;
      const grin=compact?-40+(11+5*joy-17*stress)*t*t+1.6*t:-33+(9+11*joy)*t*t+6*t-28*stress*t*t;
      const top=grin+(-48+19*curve+2*t-grin)*gasp;
      const narrow=max(tired,comfort,.86*alarm)*(1-gasp);
      const gap=compact?(6+max(0,8+14*joy+20*gasp-8*stress)*(1-narrow))*sqrt(curve):
        (30-6*stress+19*flinch+7*joy)*curve*(1+.21*t*(1-gasp))*(1-.79*narrow);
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
  for(const tongue of compact?[true]:[true,false]){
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
  const {compact}=m;
  const n=compact?(m.simple?8:14):m.simple?10:20;
  // Two different lengths and curvatures, both bending from the root.
  let last;
  for(const [t,r] of [[0,21],[.15,17],[.31,13],[.47,11],[.60,12],
    [.71,16],[.79,19],[.86,19],[.93,15],[.98,9],[1,0]]){
    const y=s*(34+t*(18+35*t)),z=88+t*(s<0?97:76)-10*t*t;
    const x=-9-18*t+sin(t*PI)*13;
    const angle=s*(.10+.98*t),bend=smooth((t-.05)/.72);
    const tint=mix(skin,compact?rgb(0xfffb84,1.22):rgb(0xe6f77f),smooth((t-.52)/.36));
    const row=m.ring(n,a=>{
      const px=x+r*cos(a),py=y+r*sin(a)*cos(angle),pz=z-r*sin(a)*sin(angle);
      return m.feature(tint,({gaze=0,worry=0,flinch=0,bob=0,step=0,joy=0,tired=0,alarm=0,interest=0,comfort=0,anticipation=0})=>{
        const wave=step-bob;
        if(compact){
          // Fold gently outward on contact. When tired, the tips sag
          // well to the side of the crown so they remain visible.
          const rest=Math.max(comfort,tired),perk=Math.max(interest,anticipation)*(1-rest);
          return at(px-bend*(17*flinch+10*wave+22*alarm-18*tired),
            py+bend*(11*gaze+s*(7*worry+37*rest-17*perk)),
            pz+bend*(10*wave-12*flinch-7*worry+6*joy+17*perk-52*tired-23*comfort*(1-tired)));
        }
        return at(px-t*t*(17*flinch+12*wave+26*alarm-21*tired),
          py+t*t*(15*gaze+s*(13*worry+21*tired-11*joy)),
          pz+t*t*(17*wave-17*flinch-7*worry+15*joy-42*tired));
      });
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
