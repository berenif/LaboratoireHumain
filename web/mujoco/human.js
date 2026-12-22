// One continuous skin for the laboratory bodies and the compact companion. All profiles are in millimetres in bind space.
import {Surface,humanRig,armLength,pivots,rgb,mix,smooth,gauss} from './human-rig.js';
import {portrait} from './portrait.js';

const {sin,cos,abs,PI}=Math;
const skin=rgb(0x35ccba),deep=rgb(0x15949e),mint=rgb(0x86efd0);
const pad=rgb(0xa6f1c8),belly=rgb(0xb4f5d6);
const shade=(color,k)=>color.map(c=>c*k);

function trunk(m){
  const n=m.compact?(m.simple?16:40):m.simple?24:48,arc=n/4,rows=n/8;
  const cut=i=>(i+n/8)%(n/2)>=n/4;
  // Each leg starts on half the pelvis loop. The arms start on openings
  // cut from the torso. All four joints share vertices with their parent.
  let last;
  const holes=[];
  function row(z,depth,width,offset,open=false){
    const ring=m.ring(n,(a,i)=>{
      if(open&&z<58&&cut(i)&&cut((i+n-1)%n))return null;
      const x=cos(a),y=sin(a),side=abs(y);
      const round=m.compact?gauss((z+218)/235):0;
      const tummy=gauss((z+342)/117)*Math.max(x,0);
      const px=offset+x*(depth+16*tummy+round*(53+22*Math.max(x,0)));
      const py=y*(width+73*round);
      const pz=z+smooth((z+46)/104)*(side*11-11);
      // The bib has a scalloped edge that bends with the abdomen.
      const bib=(y/.91)**2+((z+212)/256)**2+.035*sin(z*.061+3*y);
      const patch=(y/.73)**2+((z+287)/184)**2;
      const color=m.compact?mix(skin,rgb(0xeefaf4),smooth((1.38-bib)/.77)*smooth(x*2.35)):
        mix(skin,belly,smooth((1.42-patch)/1.32)*Math.max(0,x));
      const k=1-.12*side**6-.17*gauss((z-58)/35)*x**4-.07*gauss((z+474)/48);
      const hip=y<0?5:8;
      const w=z<-425?[4,hip,smooth((-z-425)/94)*smooth(side*2)]:
        z<-260?[3,4,smooth((-z-254)/145)]:[1,3,smooth((-z-106)/151)];
      if(!m.compact)return m.vertex([px,py,pz],shade(color,k),w);
      // Sculpt the ruff into the same rings as the belly. A broken rim
      // along the fur catches light, with a soft baked shadow beneath it.
      const axis=(m.simple?8:15)*a;
      const front=smooth((x-.32)/.5);
      const tuft=(.5+.5*cos(axis+.42*sin(4*a)))**2;
      const edge=front*gauss((z+81)/16);
      const fringe=edge*(.25+.75*tuft);
      const fluff=front*(.5-.5*cos(axis))*gauss((z+147)/22);
      const tint=1+.065*fringe+.056*fluff-.08*front*gauss((z+110)/15);
      return m.vertex([px+18*fringe+9*fluff,py+y*(25*fringe+11*fluff),
        pz-41*fringe-16*fluff+front*edge*side*20],shade(color,k*tint),w);
    });
    if(last){
      if(open){
        for(let i=0;i<n;i++)if(!cut(i)){
          const j=(i+1)%n;
          m.join([last[i],last[j]],[ring[i],ring[j]],false);
        }
      }else m.join(last,ring);
    }
    last=ring;
    return ring;
  }
  const hips=row(-482,85,150,-11);
  for(const p of [
    [-464,92,150,-11],[-449,97,149,-10],[-434,101,145,-9],[-413,105,143,-8],
    [-390,106,141,-6],[-369,105,138,-4],[-348,102,134,-2],[-319,96,127,0],
    [-289,89,117,1],[-255,80,104,0],[-222,73,96,-1],[-187,69,92,-2],
    [-147,68,93,-2],[-118,69,98,-2],[-94,70,105,-2],[-71,72,114,-1],[-52,73,123,0]
  ]){
    if(m.compact&&p[0]===-147)row(-159,68,93,-2);
    if(m.compact&&p[0]===-71)row(-82,71,109,-1);
    row(...p);
  }
  holes.push(last);
  for(let i=1;i<=rows;i++){
    const t=i/rows;
    holes.push(row(-52+110*t,73-27*t**2,123+15*t,0,true));
  }
  // Narrow the shoulders directly into the neck.
  for(const [z,rx,ry,cx,k,w] of [[60,44,111,-1,.97,0],[65,40,81,-1,.95,0],
    [72,35,55,-1,.92,.08],[81,31,37,0,.84,.19],[99,30,32,0,.78,.39],
    [119,33,34,0,.74,.68],[138,39,39,0,.66,.92],[158,40,41,0,.66,1]]){
    last=m.join(last,m.ring(n,a=>m.vertex([cx+rx*cos(a),ry*sin(a),z],shade(skin,k),[1,2,w])));
  }
  for(const s of [-1,1]){
    const i=s===1?n/8:5*n/8,j=i+arc;
    const edge=[...holes[0].slice(i+1,j+1).reverse(),...holes.slice(0,-1).map(r=>r[i]),
      ...holes.at(-1).slice(i,j),...holes.slice(1).reverse().map(r=>r[j])];
    arm(m,s,edge,-s*PI/2-PI*arc/edge.length);
  }
  const seam=Array.from({length:n/4-1},(_,i)=>{
    const t=(i+1)*4/n;
    return m.vertex([-11-83*cos(t*PI),0,-482-36*sin(t*PI)],shade(skin,.77),4);
  });
  leg(m,1,[...hips.slice(0,n/2+1),...seam],-PI/6);
  leg(m,-1,[...hips.slice(n/2),hips[0],...seam.reverse()],5*PI/6);
}

