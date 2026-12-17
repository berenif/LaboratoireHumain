// Repère de marche issu des mêmes faces que les contacts MuJoCo.
// Distances en mètres, durées en secondes. Les coordonnées de pose sont
// celles de la cheville, au centre des capsules, et non du point de contact.
import {heightAt,surfaceAt,terrainClearance} from './terrain.js';
import {sole} from './recovery.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1]];
const diff=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const resolution=.005;

export function clearance(p,id){
  return p.terrain?.blocks.length?terrainClearance(p,id):sole(p,id);
}

// Sur une pente continue, suivre le plan sous le centre de masse. Sur des
// niveaux distincts, seule la reprise de charge fait monter le corps.
export function groundFrame(p,a,feet,c,v){
  const t=p.terrain;
  if(!t?.blocks.length)return null;
  const right=surfaceAt(t,...feet[7]),left=surfaceAt(t,...feet[10]);
  const loads=p.reactions.normalLoads,r=loads[7]??0,l=loads[10]??0;
  const plane=surfaceAt(t,...c);
  let rate=0;
  if(plane.angle){
    a.level=plane.z;
    rate=v[0]*Math.tan(plane.angle);
  }else if(r+l>30){
    const z=(right.z*r+left.z*l)/(r+l);
    a.level??=z;
    a.level+=clamp((z-a.level)/.10,-.35,.35)*p.dt;
  }
  // Les deux pieds ont des capsules symétriques dans le modèle.
  a.sole??=footprint(p.model,7);
  return {7:right,10:left,z:a.level??0,rate,terrain:t,sole:a.sole};
}

// Distance à la fin de la face inclinée dans la direction du geste.
export function rampRoom(ref,dir){
  const blocks=ref.ground?.terrain.blocks;
  if(blocks?.length!==1||!blocks[0].angle)return Infinity;
  const b=blocks[0],n=Math.hypot(...dir);
  if(!n)return Infinity;
  const x=b.length/2*Math.cos(b.angle)-Math.sign(dir[0])*(ref.c[0]-b.x);
  const y=b.width/2-Math.sign(dir[1])*(ref.c[1]-b.y);
  return Math.min(dir[0]?x*n/Math.abs(dir[0]):Infinity,dir[1]?y*n/Math.abs(dir[1]):Infinity);
}

// Une correction de côté reste possible quand le bord d'une marche
// approche. Garder de quoi y poser le pied extérieur et reprendre le poids
// du corps. Un geste transversal reste libre de quitter le parcours.
export function approachHeading(g,ref,pace){
  if(!ref.ground||!pace[1]||pace[0]<=0||Math.abs(pace[1])>.6*pace[0])return pace;
  const {terrain,sole}=ref.ground;
  const origin=g.origin??=ref.c;
  const side=Math.sign(pace[1]);
  // Réserver la place du transfert latéral au départ. En traction, le
  // décalage de pression n'est pas encore établi au premier intervalle.
  const offset=g.plan.light ? .12:clamp(5*(Math.abs(g.beta[1])-.030),0,.19);
  const requested=Math.abs(pace[1]/pace[0]);
  let ratio=requested;
  for(const b of terrain.blocks){
    if(b.angle||b.width<=b.length)continue;
    const distance=b.x+b.length/2-origin[0];
    if(distance<=0)continue;
    const room=b.width/2-side*(origin[1]-b.y)-sole.width-sole.radius-.26-offset;
    ratio=Math.min(ratio,Math.max(0,room/distance));
  }
  if(ratio===requested)return pace;
  const forward=Math.hypot(...pace)/Math.hypot(1,ratio);
  return [forward,side*ratio*forward];
}

export function inclineStep(ref,s,t){
  const {ground,desired,speed,acc}=ref;
  if(!ground)return;
  const floor=surfaceAt(ground.terrain,...desired);
  const slope=Math.tan(floor.angle);
  const start=heightAt(ground.terrain,...s.start);
  const u=Math.min(1,t/s.duration),w=2*Math.PI/s.duration;
  const extra=.5*clamp(slope*s.delta[0],0,.022);
  desired[2]+=floor.z-start*(1-u)+extra*(1-Math.cos(2*Math.PI*u));
  speed[2]+=slope*speed[0]+extra*w*Math.sin(2*Math.PI*u);
  acc[2]+=slope*acc[0]+(u===1?0:extra*w*w*Math.cos(2*Math.PI*u));
}

