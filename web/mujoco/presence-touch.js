// Le contact reste celui du solveur (tête, torse, membre). Le doigt et le
// pelage partagent une adresse éphémère dans le repère du maillage au repos.
import {Vector3} from './vendor/three.module.min.js';
import {section} from './companion.js';
import {feelerTip} from './companion-face.js';

const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const ease=t=>clamp(t)**2*(3-2*clamp(t));

function stalk(expression,side,k){
  const tip=feelerTip(expression,side);
  return [-.012,side*.13,.387].map((x,i)=>x+k*(tip[i]-x));
}

function antennaAt(scene,x,y,touch){
  let nearest,score=Infinity;
  for(const a of scene.contacts){
    if(!a.antenna)continue;
    const dx=a.tip.x-a.x,dy=a.tip.y-a.y;
    const k=dx||dy?clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)):1;
    const gap=Math.hypot(x-a.x-k*dx,y-a.y-k*dy);
    if(k<.23||gap>a.radius+(touch?4:1)||gap/a.radius>=score)continue;
    score=gap/a.radius;
    const side=a.antenna;
    nearest={region:'antenna',side,k,point:stalk(scene.pose.expression,side,k)};
  }
  return nearest;
}

// Déjà filtré par les enveloppes de la pose. Remonter le rayon de vue
// jusqu'au profil réel du pelage. Au-delà du profil (houppette, favoris),
// conserver le point de tangence sur la mèche extérieure.
function surface(scene,body,x,y){
  const inverse=scene.pose.coat.bones[body].clone().invert();
  const eye=new Vector3(...scene.eye).applyMatrix4(inverse);
  const ray=new Vector3(...scene.back).negate()
    .addScaledVector(new Vector3(...scene.u),(x-scene.w/2)/scene.focal)
    .addScaledVector(new Vector3(...scene.v),(scene.cy-y)/scene.focal)
    .transformDirection(inverse);
  const front=-eye.dot(ray);
  let lo=front-.73,hi=front;
  // Le rayon peut traverser le sommet, puis ressortir avant le plan médian.
  const inside=d=>{
    const z=(eye.z+d*ray.z)*1000;
    if(z<=-676||z>=413)return false;
    const [rx,ry,cx]=section(z);
    return (((eye.x+d*ray.x)*1000-cx)/rx)**2+((eye.y+d*ray.y)*1000/ry)**2<=1;
  };
  if(!inside(hi)){
    if(inside(hi-.13))hi-=.13;
    else if(inside(hi+.13))hi+=.13;
    else return eye.addScaledVector(ray,front).toArray();
  }
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2;
    if(inside(mid))hi=mid;
    else lo=mid;
  }
  return eye.addScaledVector(ray,hi).toArray();
}

export function locateTouch(scene,kind,body,x,y,touch){
  if(!scene.pose?.coat||body<1||body>3)return;
  if(body===2){
    const antenna=antennaAt(scene,x,y,touch);
    if(antenna)return antenna;
  }
  const point=surface(scene,body,x,y);
  const [front,side,height]=point;
  let region=kind;
  if(body===2)region=height>.385||height>.29&&front<.16?'crown':
    Math.abs(side)>.206&&height<.213?'cheek':'forehead';
  return {point,region,side:region==='cheek'?Math.sign(side):0};
}

export function projectTouch(scene,body,location){
  const {region,side,k,point}=location;
  const p=region==='antenna'?stalk(scene.pose.expression,side,k):point;
  const world=new Vector3(...p).applyMatrix4(scene.pose.coat.bones[body]);
  const screen=scene.project(world.toArray());
  return {...screen,radius:screen.scale*(region==='antenna'?.064:.078)};
}

