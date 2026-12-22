// Prise libre dans l'atelier 360°. Le pointeur donne un déplacement, jamais
// une pose. Le ressort de Physics et les contraintes de Dynamics restent seuls
// responsables des efforts extérieurs, des contacts et des limites moteur.
import {add,sub,mul,cross} from './engine.js';
import {origin,tilt} from './recovery.js';
import {PullDrive} from './pull-gait.js';
import {clearance} from './terrain-walk.js';
import {heightAt} from './terrain.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const norm=v=>Math.hypot(...v);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const limit=(v,d)=>mul(v,d/Math.max(d,norm(v)));
const blend=(a,b,u)=>a+(b-a)*u;
function smooth(a,b,v){
  const u=clamp((v-a)/(b-a),0,1);
  return u*u*(3-2*u);
}
// Distances en mètres, durée en secondes de simulation.
const armRange=.22,legRange=.15,followRange=.28,followDelay=.18;
// Groupes du modèle, du segment proximal au point distal.
const limbs=[
  {root:5,sign:-1,first:3},{root:8,sign:1,first:9},
  {root:11,sign:-1,first:15},{root:14,sign:1,first:18}
];

export function beginDrag(controller,point,manual=true,Response=ManualInteraction){
  const {p}=controller;
  if(!manual||p.grab.body<5||p.grab.body>16)return new PullDrive(p,point);
  const drive=controller.manualDrive??=new ManualDrive(controller);
  drive.cancel();
  return drive.active=new Response(p,point);
}

const zero=[0,0,0];
const dot3=(a,b)=>dot(a,b)+a[2]*b[2];
const follow=(a,b,dt,tau)=>blend(a,b,1-Math.exp(-dt/tau));
const filtered=(a,b,dt,tau)=>a.map((x,k)=>follow(x,b[k],dt,tau));

