// Repère de la main droite, centré sur la paume. Chaque doigt est défini
// par sa base, ses deux articulations et le bout du gant. La prise reste
// fixe pendant que la paume et le poignet tournent autour de ce point.
const poses={
  touch:{
    pivot:[-64,-19],angle:.24,wrap:0,
    fingers:[
      [-12,-16,-28,-19,-44,-19,-58,-19],
      [-12,-5,-34,-7,-37,1,-29,6],
      [-12,7,-32,5,-34,13,-25,17],
      [-9,16,-25,17,-26,24,-17,24],
      [9,7,-6,-2,-18,-4,-23,4]
    ]
  },
  caress:{
    pivot:[-25,18],angle:-.38,wrap:0,caress:1,
    fingers:[
      [-11,-16,-25,-23,-39,-23,-48,-19],
      [-14,-6,-31,-12,-48,-11,-58,-5],
      [-14,6,-34,0,-49,3,-56,10],
      [-11,15,-26,13,-39,18,-43,24],
      [8,6,-3,14,-10,26,-22,27]
    ]
  },
  grasp:{
    pivot:[-23,0],angle:-.12,wrap:1,
    fingers:[
      [-9,-16,-28,-32,-53,-31,-50,-15],
      [-12,-6,-38,-20,-62,-15,-54,-2],
      [-13,6,-38,-2,-62,0,-53,12],
      [-10,16,-24,27,-39,31,-44,17],
      [10,5,0,-12,-17,-22,-32,-12]
    ]
  },
  lift:{
    pivot:[-24,-25],angle:.29,wrap:1,
    fingers:[
      [-10,-15,-30,-7,-50,-8,-60,-31],
      [-12,-5,-28,3,-52,3,-66,-18],
      [-12,6,-31,12,-52,9,-65,-3],
      [-10,16,-29,22,-46,17,-55,10],
      [11,5,1,7,-18,9,-32,-4]
    ]
  }
};

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const active=new WeakMap();
const radii=[8.6,9,8.5,7.6,10.4];

// Interpoler depuis la forme visible, même si le geste s'inverse avant
// la fin de la transition. Seule la projection suit la simulation.
function interpolate(a,b,t){
  if(a===b||t>=1)return b;
  const u=t*t*(3-2*t);
  const mix=(x,y)=>x+(y-x)*u;
  const joint=(p,q)=>p.map((x,i)=>mix(x,q[i]));
  return {angle:mix(a.angle,b.angle),wrap:mix(a.wrap,b.wrap),caress:mix(a.caress??0,b.caress??0),pivot:joint(a.pivot,b.pivot),
    fingers:a.fingers.map((p,i)=>joint(p,b.fingers[i]))};
}

// Enveloppe autour du point de prise, avant mise à l'échelle et miroir.
// Les courbes de Bézier restent dans l'enveloppe de leurs points de contrôle.
function envelope({pivot,fingers},angle){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  let left=0,right=0,top=0,bottom=0;
  function include(x,y,r=0){
    x-=pivot[0];y-=pivot[1];
    const u=x*cos-y*sin,v=x*sin+y*cos;
    left=Math.min(left,u-r);right=Math.max(right,u+r);
    top=Math.min(top,v-r);bottom=Math.max(bottom,v+r);
  }
  // Paume, poignet et bords tricotés.
  for(const x of [-24,56])for(const y of [-27,31])include(x,y);
  fingers.forEach((joints,i)=>{
    for(let j=0;j<joints.length;j+=2)include(joints[j],joints[j+1],radii[i]+.5);
  });
  // Flou et décalage vertical des ombres.
  return {left:left-8,right:right+8,top:top-8,bottom:bottom+11};
}

function overlaps(a,b){
  return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}

// Conserver les rectangles libres de part et d'autre de chaque outil.
// Ils peuvent se chevaucher, pour ne pas imposer de coupure au gant.
function freeAreas(screen,reserved){
  const contains=(a,b)=>a.left<=b.left&&a.right>=b.right&&a.top<=b.top&&a.bottom>=b.bottom;
  let areas=[screen];
  for(const b of reserved){
    const next=[];
    for(const a of areas){
      if(!overlaps(a,b)){next.push(a);continue}
      if(b.left>a.left)next.push({...a,right:b.left});
      if(b.right<a.right)next.push({...a,left:b.right});
      if(b.top>a.top)next.push({...a,bottom:b.top});
      if(b.bottom<a.bottom)next.push({...a,top:b.bottom});
    }
    areas=next.filter((a,i)=>!next.some((b,j)=>contains(b,a)&&(j<i||!contains(a,b))));
  }
  return areas;
}

