// Wide cheeks, asymmetric eyes and two pliable, light-tipped feelers.
// The face points down +X. All features use the same head-local coordinates.
import {pivots,rgb,mix,smooth,gauss} from './human-rig.js';

const {cos,sin,abs,sqrt,max,PI}=Math;
const [,,headZ]=pivots[2];
const ink=rgb(0x10213c),paper=rgb(0xfff9e8),skin=rgb(0x39d0bb);
const blue=rgb(0x609aed),ice=rgb(0x8dbbfb),gold=rgb(0xffdc4f);
const at=(x,y,z)=>[x,y,z+headZ];
const width=z=>124*(1-.17*z);
const depth=z=>98*(1-.07*z);
function face(y,z,lift=0){
  const u=(z-12)/106;
  const x=depth(u)*sqrt(max(0,1-u*u-(y/width(u))**2));
  return at(x+lift,y,z);
}

function head(m){
  const n=m.compact?(m.simple?40:72):m.simple?40:80,rows=n/2;
  let last;
  for(let i=0;i<=rows;i++){
    const a=PI*(i/rows-.5),u=sin(a),r=cos(a);
    const row=m.ring(n,b=>{
      const x=depth(u)*r*cos(b),y=width(u)*r*sin(b),z=12+106*u;
      const front=smooth(x/45);
      const orbit=gauss((abs(y)-42)/39)*gauss((z-13)/42)*front;
      let c;
      if(m.compact){
        const fur=gauss((abs(y)-82)/47)*gauss((z+36)/31)*front;
        const muzzle=gauss(y/64)*gauss((z+53)/38)*front;
        c=mix(blue,rgb(0x2965cd),.48*(1-front)+.38*gauss((z-97)/20));
        c=mix(c,ice,Math.min(1,.36*fur+.36*muzzle));
        c=mix(c,rgb(0x153782),.65*orbit);
      }else{
        const cheek=gauss((abs(y)-82)/24)*gauss((z+19)/21)*front;
        c=mix(skin,rgb(0x128ca6),.32*(1-front)+.16*max(0,u));
        c=mix(c,rgb(0x80e8bf),cheek);
        c=mix(c,rgb(0x078a99),.7*orbit);
      }
      return m.vertex(at(x,y,z),c,2);
    });
    if(last)m.join(last,row);
    last=row;
  }
  if(m.compact){
    // Overlapping, swept locks. Keep the centre offset from the
    // feelers and the lowest point of the fringe above the brows.
    m.tuft([[-13,-8,291,30,22],[-13,-18,307,28,21],
      [-19,-30,317,15,12],[-28,-47,327,0]],blue,2);
    m.tuft([[9,10,285,32,25],[16,23,301,25,19],[15,34,308,15,10],
      [10,51,309,0]],rgb(0x71a4ed),2);
    m.tuft([[21,10,278,28,23],[23,9,301,27,24],[19,-2,315,20,18],
      [12,-19,322,13,10],[4,-34,324,8,6],[-3,-46,332,0]],rgb(0x73acfb),2,[0,1,0]);
    m.tuft([[27,21,299,23,18],[45,9,302,24,17],[61,-9,296,22,14],
      [69,-20,284,15,12],[77,-20,272,10,8],[82,-12,263,0]],rgb(0x76adf9),2,[0,1,0]);
    m.tuft([[39,12,298,14,11],[52,-8,300,13,10],[59,-25,293,10,8],
      [62,-39,281,6,5],[66,-51,279,0]],ice,2);
  }
  for(const s of [-1,1]){
    if(m.compact){
      // Fan the tips out and back, with shorter locks over the roots.
      m.tuft([[-6,94*s,208,46,30],[-8,114*s,207,42,27],[-13,130*s,209,35,22],
        [-17,143*s,215,25,16],[-20,152*s,224,14,10],[-24,159*s,238,0]],rgb(0x5d9bef),2);
      m.tuft([[15,94*s,176,49,32],[17,115*s,178,42,26],[14,132*s,178,34,20],
        [7,146*s,181,25,14],[-2,158*s,187,13,8],[-11,168*s,199,0]],rgb(0x629bee),2);
      m.tuft([[10,89*s,157,40,26],[11,110*s,150,35,22],[6,127*s,147,25,17],
        [1,141*s,149,15,10],[-9,155*s,157,0]],rgb(0x548ee6),2);
      m.tuft([[28,79*s,158,28,21],[34,97*s,143,24,16],[28,116*s,134,14,10],
        [17,135*s,134,0]],rgb(0x6399ed),2);
      m.tuft([[21,104*s,190,20,12],[26,121*s,188,16,11],[23,134*s,190,10,7],
        [13,148*s,201,0]],rgb(0x79aff5),2);
      m.tuft([[18,97*s,209,10,10],[20,120*s,220,10,6],
        [14,138*s,224,7,5],[4,151*s,237,0]],rgb(0x79aff5),2);
    }
    const sides=m.compact&&m.simple?8:14;
    const spots=m.compact?[[78,-26,5.8],[88,-12,4.6],[94,-26,3.9]]:[[78,-19,6],[91,-11,4.2],[94,-25,3.2]];
    for(const [cy,cz,r] of spots){
      const color=m.compact?gold:rgb(0xe4f485);
      const spot=m.ring(sides,a=>m.vertex(face(s*cy+r*cos(a),cz+r*sin(a),1.6),color,2,3));
      m.join(spot,m.ring(sides,()=>m.vertex(face(s*cy,cz,m.compact?3:2),m.compact?rgb(0xfff9a4):color,2,3)));
    }
  }
}