function arm(m,s,edge,offset){
  const id=s<0?11:14,bend=60-armLength,hand=bend-armLength;
  const ring=sample=>m.ring(edge.length,a=>sample(cos(a+offset),sin(a+offset)));
  let last=edge;
  for(const [z,center,r,d,tilt,weight] of [
    [6,142,47,19,49,.06],[3,152,43,26,44,.17],[-2,161,39,31,37,.34],
    [-13,167,37,34,28,.55],[-30,170,35,35,17,.76],[-52,170,34,34,7,.93]]){
    const bulk=m.compact?1+.56*weight:1;
    const next=ring((x,y)=>m.vertex([x*r*bulk,s*center+y*d*bulk,z+s*y*tilt],
      shade(skin,1-.16*Math.max(-s*y,0)**3),[1,id,weight]));
    m.join(next,last);
    last=next;
  }
  // Keep the outside of the elbow round, even in a deep fold.
  for(const [z,r,d,w] of [
    [-80,33,32,0],[-137,31,30,0],[-192,29,28,0],[bend+36,28,27,.02],
    [bend+21,28,27,.13],[bend+9,27,27,.32],[bend,27,27,.5],
    [bend-9,27,27,.68],[bend-21,28,27,.87],[bend-36,28,28,.98],
    [bend-72,29,28,1],[bend-128,28,26,1],[bend-192,25,24,1],
    [hand+94,24,23,1],[hand+74,25,23,1],[hand+55,28,24,1]
  ]){
    const color=mix(skin,mint,.45*smooth((hand+150-z)/140));
    const next=ring((x,y)=>{
      const inner=gauss((z-bend)/21)*Math.max(x,0)**2;
      const bulk=m.compact?1.66+.23*smooth((bend-z)/165):1;
      return m.vertex([x*(r-5*inner)*bulk,s*170+y*d*bulk,z],shade(color,1-.1*inner),
        z<hand+94?[id+1,id+2,smooth((hand+94-z)/65)]:[id,id+1,w]);
    });
    m.join(next,last);
    last=next;
  }
  if(m.compact){
    for(const dir of [-1,1]){
      m.tuft([[12*dir,182*s,-53,28,23],[19*dir,202*s,-79,25,22],
        [21*dir,218*s,-95,16,14],[19*dir,(244+dir*6)*s,-107+dir*10,0]],rgb(0x43d2bf),id);
    }
    paw(m,id+2,s,ring,last);
  }else palm(m,id+2,s,ring,last);
}

// Six locks sharing one scalloped band. The raised edge turns down over
// the joint. Like the surrounding sleeve it follows the measured bones.
function cuff(m,id,z,radius,skinWeight,tipColor){
  const [x,y]=pivots[id];
  let last;
  for(const [h,r,ruff,k] of [[-29,.61,0,.72],[-21,.87,1,1],[-6,1,.65,1],[9,1,.04,.96],[22,.90,-.35,.90],[39,.51,0,.76]]){
    const row=m.ring(m.simple?24:36,a=>{
      const tip=cos(6*a+.37*sin(3*a))*ruff;
      const size=radius*(r+.24*tip);
      const angle=a+.08*ruff;
      return m.vertex([x+size*cos(angle),y+size*sin(angle),z+h-23*tip],
        mix(skin,tipColor,k*(.88+.12*tip)),skinWeight);
    });
    if(last)m.join(last,row);
    last=row;
  }
  for(const side of [-1,1]){
    const lock=(distance,h,r)=>[x+4,y+side*radius*distance,z+h,r];
    m.tuft([lock(.72,16,19),lock(.92,12,17),lock(1.09,4,13),lock(1.24,-3,0)],tipColor,skinWeight);
  }
}

