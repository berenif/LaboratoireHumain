// Main droite dans le repère du poignet. Pour chaque doigt, trois courbes
// cubiques décrivent le dessus, le bout arrondi puis le retour vers la paume.
// Deux doigts voisins partagent leur commissure pendant toute la flexion.
const poses={
  touch:{
    pivot:[-67,-13],angle:.36,wrap:0,
    fingers:[
      [-9,-24, -23,-26,-45,-26,-59,-21, -71,-17,-69,-3,-56,-5, -45,-7,-37,-10,-30,-9],
      [-30,-9, -40,-8,-43,-3,-43,3, -43,11,-35,14,-30,10, -26,7,-25,5,-25,4],
      [-25,4, -33,4,-39,8,-38,14, -37,22,-29,24,-24,20, -21,18,-20,14,-19,14],
      [-19,14, -26,13,-32,19,-29,25, -26,32,-17,32,-11,28, -10,27,-9,27,-8,27],
      [15,-5, 5,-10,-10,-7,-21,1, -32,10,-21,22,-12,17, -4,13,3,14,12,16]
    ]
  },
  caress:{
    pivot:[-38,16],angle:-.14,wrap:0,caress:1,
    fingers:[
      [-10,-23, -25,-26,-37,-22,-46,-18, -57,-13,-52,-2,-43,-4, -36,-6,-30,-8,-24,-8],
      [-24,-8, -36,-10,-50,-6,-57,-1, -67,6,-61,17,-51,13, -42,9,-34,5,-25,5],
      [-25,5, -39,5,-52,10,-59,17, -68,25,-59,36,-50,30, -40,23,-33,19,-22,17],
      [-22,17, -32,18,-42,24,-47,31, -54,41,-42,49,-35,42, -27,34,-18,28,-8,25],
      [12,3, 5,7,-4,13,-12,23, -21,34,-10,45,1,37, 10,30,16,24,24,16]
    ]
  },
  grasp:{
    pivot:[-27,-5],angle:.24,wrap:1,
    fingers:[
      [-9,-15, -24,-9,-47,-8,-41,-24, -36,-37,-54,-40,-58,-27, -63,-12,-44,0,-22,-2],
      [-22,-2, -42,2,-54,-6,-54,-17, -54,-30,-70,-28,-71,-15, -72,2,-54,15,-23,10],
      [-23,10, -45,14,-52,3,-52,-5, -52,-18,-68,-18,-69,-5, -71,17,-47,25,-19,20],
      [-19,20, -35,21,-42,15,-42,9, -43,-4,-58,-2,-58,10, -58,28,-29,34,-9,26],
      [25,-16, 11,-24,-7,-37,-21,-26, -33,-17,-24,-4,-14,-8, -4,-12,1,0,6,8]
    ]
  },
  lift:{
    pivot:[-29,-25],angle:.38,wrap:1,
    fingers:[
      [-10,-14, -29,-4,-48,-10,-44,-31, -41,-45,-59,-46,-61,-31, -64,-12,-45,-1,-24,-2],
      [-24,-2, -44,0,-56,-6,-57,-19, -58,-33,-75,-30,-74,-16, -71,4,-50,13,-26,10],
      [-26,10, -46,11,-57,5,-60,-3, -65,-15,-80,-8,-75,4, -67,23,-43,25,-20,20],
      [-20,20, -37,22,-44,17,-50,12, -60,3,-71,16,-61,24, -45,36,-25,33,-9,26],
      [24,-15, 10,-17,3,-22,-9,-30, -22,-39,-31,-23,-19,-15, -12,-9,-11,4,1,9]
    ]
  }
};

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const active=new WeakMap();

// Conserver la largeur du bout pendant une grande rotation, notamment
// quand les trois doigts repliés d'une tape s'ouvrent pour soulever.
function turnTip(f,angle,x=(f[6]+f[12])/2,y=(f[7]+f[13])/2){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const bent=f.slice();
  for(let i=4;i<=14;i+=2){
    const dx=f[i]-x,dy=f[i+1]-y;
    bent[i]=x+dx*cos-dy*sin;
    bent[i+1]=y+dx*sin+dy*cos;
  }
  return bent;
}