// Enveloppe locale des deux capsules, extrémités rondes comprises.
function footprint(m,id){
  let heel=0,toe=0,width=0,radius=0;
  for(let i=m.body_geomadr[id];i<m.body_geomadr[id]+m.body_geomnum[id];i++){
    const [w,x,y,z]=m.geom_quat.subarray(4*i,4*i+4);
    const half=m.geom_size[3*i+1],dx=Math.abs(2*(x*z+w*y)*half),dy=Math.abs(2*(y*z-w*x)*half);
    const cx=m.geom_pos[3*i],cy=m.geom_pos[3*i+1];
    heel=Math.max(heel,dx-cx);
    toe=Math.max(toe,dx+cx);
    width=Math.max(width,dy+Math.abs(cy));
    radius=Math.max(radius,m.geom_size[3*i]);
  }
  return {heel,toe,width,radius};
}

// Chercher une rupture de niveau sur les deux pistes, y compris si un
// seul pied la rencontrera. Une rampe continue garde sa cadence ordinaire.
export function approachRelief(ref,direction){
  if(!ref.ground)return false;
  const {terrain,sole}=ref.ground;
  if(terrain.blocks.length===1&&terrain.blocks[0].angle)return false;
  const speed=Math.hypot(direction[0],direction[1]);
  if(!speed)return false;
  const axis=[direction[0]/speed,direction[1]/speed];
  for(const id of [7,10]){
    const foot=ref.feet[id],z=ref.ground[id].z;
    for(const y of [-sole.width,sole.width]){
      const lane=add(foot,ref.left,y);
      for(let d=-sole.heel-sole.radius;d<sole.toe+sole.radius+.65;d+=.025){
        if(Math.abs(heightAt(terrain,lane[0]+axis[0]*d,lane[1]+axis[1]*d)-z)>.005)return true;
      }
    }
  }
  return false;
}

// Chercher une plage qui porte toute la semelle dans la limite de la
// foulée. Garder les bouts ronds à distance des faces qui dépassent.
function nextSupport(ref,g,foot,sign,stride){
  const {ground:{terrain,sole},axis,left}=ref;
  const {heel,toe,radius,width}=sole;
  const lane=add(foot,left,sign*g.width);
  const base=heightAt(terrain,...foot);
  // Un changement de niveau entre les deux bords ne peut pas porter
  // toute la largeur du pied. Ne jamais le compter comme zone de pose.
  function section(d){
    const x=lane[0]+axis[0]*d,y=lane[1]+axis[1]*d;
    const a=heightAt(terrain,x-left[0]*width,y-left[1]*width);
    const b=heightAt(terrain,x+left[0]*width,y+left[1]*width);
    return {z:a===b?a:null,top:Math.max(a,b)};
  }
  const reach=.52;
  const limit=Math.ceil((reach+toe+radius+.14)/resolution);
  let start=-.25,patch=section(start),behind=patch.top,best=Infinity,wanted,room=0;
  for(let i=Math.round(start/resolution)+1;i<=limit;i++){
    const end=i*resolution,next=section(end),z=patch.z;
    if(next.z===z&&i<limit)continue;
    // Au bord d'un vide la ligne de contact doit rester sur le palier.
    // Devant un mur il faut aussi loger le bout arrondi de la capsule.
    const lo=start+heel+(behind>z?radius+.033:.024);
    const hi=end-toe-(next.top>z?radius+.033:.024);
    // Éviter les sauts dans le vide et les grands pas en montée.
    // Si le prochain appui est trop court, se rapprocher avant de franchir.
    if(z!=null&&lo<=hi&&hi>=.032&&lo<=reach&&z>=base-.04){
      const x=clamp(stride,Math.max(.032,lo),Math.min(reach,hi));
      const cost=Math.abs(x-stride)+(z>base&&x>.36 ? .18:0)+
        (stride>.1&&x<.075 ? .15:0);
      if(cost<best){
        best=cost;
        wanted=stride>.08&&x<=stride&&hi-x<.08?Math.min(reach,hi):x;
        room=Math.min(reach,hi)-wanted;
      }
    }
    start=end;behind=patch.top;patch=next;
  }
  return {at:add(lane,axis,wanted??0),room};
}