function paw(m,id,s,ring,last){
  const [,y0,z0]=pivots[id];
  const at=(x,y,z,r,d)=>[x,y0-s*y,z0+z,r,d];
  const coat=mix(skin,mint,.39),tips=mix(skin,mint,.55);
  for(const [z,w,d] of [[41,52,43],[23,62,49],[0,69,55],[-20,62,49],[-37,52,32],[-42,0,0]]){
    const next=ring((x,y)=>m.vertex(at(x*w,-s*y*d,z),coat,id));
    m.join(next,last);
    last=next;
  }
  // Opposable thumb and three short padded digits. The palm centre stays
  // on the MuJoCo sphere even when the wrist bends in a high five.
  m.tube([at(35,10,23,25),at(56,24,16,28),at(61,42,2,25),at(56,53,-7,19),at(51,64,-12,0)],
    tips,id,14,[1,0,0]);
  for(let i=-1;i<=1;i++){
    const end=i===0?-79:-69;
    m.tube([at(i*38,2,-14,26),at(i*41,4,-33,26),at(i*42,13,end+23,25),
      at(i*40,24,end+11,22),at(i*39,31,end+5,16),at(i*38,36,end,0)],tips,id,14,[1,0,0]);
  }
  cuff(m,id,z0+65,65,[id-1,id,.52],mint);
}

function palm(m,id,s,ring,last){
  const [,y0,z0]=pivots[id];
  const at=(x,y,z,r,d)=>[x,y0-s*y,z0+z,r,d];
  const color=mix(skin,mint,.52);
  for(const [z,w,d,x0] of [[41,33,25,3],[24,41,26,4],[5,46,25,2],
    [-12,45,21,0],[-22,40,17,0],[-28,28,11,0],[-30,0,0,0]]){
    const next=ring((x,y)=>m.vertex(at(x0+x*w,-s*y*d,z-4*(1-x*x)+3*x),color,id));
    m.join(next,last);
    last=next;
  }
  // Three flexible digits and an opposing thumb, each with a round pad.
  m.tube([at(22,4,30,14),at(35,12,22,17),at(47,20,10,14),at(52,30,1,13),
    at(52,38,-5,14),at(49,44,-10,12),at(46,48,-13,8),at(43,51,-15,0)],
    color,id,14,[1,0,0]);
  for(let i=-1;i<=1;i++){
    const length=i===0?1.12:i<0?.90:1;
    const points=[[0,0,-10,15],[1,1,-20,15],[3,4,-34,13],
      [5,11,-49,12],[7,20,-59,13],[8,31,-64,14],[9,39,-65,12],
      [9,44,-64,8],[9,48,-63,0]];
    const path=points.map(([dx,y,z,r])=>at(i*(27+dx),y*(1-.12*i),z*length,r));
    m.tube(path,color,id,14,[1,0,0]);
  }
}

function leg(m,s,last,offset){
  const id=s<0?5:8,n=last.length;
  for(const [z,rx,ry,cx,cy,w] of [
    [-508,72,70,-9,79,.64],[-532,65,64,-7,84,.82],[-559,58,59,-6,89,.94],
    [-595,51,52,-5,91,1],[-643,46,46,-4,91,1]]){
    const row=m.ring(n,a=>{
      const x=cos(a+offset),y=sin(a+offset);
      const bulk=m.compact?1.13+.5*smooth((-z-490)/145):1;
      return m.vertex([cx+rx*x*bulk,cy*s+ry*y*bulk,z+7*s*y],
        shade(skin,1-.17*Math.max(0,-s*y)**5),[4,id,w]);
    });
    m.join(row,last);
    last=row;
  }
  for(const [z,rx,ry,off,w] of [
    [-703,41,41,4,0],[-759,38,38,4,0],[-797,36,36,3,.01],[-822,36,35,3,.11],
    [-836,36,35,3,.30],[-848,36,35,3,.5],[-860,36,35,2,.70],[-875,36,35,1,.90],
    [-900,36,36,0,1],[-940,36,35,-1,1],[-997,35,34,-2,1],[-1050,32,32,-2,1],
    [-1100,30,30,-1,1],[-1142,30,30,0,1],[-1172,31,31,0,1],
    [-1191,34,34,0,1],[-1208,40,38,1,1]]){
    const row=m.ring(n,a=>{
      const x=cos(a+offset),y=sin(a+offset);
      const knee=gauss((z+845)/28);
      const k=1-.05*Math.max(0,-s*y)**3-.06*knee;
      const color=mix(skin,deep,.45*smooth((-z-1010)/198));
      const weight=z<-1132?[id+1,id+2,smooth((-z-1132)/82)]:[id,id+1,w];
      const bulk=m.compact?1+.65*smooth((z+1220)/105):1;
      return m.vertex([-10+off+rx*x*bulk+4*knee*Math.max(0,-x)**4,s*90+ry*y*bulk,z],shade(color,k),weight);
    });
    m.join(row,last);
    last=row;
  }
  if(m.compact)cuff(m,id+2,-1197,60,[id+1,id+2,.85],mint);
  foot(m,id+2,s,last,offset);
}