export class ManualInteraction {
  tension=0;
  startWalk=0;
  speed=0;
  room=1;
  effort=0;
  force=zero;
  transfer=0;
  constructor(p,point){
    this.grip=p.grab;
    const {body}=this.grip;
    this.origin=this.point=this.previous=point;
    this.arm=body>=11;
    const {root,sign,first}=limbs[Math.floor((body-5)/3)];
    this.root=root;
    this.sign=sign;
    this.range=this.arm?armRange:legRange;
    this.rest=sub(p.worldPoint(body,this.grip.local),origin(p,root));
    this.joints=p.joints.slice(first,first+(this.arm?3:6));
    this.neutral=this.joints.map(j=>p.data.qpos[j.q]);
    this.generation=p.resets;
    this.base=origin(p,root);
    if(!this.arm)this.legRest=sub(origin(p,root+2),this.base);
    if(this.arm)this.gait=new PullDrive(p,point);
  }
  step(p){
    const g=this.grip,dt=p.dt;
    if(g!==p.grab||p.fallen||this.generation!==p.resets)return;
    const raw=sub(this.point,this.origin),r=norm(raw);
    const horizontal=Math.hypot(raw[0],raw[1]);
    this.speed=follow(this.speed,norm(sub(this.point,this.previous))/dt,dt,.075);
    this.previous=this.point;
    const pulling=this.arm&&horizontal>=followRange-1e-8&&horizontal>=Math.abs(raw[2]);
    // Deux à-coups opposés ne constituent pas une invitation à marcher.
    if(!pulling||this.heading&&dot(raw,this.heading)<=0)this.startWalk=0;
    if(pulling){
      if(!this.startWalk)this.heading=raw;
      this.startWalk+=dt;
    }
    if(this.startWalk>=followDelay)this.following=true;
    const point=p.worldPoint(g.body,g.local),root=origin(p,this.root);
    this.moved=sub(sub(point,root),this.rest);
    const tug=smooth(.6,1.65,this.speed);
    const stretch=smooth(.96,1.35,Math.max(r,norm(this.moved))/this.range);
    const brace=Math.max(tug,stretch,smooth(.15,.38,tilt(p)),smooth(6,23,norm(this.force)),
      this.effort*.45,(1-this.room)*smooth(.02,.10,r));
    this.tension=follow(this.tension,brace,dt,brace>this.tension ? .035 : .22);
    if(this.following){
      const travel=.08+.42*(horizontal-followRange)/(.50-followRange);
      const scale=pulling?Math.max(.08001,travel)/horizontal:0;
      this.gait.point=add(this.origin,[raw[0]*scale,raw[1]*scale,clamp(raw[2],-.075,.075)]);
      this.gait.step(p);
      // En marche, transporter l’ancre avec le corps. Le ressort conserve
      // le déplacement du bras et amortit sa vitesse relative au tronc.
      const offset=limit(sub(limit(raw,this.range),this.moved),.075);
      const speed=norm(g.pace);
      const give=smooth(0,.15,speed)*(1-.9*smooth(.25,1.3,speed));
      p.moveGrab(add(g.target,mul(offset,give)));
      return;
    }
    // L'ancre reste dans le monde. Pendant la chute initiale seulement,
    // accompagner la descente pour éviter de suspendre le corps à la prise.
    if(p.data.time<.45)this.base=root;
    const anchor=add(add(this.base,this.rest),raw);
    const extra=.067*tug+.042*stretch;
    const span=this.arm ? .107+extra : Math.min(.195,.067+.033*this.transfer+extra);
    p.moveGrab(add(point,limit(sub(anchor,point),span)));
  }
  reference(c,ref){
    const {p,memory:a}=c,dt=p.dt;
    const held=p.grab===this.grip;
    if(!held)this.release??=ref.time;
    const force=held?ref.effort.force:zero;
    this.force=filtered(this.force,force,dt,.042);
    this.effort=follow(this.effort,smooth(1,10,norm(this.force)),dt,.85);
    if(ref.airborne||ref.time<.50)return;
    const protectedStep=ref.gait||ref.walking||a.returning||a.swing&&a.swing!==this.swing;
    if(!this.arm){
      if(!protectedStep)return this.leg(c,ref,held);
      return;
    }
    this.applied=force;
    this.weight=held?1:Math.exp(-(ref.time-this.release)/.16);
    if(protectedStep){
      this.weight*=ref.gait ? .50-.38*ref.gait.run : .62;
      return ref;
    }
    if(this.following){
      if(this.startWalk)return ref;
      this.base=origin(p,this.root);
      this.following=false;
    }
    const posture=this.posture(ref);
    const target=ref.target.map((x,k)=>x-.00125*this.tension*this.force[k]);
    const cop=ref.cop.map((x,k)=>x+1.3*(ref.target[k]-target[k]));
    a.phase=!held?'Retour du bras':this.tension>.45?'Résistance':'Accompagnement';
    return {...ref,posture,target,cop};
  }
  posture(ref){
    const {axis,left,posture,xi,neutral,v,c,effort}=ref,arms=posture.arms.slice();
    const moment=effort.body?cross(sub(effort.point,c),this.force):zero;
    const gap=sub(xi,neutral);
    const front=clamp(.004*dot(this.force,axis)+.007*dot(moment,left)+.35*dot(gap,axis),-.16,.16);
    const side=clamp(.004*dot(this.force,left)-.007*dot(moment,axis)+.30*dot(gap,left),-.16,.16);
    const twist=clamp(-.016*moment[2],-.19,.19);
    const load=Math.min(1,norm(this.force)/18);
    for(const sign of [-1,1]){
      if(this.arm&&sign===this.sign)continue;
      const i=sign===1?3:0;
      const lateral=dot(v,left)+1.2*dot(gap,left);
      arms[i]+=sign*(.21*load+.28*Math.abs(lateral))-.44*lateral-1.6*side;
      arms[i+1]+=sign*(1.9*front-.34*dot(v,axis))+.8*twist;
      arms[i+2]+=.34*load+.23*Math.abs(lateral);
    }
    return {...posture,arms,lean:posture.lean-front,roll:posture.roll-side,
      twist:posture.twist+twist,knee:posture.knee-.16*load};
  }
  // Pour chaque articulation, laisser le couple JᵀF accélérer la masse
  // articulée M. La commande porte sur l'effort musculaire de rappel,
  // sans trajectoire de la main ni contribution fictive à la base.
  addTasks(c,tasks){
    if(!this.arm)return this.footTasks(c,tasks);
    const {p,buffers:[P,R],manualDrive:{mass}}=c,{mj,model:m,data:d}=p;
    const {body,local}=this.grip,n=m.nv;
    mj.mj_jac(m,d,P,R,p.worldPoint(body,local),body);
    mj.mj_fullM(m,d,mass);
    const J=P.GetView(),M=mass.GetView();
    const direction=mul(this.applied,1/Math.max(.01,norm(this.applied)));
    let available=0;
    for(const [i,j] of this.joints.entries()){
      const q=d.qpos[j.q],v=d.qvel[j.v],inertia=M[n*j.v+j.v];
      const axis=[J[j.v],J[n+j.v],J[2*n+j.v]];
      const slope=dot3(axis,direction);
      const lo=m.jnt_range[2*j.j],hi=m.jnt_range[2*j.j+1];
      available+=Math.max(0,slope*((slope>0?hi:lo)-q)-.04*Math.abs(slope));
      const k=(i===2 ? .14 : .82)*(1+8*smooth(.28,.92,this.tension));
      const muscle=k*(this.neutral[i]-q)-1.4*Math.sqrt(k*inertia)*v;
      const limitTorque=90*(clamp(q+.035*v,lo+.025,hi-.025)-q-.035*v);
      const torque=dot3(axis,this.applied)+muscle+limitTorque;
      tasks.row(M,j.v,torque,44*this.weight/Math.sqrt(inertia));
    }
    this.room=norm(this.applied)>.5?smooth(.006,.085,available):1;
    if(c.memory.swing)this.catching=true;
    if(this.catching&&!c.memory.gait)this.brakeJoints(p,tasks);
  }
  // Pendant le rattrapage et la reprise de charge, anticiper de 60 ms
  // les butées des chevilles, des hanches et des autres articulations.
  // Balance conserve le choix des appuis et de la portée de chaque pas.
  brakeJoints(p,tasks){
    const {model:m,data:d}=p;
    for(const j of p.joints){
      const q=d.qpos[j.q],v=d.qvel[j.v],future=q+.06*v;
      const edge=clamp(future,m.jnt_range[2*j.j]+.035,m.jnt_range[2*j.j+1]-.035);
      const error=Math.abs(future-edge);
      if(error>0)tasks.joint(j.v,1400*(edge-q)-72*v,6*Math.min(1,error/.05));
    }
  }
  leg(c,ref,held){
    const {p,memory:a}=c,{feet,axis,left,xi,beta,world}=ref;
    const id=this.root+2,support=17-id,loads=p.reactions.normalLoads;
    const foot=feet[id],stance=feet[support],mg=p.model.body_subtreemass[1]*9.81;
    const pull=Math.hypot(this.force[0],this.force[1],Math.max(0,this.force[2]));
    const downward=this.force[2]<-Math.max(2,pull);
    // Les hanches compactes rapprochent les pieds à 137,5 mm au repos.
    // Les deux bords intérieurs des semelles occupent toujours 94 mm.
    const compact=p.morphology?.id==='compact';
    const posture=this.posture(ref);
    this.toe=0;
    if(this.swing&&a.swing!==this.swing){
      this.claimed=this.point;
      this.transfer=0;
      this.room=1;
      this.swing=null;
    }
    if(this.claimed){
      if(norm(sub(this.point,this.claimed))<.055)return;
      this.claimed=null;
    }
    if(!this.swing){
      if(!held||ref.risk>.8||ref.age<.25||ref.width<(compact?.11:.13)||ref.width>.27)return;
      if(downward){
        posture.knee-=.24*smooth(0,12,-this.force[2]);
        a.phase='Ancrage';
        return {...ref,posture};
      }
      if(pull<2.8||!(loads[id]>30&&loads[support]>30))return;
      // Réserver le pied au sein de Balance. La pression de réception
      // termine le mouvement, sans période de balancement prescrite.
      a.swing=this.swing={id,start:foot,begin:ref.time,duration:Infinity,delta:zero,phase:'Transfert'};
      a.support=support;
      this.home=sub(foot,stance);
      this.transfer=this.cost=0;
      this.up=this.returning=false;
    }
    const s=this.swing;
    const focus=add(stance.slice(0,2),world(.007,-this.sign*.010));
    const error=sub(add(xi,beta),focus);
    const lateral=dot(error,left),ahead=dot(error,axis);
    const fraction=(loads[support]??0)/mg;
    if(!this.up){
      // Ne pas croiser la jambe porteuse. Si elle barre le passage,
      // garder une partie de la charge sur le pied tenu.
      const inward=-this.sign*dot(this.force,left)/Math.max(.01,pull);
      const blocked=smooth(.52,.92,inward)*(1-smooth(.20,.27,ref.width));
      this.transfer=follow(this.transfer,(1-.58*blocked)*smooth(1.7,5.6,pull),p.dt,.08);
      this.up=fraction>.70&&Math.abs(lateral)<.008&&Math.abs(ahead)<.034;
    }
    const risk=this.up&&(ref.width<(compact?.108:.135)||fraction<.68||Math.abs(lateral)>.042||Math.abs(ahead)>.065);
    const disturbed=tilt(p)>.34||norm(ref.v)>.55||p.reactions.supportedBodies.some(b=>b!==7&&b!==10);
    const raw=sub(this.point,this.origin);
    const abort=!this.up&&(pull<1.6||Math.abs(ahead)>.055||this.sign*lateral<-.028);
    if(!held||risk||disturbed||abort||this.cost>1||norm(raw)<.012||raw[2]<-Math.hypot(raw[0],raw[1]))
      this.returning=true;
    const floor=clearance(p,id);
    if(this.returning&&(!this.up||loads[id]>10&&floor<.003)){
      s.stop=true;
      s.duration=Math.max(p.dt,ref.time-s.begin);
      return {...ref,free:null,side:null,cop:ref.neutral,target:ref.neutral};
    }
    const balance=this.returning ? .74+.26*smooth(.002,.047,floor) : this.up?1:this.transfer;
    const aim=ref.neutral.map((x,k)=>blend(x,focus[k],balance));
    const target=sub(aim,beta);
    const center=add(xi,beta);
    const cop=add(center,mul(sub(center,aim),1.6));
    if(!this.up){
      a.phase='Transfert';
      return {...ref,free:null,posture,target,cop,side:support};
    }
    const {mj,model:m,data:d}=p;
    const [P,R]=c.buffers;
    mj.mj_jacBody(m,d,P,R,id);
    const J=P.GetView();
    const speed=[0,0,0];
    for(let k=0;k<3;k++)for(let i=0;i<m.nv;i++)speed[k]+=J[k*m.nv+i]*d.qvel[i];
    const bend=Math.max(0,this.neutral[3]-d.qpos[this.joints[3].q]);
    const home=add(stance,this.home);
    const offset=sub(foot,home);
    const ground=ref.ground?.terrain;
    const z=foot[2]-(ground?heightAt(ground,foot[0],foot[1]):0);
    const gap=Math.hypot(offset[0],offset[1]);
    const raised=smooth(.001,.018,floor);
    let acc;
    if(this.returning){
      // Rentrer sous le bassin. Le pied peut se poser immédiatement
      // si la charge du porteur baisse ou si le corps est déstabilisé.
      const urgency=Math.max(smooth(.048,.080,Math.abs(lateral)),smooth(.064,.090,Math.abs(ahead)),1-smooth(.4,.68,fraction));
      // En revenant vers le milieu des deux pieds, une erreur par
      // rapport au seul porteur ne justifie pas encore un pas de côté.
      const outward=dot(error,left)*this.sign;
      const across=this.sign*(Math.max(0,outward-.54*ref.width)+Math.min(0,outward+.018));
      const place=limit(world(ahead*(.16+urgency),across),.012+.06*urgency);
      const height=.022+(1-urgency)*Math.min(.075,.80*gap+.042*Math.hypot(speed[0],speed[1]));
      acc=place.map((x,k)=>265*(x-offset[k])-30*speed[k]);
      acc.push(245*(height-z)-29*speed[2]);
    }else{
      // L'effort du ressort, le poids porté et la flexion déterminent
      // le coût de la prise. Une jambe en charge ne glisse pas vers la cible.
      this.cost+=p.dt*(.47+.032*norm(this.force)+.83*bend+.76*this.tension+
        5*Math.abs(lateral))*clamp(fraction,.5,1.4);
      const hip=origin(p,this.root),travel=sub(foot,hip);
      // Ramener l'effort au pied par son bras de levier. Une prise près
      // de la hanche agit surtout sur le bassin. La force réelle reste
      // appliquée au point exact de la prise dans le bilan de Dynamics.
      const lever=clamp(dot3(sub(ref.effort.point,hip),travel)/Math.max(1e-6,dot3(travel,travel)),0,1.15);
      const force=mul(ref.effort.force,lever);
      const mass=m.body_subtreemass[this.root]*.29;
      const displacement=sub(travel,this.legRest);
      // Raidir avant la butée si une articulation s’en approche.
      this.room=1;
      for(const j of this.joints){
        const v=d.qvel[j.v],q=d.qpos[j.q]+.035*v;
        const margin=v>0 ? m.jnt_range[2*j.j+1]-q : q-m.jnt_range[2*j.j];
        this.room=Math.min(this.room,smooth(.01,.06,margin));
      }
      const strain=Math.max(1-this.room,smooth(.14,.20,norm(displacement)));
      const kx=10+87*strain,ky=51+62*strain;
      const passive=world(kx*dot(displacement,axis),ky*dot(displacement,left));
      acc=passive.map((resist,k)=>(raised*(force[k]-resist)-(18+60*(1-raised))*speed[k])/mass);
      const shear=lever*Math.hypot(this.force[0],this.force[1]);
      const flexion=9*smooth(.5,5,shear)*(1-smooth(.03,.13,raw[2]));
      acc.push((force[2]+flexion-(34+132*strain)*(z-.026)-18*speed[2])/mass);
    }
    this.toe=clamp(.36*bend-.65*dot(offset,axis),0,.51)*smooth(.028,.090,z);
    this.left=left;
    a.phase=s.phase=this.returning?'Reprise d’appui':'Flexion';
    // Annuler les termes de suivi de trajectoire de la cheville libre.
    // L'objectif souple est uniquement l'accélération issue du bilan.
    return {...ref,posture,target,cop,free:id,side:support,desired:foot,speed,acc:limit(acc,14)};
  }
  footTasks(c,tasks){
    const {p,buffers:[P,R]}=c,{mj,model:m,data:d}=p;
    const id=this.root+2;
    mj.mj_jacBody(m,d,P,R,id);
    const J=R.GetView();
    for(let k=0;k<2;k++){
      let v=0;
      for(let i=0;i<m.nv;i++)v+=J[m.nv*k+i]*d.qvel[i];
      const angle=k===0?-d.xmat[9*id+5]:d.xmat[9*id+2];
      tasks.row(J,k,1000*(1.36*this.toe*this.left[k]-angle)-62*v,20);
    }
    const waist=p.joints[0];
    tasks.joint(waist.v,120*(-.08-d.qpos[waist.q])-22*d.qvel[waist.v],3);
  }
}
// Comme les tâches CMU, ces objectifs s'ajoutent après clear(), avant la
// résolution contrainte. En cas de refus, réessayer la référence d'origine
// sans modifier les contacts, les couples ni le nombre d'intégrations.
class ManualDrive {
  constructor(c){
    this.controller=c;
    this.mass=new c.p.mj.DoubleBuffer(c.p.model.nv**2);
    this.base=c.drive;
    c.drive=this;
    // La vitesse nulle vaut pour la décision de Balance uniquement. Elle
    // exclut la marche inférée du ressort sans annoncer une course au bilan.
    const control=c.control.bind(c);
    c.control=()=>{
      const m=this.active;
      if(!m)return control();
      const g=c.p.grab,manual=g===m.grip&&!m.following;
      if(manual)g.pace=[0,0];
      try{return control()}finally{
        if(manual)delete g.pace;
        // GetUp contourne le solveur pendant la chute.
        if(m.generation!==c.p.resets||c.p.fallen&&g!==m.grip)this.cancel();
      }
    };
    // Garder l'objet des tâches et sa référence de coordination CMU.
    const tasks=c.tasks,clear=tasks.clear.bind(tasks);
    tasks.clear=()=>{
      clear();
      if(this.reach)this.reach.addTasks(c,tasks);
    };
  }
  cancel(){
    if(this.active?.swing)this.active.swing.stop=true;
    this.active=null;
  }
  solve(ref){
    const c=this.controller,m=this.active;
    if(!m)return this.base.solve(ref);
    if(m.generation!==c.p.resets||c.p.push||c.p.grab&&c.p.grab!==m.grip||
      c.p.fallen||m.release!==undefined&&ref.time-m.release>.7){
      this.cancel();
      return this.base.solve(ref);
    }
    const manual=m.reference(c,ref);
    if(manual){
      if(m.arm||m.toe)this.reach=m;
      try{
        if(this.base.solve(manual))return true;
      }finally{this.reach=null}
    }
    return this.base.solve(ref);
  }
  dispose(){this.cancel();this.mass.delete();this.base.dispose()}
}