// Prévoir quatre appuis alternés. Seul le premier engage le pied libre.
// Recalculer toute la suite à partir de la pose effectivement atteinte.
export function planSteps(p,g,ref){
  const {axis,feet,omega,ground}=ref;
  const stride=clamp(g.demand*.26,.15,.175);
  const first=!g.plan&&g.speed<.2;
  // Avec peu de poussée extérieure, le premier transfert est plus court.
  // C'est le buste qui donne l'élan nécessaire au pas de franchissement.
  const bias=dot(ref.beta,axis);
  const light=!!p.grab||g.demand>0&&Math.hypot(...ref.effort.force)<22-1e-8;
  const push=clamp((bias-.103)/.032,0,1);
  g.period=first ? .41-.11*push:.45;
  g.transfer=first ? .15-.06*push:.075;
  g.flight=0;
  g.width=.145;
  const stance=feet[g.support];
  function preview(length){
    let foot=stance,sign=g.support===7?1:-1,room;
    const steps=[],rises=[];
    for(let i=0;i<4;i++){
      const advance=first&&i===0?(light ? .042:.210):length;
      const patch=nextSupport(ref,g,foot,sign,advance);
      foot=patch.at;
      if(!i)room=patch.room;
      steps.push(dot(diff(foot,stance),axis));
      rises.push(heightAt(ground.terrain,...foot)-ground[g.support].z);
      sign=-sign;
    }
    return {steps,rises,room};
  }
  // Le vol est possible entre appuis de même niveau. En montée garder
  // le double appui pour charger la marche avant de soulever l'autre pied.
  let {steps,rises,room}=preview(stride);
  const launch=g.plan?.prepare;
  const fromRest=launch||g.plan?.launch||first&&steps[0]>.25;
  const fast=g.demand>1.10&&!fromRest&&steps.at(-1)>.55&&rises.every(z=>Math.abs(z)<resolution);
  const run=fast&&g.plan?.fast?clamp((g.speed-.72)/.35,0,1):0;
  if(fast){
    ({steps,rises,room}=preview(stride+.13));
    g.period-=.105*run;
    g.transfer*=1-run;
    g.flight=.060*run*clamp((dot(ref.v,axis)-.25)/.5,0,1);
  }
  // En repartant au pied d'une face, un pas presque sur place prépare
  // le transfert. Le premier grand pas doit encore se faire sans vol.
  const prepare=first&&steps[0]>.25&&(steps[0]>.34||rises[0]>resolution);
  if(prepare){
    steps.unshift(.016*push);
    rises.unshift(0);
    g.period-=.070*push;
    if(!p.grab)g.transfer+=clamp(ref.width-.175,0,.045);
  }
  // Inverser le pendule de proche en proche pour obtenir le point de
  // capture visé à la pose, avec l'élan nécessaire au pas suivant.
  const discount=Math.exp(-omega*(fast ? .34:.43));
  let aim=steps.at(-1);
  for(let i=steps.length-2;i>=0;i--)aim=steps[i]+(aim-steps[i])*discount;
  if(first&&light&&!steps[0])aim+=.024;
  const up=light?clamp(rises[0]/.05,0,1):0;
  if(launch)g.transfer-=.02*push;
  const level=ground[g.support].z+rises[0];
  // L'effort oblique déplace le point de capture dès le premier appui.
  // Donner plus de largeur au premier pas et charger le porteur plus
  // longtemps avant de libérer l'autre jambe.
  const opening=first?clamp(3*(Math.abs(dot(ref.beta,ref.left))-.022),0,.110):0;
  if(first&&!prepare)g.transfer+=clamp(.65*(opening-.044),0,.040);
  g.plan={first,light,launch,prepare,stance,room,level,opening,step:steps[0],next:steps[1]-steps[0],
    aim,wait:0,run,fast,up};
  g.edge=steps[1]<.001&&Math.abs(feet[7][2]-feet[10][2])<.018;
  if(!g.demand&&g.swing[17-g.support]){
    g.period=.35;
    g.transfer=0;
    g.plan.timed=true;
  }
}

// Ramener le point de capture vers sa trajectoire prévue en déplaçant
// la pression sous le porteur. Le double appui permet d'aller plus loin
// vers l'arrière. Le solveur conserve ses propres limites de contact.
export function stepPressure(g,ref,t,x){
  const {period,transfer,plan}=g;
  const roll=.015;
  const delay=period-.021-.014*plan.up+transfer/2-Math.max(t,transfer/2);
  const bias=dot(g.beta,ref.axis);
  const accelerating=plan.fast?1-plan.run:0;
  let lead=.020+.045*accelerating+.023*plan.up;
  if(plan.step>.34){
    lead+=.019;
    if(plan.launch&&bias<.05&&t<.22)lead+=.029;
  }
  const push=clamp(bias-.12,0,.026);
  const target=roll+(plan.stop&&!plan.step ? 0:lead)-push+plan.aim*Math.exp(-ref.omega*delay);
  const cop=roll+3.5*(x-target);
  const brace=plan.stop||(plan.prepare||plan.launch)&&bias>.09;
  const heel=plan.step<.1&&x<-.045&&Math.abs(ref.stagger)>.2 ? -.205:-.135;
  return t<transfer?clamp(cop,heel,brace ? .126:.11):clamp(cop,-.055,brace ? .126:.095);
}

