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
    pivot:[-41,7],angle:-.14,wrap:0,caress:1,
    fingers:[
      [-10,-23, -25,-26,-37,-22,-46,-18, -57,-13,-52,-2,-43,-4, -36,-6,-30,-8,-24,-8],
      [-24,-8, -36,-10,-50,-6,-57,-1, -67,6,-61,17,-51,13, -42,9,-34,5,-25,5],
      [-25,5, -39,5,-52,10,-59,17, -68,25,-59,36,-50,30, -40,23,-33,19,-22,17],
      [-22,17, -32,18,-42,24,-47,31, -54,41,-42,49,-35,42, -27,34,-18,28,-8,25],
      [12,3, 5,7,-4,13,-12,23, -21,34,-10,45,1,37, 10,30,16,24,24,16]
    ]
  },
  grasp:{
    pivot:[-41,-8],angle:.24,wrap:1,
    fingers:[
      [-9,-15, -24,-9,-47,-8,-41,-24, -36,-37,-54,-40,-58,-27, -63,-12,-44,0,-22,-2],
      [-22,-2, -42,2,-54,-6,-54,-17, -54,-30,-70,-28,-71,-15, -72,2,-54,15,-23,10],
      [-23,10, -45,14,-52,3,-52,-5, -52,-18,-68,-18,-69,-5, -71,17,-47,25,-19,20],
      [-19,20, -35,21,-42,15,-42,9, -43,-4,-58,-2,-58,10, -58,28,-29,34,-9,26],
      [25,-16, 11,-24,-7,-37,-21,-26, -33,-17,-24,-4,-14,-8, -4,-12,1,0,6,8]
    ]
  },
  lift:{
    pivot:[-41,-16],angle:.38,wrap:1,lift:1,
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
  return {angle:mix(a.angle,b.angle),lift:mix(a.lift??0,b.lift??0),wrap:mix(a.wrap,b.wrap),caress:mix(a.caress??0,b.caress??0),pivot:joint(a.pivot,b.pivot),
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
  for(const x of [-31,27])for(const y of [-30,32])include(x,y);
  include(-10,36,6);
  if(fingers[4][7]<0)include(-22,-34,6);
  for(const [x,y] of [[-10,0],[-8,26],[16,29],[25,26],[28,14]]){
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
  const minimum=clamp(preferred*.5,.35,.65);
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
    const dx=body<5&&origin&&!cue.localized?(origin.x-cue.x)/scale:0;
    const dy=body<5&&origin&&!cue.localized?(origin.y-cue.y)/scale:0;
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
    const amount=cue.localized?0:origin?caress*clamp(2-Math.abs(x-head.x)/(.19*scale),0,1):1;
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
  const frame={x,y,palmX,palmY,size,side,angle,bend,reach,shape,limb,bounds,motion};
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

// La manche est facultative. Les lignes du tricot suivent la normale à
// la courbe au poignet et au coude, même quand la main change de côté.
function style(c){
  const doc=c.canvas.ownerDocument;
  const art=doc?.getElementById('mitten-art');
  return art?.naturalWidth?{art,mode:doc.getElementById('mitten')?.value??'mitt'}:{mode:'ring'};
}

function stroke(c,p,width,color){
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke(p);
}

export function drawSleeve(c,{size,side,shape,sleeve}){
  if(!shape||style(c).mode!=='sleeve')return;
  const {x,y,ax,ay,bx,by,dx,dy,start,elbow,total}=sleeve;
  const unit=(x,y)=>{
    const length=Math.hypot(x,y)||1;
    return [x/length,y/length];
  };
  const [ux,uy]=unit(ax,ay),[vx,vy]=unit(bx-ax,by-ay),[wx,wy]=unit(dx-bx,dy-by);
  const a=Math.min(.99*start,.38*(elbow-start)),b=Math.min(142,.55*(elbow-start),.91*(total-elbow));
  const ramp=(d,r)=>d<=-r?0:d>=r?d:(d+r)**2/(4*r);
  function section(s){
    const p=ramp(s-start,a),q=ramp(s-elbow,b);
    const x=(s-p)*ux+(p-q)*vx+q*wx,y=(s-p)*uy+(p-q)*vy+q*wy;
    const u=clamp(.5+(s-start)/(2*a||1),0,1);
    const v=clamp(.5+(s-elbow)/(2*b||1),0,1);
    const [tx,ty]=unit((1-u)*ux+(u-v)*vx+v*wx,(1-u)*uy+(u-v)*vy+v*wy);
    // Le tissu se fronce au-dessus du bord-côte et au pli du coude.
    const soft=d=>Math.exp(-d*d);
    const gathers=soft((s-40)/34)+.75*soft((s-elbow)/48);
    const r=19+10*(1-Math.exp(-s/24))+14*Math.min(1,s/Math.max(240,total))
      +gathers*(3.3-2.8*Math.cos(s/5));
    return {tx,ty,at:k=>[x-ty*r*k,y+tx*r*k]};
  }
  const rows=[];
  for(let s=0;s<total;s+=7)rows.push(section(s));
  rows.push(section(total),section(total+120));
  const outline=new Path2D();
  for(const p of rows)outline.lineTo(...p.at(-1));
  for(let i=rows.length-1;i>=0;i--)outline.lineTo(...rows[i].at(1));
  outline.closePath();
  c.save();
  c.globalCompositeOperation='destination-over';
  c.translate(x,y);
  c.scale(size*side,size);
  c.clip(outline);
  c.lineCap=c.lineJoin='round';
  // Trois torsades et les petits rangs de jersey entre elles.
  const jersey=new Path2D(),shine=new Path2D(),twist=new Path2D();
  for(let s=0;s<total+64;s+=6){
    const p=section(s),q=section(s+2),r=section(s+4),next=section(s+6);
    for(const k of [-.89,-.77,-.32,-.17,.23,.38,.80,.91]){
      jersey.moveTo(...p.at(k-.043));
      jersey.quadraticCurveTo(...r.at(k),...p.at(k+.043));
      shine.moveTo(...q.at(k-.043));
      shine.quadraticCurveTo(...next.at(k),...q.at(k+.043));
    }
    if(s%12===0)for(const k of [-.55,.03,.59]){
      twist.moveTo(...p.at(k-.11));
      twist.bezierCurveTo(...section(s+10).at(k-.11),...next.at(k+.11),...section(s+16).at(k+.11));
    }
  }
  stroke(c,jersey,1.7,'#143e3d40');
  stroke(c,shine,1.5,'#fcfff435');
  c.translate(0,-1.7);
  stroke(c,twist,2.1,'#edfff35e');
  c.translate(0,1.7);
  stroke(c,twist,5.1,'#78b6a345');
  stroke(c,twist,7.5,'#153f393b');
  for(const [s,k] of [[27,1],[52,-1],[elbow-11,1],[elbow+16,1]]){
    const fold=new Path2D();
    fold.moveTo(...section(s-6).at(k));
    fold.quadraticCurveTo(...section(s+7).at(k*.68),...section(s+4).at(-k*.24));
    stroke(c,fold,2,'#10322857');
    stroke(c,fold,6,'#12393222');
  }
  const shadow=c.createRadialGradient(0,0,6,0,0,32);
  shadow.addColorStop(0,'#0e382dbd');
  shadow.addColorStop(1,'#0e382d00');
  c.fillStyle=shadow;c.fill(outline);
  const palette=['#3c796f','#70ad9c','#84bcaa','#6bad99','#579581','#377365','#286156','#31685f'];
  for(let i=1;i<rows.length;i++){
    const p=rows[i-1],q=rows[i],band=new Path2D();
    band.moveTo(...p.at(-1));band.lineTo(...p.at(1));
    for(const k of [1,-1]){
      const [x,y]=q.at(k);
      band.lineTo(x+2*q.tx,y+2*q.ty);
    }
    band.closePath();
    const g=c.createLinearGradient(...p.at(-1),...p.at(1));
    palette.forEach((v,j)=>g.addColorStop(j/(palette.length-1),v));
    c.fillStyle=g;c.fill(band);
  }
  c.restore();
}

// Les quinze poses sont des projections du même volume de laine. L’indice
// suit la fermeture des doigts, pas la cadence des images. La dernière
// case contient le poignet qui peut tourner librement sous la paume.
function tile(c,art,index,x,y){
  const w=art.naturalWidth/4,h=art.naturalHeight/4;
  c.drawImage(art,index%4*w,Math.floor(index/4)*h,w,h,x-80,y-56,128,112);
}

function marker(c,{x,y,motion}){
  c.save();
  const r=13+4*(motion?.load??0);
  const ring=new Path2D();
  ring.arc(x,y,r,0,Math.PI*2);
  stroke(c,ring,6,'#173c37d9');
  stroke(c,ring,3,'#fffae7');
  const dot=new Path2D();
  dot.arc(x,y,3,0,Math.PI*2);
  stroke(c,dot,3,'#173c37');
  c.fillStyle='#fffae7';c.fill(dot);
  c.restore();
}

export function drawGlove(c,frame){
  const {palmX,palmY,size,side,angle,shape,motion}=frame;
  if(!shape)return;
  const {mode,art}=style(c);
  if(mode==='ring')return marker(c,frame);
  const grip=Math.round(5*shape.wrap+4*(shape.lift??0));
  const index=grip?5+grip:Math.round((shape.caress??0)*5);
  c.save();
  c.translate(palmX,palmY);
  c.scale(side*size,size);
  c.rotate(angle);
  const pixels=Math.hypot(c.getTransform().a,c.getTransform().b);
  c.shadowColor='#492e2673';
  c.shadowOffsetY=3*pixels;
  c.shadowBlur=6*pixels;
  c.imageSmoothingEnabled=true;
  // Resserrement du tricot sous charge sans bouger le bout des doigts.
  const [px,py]=shape.pivot;
  c.save();
  c.translate(px,py);
  c.scale(1-.065*motion.load,1+.035*motion.load);
  tile(c,art,index,-px,-py);
  c.restore();
  c.translate(26,0);
  c.rotate(frame.bend);
  c.shadowOffsetY=1.8*pixels;
  c.shadowBlur=3.5*pixels;
  tile(c,art,15,23,0);
  c.restore();
}
