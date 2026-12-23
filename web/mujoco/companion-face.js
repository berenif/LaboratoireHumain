import {rgb,mix,smooth,clamp} from './human-rig.js';

const {cos,sin,sqrt,min,max,PI,abs}=Math;
const ink=rgb(0x0b1936),navy=rgb(0x102958),blue=rgb(0x4888e4);

// All facial patches share the surface equation of the underlying fur.
// The lids close over the iris. The pupil and both glints travel together.
function eye(m,face,s){
  const n=m.simple?22:40,cy=151*s,cz=148,h=119,w=121;
  function lens(e,y,z,rim=0,lift=0){
    const amount=e.open??1;
    const open=amount<.09?0:min(1.13,amount);
    // The lower lid retains its shallow bowl during the blink. Only
    // the last part of the closing movement turns into a happy arc.
    const bend=(1-open)*(21-(46-33*open)*(y/w)**2-22*(e.tired??0));
    const height=cz+bend+open*z+rim*(1-open);
    const dome=27*open*max(0,1-(y/w)**2-(z/h)**2);
    return face(cy+y,height,2.4+dome+lift);
  }
  let last;
  const rings=m.simple?[1.079,1.053,1.016,1,.93,.8,.58,.32,0]:[1.084,1.052,1.032,1.016,1,.97,.91,.82,.67,.5,.32,.16,0];
  for(const r of rings){
    const row=m.ring(n,a=>{
      const x=cos(a),z=sin(a);
      const rim=r>1.015;
      const shade=smooth((r-.54)/.49)*(.86+.14*z);
      const color=rim?mix(ink,rgb(0x486598),r>1.06?.79:.06):
        mix(rgb(0xfffcfa),rgb(0xbcb9c9),shade*.8);
      return m.feature(color,e=>{
        const closed=(e.open??1)<.09;
        const edge=r>1.016?r+.011*z:r;
        const u=(closed?1.016:edge)*x;
        const curl=min(r,1.064)-1.016;
        return lens(e,w*u,h*edge*z,325*max(0,curl)*z);
      });
    });
    if(last)m.join(last,row);
    last=row;
  }
  function disk(rows,sides,dx,dz,lift,color){
    let last;
    for(const k of rows){
      const row=m.ring(sides,a=>{
        const u=dx+k*cos(a),v=dz+k*sin(a);
        const i=m.feature(color(k,a),e=>{
          const open=min(1.13,e.open??1);
          if(open<.09)return [0,0,0];
          const size=1.018-.17*(e.surprise??0)+.034*(e.joy??0);
          const gaze=e.gaze??0,raise=(e.liftEyes??0)-.59*(e.wrist??0);
          const focus=23-7*abs(gaze);
          const y=max(-.976*w,min(.976*w,u*size+35*gaze-focus*s));
          const edge=.976*h*sqrt(max(0,1-(y/w)**2));
          const z=max(-edge,min(edge,(v*size+17+33*raise)/open));
          return lens(e,y,z,0,lift*smooth(open/.23));
        });
        if(!dx&&!dz){
          // Iris-local coordinates for the radial sapphire fibres and
          // the curved window reflected in the cornea.
          m.comb[3*i]=u/82;
          m.comb[3*i+1]=v/82;
          m.comb[3*i+2]=1;
        }
        return i;
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
  const ringsIris=m.simple?[82,77,68,59,54,49,32,0]:[82,80,76,71,66,61,57,54,52,48,41,28,12,0];
  disk(ringsIris,m.simple?18:36,0,0,2.4,(r,a)=>{
    const l=.5-.5*sin(a);
    if(r<=54)return mix(rgb(0x03081d),rgb(0x233d6b),(.10+.74*(1-l)**2)*(r/54)**2);
    const band=smooth((r-54)/11)*smooth((84-r)/17);
    return mix(rgb(0x07132d),rgb(0x2483ee),(.22+.78*l)*(.27+.77*band)*(.94+.089*cos(a*14)));
  });
  const dot=(radius,x,z,c)=>disk([radius,0],m.simple?10:20,x,z,5.5,()=>rgb(c));
  dot(21.3,-32,34,0xffffff);
  dot(4.4,52,-34,0xd4e8ff);

  // Swept eyebrows, rounded inside and tapering away from the nose.
  last=null;
  for(const edge of [-1,0,1]){
    const count=m.simple?13:23;
    const row=Array.from({length:count},(_,i)=>{
      const t=2*i/(count-1)-1;
      const thick=15*max(0,1-t*t)**.47*(1-.35*t);
      const y=cy+74*t*s+15*s;
      return m.feature(edge===-1?ink:navy,e=>{
        const worry=e.worry??0,joy=e.joy??0,tired=e.tired??0;
        const lift=13*(e.surprise??0)+9*joy-25*tired-16*(e.comfort??0)
          +(e.interest??0)*(5-9*s)-22*worry*t;
        const z=297-19*t+24*(1-t*t)+edge*thick+lift;
        return face(y,min(354,z),6+(1-abs(edge))*5);
      });
    });
    if(s<0)row.reverse();
    if(last)m.join(last,row,false);
    last=row;
  }
  // Three slightly domed flecks per cheek.
  for(const [x,z,r] of [[278,0,18],[310,39,15],[333,-9,12]]){
    last=null;
    for(const k of [1,.76,0]){
      const row=m.ring(m.simple?9:16,a=>{
        const color=mix(rgb(0xe4a337),rgb(0xffee8c),.79*(1-k*k)+.32*k*(1+sin(a)));
        return m.vertex(face(s*x+r*k*cos(a),z+r*k*sin(a),5+9*(1-k*k)),color,2,3);
      });
      if(last)m.join(last,row);
      last=row;
    }
  }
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
      const grin=-13+(25+10*joy-42*stress)*t*t+2.7*t;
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
      const u=i*2/steps-1,t=.026+.69*u,dimple=sin(PI*u)**2;
      const h=.961-v*(.345+.124*dimple)*max(0,1-u**4)**.60;
      const color=mix(rgb(0xad2e4d),rgb(0xff9fa9),(.59+.41*dimple)*(.29+.71*sin(v*PI)));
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
      return [px+bend*((lift?.[0]??0)+33*tired-45*flinch-23*wave-46*(e.alarm??0)),
        py+bend*((lift?.[1]??0)+26*(e.gaze??0)+s*(19*(e.worry??0)+123*rest-31*perk)),
        pz+bend*((lift?.[2]??0)+19*wave-32*flinch-16*(e.worry??0)+12*(e.joy??0)+41*perk-120*tired-63*rest)];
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
  const stalk=[[0,68],[.23,54],[.44,40],[.61,37],[.78,40],[.89,44],[.955,big?45:37]];
  const globe=Array.from({length:m.simple?10:17},(_,i)=>{
    const a=-.95+(PI/2+.95)*i/(m.simple?9:16);
    return [1+.29+.36*sin(a),radius*cos(a),sin(a)];
  });
  let last;
  for(const [t,r,h] of [...stalk,...globe]){
    const bulb=h!=null,u=bulb?1:min(1,t);
    const ring=feelerRing(s,t,r,h);
    const row=m.ring(m.simple?12:20,theta=>{
      const down=mix(rgb(0xffa336),rgb(0xffe664,1.11),smooth(((h??-1)+.71)/1.45));
      const c=bulb?mix(rgb(0xc9a976),down,smooth((h+.85)/.31)):
        mix(mix(blue,rgb(0x2659bb),.68*(1-u)),rgb(0xc6bcac),.72*smooth((u-.785)/.17));
      const i=m.feature(c,ring(theta),bulb?5:4);
      // Lay gold down over the joint while the shaft brushes back
      // towards the crown. The tufts follow the deflecting bulbs.
      const sweep=bulb?(h<-.32?-19:21):-48;
      m.comb[3*i]=sweep*(big?.32:-.24);
      m.comb[3*i+1]=s*sweep*(.38+.53*u);
      m.comb[3*i+2]=sweep;
      return i;
    });
    if(last)m.join(last,row);
    last=row;
  }
}

export function companionFace(m,face){
  for(const s of [-1,1]){
    eye(m,face,s);
    antenna(m,s);
  }
  mouth(m,face);
}
