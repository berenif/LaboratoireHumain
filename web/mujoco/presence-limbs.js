import {beginDrag,ManualInteraction} from './manual-interaction.js';
import {origin,sole} from './recovery.js';

// Le point de prise est sur le segment, pas nécessairement à son origine
// (un effort appliqué sur l'axe du coude aurait un bras de levier nul).
export function limbPoint(p,body,fraction){
  const a=origin(p,body);
  if(body===7||body===10||body===13||body===16)return a;
  const b=origin(p,body+1);
  return a.map((v,k)=>v+fraction*(b[k]-v));
}

class PresenceLimb extends ManualInteraction {
  // Après le lâcher, prolonger brièvement la flexion par les seuls moteurs.
  // La moindre perte de charge rend la main au retour prudent de l'atelier.
  reference(c,ref){
    const lifting=c.p.grab===this.grip&&!this.arm&&this.grip.body===this.root+2;
    if(lifting&&c.p.morphology?.id==='compact')this.lastRaised=ref.feet[this.grip.body];
    if(lifting&&ref.effort.force[2]>0){
      // Préparer le lâcher dès le transfert. Le visiteur soulève une
      // partie du poids. Viser le point d'équilibre qu'il faudra tenir
      // sans son aide verticale, tout en conservant les efforts latéraux.
      const ratio=ref.effort.force[2]/(9.81*c.p.model.body_subtreemass[1]);
      const beta=ref.beta.map((v,k)=>v+ratio*(ref.effort.point[k]-ref.c[k]));
      const goal=super.reference(c,{...ref,beta});
      return goal&&{...goal,beta:ref.beta};
    }
    if(c.p.grab!==this.grip&&this.balance&&this.swing&&this.swing===c.memory.swing&&
        this.up&&!this.returning&&!ref.gait&&!ref.walking&&!ref.airborne&&!c.memory.returning){
      const id=this.root+2,support=17-id,foot=ref.feet[id],stance=ref.feet[support];
      const {normalLoads:load,supportedBodies}=c.p.reactions;
      const focus=ref.world(.007,-this.sign*.010).map((v,i)=>v+stance[i]);
      const margin=Math.hypot(ref.xi[0]-focus[0],ref.xi[1]-focus[1]);
      this.began??=ref.time;
      const age=ref.time-this.began;
      if(age<1.10&&margin<.044&&sole(c.p,id)>.005&&c.p.balance?.tilt<.24&&
        load[support]>.67*c.p.model.body_subtreemass[1]*9.81&&supportedBodies.every(b=>b===support)){
        this.hold??=foot.slice();
        const desired=this.hold.slice();
        const speed=[0,0,0],acc=[0,0,0];
        let spread=.17;
        if(this.lastRaised){
          // Un arrêt instantané de la jambe allégée décharge l'autre
          // semelle. Amortir sa vitesse réelle au lâcher sur 70 ms.
          this.liftSpeed??=foot.map((x,k)=>(x-this.lastRaised[k])/c.p.dt);
          const tau=.07,decay=Math.exp(-age/tau);
          for(let k=0;k<3;k++){
            desired[k]+=this.liftSpeed[k]*tau*(1-decay);
            speed[k]=this.liftSpeed[k]*decay;
            acc[k]=-speed[k]/tau;
          }
          spread*=1-decay;
        }
        desired[2]+=.045*(c.p.morphology?.legs??1)*Math.sin(Math.min(1,age/.46)*Math.PI/2)**2;
        this.force=this.force.map(x=>x*Math.exp(-c.p.dt/.042));
        const cop=focus.map((x,k)=>ref.xi[k]+1.6*(ref.xi[k]-x));
        const posture=this.posture(ref);
        posture.arms[1]-=spread;
        posture.arms[4]+=spread;
        c.memory.phase='Sur un pied';
        this.toe=0;
        return {...ref,free:id,side:support,posture,target:focus,cop,desired,speed,acc};
      }
    }
    return super.reference(c,ref);
  }
}

export function takeLimb(c,g){
  c.p.beginGrab(g.body,g.start);
  g.pull=beginDrag(c,g.start,true,PresenceLimb);
  g.limb=true;
  if(g.kind==='shoulder')g.kind='upper';
}

export function measureLimb(c,g){
  const {p}=c,m=g.pull;
  const point=p.worldPoint(g.body,m.grip.local);
  const moved=Math.hypot(...point.map((v,k)=>v-g.start[k]));
  g.displacement=Math.max(g.displacement??0,moved);
  g.tension=Math.max(g.tension??0,m.tension);
  if(m.arm){
    const j=g.body<14?18:15;
    const delta=g.other.map((q,i)=>p.data.qpos[p.joints[j+i].q]-q);
    g.compensation=Math.max(g.compensation??0,Math.hypot(...delta));
    if(m.tension>.45&&p.lastForce>6)g.braced=(g.braced??0)+p.dt;
    return;
  }
  const id=m.root+2,load=p.reactions.normalLoads;
  if(load[17-id]>.70*p.model.body_subtreemass[1]*9.81)g.transferred??=c.time;
  if(g.transferred<c.time&&m.up&&sole(p,id)>.012&&!(load[id]>5)){
    g.raised??=c.time;
    g.clearance=Math.max(g.clearance??0,sole(p,id));
  }
}