function fitGlove(box,x,y,preferred,side,screen,reserved){
  const minimum=clamp(preferred*.5,.4,.65);
  function fit(area,hand){
    const l=hand>0?-box.left:box.right,r=hand>0?box.right:-box.left;
    const t=-box.top,b=box.bottom;
    // Rester ancré tant que le gant est lisible. Au bord même du cadre,
    // décaler le dessin du strict nécessaire sans déplacer le contact suivi.
    const limit=Math.min(preferred,(area.right-area.left)/(l+r),(area.bottom-area.top)/(t+b));
    const anchored=Math.min((x-area.left)/l,(area.right-x)/r,(y-area.top)/t,(area.bottom-y)/b);
    const size=Math.min(limit,Math.max(minimum,anchored));
    const u=clamp(x,area.left+l*size,area.right-r*size);
    const v=clamp(y,area.top+t*size,area.bottom-b*size);
    const bounds={left:u-l*size,right:u+r*size,top:v-t*size,bottom:v+b*size};
    // Changer de côté seulement pour se rapprocher de la prise. Pénaliser
    // progressivement les interstices trop étroits pendant une rotation.
    const cost=Math.hypot(u-x,v-y)+10*(preferred-size)+180*Math.max(0,minimum-size)
      +(hand===side?0:9*preferred);
    return {u,v,side:hand,size,bounds,cost};
  }
  const normal=fit(screen,side);
  if(!normal.cost&&!reserved.some(b=>overlaps(normal.bounds,b)))return normal;
  let best=null;
  for(const area of freeAreas(screen,reserved)){
    for(const hand of [side,-side]){
      const option=fit(area,hand);
      // Ne pas se glisser dans les quelques pixels derrière une barre.
      if(option.size>=.35&&(!best||option.cost<best.cost))best=option;
    }
  }
  return best;
}

export function gloveFrame(view,cue,origin,now=performance.now(),reserved=[]){
  if(!cue?.pose){
    active.delete(view);
    return null;
  }
  const {body,pose,scale}=cue;
  const w=view.canvas.clientWidth,h=view.canvas.clientHeight;
  const preferred=clamp(scale/350,.48,Math.min(1.7,w/245,h/175));
  let state=active.get(view);
  if(state?.body!==body){
    // Le crâne et le ventre ont des enveloppes larges. Mémoriser le
    // décalage initial sur le pelage, pas la position du pointeur libre.
    const dx=body<5&&origin?(origin.x-cue.x)/scale:0;
    const dy=body<5&&origin?(origin.y-cue.y)/scale:0;
    const center=view.project(view.pose.coat.center.toArray());
    const side=cue.x+dx*scale<center.x?-1:1;
    state={body,dx,dy,side,pose,from:poses[pose],start:now};
    active.set(view,state);
  }
  const shape=interpolate(state.from,poses[state.pose],(now-state.start)/180);
  if(state.pose!==pose)Object.assign(state,{pose,from:shape,start:now});
  let x=cue.x+state.dx*scale,y=cue.y+state.dy*scale,angle=shape.angle;
  if(body===2){
    // Glisser le long du front sans recouvrir les yeux. Une caresse
    // commencée sur le côté reste sur la joue ou sur l'antenne.
    const head=view.project(view.pose.geometries.find(g=>g.body===2).a);
    const crown=view.project(view.pose.coat.crown);
    const caress=shape.caress??0;
    const amount=origin?caress*clamp(2-Math.abs(x-head.x)/(.19*scale),0,1):1;
    const stroke=clamp(state.dx*.45+(origin?.dx??0),-.14,.14);
    x+=amount*(crown.x+stroke*crown.scale-x);
    y+=amount*(crown.y-y);
    // Pour une tape sur le haut du crâne, arriver par le dessus.
    angle-=.95*(1-caress)*clamp((head.y-y)/(.12*scale)-.55,0,1)*clamp(y/(92*preferred),0,1);
  }
  const screen=view.gloveArea??{left:3,right:w-3,top:3,bottom:h-3};
  const radius=cue.radius??0;
  if(w<=6||h<=6||x<-radius||x>w+radius||y<-radius||y>h+radius)return {x,y};
  const placement=fitGlove(envelope(shape,angle),x,y,preferred,state.side,screen,reserved);
  if(!placement)return {x,y};
  const {u,v,side,size,bounds}=placement;
  state.side=side;
  const [px,py]=shape.pivot;
  const palmX=u-side*size*(px*Math.cos(angle)-py*Math.sin(angle));
  const palmY=v-size*(px*Math.sin(angle)+py*Math.cos(angle));
  let limb=null;
  if(shape.wrap>0){
    const g=view.pose.geometries.find(g=>g.body===body);
    const a=view.project(g.a),b=view.project(g.b);
    const r=Math.min(g.radius*scale*.82,28*size)*shape.wrap;
    limb={x,y,r,angle:Math.atan2(b.y-a.y,b.x-a.x),
      length:r+Math.min(.3*r,Math.hypot(b.x-a.x,b.y-a.y)/2)};
  }
  return {x,y,palmX,palmY,size,side,angle,shape,limb,bounds};
}

function gradient(g,colors){
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  return g;
}

