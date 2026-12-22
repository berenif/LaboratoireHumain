import {origin,vec} from './recovery.js';
import {capturePoint} from './movement-state.js';
import {followGait} from './pull-gait.js';

// La cible du joueur est une distance de frappe, jamais la position
// d'une articulation. À portée, présenter l'épaule droite à la balle.
const radius=.595;
const angle=Math.atan2(.575,.18);
function bearing(c){
  const [x,y]=c.ball.anchor,com=c.p.data.subtree_com;
  const dx=x-com[3],dy=y-com[4];
  return {distance:Math.hypot(dx,dy),heading:Math.atan2(dy,dx)};
}
export function approachPossible(c){
  if(c.wary||c.ball.carriage||c.ball.speed>.18||c.life.traits.energy<.38)return false;
  const {distance}=bearing(c);
  // S'il risque de toucher la balle en tournant ou que le trajet est
  // trop long, il laisse le visiteur choisir de la ramener au treuil.
  return distance>=.4*c.scale&&distance<=2.4;
}

function paceToBall(c){
  const {distance,heading}=bearing(c),{route,memory:{frame}}=c;
  // En reculant, il faut dégager l’avant-bras avant de pivoter. Le
  // transfert de poids final le ramène de quelques centimètres en avant.
  route.retreat??=distance<radius*c.scale;
  const error=distance-radius*c.scale-(route.retreat?.045:0);
  if(Math.abs(error)<(route.retreat?.012:.034))route.turning=true;
  // De près, ouvrir un peu plus le bras vers l'avant pour que la
  // paume et non l'avant-bras arrive la première.
  const facing=angle-1.6*Math.max(0,.61*c.scale-distance);
  const direction=route.turning?heading+facing:heading+(error<0?Math.PI:0);
  const turn=direction-Math.atan2(frame[1],frame[0]);
  if(route.turning&&Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.017)return null;
  const speed=route.turning?.006:Math.min(.4*Math.sqrt(c.scale),Math.max(.055,Math.abs(error)*1.25));
  return [speed*Math.cos(direction),speed*Math.sin(direction)];
}

// Même planificateur et même solveur de couples que pour la marche à
// la main, sur le sol plat de Présence. Le champ grab du planificateur
// fournit uniquement une allure. Aucune prise ni force dans Physics.
// En fin de trajet le contrôleur normal freine sur les appuis obtenus.
export function walkToBall(c){
  const {p,route}=c,{data:d}=p;
  if(p.grab||p.push||p.fallen||p.balance?.tilt>.30||d.xpos[5]<1.05*c.scale||d.time-route.start>13)return false;
  const pace=paceToBall(c);
  return !!pace&&walk(c,pace);
}

// Une destination fixe dans la pièce. Ralentir à l'approche en tenant
// compte de la vitesse réellement acquise. Le freinage et le comptage du
// dernier pas sont assurés par Balance, comme après un lâcher de main.
export function walkToPoint(c,route){
  const {p,memory:a}=c,{data:d}=p;
  if(route.braking||!a.frame||d.time<.66||p.grab||p.push||p.fallen||a.swing||
    p.balance?.tilt>.30||d.xpos[5]<1.05*c.scale)return false;
  const dx=route.point[0]-d.subtree_com[3],dy=route.point[1]-d.subtree_com[4];
  const distance=Math.hypot(dx,dy);
  const approach=(dx*d.subtree_linvel[3]+dy*d.subtree_linvel[4])/Math.max(distance,.01);
  if(distance<.071+.18*Math.max(0,approach)){
    route.braking=true;
    return false;
  }
  const along=(dx*a.frame[0]+dy*a.frame[1])/distance;
  const speed=Math.min(along<.48?.115:.46*Math.sqrt(c.scale),Math.max(.09,1.22*(distance-.035)));
  return walk(c,[dx*speed/distance,dy*speed/distance]);
}

function walk(c,pace){
  const {p,memory:a}=c,{data:d,dt,model,reactions}=p;
  const feet={7:origin(p,7),10:origin(p,10)};
  const axis=a.frame,left=[-axis[1],axis[0]];
  const center=vec(d.subtree_com,3),v=vec(d.subtree_linvel,3);
  const delta=[feet[10][0]-feet[7][0],feet[10][1]-feet[7][1]];
  const dot=w=>delta[0]*w[0]+delta[1]*w[1];
  const ref={axis,left,feet,c:center,v,time:d.time,world:(x,y)=>[x*axis[0]+y*left[0],x*axis[1]+y*left[1]],
    mid:delta.map((dx,k)=>feet[7][k]+dx/2),width:dot(left),stagger:dot(axis),
    effort:{body:0,force:[0,0,0]},beta:[0,0],...capturePoint(p,center,v)};
  const planner={dt,model,data:d,reactions,grab:{pace},worldPoint:(b,offset)=>p.worldPoint(b,offset)};
  // Ne compter que les pas avec décollage et déplacement validés par
  // followGait, après 50 ms de reprise de charge au-dessus de 30 N.
  if(a.pending){
    a.reloaded=reactions.normalLoads[a.last]>30?a.reloaded+dt:0;
    if(a.reloaded>=.05){c.stepsTaken++;a.pending=false}
    if(d.time-a.landing>.45)a.pending=false;
  }
  if(!followGait(planner,a,ref))return false;
  a.force=ref.effort.force;
  return c.drive.solve(ref);
}
