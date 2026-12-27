import {rgb,mix,smooth,clamp} from './human-rig.js';

const {cos,sin,sqrt,min,max,PI,abs}=Math;
const ink=rgb(0x0b1936),navy=rgb(0x102958),blue=rgb(0x4888e4);

// One target, two converging eyes. Shorten both displacements together
// near the edge of a diagonal glance, keeping both catchlights in view.
export function eyePose(e={}){
  const gaze=e.gaze??0,raise=(e.liftEyes??0)-.59*(e.wrist??0);
  const focus=24-10*abs(gaze),up=18+28*raise;
  const range=(32*abs(gaze)+focus)**2+up**2;
  const travel=1/sqrt(1+max(0,range-1590)*.000375);
  const amount=min(1.13,e.open??1);
  const open=max(0,amount-.123*(1-smooth((amount-.123)/.24)));
  return {x:32*gaze*travel,focus:focus*travel,z:up*travel,open,
    size:1.018-.17*(e.surprise??0)+.034*(e.joy??0)};
}

// All facial patches share the surface equation of the underlying fur.
// The lids close over the iris. The pupil and both glints travel together.
function eye(m,face,s,textured){
  const n=m.simple?32:40,cy=151*s,cz=148,h=119,w=121;
  function lens(e,y,z,rim=0,lift=0){
    const {open}=e.eyes??eyePose(e);
    // The lower lid retains its shallow bowl during the blink. Only
    // the last part of the closing movement turns into a happy arc.
    const side=(y/w)**2;
    const bend=(1-open)*(21-(46-33*open)*side-(37-70*side)*(e.tired??0));
    const height=cz+bend+open*z+rim*(1-open);
    const dome=24*open*max(0,1-(y/w)**2-(z/h)**2);
    return face(cy+y,height,2.4+dome+lift);
  }
  let last;
  const rings=m.simple?[1.116,1.056,1.028,1.014,.99,.93,.8,.58,.32,0]:[1.117,1.072,1.044,1.03,1.014,.994,.965,.91,.82,.67,.5,.32,.16,0];
  for(const r of rings){
    const row=m.ring(n,a=>{
      const x=cos(a),z=sin(a);
      const rim=r>1;
      const shade=smooth((r-.50)/.52)*(.82+.22*z);
      // In Canvas, keep the linework navy to distinguish it from the
      // moving sapphire disks. The shader adds a soft edge to the lids.
      const feather=textured?.018+.94*smooth((r-1.035)/.072):.06+.84*smooth((r-1.05)/.066);
      const color=rim?mix(ink,rgb(0x4168b1),feather):
        mix(rgb(0xfffcfa),rgb(0xb5b0c1),shade*.85);
      const edge=r>1?1+(r-1)*(.87+.25*z):r;
      const curl=min(r,1.05)-1.014;
      const i=m.feature(color,e=>{
        const u=(e.eyes??eyePose(e)).open===0?1.016:edge;
        return lens(e,w*u*x,h*edge*z,363*max(0,curl)*z);
      });
      // Coordinates on the open cornea in millimetres. Projecting
      // the iris here keeps the eyelids above the glints at every angle.
      if(textured){
        m.comb[3*i]=w*edge*x;
        m.comb[3*i+1]=h*edge*z;
        m.comb[3*i+2]=-1-r;
      }
      return i;
    });
    if(last)m.join(last,row);
    last=row;
  }
  if(!textured)canvasIris(m,lens,s,w,h);

  // Swept eyebrows, rounded inside and tapering away from the nose.
  last=null;
  for(const edge of [-1,0,1]){
    const count=m.simple?13:23;
    const row=Array.from({length:count},(_,i)=>{
      const t=-cos(PI*i/(count-1));
      const thick=(textured?17.2:14.2)*max(0,1-t*t)**.55*(1-.42*t);
      const y=cy+71*t*s+18*s;
      const vertex=m.feature(edge===-1?ink:textured&&edge===1?rgb(0x1e4181):navy,e=>{
        const worry=e.worry??0,joy=e.joy??0,tired=e.tired??0;
        const lift=13*(e.surprise??0)+9*joy-25*tired-16*(e.comfort??0)
          +(e.interest??0)*(5-9*s)-22*worry*t;
        const z=299-22*t+24*(1-t*t)+edge*thick+lift;
        return face(y,min(354,z),6+(1-abs(edge))*5);
      });
      if(textured){
        m.comb[3*vertex]=t;
        m.comb[3*vertex+1]=edge;
        m.comb[3*vertex+2]=1;
      }
      return vertex;
    });
    if(s<0)row.reverse();
    if(last)m.join(last,row,false);
    last=row;
  }
  // Three slightly domed flecks per cheek.
  for(const [x,z,r] of [[278,0,18],[310,39,15],[333,-9,12]]){
    last=null;
    for(const k of [1,.76,0]){
      const row=m.ring(m.simple?12:16,a=>{
        const color=mix(rgb(0xe4a337),rgb(0xffee8c),.79*(1-k*k)+.32*k*(1+sin(a)));
        return m.vertex(face(s*x+r*k*cos(a),z+r*k*sin(a),5+9*(1-k*k)),color,2,3);
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
}

// The depth-buffered Canvas renderer uses coloured rings on the
// same curved surface in place of a sampled iris.
function canvasIris(m,lens,s,w,h){
  function disk(rows,sides,dx,dz,lift,color){
    let last;
    for(const k of rows){
      const row=m.ring(sides,a=>{
        const u=dx+k*cos(a),v=dz+k*sin(a);
        return m.feature(color(k,a),e=>{
          const {x,z,focus,open,size}=e.eyes??eyePose(e);
          if(!open)return [0,0,0];
          const y=max(-.994*w,min(.994*w,u*size+x-focus*s));
          const edge=h*sqrt(max(0,1.014-(y/w)**2));
          const height=max(-edge,min(edge,(v*size+z)/open));
          return lens(e,y,height,0,lift*smooth(open/.16));
        });
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
  const ringsIris=m.simple?[82,77,68,59,54,49,32,0]:[82,80,76,71,66,61,57,54,52,48,41,28,12,0];
  disk(ringsIris,m.simple?22:36,0,0,2.4,(r,a)=>{
    const l=.5-.5*sin(a);
    if(r<=54)return mix(rgb(0x02071c),rgb(0x203967),(.10+.74*(1-l)**2)*(r/54)**2);
    const band=smooth((r-54)/11)*smooth((84-r)/17);
    return mix(rgb(0x07132d),rgb(0x227def),(.17+.83*l)*(.225+.80*band)*(.94+.069*cos(a*14)));
  });
  const dot=(radius,x,z,c)=>disk([radius,0],m.simple?10:20,x,z,5.5,()=>rgb(c));
  dot(21,-32,34,0xffffff);
  dot(4.2,52,-34,0xeaf2ff);
}

function mouth(m,face){
  const n=m.simple?22:40;
  function lip(t,v,lift){
    const arc=max(0,1-t*t);
    return e=>{
      const joy=e.joy??0;
      const stress=clamp((e.worry??0)-.25+.35*(e.flinch??0)-.45*(e.relief??0));
      const gasp=smooth((max(e.flinch??0,e.surprise??0)-.21)/.57);
      const tired=e.tired??0;
      const quiet=max(tired,(e.comfort??0)*(1-max(0,joy)),.8*(e.alarm??0))*(1-gasp);
      const y=(86+11*joy-22*stress-36*gasp-21*tired)*t;
      const grin=-13+(26+10*joy-42*stress)*t*t+2.7*t-4*smooth(1-arc/.18);
      const top=grin+(-30+47*sqrt(arc)-grin)*gasp;
      const gap=(7+max(0,68+18*joy+30*gasp-42*stress)*(1-quiet))*sqrt(arc);
      return face(y,max(-120,top-v*gap),lift*arc-.18);
    };
  }
  let last;
  for(const [v,c] of [[1,0x46152c],[.89,0x792e46],[.67,0x551d37],[.42,0x3c1028],[.13,0x2c0e1e],[0,0x1e0e22]]){
    const row=Array.from({length:n+1},(_,i)=>m.feature(rgb(c),lip(i*2/n-1,v,1.3+1.4*sin(v*PI))));
    if(last)m.join(last,row,false);
    last=row;
  }
  last=null;
  const steps=m.simple?18:32;
  for(const v of [0,.28,.59,.85,1]){
    const row=Array.from({length:steps+1},(_,i)=>{
      const u=i*2/steps-1,t=.019+.71*u,dimple=sin(PI*(u-.06))**2;
      const h=.968-v*(.381+.097*dimple)*max(0,1-u**4)**.61;
      const color=mix(rgb(0x971f42),rgb(0xff96a6),(.72+.28*dimple)*(.31+.69*sin(PI*v)));
      return m.feature(color,lip(t,h,3.8+1.0*dimple));
    });
    if(last)m.join(last,row,false);
    last=row;
  }
}

// Use the very same moving cross sections for the visible antennae
// and their touch targets. The centre of a bulb is its equator at r=0.
function feelerRing(s,t,r,h){
  const big=s<0,radius=big?86:57,length=big?265:183,bulb=h!=null;
  const u=bulb?1:min(t,1);
  const bend=smooth((t-.05)/1.3);
  const angle=s*(.09+.73*u);
  const x=-22+u*(big?100:-63);
  const y=s*(113+35*u+(big?73:89)*u*u);
  const z=339+length*(1.22*u-.22*u*u);
  const a=bulb?radius*h+42:0;
  return theta=>{
    const px=x+r*cos(theta),py=y+r*sin(theta)*cos(angle)+a*sin(angle),pz=z-r*sin(theta)*sin(angle)+a*cos(angle);
    return e=>{
      const tired=e.tired??0,rest=max(tired,e.comfort??0);
      const perk=max(e.interest??0,e.anticipation??0)*(1-rest);
      const wave=(e.step??0)-5*(e.bob??0);
      const flinch=e.flinch??0;
      const lift=e.feelerLift?.[big?0:1];
      const twitch=s===e.feelerSide?e.twitch:0;
      return [px+bend*((lift?.[0]??0)+33*tired-45*flinch-23*wave-46*(e.alarm??0)),
        py+bend*((lift?.[1]??0)+26*(e.gaze??0)+s*(19*(e.worry??0)+123*rest-31*perk+99*twitch)),
        pz+bend*((lift?.[2]??0)+19*wave-32*flinch-16*(e.worry??0)+12*(e.joy??0)+41*perk-120*tired-63*rest-68*twitch)];
    };
  };
}
const bulbs=[-1,1].map(s=>feelerRing(s,1.29,0,0)(0));
export function feelerTip(e,s){
  return bulbs[s<0?0:1](e).map(mm=>mm*.001);
}

function antenna(m,s){
  // The bulbs are different sizes. Grade from blue to gold across
  // the end of each stalk, under a fine layer of down.
  const big=s<0,radius=big?86:57;
  const stalk=[[0,70],[.23,59],[.39,46],[.59,37],[.72,37],[big?.83:.90,big?42:36]];
  const globe=Array.from({length:m.simple?10:17},(_,i)=>{
    const start=big?-.97:-.88;
    const a=start+(PI/2-start)*i/(m.simple?9:16);
    return [1+.29+.36*sin(a),radius*cos(a),sin(a)];
  });
  let last;
  for(const [t,r,h] of [...stalk,...globe]){
    const bulb=h!=null,u=bulb?1:min(1,t);
    const ring=feelerRing(s,t,r,h);
    const down=mix(rgb(0xffbd4e),rgb(0xffeb81,1.10),smooth(((h??-1)+.71)/1.45));
    const c=bulb?mix(rgb(0xe0c19a),down,smooth((h+.86)/.36)):
      mix(mix(blue,rgb(0x255ac2),.62*sin(PI*u)**2),rgb(0x87a5d6),.82*smooth((u-.73)/.20));
    const row=m.ring(m.simple?12:20,theta=>{
      const i=m.feature(c,ring(theta),bulb?5:4);
      // Lay gold down over the joint while the shaft brushes back
      // towards the crown. The tufts follow the deflecting bulbs.
      const sweep=bulb?(h<-.32?-15:23):-39;
      m.comb[3*i]=sweep*(big?.32:-.24);
      m.comb[3*i+1]=s*sweep*(.38+.53*u);
      m.comb[3*i+2]=sweep;
      return i;
    });
    if(last)m.join(last,row);
    last=row;
  }
}

export function companionFace(m,face,textured){
  for(const s of [-1,1]){
    eye(m,face,s,textured);
    antenna(m,s);
  }
  mouth(m,face);
}