// Petites fibres mates, stables dans le tissu même quand la caméra bouge.
let knit;
function fabric(c){
  if(knit)return knit;
  const tile=document.createElement('canvas');
  tile.width=tile.height=64;
  const t=tile.getContext('2d');
  let seed=127;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  t.lineCap='round';
  for(let i=0;i<880;i++){
    const x=random()*64,y=random()*64;
    t.strokeStyle=i%2?'#fffef397':'#91665724';
    t.lineWidth=.35+random()*.5;
    t.beginPath();t.moveTo(x,y);t.lineTo(x+random()*2.5,y+random()*1.8-1.5);t.stroke();
  }
  knit=c.createPattern(tile,'repeat');
  return knit;
}

function stroke(c,path,width,color){
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke(path);
}

function finger(c,joints,r){
  const [x,y,a,b,d,e,u,v]=joints;
  const path=new Path2D();
  path.moveTo(x,y);
  path.quadraticCurveTo(a,b,(a+d)/2,(b+e)/2);
  path.quadraticCurveTo(d,e,u,v);
  const normal=Math.atan2(y-v,x-u),dx=-Math.sin(normal)*r,dy=Math.cos(normal)*r;
  const mx=(x+u)/2,my=(y+v)/2;
  const shade=gradient(c.createLinearGradient(mx-dx,my-dy,mx+dx,my+dy),
    ['#ead5bf','#fffdf1','#fff7e2','#efdbc6','#b7938b']);
  c.save();
  c.shadowColor='#36214766';
  stroke(c,path,2*r+1,'#77556e69');
  c.restore();
  stroke(c,path,2*r,shade);
  stroke(c,path,1.3*r,'#fff9e948');
  stroke(c,path,2*r,fabric(c));
}

function palm(c){
  const p=new Path2D('M 28 -17 C 14 -18 13 -25 -6 -25 Q -22 -26 -23 -9 C -24 7 -21 19 -11 24 C 3 31 16 22 29 18 Z');
  const shade=gradient(c.createRadialGradient(-6,-12,1,0,-8,38),
    ['#fffef4','#fff9e9','#faeed9','#ead6bf','#c5a799']);
  c.save();
  c.shadowColor='#4327404d';
  c.fillStyle=shade;c.fill(p);
  c.restore();
  c.fillStyle=fabric(c);c.fill(p);
}

function cuff(c){
  const p=new Path2D('M 23 -21 C 28 -26 45 -25 49 -20 C 53 -12 54 11 49 20 C 46 25 29 27 23 22 C 19 13 19 -11 23 -21 Z');
  const shade=gradient(c.createLinearGradient(0,-24,0,25),
    ['#a493d6','#dfd1ff','#c6b6f2','#a999df','#7967a6']);
  c.save();
  c.shadowColor='#351e506e';
  stroke(c,p,1.6,'#64507577');
  c.restore();
  c.fillStyle=shade;c.fill(p);
  c.save();
  c.clip(p);
  for(let y=-23;y<=23;y+=4.5){
    const rib=new Path2D();
    rib.moveTo(20,y);rib.quadraticCurveTo(35,y+2,53,y-1);
    stroke(c,rib,1.6,'#61498959');
    c.translate(0,-1.4);stroke(c,rib,1.2,'#fff7ff70');c.translate(0,1.4);
  }
  c.fillStyle=fabric(c);c.fill(p);
  c.restore();
  const rim=new Path2D('M 25 -21 Q 18 2 25 22 M 48 -19 Q 54 0 48 19');
  stroke(c,rim,4,'#65508d66');
  stroke(c,rim,2.4,shade);
}

// Ne masquer que le creux de la prise, dans l'axe du membre projeté.
// Les deux doigts proches et la paume repassent devant le pelage.
function behind(c,{x,y,r,angle,length}){
  c.beginPath();
  c.rect(0,0,c.canvas.clientWidth,c.canvas.clientHeight);
  c.moveTo(x+length*Math.cos(angle),y+length*Math.sin(angle));
  c.ellipse(x,y,length,r,angle,0,Math.PI*2);
  c.clip('evenodd');
}

export function drawGlove(c,{palmX,palmY,size,side,angle,shape,limb}){
  if(!shape)return;
  const {fingers}=shape;
  function place(){
    c.translate(palmX,palmY);
    c.scale(side*size,size);
    c.rotate(angle);
  }
  c.save();
  c.lineCap=c.lineJoin='round';
  c.setLineDash([]);
  const pixels=c.getTransform().a*size;
  c.shadowOffsetY=3*pixels;
  c.shadowBlur=5*pixels;
  c.save();
  if(limb)behind(c,limb);
  place();
  for(let i=0;i<3;i++)finger(c,fingers[i],radii[i]);
  c.restore();
  place();
  finger(c,fingers[3],radii[3]);
  palm(c);
  finger(c,fingers[4],radii[4]);
  cuff(c);
  c.restore();
}