// Une fois le pied en vol, éviter de déplacer le but vers une arête.
// Agir sur la durée du pas et la pression de l'appui pour réguler l'élan.
export function stepTiming(p,g,ref,t){
  const {plan,support,transfer}=g;
  const {feet,axis,left,xi,omega}=ref;
  if(!g.demand&&!plan.stop&&!plan.run){
    // Au lâcher, l'effort disparaît. Si l'élan restant est insuffisant
    // et que la jambe part à peine, rejoindre le pied sur son palier.
    const x=dot(diff(xi,feet[support]),axis);
    const forecast=(x+.02)*Math.exp(omega*(g.period-t))-.02;
    g.beta=ref.beta;
    const free=g.swing[17-support];
    if(x<-.06&&free?.path&&t<transfer+.15&&dot(diff(plan.stance,free.from),axis)>.20){
      // Trop en arrière du talon porteur pour franchir. Reposer la jambe
      // sur son palier et reprendre la charge avant de recommencer.
      plan.retreat=free.from;
      plan.level=heightAt(ref.ground.terrain,...free.from);
      free.path.end=plan.level+.025;
    }else if(t<transfer+.155&&(forecast<Math.min(.29,plan.step*.8)||t<transfer&&x<.075)){
      plan.step=plan.up=0;
      plan.level=ref.ground[support].z;
      if(free?.path)free.path.end=plan.level+.025;
    }
    plan.aim=plan.retreat?0:plan.step;
    if(plan.up&&!plan.retreat){
      // Si même un freinage sur l'avant du pied laisse trop d'élan,
      // utiliser la place disponible jusqu'à la limite sûre du palier.
      const overrun=.085+(x-.085)*Math.exp(omega*(g.period-t))-plan.step;
      plan.step+=clamp(overrun,0,Math.min(.025,plan.room));
    }
    plan.stop=true;
  }
  if(plan.timed)return t;
  const x=dot(diff(add(xi,g.beta),feet[support]),axis);
  if(t<transfer&&t>=transfer-.025&&plan.wait<.3){
    const needed=.017+.012*plan.up+plan.aim*Math.exp(-omega*(g.period-.018-transfer/2));
    const side=support===7?-1:1;
    const across=side*dot(diff(xi,feet[support]),left);
    const loading=x<needed&&across<-.028&&plan.wait<.08;
    const behindHeel=x<-.040&&plan.step<.1&&Math.abs(ref.stagger)>.2;
    if(loading||behindHeel){
      plan.wait+=p.dt;
      g.start+=p.dt;
      return t-p.dt;
    }
  }
  if(t>=transfer&&!plan.first){
    const dx=Math.max(.010,x-.033-.020*plan.up);
    const dt=Math.log(Math.max(.010,plan.aim)/dx)/omega;
    const strong=dot(g.beta,axis)>.11&&plan.step>.15;
    const minimum=plan.launch ? .31:strong ? .408:.37;
    const walk=clamp(.07+dt,minimum,.52),run=clamp(.035+dt,.32,.49);
    g.period=plan.step===0 ? .40:walk*(1-plan.run)+run*plan.run;
    plan.timed=true;
  }
  return t;
}

// En virage la correction latérale peut rapprocher un coin de la semelle
// d'une arête. Vérifier de nouveau la ligne de contact et le bout arrondi.
function fits(ref,goal,level){
  const {axis,left,ground:{terrain,sole}}=ref;
  for(const sign of [-1,1]){
    const side=add(goal,left,sign*sole.width);
    for(const end of [-1,1]){
      const length=end<0?sole.heel:sole.toe;
      const edge=add(side,axis,end*(length+.010));
      const tip=add(side,axis,end*(length+sole.radius));
      if(Math.abs(heightAt(terrain,...edge)-level)>resolution||heightAt(terrain,...tip)>level+resolution)return false;
    }
  }
  return true;
}

