import {external} from './balance-dynamics.js';
import {origin,tilt} from './recovery.js';

export const intentions=Object.freeze({
  standard:'Traction habituelle',
  auto:'Choix automatique',
  resist:'Résister',
  follow:'Suivre',
  reach:'Atteindre',
  recover:'Reprendre appui',
  crouch:'S’accroupir'
});
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const horizontal=v=>Math.hypot(v[0],v[1]);
const hands=[13,16];

// Décision causale à partir de la prise, de l'élan et des appuis actuels.
// La sécurité prime sur la préférence. Un changement ordinaire doit se
// maintenir 100 ms pour ne pas osciller à chaque variation du ressort.
export function chooseIntent({force,pace,unstable,age}){
  if(unstable)return 'recover';
  const n=horizontal(force);
  if(force[2]<-5&&-force[2]>.75*n)return 'crouch';
  if(n>24)return 'resist';
  if((pace&&horizontal(pace)>.08||n>=6)&&age>=.35)return 'follow';
  return n>1||force[2]>2?'reach':'resist';
}

export class HandIntent {
  action=null;
  recovering=false;
  constructor(preference){
    if(!Object.hasOwn(intentions,preference)||preference==='standard')
      throw Error('Intention inconnue');
    this.preference=preference;
    this.clear();
  }
  clear(){
    this.input=this.action=this.pending=null;
    this.recovering=false;
    this.level=this.quiet=this.age=this.dwell=0;
  }
  prepare(p){
    const g=p.grab,{normalLoads:load,supportedBodies}=p.reactions;
    const stable=load[7]>30&&load[10]>30&&tilt(p)<.2;
    if(p.fallen||p.terrain||p.push||g&&!hands.includes(g.body)){
      this.clear();
      return null;
    }
    if(!g){
      if(this.input){
        this.clear();
        this.recovering=true;
      }
      if(this.recovering){
        this.quiet=stable&&Math.hypot(...p.data.subtree_linvel.subarray(3,6))<.03?this.quiet+p.dt:0;
        this.recovering=this.quiet<.25;
        this.action=this.recovering?'recover':null;
      }
      return null;
    }
    if(this.input!==g){
      this.clear();
      this.input=g;
      this.hand=g.body;
      const shoulder=origin(p,g.body-2);
      this.offset=origin(p,g.body).map((v,i)=>v-shoulder[i]);
      this.heading=null;
    }
    this.age+=p.dt;
    const {force}=external(p),pace=g.pace,n=horizontal(force);
    const unstable=p.data.time<.65||tilt(p)>.32||supportedBodies.some(id=>id!==7&&id!==10)
      ||!((load[7]??0)+(load[10]??0)>40)||Math.hypot(...force)>55;
    const requested=this.preference==='auto'?chooseIntent({force,pace,unstable,age:this.age}):this.preference;
    const next=unstable?'recover':requested;
    if(this.pending!==next){this.pending=next;this.dwell=0}
    this.dwell+=p.dt;
    if(!this.action||unstable||this.dwell>=.1){
      if(this.action!==next)this.level=0;
      this.action=next;
    }
    const speed=pace?horizontal(pace):n;
    if(speed>.01&&!this.heading){
      const vector=pace??force;
      this.heading=[vector[0]/speed,vector[1]/speed];
    }
    const amount=this.action==='recover'||!stable?0:clamp(Math.hypot(...force)/4,0,1);
    this.level+=clamp(amount-this.level,-4*p.dt,2.5*p.dt);
    if(this.action==='follow'){
      if(pace)return pace;
      if(n>1)return [force[0],force[1]].map(v=>v*clamp(n*.035,.12,.48)/n);
    }
    // Une consigne de vitesse nulle garde le choix du pas de rattrapage.
    // Elle ne modifie ni la cible du ressort ni les forces reçues.
    return [0,0];
  }
  reference(ref){
    const level=this.level;
    if(!level||ref.free||ref.gait||!ref.posture)return ref;
    if(this.action==='resist'){
      const oppose=(v,i)=>v-level*clamp(.65*ref.beta[i],-.025,.025);
      return {...ref,target:ref.target.map(oppose),
        cop:ref.cop.map((v,i)=>v+level*clamp(.65*ref.beta[i],-.025,.025)),
        posture:{...ref.posture,lean:ref.posture.lean-.04*level}};
    }
    if(this.action==='crouch'){
      return {...ref,posture:{...ref.posture,knee:ref.posture.knee-.58*level,
        lean:ref.posture.lean+.075*level}};
    }
    return ref;
  }
  addTasks(c,ref,tasks){
    const {p,buffers:[P,R,DP,DR]}=c,{mj,model:m,data:d}=p;
    const {level,action,hand,offset,heading}=this;
    if(!level||ref.free||ref.gait||ref.airborne)return;
    if(action==='crouch'){
      mj.mj_jacSubtreeCom(m,d,P,1);
      const target=.807-.075*level;
      const az=115*(target-ref.c[2])-22*ref.v[2];
      tasks.row(P.GetView(),2,clamp(az,-6,6),60*level);
    }else if(action==='reach'&&heading){
      // Atteindre par rapport à l'épaule. Cette tâche souple ne demande
      // aucune translation du tronc ni aucun déplacement de la racine.
      const point=origin(p,hand),shoulder=origin(p,hand-2);
      mj.mj_jacBody(m,d,P,R,hand);
      mj.mj_jacDot(m,d,DP,DR,point,hand);
      const J=P.GetView(),D=DP.GetView(),n=m.nv;
      for(let k=0;k<3;k++){
        const extension=k<2 ? .21*heading[k] : .065;
        const goal=shoulder[k]+offset[k]+level*extension;
        let v=0,bias=0;
        for(let i=0;i<n;i++){
          v+=J[n*k+i]*d.qvel[i];
          bias+=D[n*k+i]*d.qvel[i];
        }
        const acc=160*(goal-point[k])-24*(v-ref.v[k]);
        tasks.row(J,k,clamp(acc,-12,12)-bias,12*level);
      }
    }
  }
}

// Ajouter les objectifs après clear(), au même problème de dynamique
// inverse. En cas de refus, réessayer la référence originale sans tâche.
export class IntentDrive {
  constructor(c,drive){
    this.controller=c;
    this.drive=drive;
    const t=c.tasks;
    c.tasks={
      H:t.H,rhs:t.rhs,
      clear:()=>{
        t.clear();
        if(this.ref)c.intent.addTasks(c,this.ref,t);
      },
      row:(...args)=>t.row(...args),joint:(...args)=>t.joint(...args),solve:()=>t.solve()
    };
  }
  solve(ref){
    const intent=this.controller.intent;
    if(!intent.level||!['resist','reach','crouch'].includes(intent.action))return this.drive.solve(ref);
    this.ref=intent.reference(ref);
    try{
      if(this.drive.solve(this.ref))return true;
    }finally{this.ref=null}
    intent.action='recover';
    intent.level=0;
    return this.drive.solve(ref);
  }
  dispose(){this.drive.dispose()}
}
