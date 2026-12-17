// Locomotion en Équilibre 360°. La traction libre et le franchissement
// au disque partagent la commande des appuis et des jambes libres.
// Les tractions programmées conservent leur cible matérielle.
import {clearance,approachRelief,approachHeading,planSteps,stepTiming,stepPressure,terrainGoal,crossing,rampRoom} from './terrain-walk.js';
import {heightAt} from './terrain.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1]];
const diff=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=v=>Math.hypot(v[0],v[1]);
const mix=(a,b,u)=>a+(b-a)*u;
const maxFlight=.095;
function smooth(a,b,v){
  const u=clamp((v-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

export class PullDrive {
  constructor(p,point){
    this.origin=this.point=this.target=point;
    this.height=p.data.subtree_com[5];
    this.drop=0;
  }
  step(p){
    const grab=p.grab;
    if(!grab||p.fallen)return;
    const [x,y]=diff(this.point,this.origin),z=this.point[2]-this.origin[2];
    const distance=Math.hypot(x,y);
    const pulling=distance>=.08&&distance>=Math.abs(z);
    if(!pulling&&!grab.pace){
      // Petit geste ou prise verticale. Accompagner la descente initiale
      // sans suspendre la main à sa hauteur de départ.
      const delta=diff(this.point,this.target),step=.18*p.dt;
      this.target=add(this.target,delta,step/Math.max(step,length(delta)));
      if(p.data.time<.45)this.drop=p.data.subtree_com[5]-this.height;
      p.moveGrab([...this.target,this.point[2]+this.drop]);
      return;
    }
    // Une fois engagé, revenir au centre freine sur place, même après
    // plusieurs mètres. Ne jamais rappeler le ressort jusqu'au départ.
    const speed=pulling?mix(.14,1.70,clamp((distance-.08)/.42,0,1)):0;
    const scale=speed/Math.max(distance,.08)*clamp((p.data.time-.45)/.20,0,1);
    grab.pace=[x*scale,y*scale];
    // Tendre le ressort devant la prise réelle. L'amortisseur agit sur
    // les mouvements du membre par rapport au corps (12 / 120 = 0,1 s).
    const point=p.worldPoint(grab.body,grab.local);
    const lead=add(grab.pace.map(v=>.04*v),p.data.subtree_linvel.subarray(3,5),.1);
    // Garder une composante verticale limitée pendant la marche pour
    // qu'un geste en diagonale ne tire pas le membre vers le sol.
    p.moveGrab([...add(point,lead),point[2]+clamp(z,-.08,.08)]);
  }
}

// Tourner par petits pas avant d'accélérer dans la nouvelle direction.
// Tout le filtrage s'effectue à la cadence de la physique.
function steer(g,ref,pace,dt){
  let angle=length(pace)?Math.atan2(dot(pace,ref.left),dot(pace,ref.axis)):0;
  // Freiner dans le repère des appuis avant un virage serré. La vitesse
  // réelle peut rester élevée après la baisse de la consigne.
  const speed=length(ref.v);
  // Deux seuils évitent d'alterner rotation et freinage à chaque appui.
  g.braking=Math.abs(angle)>.45&&Math.max(speed,g.speed)>(g.braking ? .25 : .52);
  if(g.braking){
    angle=0;
    pace=[0,0];
  }
  const rate=1.30*(1-.88*smooth(.28,.92,g.speed));
  const turn=length(pace)?clamp(angle/.22,-rate,rate):0;
  g.turn+=clamp(turn-g.turn,-5*dt,5*dt);
  g.yaw+=g.turn*dt;
  const lead=Math.abs(g.turn)*.42;
  g.footYaw=g.yaw+clamp(angle,-lead,lead);
  const limit=mix(1.9,.18,smooth(.04,.65,Math.abs(angle)));
  const scale=Math.min(1,limit/Math.max(.001,length(pace)));
  const forward=dot(pace,ref.axis)*scale,across=clamp(dot(pace,ref.left)*scale,-.17,.17);
  g.forward+=clamp(forward-g.forward,-3.3*dt,1.55*dt);
  g.lateral+=clamp(across-g.lateral,-1.1*dt,1.1*dt);
  g.speed=Math.hypot(g.forward,g.lateral);
  // Conserver les pas rapides nécessaires au rattrapage de l'élan.
  g.strideSpeed=Math.max(g.speed,Math.min(1.45,1.2*(speed-.1)));
  g.effort=clamp(g.strideSpeed/1.5,0,1);
  g.run=smooth(.6,1.4,g.strideSpeed);
  g.beta=add(g.beta,diff(ref.beta,g.beta),dt/.08);
}

// Fixer la cadence pour un pas entier. Le double appui se raccourcit
// puis le pied porteur décolle avant la pose du suivant.
function begin(g,time){
  const u=clamp(g.strideSpeed/1.4,0,1);
  g.period=mix(.41,.30,u);
  g.transfer=Math.max(0,mix(.15,-.025,u));
  g.flight=maxFlight*smooth(.85,1.45,g.strideSpeed);
  g.width=mix(.18,.135,u);
  g.start=time;
}

function swing(g,ref,id,goal,end){
  const f=g.swing[id]??={start:ref.time,from:ref.feet[id],goal};
  f.end=end;
  // Figer la destination avant le contact. Sur terrain accidenté garder
  // un peu plus de temps pour choisir la largeur du pas.
  if(end-ref.time>(g.plan ? .072:.093)){
    const delta=diff(goal,f.goal);
    f.goal=add(f.goal,delta,.009/Math.max(.009,length(delta)));
  }
  if(g.plan){
    crossing(ref,f);
    return f;
  }
  const h=f.end-f.start,w=2*Math.PI/h,phase=Math.min(2*Math.PI,(ref.time-f.start)*w);
  const half=.5*mix(.038,.16,g.effort);
  f.z=f.from[2]+(.025-f.from[2])*phase/(2*Math.PI)+half*(1-Math.cos(phase));
  f.vz=half*w*Math.sin(phase);
  f.az=ref.time>=end?0:half*w*w*Math.cos(phase);
  f.toe=.45*g.effort*smooth(0,.08,ref.time-f.start)*smooth(.13,.25,end-ref.time);
  if(ref.ground?.[id].angle||ref.ground?.[id].z){
    // Raccorder les hauteurs par un cubique à vitesse nulle à la pose.
    const z=heightAt(ref.ground.terrain,...f.goal)+.025-f.from[2],u=phase/(2*Math.PI);
    const extra=.5*clamp(z,0,.03);
    f.z=f.from[2]+z*u*u*(3-2*u)+(half+extra)*(1-Math.cos(phase));
    f.vz+=z*6*u*(1-u)/h+extra*w*Math.sin(phase);
    f.az+=ref.time>=end?0:z*6*(1-2*u)/(h*h)+extra*w*w*Math.cos(phase);
    f.toe*=.65;
  }
  return f;
}

// Pendule inversé. Pour un pas de durée T, le point de capture s'éloigne
// de la pression d'un facteur exp(ωT). La progression s'ajoute à chaque
// pas, l'écart des pieds change de signe. D'où les deux dénominateurs.
function placement(p,g,ref,t){
  const {feet,axis,left,world,omega,time}=ref;
  const {support,period:T,transfer,width,flight,plan}=g;
  const id=17-support,sign=id===10?1:-1,stance=feet[support];
  if(g.edge){
    const u=add(ref.xi,g.beta);
    const brace=add(ref.neutral,axis,clamp(dot(g.beta,axis)*.62,0,.077));
    ref.cop=add(u,diff(u,brace),1.5);
    return;
  }
  const factor=Math.exp(omega*T);
  const ahead=g.forward*T/(factor-1)*mix(.96,1.22,smooth(1,1.5,g.speed));
  const across=g.lateral*T/(factor-1),spread=width/(factor+1);
  const u=add(ref.xi,g.beta),gap=diff(u,stance);
  const x=dot(gap,axis),y=dot(gap,left);
  const pressure=plan?stepPressure(g,ref,t,x):null;
  const roll=.012,outer=-sign*.010;
  const gain=Math.exp(omega*(Math.max(t,transfer)-transfer/2));
  const ex=x-roll-ahead*gain,ey=y-outer-(sign*spread+across)*gain;
  if(t<transfer&&!g.swing[id]){
    const dx=pressure??clamp(x+1.3*ex,-.055,.065);
    const shift=plan&&!plan.first?5*(ey-.006*sign):1.5*ey;
    const dy=sign*clamp(sign*(y+shift),-.014,ref.width+.01);
    ref.cop=add(stance,world(dx,dy));
    return;
  }
  const dx=pressure??clamp(roll+1.2*ex,-.040,.055),dy=clamp(outer+.9*ey,-.020,.020);
  ref.cop=add(stance,world(dx,dy));
  const center=add(stance,world(mix(roll,dx,.6),mix(outer,dy,.6)));
  const remaining=T-t;
  // Pour une pose contrainte, prévoir séparément l'appui et le temps
  // balistique, sans prolonger l'action du pied après son décollage.
  const air=plan?Math.min(flight,Math.max(0,remaining-.014)):0;
  const horizon=Math.max(0,remaining-.014-air)+transfer/2+(plan?.step>.34 ? .040*(1-plan.run):0);
  let forecast=add(center,diff(u,center),Math.exp(omega*horizon));
  if(air>0)forecast=add(forecast,ref.v,air);
  const delta=diff(forecast,stance);
  // Autoriser un pas de rattrapage plus large si le corps continue de
  // partir de côté dans le virage, même quand la consigne est déjà nulle.
  const span=.23+.055*smooth(.02,.15,Math.abs(g.lateral))+.10*smooth(.19,.42,Math.abs(dot(ref.v,left)));
  const lateral=sign*(dot(delta,left)-across)+spread;
  const stride=clamp(dot(delta,axis)-roll-ahead,-.25,.56);
  const next=plan?terrainGoal(p,g,ref,sign,lateral,span):
    add(stance,world(stride,sign*clamp(lateral-.010,.090,span)));
  const foot=swing(g,ref,id,next,g.start+T);
  if(clearance(p,id)>.008)foot.clear=true;
  if(flight&&remaining<=flight){
    // Les deux pieds sont libres. Esquisser le pas suivant, puis corriger
    // sa cible dès que l'autre jambe a effectivement repris le poids.
    const advance=plan?plan.next:.5*(g.forward+dot(ref.v,axis))*T;
    swing(g,ref,support,add(foot.goal,world(advance,-sign*width)),g.start+2*T);
  }
}

function posture(p,g,ref,t){
  const {c,v,feet,axis}=ref;
  const {period,flight,effort,plan}=g;
  const span=length(diff(feet[7],feet[10]));
  // Le grand écart de franchissement demande une réserve de flexion.
  // En traction, avancer le tronc pour décharger la cheville en montée.
  const pulled=plan&&(plan.light&&!plan.stop||plan.run||plan.up);
  let height=.808;
  if(plan){
    height=pulled ? .793+.011*plan.up:.806;
    if(plan.stop&&!plan.up)height-=.024;
    height-=clamp(dot(g.beta,axis)-.12,0,.018);
  }
  const walk=height-(plan ? .22:.16)*Math.max(0,span*span-.18*.18)-.005*effort;
  // Fléchir puis étendre la jambe. La vitesse verticale de départ
  // correspond à un vol balistique de durée flight à hauteur égale.
  const w=Math.PI/(period-flight),phase=Math.min(Math.PI,t*w),vz=9.81*flight/2;
  const z=mix(walk,.790,flight/maxFlight)-vz/w*Math.sin(phase);
  const dz=-vz*Math.cos(phase);
  const mass=p.model.body_subtreemass[1];
  g.acc=diff(c,ref.cop).map((x,k)=>x*ref.omega*ref.omega+ref.effort.force[k]/mass);
  g.acc.push(vz*w*Math.sin(phase)+300*(z+(ref.ground?.z??0)-c[2])+31*(dz+(ref.ground?.rate??0)-v[2]));

  const side=g.support===10?1:-1;
  const rhythm=side*Math.cos(Math.PI*t/period);
  const lead=clamp(dot(diff(feet[10],feet[7]),axis)+.30*rhythm*effort,-.55,.55);
  // En course, anticiper le temps de réponse de l'épaule pour balancer
  // le bras libre avec la jambe opposée. Le bras saisi reste en avant.
  const beat=side*Math.cos(Math.PI*t/(period-.018)+1.2);
  const arms=[];
  for(const sign of [-1,1]){
    const arm=sign===1?14:11;
    const held=p.grab&&p.grab.body>=arm&&p.grab.body<=arm+2;
    const reach=held ? .2*effort : mix(-sign*lead,-sign*.8*beat-.15,g.run);
    arms.push(-sign*(.57-.41*reach),-sign*(-.6656+.85*reach),-1.30+.8*effort);
  }
  const lean=.06+.075*effort+(pulled&&!g.edge ? .11+.066*plan.up:0);
  ref.posture={arms,lean,roll:0,twist:.2*lead+.11*g.turn,knee:-.44};
}

// Ne modifier ni la poussée réelle du disque ni le ressort. Cette vitesse
// règle seulement le placement et la cadence. Au bout de la rampe,
// réserver une distance de freinage qui augmente avec la vitesse.
function requestedPace(p,a,ref){
  const pace=p.grab?.pace;
  if(pace){
    if(!ref.ground)return pace;
    const limit=(rampRoom(ref,pace)-.30)*1.70;
    const speed=length(pace);
    return limit<speed?pace.map(x=>limit<.13?0:x*limit/speed):pace;
  }
  if(ref.ground&&p.push?.held){
    const force=p.push.force,n=length(force);
    if(n>=3&&n<=60&&(a.gait?.plan||approachRelief(ref,force)))
      return force.slice(0,2).map(x=>x/n*clamp(.3+n*.011,.35,.82));
  }
  return [0,0];
}

function finish(a,ref,brake){
  a.gait=a.support=a.body=null;
  a.brake=brake?ref.time:undefined;
  ref.age=0;
  return false;
}

function startGait(a,ref,support,demand,beta){
  const yaw=Math.atan2(ref.axis[1],ref.axis[0]);
  const g=a.gait={speed:0,strideSpeed:0,forward:0,lateral:0,turn:0,yaw,
    support,swing:{},beta,since:ref.time,demand};
  a.motion=a.returning=a.impulse=null;
  a.braced=a.returned=a.straddle=false;
  begin(g,ref.time);
  return g;
}

// Rapprocher la jambe restée derrière l'obstacle, alors que le poids
// a déjà été transféré sur l'autre pied par la commande de station.
export function gather(a,ref,support){
  const g=startGait(a,ref,support,0,[0,0]);
  g.period=.4;
  g.transfer=0;
  g.plan={stance:ref.feet[support],level:ref.ground[support].z,step:0,aim:0,
    stop:true,timed:true,run:0,fast:false,up:0};
}

export function followGait(p,a,ref){
  const {time,feet,v}=ref;
  if(!a.gait&&(time<.65||a.swing||a.returning&&a.straddle&&p.grab?.pace))return false;
  const pace=requestedPace(p,a,ref),demand=length(pace);
  const disk=p.push?.held&&!p.grab&&demand>0;
  if(!a.gait){
    if(!demand)return false;
    const rough=disk||approachRelief(ref,pace);
    const across=dot(pace,ref.left),hand=p.grab?.body;
    const rightHand=hand>=11&&hand<=13;
    // Pour franchir en traction, partir du côté du bras tenu réduit le
    // couple de lacet que doit ensuite absorber le pied sur la marche.
    const guided=rough&&hand>=11&&Math.abs(across)<.6*dot(pace,ref.axis);
    const support=(guided?rightHand:across<-.01)?10:7;
    startGait(a,ref,support,demand,disk?ref.beta:[0,0]);
    if(rough)planSteps(p,a.gait,ref);
  }
  const g=a.gait;
  g.demand=demand;
  steer(g,ref,g.plan?approachHeading(g,ref,pace):pace,p.dt);
  if(g.plan){
    // Garder assez d'élan pour charger la marche même à petite vitesse.
    const minEffort=demand ? .25+.23*g.plan.up:.25;
    g.effort=g.edge?0:clamp(g.effort,minEffort,.58+.25*g.plan.run);
    g.run=g.plan.run*.7;
  }
  a.frame=[Math.cos(g.yaw),Math.sin(g.yaw)];
  let t=time-g.start;
  const id=17-g.support;
  // Au lâcher, garder les deux pieds chargés de part et d'autre d'une
  // haie si le point de capture est encore en retrait. Au bord d'un
  // palier, rapprocher les pieds vers l'intérieur.
  if(g.plan&&!demand&&!g.swing[id]&&!g.swing[g.support]){
    const behind=dot(diff(ref.xi,feet[g.support]),ref.axis)<-.025;
    if(g.edge||behind&&Math.abs(ref.stagger)>.12){
      a.straddle=!g.edge;
      if(g.edge)a.last=id;
      return finish(a,ref,g.edge);
    }
  }
  const landed=t>g.period-.035&&p.reactions.normalLoads[id]>15;
  if(!g.edge&&(landed||t>g.period+.04)){
    const foot=g.swing[id];
    a.last=g.support=id;
    a.landing=time;
    a.pending=foot?.clear&&length(diff(feet[id],foot.from))>.03;
    a.reloaded=0;
    delete g.swing[id];
    if(g.plan?.retreat&&!demand){
      a.straddle=true;
      a.last=17-id;
      return finish(a,ref,false);
    }
    const toe=g.plan?.stop&&!g.plan.step ? .11:.065;
    const planted=g.plan&&!g.swing[17-id]&&Math.abs(ref.stagger)<.12&&dot(diff(ref.xi,feet[id]),ref.axis)<toe;
    if(!demand&&(planted||g.speed<.01&&length(v)<.25)){
      if(planted)a.returned=true;
      return finish(a,ref,!planted);
    }
    const ahead=approachRelief(ref,demand?pace:ref.axis);
    const rough=ahead||g.plan&&!demand&&!g.plan.run;
    if(g.plan&&!rough){
      // Rendre la main à la marche ordinaire après le dernier obstacle.
      if(disk){
        a.motion={input:p.push,start:g.since,dir:[0,0],active:true,next:17-id,since:time};
        return finish(a,ref,false);
      }
      g.forward=g.strideSpeed=dot(v,ref.axis);
    }
    begin(g,time);
    if(rough)planSteps(p,g,ref);
    else g.plan=null;
    t=0;
  }
  if(g.plan&&!g.edge)t=stepTiming(p,g,ref,t);
  placement(p,g,ref,t);
  posture(p,g,ref,g.edge?0:t);
  ref.gait=g;
  ref.side=a.support=g.edge||g.swing[g.support]?null:g.support;
  a.phase=!demand||g.braking?'Freinage':g.flight>.02?'Course':'Marche';
  return true;
}
