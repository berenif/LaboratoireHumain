// Déplacements du geste en mètres dans le plan de la caméra, vers le haut
// pour dz. Le recul du ressort et les mouvements autonomes ne changent pas
// la pose. En guidage, même un glissement vertical demande de marcher.
export function contactPose({kind,body,dx=0,dz=0,pose,guideFrom},age){
  if(kind==='ball'||kind==='toy')return null;
  const moved=Math.hypot(dx,dz)>.028;
  if(body===2)return moved||age>=.18||pose==='caress'?'caress':'touch';
  if(body<5||kind==='shoulder')return 'touch';
  // Deux seuils de sortie évitent de retourner le poignet à chaque
  // oscillation du doigt près du départ ou de la diagonale.
  const lifting=pose==='lift'?dz>.018&&dz>.7*Math.abs(dx):dz>.035&&dz>Math.abs(dx);
  if(!guideFrom&&lifting)return 'lift';
  return moved||age>=.24||pose==='grasp'||pose==='lift'?'grasp':'touch';
}

// Géométrie en pixels CSS, commune aux deux salles. La longueur représente
// l'effort mesuré, indépendamment du zoom et de la distance au pointeur.
const ink='#102e46',light='#fff475';
export function contactGeometry({kind,radius=0,active,force=0,dx=0,dy=0,vector=true,x,y,face,finger,reserved=[]},
  width=Infinity,height=Infinity){
  const round=kind==='ball'||kind==='toy'||kind==='head';
  const mask=face&&kind!=='head'?face.radius*.82:0;
  const onFace=mask&&Math.hypot(x-face.x,y-face.y)<mask;
  const r=Math.max(active?23:11,round?radius+6:Math.min(34,radius+8),onFace?mask+5:0);
  const strength=active?Math.min(1,Math.sqrt(force/(kind==='toy'?4:kind==='ball'?12:40))):0;
  const length=vector&&force>=(kind==='toy'?.12:kind==='ball'?.25:1)&&Math.hypot(dx,dy)>1e-4&&active?
    8+strength*(height<265?29:42):0;
  // Si la pointe disparaîtrait sous un outil, les yeux ou hors champ, la flèche
  // pousse depuis l'autre bord du cercle, dans le même sens physique.
  const angle=Math.atan2(dy,dx);
  const tx=x+(r+length)*Math.cos(angle),ty=y+(r+length)*Math.sin(angle);
  const blocked=(px,py)=>px<8||py<8||px>width-8||py>height-8||
    !!mask&&Math.hypot(px-face.x,py-face.y)<mask+8||
    reserved.some(b=>px>b.left-10&&px<b.right+10&&py>b.top-10&&py<b.bottom+10);
  // Sur un petit geste, le doigt peut recouvrir exactement la pointe.
  // Placer alors le trait de l'autre côté si l'espace y est libre.
  const covered=finger&&Math.hypot(tx-finger.x,ty-finger.y)<26;
  const behind=length>0&&(blocked(tx,ty)||!!covered&&!blocked(2*x-tx,2*y-ty));
  // Sur une scène basse, dégager le tronc en rejoignant le côté de
  // l'anneau. La direction et la longueur de la charge restent intactes.
  const offset=behind&&height<265&&kind==='head'&&dy<-Math.abs(dx)?
    (x<2*r?1:-1)*.92*r:0;
  const rim=behind?-Math.sqrt(r*r-offset*offset):r;
  // Le même changement de forme renforce la lecture des petites
  // différences de longueur, pour une traction comme pour une pression.
  const tips=strength>=.5?2:1;
  const pressure=active&&!length&&strength>.2?tips:0;
  return {radius:r,length,angle,strength,behind,pressure,offset,rim,tips};
}

function stroke(c,width,color){
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke();
}

// Le masque laisse la mesure à sa place et préserve le regard.
export function protectFace(c,face){
  c.beginPath();
  c.rect(0,0,c.canvas.clientWidth,c.canvas.clientHeight);
  c.moveTo(face.x+face.radius*.82,face.y);
  c.arc(face.x,face.y,face.radius*.82,0,2*Math.PI);
  c.clip('evenodd');
}

export function drawContact(c,cue){
  const {x,y,active,face,kind,pointer}=cue;
  const {radius:r,length,angle,strength,behind,pressure,offset,rim,tips}=contactGeometry(cue,c.canvas.clientWidth,c.canvas.clientHeight);
  const gap=pointer?Math.hypot(pointer.x-x,pointer.y-y):0;
  c.save();
  c.lineCap=c.lineJoin='round';
  c.setLineDash([]);
  // Ne pas peindre dans les yeux, même si la main passe devant le visage.
  if(face&&kind!=='head'&&Math.hypot(face.x-x,face.y-y)<face.radius+Math.max(gap,r+length)+8){
    protectFace(c,face);
  }
  c.translate(x,y);
  c.beginPath();
  if(!active){
    // Deux parenthèses ouvertes restent distinctes de la prise, même sur
    // un écran monochrome ou avec les animations désactivées.
    const arc=.72;
    for(const a of [0,Math.PI]){
      c.moveTo(r*Math.cos(a-arc),r*Math.sin(a-arc));
      c.arc(0,0,r,a-arc,a+arc);
    }
    stroke(c,r<17?3:4,'#102e46a6');
    stroke(c,r<17?1.5:2,'#fffef2');
    c.restore();
    return;
  }
  // Le corps ou la caméra peuvent s'écarter du doigt. Le fil rejoint le
  // point tenu, la flèche seule indique le sens de la force sur le corps.
  if(gap>r+16){
    const dx=pointer.x-x,dy=pointer.y-y;
    c.moveTo(dx*r/gap,dy*r/gap);
    c.lineTo(dx,dy);
    stroke(c,3.5,'#102e46b8');
    stroke(c,1.5,'#fffef2');
    c.beginPath();
    c.arc(dx,dy,3,0,2*Math.PI);
    c.fillStyle='#fffef2';c.fill();
    stroke(c,1.5,ink);
    c.beginPath();
  }
  c.arc(0,0,r,0,2*Math.PI);
  stroke(c,6.5+strength*2,ink);
  stroke(c,3+strength*2,light);
  if(cue.precise){
    c.beginPath();c.arc(0,0,3.3,0,2*Math.PI);
    c.fillStyle=light;c.fill();stroke(c,1.8,ink);
  }
  if(length){
    c.rotate(angle);
    c.translate(0,offset);
    const end=behind?rim:r+length,wing=5+strength*6;
    c.beginPath();
    c.moveTo(end-length,0);c.lineTo(end,0);
    for(let i=0;i<tips;i++){
      const tip=end-i*(wing+3);
      c.moveTo(tip-wing,-wing*.78);c.lineTo(tip,0);c.lineTo(tip-wing,wing*.78);
    }
    stroke(c,6+strength*3,ink);
    stroke(c,2+strength*3,light);
  }else if(pressure){
    // Vue dans l'axe de la poussée : montrer la compression sur le pourtour.
    const wing=4+strength*6;
    for(let i=0;i<2;i++){
      c.rotate(Math.PI);
      c.beginPath();
      for(let j=0;j<pressure;j++){
        const tip=r+6+j*11;
        c.moveTo(tip+wing,-wing);c.lineTo(tip,0);c.lineTo(tip+wing,wing);
      }
      stroke(c,5+strength*2,ink);
      stroke(c,2+strength*2,light);
    }
  }
  c.restore();
}