function foot(m,id,s,last,offset){
  const [x0,y0,z0]=pivots[id],n=last.length;
  const at=(x,y,z)=>[x0+x,y0+10*s+y,z0+z];
  // The heel and three lobes grow out of the ankle. Their underside
  // follows the same pair of support capsules as the collision view.
  for(const [z,rx,ry,center] of [[42,49,41,5],[35,68,46,14],[30,89,50,21],[24,108,53,28],[16,121,55,32],[9,129,56,34],[1,131,56,35]]){
    const row=m.ring(n,a=>{
      const x=cos(a+offset),y=sin(a+offset);
      const tip=smooth((x-.46)/.36)*smooth((rx-75)/42);
      const lobe=cos(3*PI*y)*tip;
      const toe=1+9*lobe;
      const px=center+rx*x+tip*(toe+24*y*y-7);
      const py=(ry+5*x)*y*(1+.18*tip);
      return m.vertex(at(px,py,z+6*lobe*smooth((z+1)/12)),
        mix(mix(skin,deep,.45),mint,.4*tip+.24*lobe),id);
    });
    m.join(row,last);
    last=row;
  }
  for(const angle of [1.32,1.05,.72,.53,.28,0]){
    const radius=27*sin(angle);
    const row=m.ring(n,a=>{
      const x=cos(a+offset),y=sin(a+offset);
      const end=Math.sign(x)*Math.min(1,1.35*abs(x));
      const side=Math.sign(y)*Math.min(1,2*abs(y));
      const cx=35+105*end,cy=(20+10*end)*side;
      const bevel=smooth((angle-.53)/.82);
      const px=cx+radius*x,py=cy+radius*y;
      const upperX=35+132*x+smooth((x-.46)/.36)*(4*cos(3*PI*y)+24*y*y-4);
      const upperY=(56+5*x)*y*(1+.18*smooth((x-.46)/.36));
      return m.vertex(at(px+(upperX-px)*bevel,py+(upperY-py)*bevel,-27*cos(angle)),
        mix(pad,deep,smooth((angle-.14)/.9)),id);
    });
    m.join(row,last);
    last=row;
  }
  m.join(m.ring(n,()=>m.vertex(at(35,0,-27),pad,id)),last);
}

export function humanGeometry(simple=false,compact=false){
  const m=new Surface(simple,compact);
  trunk(m);
  portrait(m);
  // Le même bleu dans les deux pièces et sur le rendu de secours.
  // Conserver les yeux, la bouche, les taches de rousseur et les antennes.
  const g=m.geometry(),t=g.attributes.tint;
  for(let i=0;i<t.count;i++){
    const r=t.getX(i),v=t.getY(i),b=t.getZ(i);
    if(v<=r||b<.58*v||v<.78*b)continue;
    const light=Math.max(0,Math.min(1,(r/v-.26)*2)),shade=v/(.80+.16*light);
    const pale=compact?.21*smooth((r/v-.67)/.23):0;
    t.setXYZ(i,shade*(.175+.46*light+pale),shade*(.49+.34*light+.44*pale),shade*(.89+.10*light));
  }
  return g;
}

// Build only the requested skin. On a phone the first frame never pays
// for the detailed mesh. A tier or replay change reuses the same skeleton.
export function humanSkins(material){
  const rig=humanRig(undefined,material),skins=[];
  return {...rig,update(pose,morphology,simple){
    const compact=morphology?.id==='compact';
    const index=(compact?2:0)+(simple?1:0);
    rig.mesh.geometry=skins[index]??=humanGeometry(simple,compact);
    rig.update(pose,morphology);
  }};
}
