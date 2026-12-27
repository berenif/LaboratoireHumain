import {sphereContacts} from './presence-collision.js';
import {FreeToy,clamp,localPoint,playDepth,shoulder,spring} from './presence-toy.js';

// Masse effective avec l'air entraîné. La poussée d'Archimède compense
// presque le poids. Freinage visqueux à basse vitesse, puis quadratique.
const mass=.055,radius=.124,gravity=9.81,buoyancy=.054*gravity;
function air(force,v){
  // Sur un grand balayage, l'enveloppe souple offre davantage de prise
  // à l'air. Garder la traînée des petites passes et freiner sans jamais
  // couper la vitesse au lâcher ni corriger la direction du vol.
  const speed=Math.hypot(v[0],v[1],v[2]),fast=clamp(speed-3,0,3);
  const drag=mass*(.58+.97*speed+2*fast*fast);
  force[0]=-drag*v[0];
  force[1]=-drag*v[1];
  force[2]=buoyancy-mass*gravity-drag*v[2];
}
function integrate(q,v,force,dt){
  for(let i=0;i<3;i++){
    v[i]+=force[i]*dt/mass;
    q[i]+=v[i]*dt;
  }
}
function wall(x,v,lo,hi){
  if(x<lo)return Math.max(0,12*Math.min(.12,lo-x)-.89*v);
  if(x>hi)return Math.min(0,12*Math.max(-.12,hi-x)-.89*v);
  return 0;
}

export class Balloon extends FreeToy {
  mass=mass;
  radius=radius;
  stiffness=154;
  damping=.89;
  aim=[0,0,0];
  constructor(space){
    super('balloon',space);
    this.point=localPoint(space,playDepth,space.side*shoulder,1.14);
  }
  get speed(){return Math.hypot(...this.velocity)}
  // Une estimation de chute libre pour décider quand lever la patte.
  // Ignorer ici les contacts futurs : ils peuvent faire rater la passe.
  predict(delay){
    const q=[...this.point],v=[...this.velocity],force=[0,0,0];
    const steps=this.speed>3?Math.max(12,Math.ceil(delay*64)):12,dt=delay/steps;
    for(let i=0;i<steps;i++){
      air(force,v);
      integrate(q,v,force,dt);
    }
    return q;
  }
  tap(u,offset=this.offset??0){
    const horizontal=-.82*clamp(offset,-1,1);
    this.impulse([mass*horizontal*u[0],mass*horizontal*u[1],mass*(1.85-.54*Math.abs(horizontal))],.1);
  }
  needsRecall(c){
    const com=c.p.data.subtree_com,[x,y,z]=this.point;
    return !this.target&&!this.returning&&(z<.38||Math.hypot(x-com[3],y-com[4])>.75);
  }
  recall(space){
    super.recall(space);
    this.returning=localPoint(space,playDepth,space.side*shoulder,1.084);
  }
  step(p){
    const {point:q,velocity:v,space,force,returning,target}=this;
    const dt=p.dt;
    this.advanceSpace(dt);
    const {a,b}=space,dx=q[0]-space.x,dy=q[1]-space.y;
    air(force,v);
    // Bords souples du volume de jeu et rebond au sol. Aucune attraction
    // vers une main, même pendant le mouvement de frappe.
    if(!returning){
      const front=wall(dx*a+dy*b,v[0]*a+v[1]*b,.04,.48);
      const side=wall(dy*a-dx*b,v[1]*a-v[0]*b,-.73,.73);
      force[0]+=front*a-side*b;
      force[1]+=front*b+side*a;
    }
    force[2]+=wall(q[2],v[2],radius,1.39);
    if(q[2]<radius)force[2]+=Math.max(0,92*(radius-q[2])-.58*v[2]);
    // Le rappel est un souffle guidé et amorti. Contact et poids restent
    // actifs pendant toute la montée, y compris au retour d'une promenade.
    if(returning){
      // Après une longue marche, le nouveau bord du terrain ne doit pas
      // agir comme une catapulte. Guider un point à 32 cm au plus.
      const x=returning[0]-q[0],y=returning[1]-q[1];
      const lead=Math.min(1,.32/Math.hypot(x,y));
      this.aim[0]=q[0]+x*lead;
      this.aim[1]=q[1]+y*lead;
      this.aim[2]=q[2]+clamp(returning[2]-q[2],-.32,.32);
      const lift=spring(this.manual,q,this.aim,v,3.8,.78,1.65);
      for(let i=0;i<3;i++)force[i]+=lift[i];
      if(Math.hypot(q[0]-returning[0],q[1]-returning[1],q[2]-returning[2])<.025&&this.speed<.14)
        this.returning=null;
    }
    this.userForce=target?spring(this.manual,q,target,v,16,1.37,4.6):this.pulse(dt);
    if(this.userForce)for(let i=0;i<3;i++)force[i]+=this.userForce[i];
    this.onGrab=null;
    this.contacts.length=0;
    const hit=sphereContacts(p,this,force);
    integrate(q,v,force,dt);
    return this.record(hit,p.data.time);
  }
  sample(){
    return {kind:this.kind,point:[...this.point],velocity:[...this.velocity],radius,
      target:this.target&&[...this.target],returning:!!this.returning};
  }
}
