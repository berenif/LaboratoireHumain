// Coordination en temps simulé. La pose droite ancre la phase 0, la
// gauche 0,5. Les poses sont détectées sur les réactions du pas précédent.
import {GaitProfile} from './gait-profile.js';

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const mix=(x,y,u)=>x+u*(y-x);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=v=>Math.hypot(v[0],v[1]);
const wrap=x=>x-Math.floor(x);
const decay=(dt,seconds)=>1-Math.exp(-dt/seconds);
function smooth(lo,hi,value){
 const x=clamp((value-lo)/(hi-lo));
 return x*x*(3-2*x);
}

export class ContactPhase {
 feet={7:{air:0},10:{air:0}};
 phase=null;
 strideS=null;
 strikes=0;
 correction=0;
 update(loads,time,dt,nominalS){
  const events=[];
  for(const id of [7,10]){
   const f=this.feet[id],load=loads[id]??0;
   if(load<1){
    f.air+=dt;
    if(f.seen&&f.air>=.035)f.free=true;
   }else if(load>30){
    if(f.free)events.push(id);
    f.free=false;f.seen=true;f.air=0;
   }
  }
  if(events.length===1){
   const id=events[0],interval=time-(this.time??-Infinity);
   if(interval>.15){
    const alternating=this.strikes>0&&this.last!==id&&interval<.95;
    const goal=id===7?0:.5;
    this.strikes=alternating?this.strikes+1:1;
    if(!alternating||this.phase==null){
     this.phase=goal;this.strideS=nominalS;this.correction=0;
    }else{
     this.strideS=mix(this.strideS,clamp(2*interval,.40,1.9),this.strikes===2 ? .85 : .38);
     this.correction=wrap(goal-this.phase+.5)-.5;
    }
    this.last=id;this.time=time;
   }
  }
  if(this.phase!=null){
   const change=clamp(this.correction*decay(dt,.045),-dt*.9,dt*.9);
   this.phase=wrap(this.phase+dt/this.strideS+change);
   this.correction-=change;
  }
  return events;
 }
}

export function grabbedArm(body){
 return body>=11&&body<=13?'right':body>=14&&body<=16?'left':null;
}