function eye(m,s){
  const {compact}=m;
  const n=m.simple?20:36,cy=(compact?44:42)*s,cz=compact?13:17-s*3;
  const w=compact?36:33-s*2,h=compact?39:37-s*3;
  // The white, pupil and catchlight all sit on the same shallow dome.
  // When the eye closes, the dark rim remains as a bowed stroke.
  function lens(e,y,z,rim=0,lift=0){
    const amount=e.open??1;
    const open=compact&&amount<.09?0:Math.min(1.13,amount);
    const seam=cz+(1-open)*(compact?4-14*(y/w)**2:4-7*(y/w)**2);
    const dome=(compact?12:16)*open*max(0,1-(y/w)**2-(z/h)**2);
    return face(cy+y,seam+z*open+rim*(1-open),1.8+dome+lift);
  }
  let last;
  const white=compact?rgb(0xfffaf7):paper;
  for(const [r,color] of [[compact?1.065:1.10,ink],[1.01,ink],[1,white],[.79,white],[.57,white],[.33,white],[0,white]]){
    const row=m.ring(n,a=>{
      const y=w*r*cos(a),z=h*r*sin(a);
      const rim=(compact?max(0,r-1.01)*89:max(0,r-1)*25)*sin(a);
      // Collapse the white onto the inner edge of the lid during a
      // full blink. A fan of triangles across the arc leaves a pale seam.
      const closedY=w*1.01*cos(a);
      return m.feature(color,e=>lens(e,compact&&r<1.01&&e.open<.09?closedY:y,z,rim));
    });
    if(last)m.join(last,row);
    last=row;
  }
  function dot(radius,dy,dz,lift,color){
    let last;
    const iris=compact&&radius>10;
    const rings=iris?[1,.94,.83,.73,.63,.36,0]:compact?[1,0]:[1,.48,0];
    const sides=compact&&!iris?(m.simple?7:13):m.simple?12:22;
    for(const k of rings){
      const row=m.ring(sides,a=>{
        const u=k*radius*cos(a)+dy-s*(compact?6:4),v=k*radius*sin(a)+dz;
        const irisBand=iris&&k<1&&k>.63;
        const tint=irisBand?mix(rgb(0x0b2a68),rgb(0x2689ee),
          (.48-.48*sin(a))*(k===.83?1:.62)):color;
        return m.feature(tint,e=>{
          // Keep the pupil round as the lids descend, then clip to their arc.
          const open=e.open??1,shrink=1-.18*(e.surprise??0)+(compact?.06:.16)*(e.joy??0);
          if(compact&&open<.09)return at(0,0,0);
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
    dot(25.5,0,6,1.9,rgb(0x070d29));
    dot(7,-9,16,3.5,rgb(0xffffff));
    dot(2.1,17,-3,3.4,rgb(0xa6c9ff));
  }else{
    dot(11,0,1,1.3,ink);
    dot(3.2,-3.3,5,1.9,rgb(0xffffff));
  }
  last=null;
  for(const edge of [-1,0,1]){
    const row=Array.from({length:17},(_,i)=>{
      const t=i/8-1,y=cy+(compact?22:19)*t;
      const thick=(compact?4.8:4.2)*sqrt(max(0,1-t*t));
      if(compact)return m.feature(ink,({worry=0,joy=0,tired=0,interest=0,comfort=0,surprise=0})=>{
        const arch=65+(8+4*surprise)*(1-t*t)+edge*thick;
        const raise=worry*(2-10*t*s)+4*joy-9*tired-3*comfort+interest*(3-5*s);
        return face(y,Math.min(89,arch+raise-5*t*s),2.6);
      });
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
      const y=compact?(26-5*stress-7*gasp+5*joy-5*tired)*t:4+(58-16*stress-18*gasp+8*joy-13*tired)*t;
      const curve=arc+(sqrt(arc)-arc)*gasp;
      const grin=compact?-34+(8+3*joy-12*stress)*t*t+1.4*t:-33+(9+11*joy)*t*t+6*t-28*stress*t*t;
      const top=grin+(-48+19*curve+2*t-grin)*gasp;
      const narrow=max(tired,compact?comfort*(1-max(0,joy)):comfort,.86*alarm)*(1-gasp);
      const gap=compact?(5+max(0,22+10*joy+11*gasp-14*stress)*(1-narrow))*sqrt(curve):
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
        const u=i/8-1,t=compact?.02+.66*u:tongue?.20+.48*u:-.27+.15*u;
        const h=compact?.9-v*(.36+.14*sin(PI*u)**2)*(1-u**4):tongue?.89-v*.36*(1-u*u):.08+(1-v)*.34*(1-u**6);
        const c=compact?mix(rgb(0xe04c6a),rgb(0xff8795),v):tongue?mix(rgb(0xd94e71),rgb(0xff9283),v):paper;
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
  const profile=compact?[[0,18],[.16,16],[.34,13],[.49,11],[.59,12],[.63,15],
    [.70,19],[.8,21],[.89,19],[.96,14],[.99,7],[1,0]]:
    [[0,21],[.15,17],[.31,13],[.47,11],[.60,12],[.71,16],[.79,19],[.86,19],[.93,15],[.98,9],[1,0]];
  for(const [t,r] of profile){
    const y=s*(compact?41+t*(20+39*t):34+t*(18+35*t));
    const z=compact?84+t*(s<0?103:94)-24*t*t:88+t*(s<0?97:76)-10*t*t;
    const x=compact?-11-8*t+sin(t*PI)*12:-9-18*t+sin(t*PI)*13;
    const angle=s*(.10+.98*t),bend=smooth((t-.05)/.72);
    const bulb=t>=.63;
    const tint=compact?(bulb?mix(rgb(0xffba39),rgb(0xffe467,1.13),smooth((t-.63)/.25)):mix(blue,rgb(0x1e4eb4),t)):
      mix(skin,rgb(0xe6f77f),smooth((t-.52)/.36));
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
