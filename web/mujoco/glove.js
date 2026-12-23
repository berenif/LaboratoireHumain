// Main droite dans le repère du poignet. Pour chaque doigt, trois courbes
// cubiques décrivent le dessus, le bout arrondi puis le retour vers la paume.
// Deux doigts voisins partagent leur commissure pendant toute la flexion.
const poses={
  touch:{
    pivot:[-67,-18],angle:.18,wrap:0,
    fingers:[
      [-9,-26, -24,-27,-46,-28,-58,-26, -70,-25,-70,-10,-58,-10, -45,-10,-37,-12,-30,-9],
      [-30,-9, -40,-8,-43,-3,-43,3, -43,11,-35,14,-30,10, -26,7,-25,5,-25,4],
      [-25,4, -33,4,-39,8,-38,14, -37,22,-29,24,-24,20, -21,18,-20,14,-19,14],
      [-19,14, -26,13,-32,19,-29,25, -26,32,-17,32,-11,28, -10,27,-9,27,-8,27],
      [25,-16, 7,-16,-6,-15,-18,-9, -31,-2,-23,13,-12,8, -4,4,1,1,10,6]
    ]
  },
  caress:{
    pivot:[-30,21],angle:-.27,wrap:0,caress:1,
    fingers:[
      [-10,-24, -23,-26,-39,-25,-51,-20, -62,-16,-59,-3,-48,-5, -40,-7,-34,-10,-27,-9],
      [-27,-9, -37,-9,-51,-6,-60,-1, -70,5,-64,17,-54,13, -44,9,-35,6,-27,5],
      [-27,5, -34,6,-47,13,-53,18, -61,25,-52,35,-44,29, -36,23,-29,19,-22,17],
      [-22,17, -29,20,-35,26,-37,30, -42,39,-32,45,-25,39, -19,33,-15,29,-8,26],
      [25,-16, 10,-18,2,-35,-14,-42, -27,-47,-34,-33,-23,-27, -14,-22,-11,-15,-9,-9]
    ]
  },
  grasp:{
    pivot:[-27,-14],angle:-.12,wrap:1,
    fingers:[
      [-9,-15, -24,-4,-35,-8,-39,-23, -43,-37,-60,-31,-56,-17, -52,-6,-37,-4,-23,-3],
      [-23,-3, -37,-4,-47,-14,-52,-17, -63,-24,-72,-10,-63,-2, -54,6,-36,8,-24,9],
      [-24,9, -39,9,-50,1,-56,0, -68,-2,-70,13,-59,17, -44,22,-32,19,-21,17],
      [-21,17, -33,16,-42,12,-49,16, -59,22,-51,33,-42,31, -32,29,-22,32,-9,26],
      [25,-16, 12,-26,-4,-36,-22,-21, -34,-12,-24,4,-13,-3, -7,-7,0,-2,2,6]
    ]
  },
  lift:{
    pivot:[-25,-24],angle:.22,wrap:1,
    fingers:[
      [-10,-14, -25,-4,-42,-13,-41,-35, -40,-49,-56,-48,-57,-34, -58,-21,-47,-8,-23,-4],
      [-23,-4, -45,-6,-56,-14,-58,-25, -60,-39,-76,-34,-74,-21, -71,-2,-51,8,-25,9],
      [-25,9, -46,8,-57,0,-63,-9, -70,-20,-83,-10,-76,2, -65,19,-48,22,-22,19],
      [-22,19, -37,20,-49,15,-58,10, -69,4,-77,16,-65,23, -48,33,-27,30,-10,26],
      [26,-16, 15,-18,10,-36,-2,-40, -15,-45,-22,-30,-12,-22, -4,-15,-13,1,1,8]
    ]
  }
};

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const active=new WeakMap();

// Conserver la largeur du bout pendant une grande rotation, notamment
// quand les trois doigts repliés d'une tape s'ouvrent pour soulever.
function turnTip(f,angle){
  const x=(f[6]+f[12])/2,y=(f[7]+f[13])/2;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const bent=f.slice();
  for(let i=4;i<=14;i+=2){
    const dx=f[i]-x,dy=f[i+1]-y;
    bent[i]=x+dx*cos-dy*sin;
    bent[i+1]=y+dx*sin+dy*cos;
  }
  return bent;
}