export function headTarget(region='forehead',side=0,u=.5,expression){
  if(region==='antenna')return {region,side,k:1,point:feelerTip(expression??{},side)};
  if(region==='crown')return {region,side:0,point:[.09,0,.411]};
  const cheek=region==='cheek';
  const y=cheek?side*(.317+.055*Math.sin(2*Math.PI*u)):.21*(u-.5);
  const z=cheek?.028+.052*Math.sin(Math.PI*(u-.5)):.303+.024*Math.sin(Math.PI*u);
  const [rx,ry,cx]=section(1000*z);
  return {region,side:cheek?side:0,point:[.001*(cx+rx*Math.sqrt(1-(1000*y/ry)**2)),y,z]};
}

export function touchTargets(scene){
  if(!scene.pose?.coat)return;
  const at=(region,side)=>projectTouch(scene,2,headTarget(region,side));
  return {forehead:at('forehead'),crown:at('crown'),leftCheek:at('cheek',1),
    rightCheek:at('cheek',-1),leftAntenna:at('antenna',1),rightAntenna:at('antenna',-1)};
}

// Quand il se tasse de plaisir, son sommet peut redescendre sous le
// doigt. Une traversée horizontale ne doit pas alterner les deux zones
// au rythme de sa respiration. Une vraie montée suffit à franchir le bord.
export function trackBand(pointer,old,location,z){
  const region=location.region;
  const delta=z-(pointer.bandHeight??0);
  if(old==='forehead'&&region==='crown'&&delta<.021||
     old==='crown'&&region==='forehead'&&delta>-.021)location.region=old;
  else if(old!==region)pointer.bandHeight=z;
}

export function startTouch(g,location){
  const {body,kind,begin}=g;
  const side=body>=5?([5,6,7,11,12,13].includes(body)?-1:1):0;
  const initial=location??{region:body===2?'forehead':kind,side,point:[0,0,0]};
  return {...initial,localized:!!location,previous:initial.point,direction:[0,0,0],
    speed:0,travel:0,reversals:0,since:begin,at:begin,entered:begin,duration:0,
    force:0,released:false,cancelled:false};
}

// Les deux points sont relevés dans la même pose. Une caméra qui recadre
// une joue immobile ne crée ni caresse ni changement de sens.
export function moveTouch(t,location,now,previous=t.point){
  const {point,region,side,k}=location;
  if(region!==t.region||side!==t.side)t.entered=now;
  Object.assign(t,{previous,point,region,side,k});
  const x=point[0]-previous[0],y=point[1]-previous[1],z=point[2]-previous[2];
  const distance=Math.hypot(x,y,z);
  if(distance<.0004){
    t.speed=0;
    t.at=now;
    return false;
  }
  const dt=Math.max(1/120,now-t.at);
  const [a,b,c]=t.direction;
  const reverse=x*a+y*b+z*c<-.48*distance;
  if(reverse&&t.travel>.008)t.reversals++;
  t.speed=clamp(distance/dt,0,3.8);
  t.direction=[x/distance,y/distance,z/distance];
  t.travel+=distance;
  t.at=now;
  return true;
}

export function touchMode(t,now){
  if(t.cancelled)return 'cancel';
  if(t.travel>=.014)return 'stroke';
  if(t.released&&t.duration<=.34)return 'tap';
  return now-t.since>.34?'hold':'touch';
}

// Une seule décision au lâcher, jamais pendant le rendu. S'il somnole,
// préférer un clignement. En confiance, il peut dresser les antennes.
export function tapVariant(c,previous){
  const {energy,joy,play,alarm}=c.life.traits;
  const pick=c.random();
  const perk=clamp(energy*(.1+.32*play+.18*joy)-.32*alarm,0,.52);
  const blink=.18+.54*(1-energy);
  const choice=pick<blink?0:pick>1-perk?3:pick<.59?1:2;
  if(choice!==previous||energy<.22)return choice;
  return choice===0||choice===3?1:choice===1?2:0;
}

export function keyStroke(g,now){
  const t=g.touch,age=now-g.begin;
  if(!g.brush||now-t.at<.012||age>g.brush)return;
  const u=ease(age/g.brush);
  return headTarget(t.region,t.side,u);
}