export class WholeBodyCoordination {
 constructor(data){
  this.profile=new GaitProfile(data);
  this.current={};this.ahead={};this.clearance={};
  this.reset();
 }
 reset(reason='station'){
  this.clock=new ContactPhase();
  this.speed=0;this.run=0;this.weight=0;this.share=.5;
  this.heading=null;this.blockedUntil=-1;this.previousStep=null;
  this.state={weight:0,phase:null,reason};
 }
 update(p,memory,ref){
  if(this.previousStep===p.steps)return this.state;
  this.previousStep=p.steps;
  const {dt}=p,{time,v,axis,gait:g}=ref,loads=p.reactions.normalLoads;
  const left=loads[10]??0,right=loads[7]??0,total=left+right;
  if(total>10)this.share=mix(this.share,left/total,decay(dt,.035));
  const command=p.grab?.pace??ref.heading??p.push?.force;
  const norm=command?length(command):0;
  const heading=norm>.001?[command[0]/norm,command[1]/norm]:null;
  const changing=heading&&this.heading&&dot(heading,this.heading)<Math.cos(.12);
  this.heading=heading;
  const walking=g?!!g.demand&&!g.braking:!!ref.walking;
  const driven=walking&&!!heading;
  const forward=dot(v,axis);
  this.speed=mix(this.speed,Math.max(0,forward),decay(dt,.18));
  const run=g?smooth(.77,1.19,this.speed)*g.run:0;
  this.run=mix(this.run,run,decay(dt,.12));
  this.profile.prepare(this.speed,this.run);
  const clock=this.clock;
  const nominal=g?2*g.period:clamp(this.profile.strideS,.70,1.1);
  const events=clock.update(loads,time,dt,nominal);
  const early=events.some(id=>{
   const f=g?.swing[id]??(memory.swing?.id===id?memory.swing:null);
   return f&&(f.end??(f.begin+f.duration))-time>.065;
  });
  const disrupted=early||events.length>1||total>2.7*9.81*p.model.body_subtreemass[1]||
   p.reactions.supportedBodies.some(b=>b!==7&&b!==10)||p.data.xmat[17]<.92||
   Math.abs(dot(v,ref.left))>.52||Math.hypot(...ref.effort.force)>(g?85:60.000001);
  const recovering=memory.adaptive||memory.impulse||memory.returning||ref.airborne||ref.lateral||
   memory.swing&&memory.swing.phase!=='Marche';
  if(changing||disrupted||recovering){
   this.blockedUntil=Math.max(this.blockedUntil,time+(changing ? .50 : .24));
   if(changing||recovering)clock.strikes=0;
  }
  const age=time-(clock.time??-Infinity);
  const alignment=heading?dot(heading,axis):0;
  // La traction donne une cadence prévue. La première pose permet un
  // guidage partiel, la deuxième fournit une période mesurée. Sans cadence
  // prescrite, attendre trois foulées de chaque côté (quatre poses par pied).
  const ready=g?1:8;
  const reliable=clock.strikes>=ready&&age<.85*clock.strideS;
  const reason=p.terrain||ref.ground?'terrain':recovering?'recovery':changing?'turn':
   disrupted||time<this.blockedUntil?'disturbance':!driven?(this.weight?'braking':'station'):
   alignment<.80?'direction':!reliable?'contacts':this.speed<.07?'speed':null;
  // Les petites foulées gardent une part de la station. Le transfert
  // mesuré et la direction priment sur l'allure demandée par le pointeur.
  const steady=smooth(.07,.26,this.speed)*smooth(.80,.98,alignment)*
   (1-smooth(.10,.52,Math.abs(g?.turn??memory.motion?.spin??0)));
  const confidence=smooth(ready-1,ready+(g?1:2),clock.strikes)*(1-smooth(.62,.85,age/clock.strideS));
  const target=reason?0:steady*confidence*(1-.67*smooth(.94,1.29,g?.speed??0));
  const release=!driven&&!disrupted&&!recovering&&!changing&&!g?.braking&&time>this.blockedUntil;
  const tau=target>this.weight ? .22 : release ? .11 : .024;
  this.weight=mix(this.weight,target,decay(dt,tau));
  if(this.weight<1e-5||p.terrain||ref.ground||ref.airborne)this.weight=0;
  if(!this.weight&&!driven&&clock.strikes)this.clock=new ContactPhase();
  if(this.weight){
   // La durée est fixée une seule fois à chaque transfert. Allonger
   // progressivement le pas vers la cadence mesurée, avec moins de
   // latitude en suspension, sans déplacer la destination du pied.
   if(g&&time===g.start&&driven&&!reason&&!g.plan){
    // La vitesse mesurée règle le pas ordinaire. Pendant la montée
    // vers la course, tenir compte du retard du centre de masse sur
    // la rampe de traction pour anticiper la poussée précédant le vol.
    const running=smooth(1,1.4,g.demand);
    const pace=(1-running)*smooth(.42,.85,this.speed)+running*smooth(.46,.93,g.speed);
    const allowance=.024*pace*(1-smooth(.94,1.29,g.speed));
    g.period+=this.weight*clamp(.15*(this.profile.strideS/2-g.period),0,allowance);
   }
   this.profile.sample(clock.phase,this.current);
   // Compenser une partie du retard de la tâche amortie des épaules.
   this.profile.sample(clock.phase+(g ? .080 : .130)/clock.strideS,this.ahead);
   if(g)this.profile.sample(.76-.13*this.run,this.clearance);
  }
  this.state={phase:age<clock.strideS?this.clock.phase:null,weight:this.weight,run:this.run,speedMS:this.speed,
   leftShare:this.share,reason,strideS:this.clock.strideS,held:grabbedArm(p.grab?.body)};
  return this.state;
 }
 // À l'approche du vol, laisser au saut balistique la priorité sur la
 // hauteur du bassin, les angles des jambes et le déroulé de la semelle.
 legs(ref){
  return this.state.weight*(1-.40*smooth(.012,.054,ref.gait?.flight??0));
 }
 // Construire une vue éphémère. Le plan du pas, le ressort et les données
 // d'intégration restent la propriété du contrôleur et de MuJoCo.
 reference(p,ref){
  const {weight:w,held,leftShare}=this.state,a=this.ahead,q=this.current;
  const posture={...ref.posture,arms:ref.posture.arms.slice()};
  for(let i=0;i<6;i++){
   const name=p.joints[15+i].name;
   if(held&&name.startsWith(held+'_'))continue;
   posture.arms[i]=mix(posture.arms[i],a[name],.88*w);
  }
  posture.twist=mix(posture.twist,clamp(a.shoulderYaw,-.14,.14),.80*w);
  posture.lean=mix(posture.lean,clamp(q.lean,0,.18),.45*w);
  posture.roll+=w*clamp(.028*(leftShare-.5)-.06*q.abdomen_x,-.018,.018);
  const out={...ref,posture};
  if(ref.gait){
   const g=ref.gait,legs=this.legs(ref);
   out.gait={...g,acc:g.acc.slice(),swing:{...g.swing}};
   out.gait.acc[2]+=legs*clamp(60*q.pelvisHeight,-1.2,1.2);
   for(const id of [7,10]){
    const f=g.swing[id];
    if(!f||!(f.end>f.start))continue;
    const side=id===7?'right':'left';
    const u=smooth(0,.08,ref.time-f.start)*smooth(.055,.135,f.end-ref.time);
    const toe=clamp(q[side+'_footPitch'],-.18,.44);
    // Corriger l'amplitude de la cloche du pied libre et ses deux
    // dérivées ensemble, à vitesse nulle aux deux extrémités.
    const omega=2*Math.PI/(f.end-f.start);
    const theta=Math.min(2*Math.PI,(ref.time-f.start)*omega);
    const height=.038+.122*g.effort;
    // Employer la même amplitude symétrisée pour les deux côtés.
    const change=.18*legs*clamp(this.clearance.right_lift-height,-.055,.035);
    // Anticiper la décélération horizontale à l'approche du vol. Garder
    // la destination prévue et retrouver l'horizon initial en course.
    const lead=.025+.020*legs*smooth(.83,1.10,g.speed)*(1-smooth(1.11,1.38,g.speed));
    out.gait.swing[id]={...f,lead,toe:mix(f.toe,toe,.15*legs*u),
     z:f.z+change*(1-Math.cos(theta)),vz:f.vz+change*omega*Math.sin(theta),
     az:f.az+(ref.time<f.end?change*omega*omega*Math.cos(theta):0)};
   }
  }
  return out;
 }
 // Tâches souples supplémentaires, en accélérations. La matrice des
 // contraintes de contact, les butées et les bornes moteur restent intactes.
 addTasks(controller,ref,tasks){
  const {p,buffers:[P,R]}=controller,{model:m,data:d,mj}=p;
  const {weight:w,leftShare}=this.state,{phase}=this.clock,q=this.current,legs=this.legs(ref);
  for(const {a,name,v,q:index} of p.joints){
   if(a>=15)continue;
   const side=a<9?'right':'left',share=a<9?1-leftShare:leftShare;
   const u=wrap(phase+(a<9?0:.5)),load=clamp(share*1.6);
   const swing=1-q[side+'_contact'];
   let target=q[name],kp=130,weight=.4;
   if(a<3){
    weight=a===1?2.8:1.6;
    if(a===1)target=this.ahead.pelvisYaw-this.ahead.shoulderYaw;
   }else if(name.includes('ankle')){
    const impact=1-smooth(0,.12,u),push=smooth(.32,.54,u)*(1-smooth(.54,.68,u));
    kp=90+load*(130-105*impact+40*push);
    weight=.45+.3*load;
   }else if(name.endsWith('knee')){
    kp=155+65*swing;weight=.62+.5*swing;
    target=clamp(target,-1.5,-.21);
   }else if(name.endsWith('hip_y'))weight=1.05;
   const accel=kp*(target-d.qpos[index])-2*Math.sqrt(kp)*d.qvel[v];
   tasks.joint(v,clamp(accel,-105,105),weight*(a<3?w:legs));
  }
  if(!ref.gait){
   mj.mj_jacSubtreeCom(m,d,P,1);
   const az=120*(.807+q.pelvisHeight-ref.c[2])-22*ref.v[2];
   tasks.row(P.GetView(),2,clamp(az,-6,6),8*w);
  }
  for(const id of [7,10]){
   const side=id===7?'right':'left',i=9*id;
   const free=ref.gait?!!ref.gait.swing[id]:ref.free===id;
   const limit=free ? .10 : .025;
   const pitch=clamp(q[side+'_footPitch'],-limit,limit);
   mj.mj_jacBody(m,d,P,R,id);
   for(let k=0;k<2;k++){
    const angle=k===0?-d.xmat[i+5]:d.xmat[i+2],velocity=d.cvel[6*id+k];
    const acc=360*(pitch*ref.left[k]-angle)-36*velocity;
    tasks.row(R.GetView(),k,acc,1.5*legs);
   }
  }
 }
}