// Le déplacement est celui du geste dans le plan de la caméra, en mètres.
// Deux temps de réponse laissent suivre le poignet puis les doigts. Le
// ressort peut tirer en sens inverse, seule sa charge resserre la prise.
function follow(state,cue,origin,now){
  const {dx=0,dz=0}=cue.motion??origin??{};
  const dt=Math.max(0,now-(state.time??now));
  state.time=now;
  const smooth=(key,value,ms)=>{
    const last=state[key]??value;
    return state[key]=value+(last-value)*Math.exp(-dt/ms);
  };
  const x=smooth('pull',clamp(dx,-.32,.32),66);
  const z=smooth('rise',clamp(dz,-.32,.32),66);
  const lag=x-smooth('wrist',x,115);
  const rise=z-smooth('elbow',z,135);
  const load=smooth('load',Math.min(1,Math.sqrt((cue.force??0)/32)),72);
  return {across:state.side*clamp(x*3.8+lag*4,-1,1),up:clamp(z*4,-1,1),load,
    flick:clamp((rise-state.side*lag)*7,-1,1)};
}

function flexFingers(shape,{across,up,load}){
  if(!across&&!up&&!load)return shape;
  const {wrap,caress=0}=shape;
  const fingers=shape.fingers.map((f,i)=>{
    const thumb=i===4;
    const curl=wrap*(thumb?-1:1)*(.15*load+.09*Math.abs(across)+.055*up);
    const stroke=caress*(thumb?-.6:1-i*.15)*(.18*across+.08*up-.07*load);
    const tuck=(1-wrap-caress)*(i===0?0:.1*load);
    // Rotation autour de la base sans déplacer les commissures.
    return turnTip(f,curl+stroke+tuck,(f[0]+f[18])/2,(f[1]+f[19])/2);
  });
  return {...shape,fingers};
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
function envelope({pivot,fingers},angle,bend){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  let left=0,right=0,top=0,bottom=0;
  function include(x,y,r=0){
    x-=pivot[0];y-=pivot[1];
    const u=x*cos-y*sin,v=x*sin+y*cos;
    left=Math.min(left,u-r);right=Math.max(right,u+r);
    top=Math.min(top,v-r);bottom=Math.max(bottom,v+r);
  }
  // La manchette tourne à la base de la paume.
  for(const x of [-24,29])for(const y of [-27,31])include(x,y);
  for(const [x,y] of [[-8,0],[-3,23],[16,26],[24,21],[29,11]]){
    for(const dy of [-y,y])include(26+x*Math.cos(bend)-dy*Math.sin(bend),x*Math.sin(bend)+dy*Math.cos(bend),1.6);
  }
  // Subdiviser chaque courbe en deux pour resserrer l'enveloppe des
  // phalanges repliées quand la place entre les outils est limitée.
  for(const f of fingers){
    include(f[0],f[1],1.2);
    for(let i=0;i<18;i+=6){
      for(const j of [i,i+6]){
        const k=j===i?2:-2;
        include((f[j]+f[j+k])/2,(f[j+1]+f[j+k+1])/2,1.2);
        include((f[j]+2*f[j+k]+f[j+2*k])/4,(f[j+1]+2*f[j+k+1]+f[j+2*k+1])/4,1.2);
      }
      include(f[i+6],f[i+7],1.2);
    }
  }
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
  const l=side>0?-box.left:box.right,r=side>0?box.right:-box.left;
  const t=-box.top,b=box.bottom;
  function fit(area){
    // Rester ancré tant que le gant est lisible. Au bord même du cadre,
    // décaler le dessin du strict nécessaire sans déplacer le contact suivi.
    const limit=Math.min(preferred,(area.right-area.left)/(l+r),(area.bottom-area.top)/(t+b));
    const anchored=Math.min((x-area.left)/l,(area.right-x)/r,(y-area.top)/t,(area.bottom-y)/b);
    const size=Math.min(limit,Math.max(minimum,anchored));
    const u=clamp(x,area.left+l*size,area.right-r*size);
    const v=clamp(y,area.top+t*size,area.bottom-b*size);
    const bounds={left:u-l*size,right:u+r*size,top:v-t*size,bottom:v+b*size};
    const cost=Math.hypot(u-x,v-y)+10*(preferred-size)+180*Math.max(0,minimum-size);
    return {u,v,size,bounds,cost};
  }
  const normal=fit(screen);
  if(!normal.cost&&!reserved.some(b=>overlaps(normal.bounds,b)))return normal;
  let best=null;
  for(const area of freeAreas(screen,reserved)){
    const option=fit(area);
    // Ne pas se glisser dans les quelques pixels derrière une barre.
    if(option.size>=.35&&(!best||option.cost<best.cost))best=option;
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
    // La main du visiteur dépend du côté de la scène où commence le
    // geste. Au clavier, le segment projeté tient lieu de pointeur.
    const side=(origin?.x??cue.x)<w/2?-1:1;
    state={body,dx,dy,side,pose,from:poses[pose],start:now};
    active.set(view,state);
  }
  const current=interpolate(state.from,poses[state.pose],(now-state.start)/180);
  if(state.pose!==pose)Object.assign(state,{pose,from:current,start:now});
  const motion=follow(state,cue,origin,now);
  const shape=flexFingers(current,motion);
  const caress=shape.caress??0;
  let x=cue.x+state.dx*scale,y=cue.y+state.dy*scale,angle=shape.angle;
  if(body===2){
    // Glisser le long du front sans recouvrir les yeux. Une caresse
    // commencée sur le côté reste sur la joue ou sur l'antenne.
    const head=view.project(view.pose.geometries.find(g=>g.body===2).a);
    const crown=view.project(view.pose.coat.crown);
    const amount=origin?caress*clamp(2-Math.abs(x-head.x)/(.19*scale),0,1):1;
    const stroke=clamp(state.dx*.45+(cue.motion?.dx??origin?.dx??0),-.14,.14);
    x+=amount*(crown.x+stroke*crown.scale-x);
    y+=amount*(crown.y-y);
    // Pour une tape sur le haut du crâne, arriver par le dessus.
    angle-=.80*(1-caress)*clamp((head.y-y)/(.12*scale)-.55,0,1)*clamp(y/(92*preferred),0,1);
  }
  // La paume mène le mouvement. L'avant-bras en retard sur le geste
  // s'oriente vers le coin bas, même si les doigts glissent à l'horizontale.
  const roll=motion.across*.29-motion.flick*.14;
  angle+=motion.up*.20+(2*caress-1)*roll-.045*caress;
  const screen=view.gloveArea??{left:3,right:w-3,top:3,bottom:h-3};
  const radius=cue.radius??0;
  if(w<=6||h<=6||x<-radius||x>w+radius||y<-radius||y>h+radius)return {x,y};
  const {side}=state;
  const inset=Math.min(.13*w,73*preferred);
  const run=(side>0?w-x:x)-inset;
  const bearing=Math.atan2(Math.max(h-y,30*preferred),Math.max(run,0));
  let reach=bearing*(body===2?.28:.74)+motion.up*.12-motion.across*.08-motion.flick*.08;
  // Près du bord, passer le poignet sous le contact si l'espace est
  // libre. Garder la même main même quand les outils limitent la place.
  const space=(side>0?screen.right-x:x-screen.left)/preferred;
  if(space<120){
    let below=screen.bottom-y;
    for(const box of reserved){
      // Relâcher progressivement la contrainte en longeant un outil,
      // sans basculer le poignet d'un coup au passage de son coin.
      const gap=Math.max(0,box.left-x,x-box.right);
      below=Math.min(below,3*gap+Math.max(0,box.top-y,4*(y-box.bottom)));
    }
    const tilt=clamp((120-space)/108,0,1)*clamp((below/preferred-60)/80,0,1);
    angle+=tilt*(1.86-.38*shape.wrap-angle);
    reach+=tilt*(Math.PI/2-reach);
  }
  const bend=clamp(reach-angle,-.58,.88);
  const placement=fitGlove(envelope(shape,angle,bend),x,y,preferred,side,screen,reserved);
  if(!placement)return {x,y};
  const {u,v,size,bounds}=placement;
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
  const frame={x,y,palmX,palmY,size,side,angle,bend,reach,shape,limb,bounds};
  frame.sleeve=forearm(frame,w,h,inset,body===2,motion);
  return frame;
}

// Courbe de la manche en unités du gant. Le bord côtelé donne la tangente
// au poignet, le coude revient au premier plan vers le bas de l'écran.
function forearm({palmX,palmY,size,side,angle,bend},w,h,inset,head,motion){
  const wrist=angle+bend;
  const x=palmX+side*size*(26*Math.cos(angle)+15*Math.cos(wrist));
  const y=palmY+size*(26*Math.sin(angle)+15*Math.sin(wrist));
  const room=(side>0?w-x:x)/size;
  // Quand la main touche déjà le coin, descendre sans replier le bras
  // sur lui-même pour rejoindre un point situé derrière le poignet.
  const dy=(h-y)/size,dx=Math.max(room-inset/size,-.14*dy);
  const length=Math.hypot(dx,dy);
  const start=Math.min(length*(head?.2:.13),head?132:80,Math.max(18,room-46)/Math.max(.15,Math.cos(wrist)));
  const ax=start*Math.cos(wrist),ay=start*Math.sin(wrist);
  const sway=clamp(dy/240,0,1)*(motion.across*17+motion.flick*10);
  const bx=Math.min(Math.max(-.07*dy,room-54),dx*.84+dy*.125+sway);
  const by=dy*.68;
  const arm=Math.hypot(bx-ax,by-ay),elbow=start+arm;
  const total=elbow+Math.hypot(dx-bx,dy-by);
  return {x,y,ax,ay,bx,by,dx,dy,start,elbow,total};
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

// Maille jersey dans l'axe du bras, stable d'une image à l'autre.
let jersey;
function sweater(c){
  if(jersey)return jersey;
  const tile=document.createElement('canvas');
  tile.width=tile.height=144;
  const t=tile.getContext('2d');
  t.lineCap='round';
  for(let y=0;y<=144;y+=12)for(let x=-9;x<=144;x+=9){
    for(const sign of [-1,1]){
      const p=new Path2D();
      p.moveTo(x,y+sign*5);
      p.quadraticCurveTo(x+3,y+sign*1.6,x+8,y+sign*1.1);
      stroke(t,p,5,'#43386940');
      t.translate(-.4,-1);
      stroke(t,p,3.8,'#faf3ff52');
      t.translate(.4,1);
    }
  }
  jersey=c.createPattern(tile,'repeat');
  return jersey;
}

// La manche revient vers le spectateur, sous les mesures. Les normales de
// la courbe portent le volume du tricot et son éclairage jusqu'au coude.
export function drawSleeve(c,{size,side,shape,sleeve}){
  if(!shape)return;
  const {x,y,ax,ay,bx,by,dx,dy,start,elbow,total}=sleeve;
  const direction=(x,y)=>{
    const length=Math.hypot(x,y)||1;
    return [x/length,y/length];
  };
  const [ux,uy]=direction(ax,ay),[vx,vy]=direction(bx-ax,by-ay),[wx,wy]=direction(dx-bx,dy-by);
  // Arrondir les deux articulations localement pour conserver un axe
  // stable entre elles. L'abscisse s suit la longueur du tissu.
  const wristSpan=Math.min(.92*start,.38*(elbow-start)),elbowSpan=Math.min(110,.55*(elbow-start),.72*(total-elbow));
  const ramp=(d,r)=>d<=-r?0:d>=r?d:(d+r)**2/(4*r);
  function section(s){
    const a=ramp(s-start,wristSpan),b=ramp(s-elbow,elbowSpan);
    const px=(s-a)*ux+(a-b)*vx+b*wx,py=(s-a)*uy+(a-b)*vy+b*wy;
    const u=clamp(.5+(s-start)/(2*wristSpan||1),0,1);
    const v=clamp(.5+(s-elbow)/(2*elbowSpan||1),0,1);
    const angle=Math.atan2((1-u)*uy+(u-v)*vy+v*wy,(1-u)*ux+(u-v)*vx+v*wx);
    const t=Math.min(1,s/total);
    const crease=4*Math.sin((s-elbow)/11)*Math.exp(-(((s-elbow)/69)**2));
    const r=18+10*(1-Math.exp(-s/14))-3*Math.cos(s/5.6)*Math.exp(-s/65)
      +clamp(total/200,0,1)*(31*t+6*Math.sin(t*Math.PI)+crease);
    const nx=-Math.sin(angle),ny=Math.cos(angle);
    return {x:px,y:py,nx,ny,left:[px-r*nx,py-r*ny],right:[px+r*nx,py+r*ny]};
  }
  const sections=[];
  for(let s=0;s<total;s+=s<90?5:Math.max(9,total/80))sections.push(section(s));
  // Prolonger la tangente hors champ pour que la manche n'ait pas de
  // bord libre visible au bas de l'image.
  sections.push(section(total),section(total+130));
  const path=new Path2D();
  for(const p of sections)path.lineTo(...p.left);
  for(let i=sections.length-1;i>=0;i--)path.lineTo(...sections[i].right);
  path.closePath();
  c.save();
  c.globalCompositeOperation='destination-over';
  c.translate(x,y);
  c.scale(side*size,size);
  c.clip(path);
  // Peinture d'avant en arrière pour laisser les calques de mesure libres.
  c.save();
  c.globalAlpha=.32;
  c.fillStyle=fabric(c);c.fill(path);
  c.globalAlpha=.5;
  c.rotate(Math.atan2(dy,dx));
  c.scale(.56,.56);
  c.fillStyle=sweater(c);
  c.fillRect(-120,-total-200,2*total+480,2*total+400);
  c.restore();
  function fold(s,v,a,w,h,color){
    if(s<0||s>total)return;
    const p=section(s);
    c.save();
    c.translate(p.x+v*p.nx,p.y+v*p.ny);
    c.rotate(Math.atan2(-p.nx,p.ny)+a);
    c.scale(w,h);
    c.fillStyle=gradient(c.createRadialGradient(0,0,0,0,0,1),[color,color.slice(0,7)+'00']);
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  fold(34,-17,.3,5,19,'#48336473');
  fold(25,-16,.3,13,22,'#fffaffb3');
  fold(42,19,-.36,7,23,'#442e6969');
  fold(33,14,-.38,12,23,'#fff4ff80');
  fold(63,-18,-.21,6,26,'#59437452');
  fold(53,-15,-.14,12,30,'#fff6ff87');
  fold(77,27,.56,10,26,'#49356761');
  fold(70,20,.43,16,24,'#fcf2ff5b');
  c.save();
  c.globalAlpha=clamp((total-90)/130,0,1);
  fold(elbow-58,30,.6,11,45,'#4e336579');
  fold(elbow-73,26,.55,14,47,'#fff7ffb0');
  fold(elbow-19,25,-.28,8,47,'#3f295c90');
  fold(elbow-32,26,-.32,14,40,'#fff7ffc4');
  fold(elbow+20,29,.63,14,51,'#44306a84');
  fold(elbow+8,28,.58,18,42,'#fff7ffb2');
  fold(elbow-14,-36,.34,13,39,'#62477f68');
  fold(elbow-32,-35,.31,19,51,'#fff7ffbe');
  fold(elbow+53,-32,-.53,12,42,'#58477e72');
  fold(elbow+38,-26,-.5,23,53,'#fff5ffb6');
  c.restore();
  c.fillStyle=gradient(c.createRadialGradient(0,0,4,0,0,28),['#3b2854d0','#49396000']);
  c.fill(path);
  for(let i=1;i<sections.length;i++){
    const p=sections[i-1],q=sections[i];
    const {left:a,right:b}=p,{left:d,right:e}=q;
    const strip=new Path2D();
    strip.moveTo(...a);strip.lineTo(...b);
    strip.lineTo(e[0]+q.ny*2,e[1]-q.nx*2);strip.lineTo(d[0]+q.ny*2,d[1]-q.nx*2);
    strip.closePath();
    c.fillStyle=gradient(c.createLinearGradient((a[0]+d[0])/2,(a[1]+d[1])/2,(b[0]+e[0])/2,(b[1]+e[1])/2),
      ['#ada0ca','#e8e0fc','#ded2f6','#c7b9e5','#ab98cd','#8a78ae','#9f93ba']);
    c.fill(strip);
  }
  c.restore();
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
    ['#fffef4','#fff9e9','#faeed9','#ead6bf','#c5a799']);
  c.save();
  c.shadowColor='#43274062';
  stroke(c,p,1,'#77556e69');
  c.fillStyle=shade;c.fill(p);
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
  const seam=fade(['#77556e8a','#77556e83','#865a6659','#95526200']);
  c.save();
  c.shadowColor='#36214770';
  stroke(c,p,1.3,seam);
  c.fillStyle=fade(['#fff9e9','#fff7e2','#fff7e2ad','#fff9e900']);
  c.fill(p);
  c.restore();
  // Le pouce a une base large qui se fond dans le talon de la main.
  if(palmShade){c.fillStyle=palmShade;c.fill(p)}
  c.fillStyle=fade(['#fffdf1','#fff9e9','#fff7e2','#fff2dcbc','#fff2dc00']);
  c.fill(p);
  c.save();
  c.clip(p);
  const edge=fade(['#87625522','#956d611d','#95526200']);
  c.translate(-.4,-1.2);
  for(let width=12;width>=2;width-=2)stroke(c,p,width,edge);
  c.translate(1.2,3);
  stroke(c,p,3,fade(['#ffffffa0','#fffdef80','#ffffee00']));
  c.restore();
  c.fillStyle=fabric(c);c.fill(p);
  stroke(c,p,.7,seam);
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
  c.translate(26,0);
  c.rotate(frame.bend);
  c.translate(-26,0);
  cuff(c);
  c.restore();
}