// Interpoler depuis la forme visible, même si le geste s'inverse avant
// la fin de la transition. Seule la projection suit la simulation.
function interpolate(a,b,t){
  if(a===b||t>=1)return b;
  if(t<=0)return a;
  const u=t*t*(3-2*t);
  const mix=(x,y)=>x+(y-x)*u;
  const joint=(p,q)=>p.map((x,i)=>mix(x,q[i]));
  const direction=f=>Math.atan2(f[7]-f[13],f[6]-f[12]);
  const fingers=a.fingers.map((p,i)=>{
    const q=b.fingers[i],angle=direction(q)-direction(p);
    return joint(turnTip(p,u*angle),turnTip(q,(u-1)*angle));
  });
  return {angle:mix(a.angle,b.angle),wrap:mix(a.wrap,b.wrap),caress:mix(a.caress??0,b.caress??0),pivot:joint(a.pivot,b.pivot),
    fingers};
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
  fingers.forEach(joints=>{
    for(let j=0;j<joints.length;j+=2)include(joints[j],joints[j+1],2);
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
    const r=Math.min(g.radius*scale*.82,15*size)*shape.wrap;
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
    t.strokeStyle=i%2?'#fffef36b':'#9166571a';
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

function digit(p,f){
  for(let i=2;i<f.length;i+=6)p.bezierCurveTo(f[i],f[i+1],f[i+2],f[i+3],f[i+4],f[i+5]);
}

// Le dos de la main et les doigts partagent le même contour. La lumière
// traverse les commissures sans tracer de rond autour des articulations.
function gloveSkin(c,fingers){
  const first=fingers[0];
  const p=new Path2D();
  p.moveTo(29,-16);
  p.bezierCurveTo(13,-16,10,first[1]-1,first[0],first[1]);
  for(let i=0;i<4;i++)digit(p,fingers[i]);
  p.bezierCurveTo(8,29,14,18,29,17);
  p.closePath();
  const shade=gradient(c.createRadialGradient(-13,-12,2,-9,-7,41),
    ['#fffdf4','#fff8e4','#fbead7','#e7c5ad','#bb867b']);
  c.save();
  c.shadowColor='#39204b80';
  stroke(c,p,2.3,'#76526b');
  c.restore();
  c.fillStyle=shade;c.fill(p);
  c.fillStyle=fabric(c);c.fill(p);
  return shade;
}

// Placer l'éclairage sur la dernière phalange, qui tourne indépendamment
// du poignet. Les ombres s'estompent en arrivant sur la paume.
function finger(c,f,palmShade){
  const p=new Path2D();
  p.moveTo(f[0],f[1]);digit(p,f);
  const x=(f[6]+f[12])/2,y=(f[7]+f[13])/2;
  const baseX=(f[0]+f[18])/2,baseY=(f[1]+f[19])/2;
  const fade=colors=>gradient(c.createLinearGradient(x,y,baseX,baseY),colors);
  const seam=fade(['#8b6069','#966460','#ac766dbb','#95526200']);
  c.save();
  c.shadowColor='#48244178';
  stroke(c,p,2.2,seam);
  c.restore();
  // Le pouce a une base large qui se fond dans le talon de la main.
  if(palmShade){c.fillStyle=palmShade;c.fill(p)}
  c.fillStyle=fade(['#fff9e9','#fff7e4','#fff5e0','#fff2dce8','#fff2dc00']);
  c.fill(p);
  c.save();
  c.clip(p);
  const edge=fade(['#9448561d','#a05b541c','#95526200']);
  c.translate(-.45,-1);
  for(let width=13;width>=2;width-=1.5)stroke(c,p,width,edge);
  c.translate(1.2,3);
  stroke(c,p,3,fade(['#ffffffa0','#fffdef80','#ffffee00']));
  c.restore();
  c.fillStyle=fabric(c);c.fill(p);
  stroke(c,p,1,seam);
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

// Le pelage passe entre le pouce et les deux doigts du fond. Faire entrer
// le membre depuis le bord du gant pour ne jamais trouer l'index tendu.
function behind(c,{limb,shape,size,palmX,palmY,side,angle}){
  const dx=side*(limb.x-palmX)/size,dy=(limb.y-palmY)/size;
  const x=dx*Math.cos(angle)+dy*Math.sin(angle);
  const y=dy*Math.cos(angle)-dx*Math.sin(angle)-56*(1-shape.wrap);
  const a=limb.angle-side*angle,cos=Math.cos(a),sin=Math.sin(a);
  const rx=Math.min(Math.hypot(limb.length*cos,limb.r*sin)/size,x-shape.fingers[0][6]-2);
  const ry=Math.hypot(limb.r*cos,limb.length*sin)/size;
  if(rx<=0||x>-12||y>0)return;
  c.beginPath();
  c.rect(-100,-100,200,200);
  c.moveTo(x-rx,-100);
  c.ellipse(x,y,rx,ry,0,Math.PI,0,true);
  c.lineTo(x+rx,-100);
  c.clip('evenodd');
}

export function drawGlove(c,frame){
  const {palmX,palmY,size,side,angle,shape,limb}=frame;
  if(!shape)return;
  const {fingers}=shape;
  c.save();
  c.lineCap=c.lineJoin='round';
  c.setLineDash([]);
  const pixels=c.getTransform().a*size;
  c.shadowOffsetY=3*pixels;
  c.shadowBlur=5*pixels;
  c.translate(palmX,palmY);
  c.scale(side*size,size);
  c.rotate(angle);
  c.save();
  if(limb)behind(c,frame);
  const shade=gloveSkin(c,fingers);
  for(let i=0;i<2;i++)finger(c,fingers[i]);
  c.restore();
  for(let i=2;i<4;i++)finger(c,fingers[i]);
  finger(c,fingers[4],shade);
  cuff(c);
  c.restore();
}
