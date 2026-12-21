// Prise libre dans l'atelier 360°. Le pointeur donne un déplacement, jamais
// une pose. Le ressort de Physics et les contraintes de Dynamics restent seuls
// responsables des efforts extérieurs, des contacts et des limites moteur.
import {add,sub,mul} from './engine.js';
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
const armRange=.22,legRange=.15,followRange=.28,followDelay=.18;
// Groupes du modèle, du segment proximal au point distal.
const limbs=[
  {root:5,sign:-1,first:3},{root:8,sign:1,first:9},
  {root:11,sign:-1,first:15},{root:14,sign:1,first:18}
];

export function beginDrag(controller,point,manual=true){
  const {p}=controller;
  if(!manual||p.grab.body<5||p.grab.body>16)return new PullDrive(p,point);
  const drive=controller.manualDrive??=new ManualDrive(controller);
  drive.cancel();
  return drive.active=new ManualInteraction(p,point);
}

export class ManualInteraction {
  age=0;
  tension=0;
  startWalk=0;
  speed=0;
  room=1;
  amount=0;
  direction=[0,0,0];
  delta=[0,0,0];
  constructor(p,point){
    this.grip=p.grab;
    const {body}=this.grip;
    this.origin=this.point=this.previous=point;
    this.arm=body>=11;
    const {root,sign,first}=limbs[Math.floor((body-5)/3)];
    this.root=root;
    this.sign=sign;
    this.range=this.arm?armRange:legRange;
    this.rest=sub(p.worldPoint(body,p.grab.local),origin(p,this.root));
    this.joints=p.joints.slice(first,first+(this.arm?3:6));
    if(this.arm)this.gait=new PullDrive(p,point);
    this.generation=p.resets;
  }
  step(p){
    const g=this.grip,dt=p.dt;
    if(g!==p.grab||p.fallen||this.generation!==p.resets)return;
    const raw=sub(this.point,this.origin),distance=norm(raw);
    const horizontal=Math.hypot(raw[0],raw[1]);
    // Intégrer les sauts du pointeur sur 75 ms de simulation. Une prise
    // immobile après un à-coup ne maintient pas le réflexe indéfiniment.
    this.speed+=(norm(sub(this.point,this.previous))-this.speed*dt)/.075;
    this.previous=this.point;
    const tug=smooth(.6,1.65,this.speed);
    this.age+=dt;
    const pulling=this.arm&&horizontal>=followRange-1e-8&&horizontal>=Math.abs(raw[2]);
    this.startWalk=pulling?this.startWalk+dt:0;
    if(this.startWalk>=followDelay)this.following=true;
    if(this.following){
      // Conserver le freinage relatif au geste, même après plusieurs mètres.
      // Recaler les bornes du pilote existant sans modifier les essais P1.
      const travel=.08+.42*(horizontal-followRange)/(.50-followRange);
      const scale=pulling?Math.max(.08001,travel)/horizontal:0;
      this.gait.point=add(this.origin,[raw[0]*scale,raw[1]*scale,clamp(raw[2],-.075,.075)]);
      this.gait.step(p);
      return;
    }
    const root=origin(p,this.root),point=p.worldPoint(g.body,g.local);
    const moved=sub(sub(point,root),this.rest);
    const unstable=smooth(.15,.38,tilt(p));
    this.direction=mul(raw,1/Math.max(.001,distance));
    const stretch=smooth(.96,1.35,Math.max(distance,norm(moved))/this.range);
    const fatigue=smooth(.65,2.1,this.age)*smooth(.45,1,distance/this.range);
    const brace=Math.max(tug,unstable,stretch,.5*fatigue,1-this.room);
    this.tension=blend(this.tension,brace,dt/(brace>this.tension ? .035:.22));
    this.amount=blend(this.amount,smooth(.006,.055,distance),dt/(tug>.5 ? .035:.10));
    const target=limit(raw,this.range+.025*stretch);
    this.delta=add(this.delta,limit(sub(target,this.delta),dt*(.68+.46*tug)));
    // Borner l'allongement du ressort, y compris si un pied est encore
    // chargé. La cible suit la descente initiale et les pas de protection.
    const gap=sub(limit(raw,this.range+.20),moved);
    const span=(this.arm ? .085:.045)+(.13*tug+.065*stretch)*this.amount;
    p.moveGrab(add(point,limit(gap,span)));
  }
  posture(ref,level){
    const {axis,left,posture}=ref,arms=posture.arms.slice();
    const load=this.tension*level,front=dot(this.direction,axis),side=dot(this.direction,left);
    const lean=posture.lean-.095*load*front;
    const roll=posture.roll-.085*load*side;
    for(const sign of [-1,1]){
      if(this.arm&&sign===this.sign)continue;
      const i=sign===1?3:0;
      const spread=(this.arm ? .13:.24)*level+.22*load;
      arms[i]+=sign*(spread-.095*front*level);
      arms[i+1]+=sign*(.35*spread+.15*front*level);
      arms[i+2]+=.30*load+.12*level;
    }
    return {...posture,arms,lean,roll,knee:posture.knee-.16*load,
      twist:posture.twist+this.sign*.08*level*front};
  }
  reference(c,ref){
    const {p,memory:a}=c;
    if(p.grab!==this.grip)this.release??=ref.time;
    const relax=this.release===undefined?1:1-smooth(0,.52,ref.time-this.release);
    const level=relax*this.amount;
    if(ref.gait||ref.airborne||ref.walking||a.returning||this.following||
      (a.swing&&a.swing!==this.swing)||ref.time<.55)return;
    if(!this.arm)return this.leg(c,ref,level);
    if(!level)return;
    this.offset=add(this.rest,mul(this.delta,(1.09-.26*this.tension)*relax));
    const posture=this.posture(ref,level);
    const target=ref.target.map((x,k)=>x-.017*level*this.tension*this.direction[k]);
    const cop=ref.cop.map((x,k)=>x+1.3*(ref.target[k]-target[k]));
    this.weight=level;
    a.phase=this.release!==undefined?'Retour du bras':this.tension>.45?'Résistance':'Accompagnement';
    return {...ref,posture,target,cop};
  }
  leg(c,ref,level){
    const {p,memory:a}=c,{time,feet,axis,left,xi,beta,world}=ref;
    const id=this.root+2,support=17-id,loads=p.reactions.normalLoads;
    this.toe=0;
    if(!this.swing&&this.direction[2]<-.75){
      if(!level)return;
      const posture=this.posture(ref,level);
      posture.knee-=.24*level;
      a.phase='Ancrage';
      return {...ref,posture};
    }
    const stance=feet[support],foot=feet[id];
    if(!this.swing){
      if(this.release!==undefined||level<.36||ref.risk>.8||ref.age<.32||
        !(loads[id]>30&&loads[support]>30)||ref.width<.13||ref.width>.27)return;
      // Inscrire un seul pas volontaire dans le suivi habituel de Balance.
      // Conserver les deux appuis du solveur jusqu'au transfert mesuré.
      a.swing=this.swing={id,start:foot,begin:time,duration:2,delta:[0,0,.035],phase:'Transfert'};
      a.support=support;
      this.home=foot;
    }
    if(this.swing!==a.swing)return;
    const s=this.swing,elapsed=time-s.begin;
    const focus=add(stance.slice(0,2),world(.007,-this.sign*.009));
    const aim=ref.neutral.map((x,k)=>blend(x,focus[k],smooth(0,.14,elapsed)));
    const error=sub(add(xi,beta),aim);
    const loaded=(loads[support]??0)> .70*p.model.body_subtreemass[1]*9.81;
    const ready=elapsed>.18&&loaded&&Math.abs(dot(error,left))<.009&&Math.abs(dot(error,axis))<.034;
    if(ready&&this.lift===undefined)this.lift=time;
    const up=this.lift!==undefined,age=up?time-this.lift:0;
    const risk=up&&(!loaded||Math.abs(dot(error,left))>.034||Math.abs(dot(error,axis))>.065);
    const disturbed=tilt(p)>.34||norm(ref.v)>.55||p.reactions.supportedBodies.some(b=>b!==7&&b!==10);
    if(risk||disturbed||this.release!==undefined||age>.76-.24*this.tension||elapsed>1.3||level<.12)
      this.returning??=time;
    const back=this.returning===undefined?0:time-this.returning;
    const ending=this.returning!==undefined;
    if(ending&&(!up||back>.38&&loads[id]>10||back>.57)){
      s.stop=true;
      s.duration=Math.max(p.dt,elapsed);
      if(up&&!(loads[id]>10))return;
      return {...ref,free:null,side:null,cop:ref.neutral,target:ref.neutral};
    }
    const posture=this.posture(ref,level);
    const target=sub(aim,beta);
    const cop=add(add(xi,beta),mul(error,1.6));
    if(!up){
      a.phase='Transfert';
      return {...ref,free:null,posture,target,cop,side:support};
    }
    // Dégager la semelle avant de l'écarter. Le retour horizontal précède
    // la descente, même au lâcher en pleine flexion.
    const ground=ref.ground?.terrain;
    const lift=smooth(0,.25,age)*(1-smooth(.18,.44,back));
    if(clearance(p,id)>.009)this.clear??=time;
    const reach=this.clear===undefined?0:smooth(0,.26,time-this.clear)*(1-smooth(0,.27,back));
    const travel=mul(this.delta,1-.18*this.tension);
    const x=clamp(dot(travel,axis),-.12,.12);
    const y=this.sign*clamp(this.sign*dot(travel,left)-.087,-.075,.075);
    const desired=add(this.home.slice(0,2),mul(world(x,y),reach));
    const floor=ground?heightAt(ground,...desired):0;
    const rise=Math.max(0,travel[2]);
    desired.push(floor+.025+lift*(.047+.52*rise));
    this.toe=lift*clamp(.17+1.65*rise-.9*x*reach,.05,.47);
    this.left=left;
    this.weight=reach;
    this.offset=add(this.rest,[travel[0],travel[1],lift*(.05+.60*rise)]);
    a.phase=s.phase=ending?'Reprise d’appui':'Flexion';
    const zero=[0,0,0];
    return {...ref,posture,target,cop,free:id,side:support,desired,speed:zero,acc:zero};
  }
  // Jacobienne du point saisi moins celle de l'épaule ou de la hanche. Une translation
  // de la base ne peut pas satisfaire l'objectif d'extension du membre.
  addTasks(c,tasks){
    const {p,buffers:[P,R,DP,DR]}=c,{mj,model:m,data:d}=p;
    if(!this.arm){
      // Laisser pointer le pied libre pendant la flexion. Le tenir à plat
      // en l'air mettrait la cheville en butée et tirerait le bassin en arrière.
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
    const {body,local}=this.grip,root=origin(p,this.root),point=p.worldPoint(body,local);
    mj.mj_jac(m,d,P,R,point,body);
    mj.mj_jacDot(m,d,DP,DR,point,body);
    const J=P.GetView(),D=DP.GetView();
    mj.mj_jac(m,d,R,null,root,this.root);
    mj.mj_jacDot(m,d,DR,null,root,this.root);
    const base=R.GetView(),bias=DR.GetView(),n=m.nv;
    for(let i=0;i<3*n;i++){J[i]-=base[i];D[i]-=bias[i]}
    let available=0;
    for(const j of this.joints){
      const slope=J[j.v]*this.direction[0]+J[n+j.v]*this.direction[1]+J[2*n+j.v]*this.direction[2];
      const edge=m.jnt_range[2*j.j+(slope>0?1:0)];
      available+=Math.max(0,slope*(edge-d.qpos[j.q])-.04*Math.abs(slope));
    }
    this.room=smooth(.005,.09,available);
    const kp=235+100*this.tension;
    for(let k=0;k<3;k++){
      let v=0,b=0;
      for(let i=0;i<n;i++){
        v+=J[n*k+i]*d.qvel[i];
        b+=D[n*k+i]*d.qvel[i];
      }
      const acc=kp*(root[k]+this.offset[k]-point[k])-2*Math.sqrt(kp)*v;
      tasks.row(J,k,clamp(acc,-13,13)-b,14*this.weight);
    }
  }
}

// Comme les tâches CMU, ces objectifs s'ajoutent après clear(), avant la
// résolution contrainte. En cas de refus, réessayer la référence d'origine
// sans modifier les contacts, les couples ni le nombre d'intégrations.
class ManualDrive {
  constructor(c){
    this.controller=c;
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
  dispose(){this.cancel();this.base.dispose()}
}