// Conserver la longueur choisie sur le relief tout en équilibrant le
// mouvement de côté. Le pied porteur peut avoir bougé depuis la prévision.
export function terrainGoal(p,g,ref,sign,lateral,span){
  const {plan,support}=g;
  const {world,feet,axis,left}=ref;
  const stance=feet[support],drift=diff(plan.stance,stance);
  if(plan.retreat)return add(plan.retreat,left,-sign*.028);
  const stride=plan.step+dot(drift,axis);
  let goal;
  if(plan.prepare&&!p.grab){
    goal=add(plan.stance,world(plan.step,sign*g.width*1.35));
  }else{
    const trail=g.swing[17-support]?.path?.trailing>0&&plan.step<.26;
    const outward=sign*dot(ref.v,left);
    let margin=trail ? .023:0;
    if(plan.stop&&plan.step>.10)margin=.046+plan.up*clamp(.42*outward-.05,-.040,.03);
    // Au freinage, le pied qui monte peut devoir s'écarter pour
    // compenser un glissement du porteur vers l'extérieur.
    const slip=plan.up?clamp(sign*dot(drift,left)-.012,0,.045):0;
    const minimum=plan.prepare||plan.launch&&plan.step>.34 ? .18:.090;
    const maximum=plan.first ? .205+plan.opening:(plan.stop&&plan.up ? .247:span+.09*plan.run+margin)+slip;
    const reach=clamp(lateral+margin-.006*plan.run-(plan.first ? .010:-.002),minimum,maximum);
    goal=add(stance,world(stride,sign*reach));
  }
  if(fits(ref,goal,plan.level))return goal;
  // Ne corriger que dans la portée du pas. Si aucun appui ne convient,
  // le moteur et les contacts déterminent l'issue du pas déjà engagé.
  for(let i=1;i<=8;i++)for(const direction of [-1,1]){
    const adjusted=add(goal,axis,direction*i*resolution);
    if(fits(ref,adjusted,plan.level))return adjusted;
  }
  return goal;
}

// Balayer le talon et la pointe sur les deux bords de la trajectoire.
// first et last délimitent la partie du trajet à effectuer en hauteur.
function survey(ref,f){
  const {ground:{terrain,sole},axis}=ref;
  const {heel,toe,width,radius}=sole,delta=diff(f.goal,f.from);
  const d=Math.hypot(...delta),n=Math.max(1,Math.ceil(d/.01));
  const start=heightAt(terrain,...f.from),end=heightAt(terrain,...f.goal);
  let high=Math.max(start,end),first=1,last=0;
  for(let i=0;i<=n;i++){
    const at=add(f.from,delta,i/n);
    for(const x of [-heel-radius,0,toe+radius])for(const y of [-width,width]){
      const z=heightAt(terrain,...add(add(at,axis,x),ref.left,y));
      high=Math.max(high,z);
      if(z>start+.005)first=Math.min(first,i/n);
      if(z>end+.005)last=Math.max(last,i/n);
    }
  }
  // La pointe du pied arrière descend lorsque la cheville arrive en butée.
  // Ajouter sa garde sans lever arbitrairement la jambe devant un mur.
  const trailing=clamp((.24-first)/.16,0,1)*clamp((high-end)/.08,0,1);
  // Une garde proportionnelle au carré du temps de vol borne
  // l'accélération demandée sur les petits pas de préparation.
  const margin=Math.min(.055,1.3*(f.end-f.start)**2);
  const peak=Math.min(start+.15,high+margin)+.045*trailing;
  // Face à une barre, retarder davantage l'avance de la pointe. Pour
  // monter sur la face elle-même, conserver le temps du transfert.
  const delay=high>end+resolution ? .110-.38*first:.091-.34*first;
  return {end:end+.025,peak:peak+radius,delay:clamp(delay,0,.080),
    lead:clamp(.116-.36*(1-last),.025,.105),trailing};
}

// Montée et descente à vitesse verticale nulle aux extrémités. Retarder
// l'avance si la pointe est déjà au pied de la face et la terminer plus
// tôt si le talon doit encore dépasser l'obstacle avant la descente.
export function crossing(ref,f){
  const plan=f.path??=survey(ref,f);
  const t=ref.time-f.start,h=f.end-f.start;
  const rise=.397*h,descent=.612*h;
  const up=t<rise,dt=up?rise:h*.388;
  const u=clamp((up?t:t-descent)/dt,0,1);
  const z=up?f.from[2]:plan.peak,dz=.5*((up?plan.peak:plan.end)-z);
  const w=Math.PI/dt;
  f.z=z+dz*(1-Math.cos(u*Math.PI));
  f.vz=dz*w*Math.sin(u*Math.PI);
  f.az=up||u>0&&u<1?dz*w*w*Math.cos(u*Math.PI):0;
  f.toe=0;
  f.hold=t<plan.delay;
  f.lead=plan.lead;
}
