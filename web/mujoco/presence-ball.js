import {sphereContacts} from './presence-collision.js';
import {spring} from './presence-toy.js';

// Balle souple suspendue. Le fil tire seulement en extension. Les forces
// de contact sont égales et opposées, intégrées au même pas que MuJoCo.
const mass=.16,gravity=9.81,stiffness=155;
const anchor=[.18,-.565,2.26];
// Conserver la longueur et donc la période du pendule. Abaisser le rail
// avec la hauteur de frappe, au-dessus des antennes même en translation.
const ballHeight=scale=>.107+scale*(1.015-.107);
const rest=anchor[2]-1.015-mass*gravity/stiffness;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const up=1.13;
const trip=(dx,dy)=>Math.max(1.7,Math.hypot(dx,dy)/1.4);
const vector=(v,n,limit)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=limit);

// Le sol et les deux extrémités du fil suffisent. Ne jamais charger des
// articulations, des vitesses du corps ou des forces depuis le navigateur.
export function readPlace(record){
  if(!record)return null;
  const {feet,yaw,hook,offset,velocity,length,motor,morphology='reference'}=record;
  if(!['reference','compact'].includes(morphology))return null;
  if(!vector(feet,2,10000)||!Number.isFinite(yaw)||Math.abs(yaw)>Math.PI||
    !vector(hook,2,10000)||!vector(offset,3,2)||!vector(velocity,3,12)||
    !Number.isFinite(length)||length<.22||length>rest+.001||
    Math.hypot(...offset)>length+.24||offset[2]+anchor[2]<.082-.02)return null;
  if(motor){
    if(!vector(motor,5,20000))return null;
    const [a,b,dx,dy,t]=motor,travel=trip(dx,dy);
    if(t<0||t>travel+2*up)return null;
    const u=ramp((t-up)/travel);
    if(Math.hypot(a+dx*u-hook[0],b+dy*u-hook[1])>.001||Math.abs(cable(t,travel)-length)>.001)return null;
  }else if(Math.abs(length-rest)>.001)return null;
  return {feet,yaw,hook,offset,velocity,length,motor,morphology};
}
function ramp(t){
  const u=clamp(t,0,1);
  return u*u*u*(10+u*(6*u-15));
}
const cable=(t,travel)=>rest-(rest-.23)*(ramp(t/up)-ramp((t-up-travel)/up));

export class PresenceBall {
  kind='ball';
  constructor(scale=1){
    this.scale=scale;
    this.radius=.082*scale;
    this.height=ballHeight(scale);
    this.rail=anchor[2]+this.height-1.015;
    this.anchor=[anchor[0]*scale,anchor[1]*scale,this.rail];
    this.point=[this.anchor[0],this.anchor[1],this.height];
  }
  length=rest;
  carriage=null;
  velocity=[0,0,0];
  force=[0,0,0];
  target=null;
  lastHit=-Infinity;
  lastTouch=-Infinity;
  hits=0;
  get speed(){return Math.hypot(...this.velocity)}
  snapshot(feet,yaw){
    const {anchor,point,length,velocity,carriage:c}=this;
    return {feet,yaw,morphology:this.scale===1?'reference':'compact',hook:anchor.slice(0,2),offset:point.map((x,k)=>x-anchor[k]),
      length,velocity:[...velocity],motor:c?[c.a,c.b,c.dx,c.dy,c.t]:null};
  }
  resume(p,place,seconds){
    if(this.scale!==1&&place.morphology!=='compact'){
      // Replacer une ancienne cible proche par rapport aux appuis.
      // Si le chariot se déplaçait, conserver son trajet et son horloge.
      const {feet,hook}=place;
      if(!place.motor&&Math.hypot(hook[0]-feet[0],hook[1]-feet[1])<.74)
        place={...place,hook:hook.map((x,k)=>feet[k]+(x-feet[k])*this.scale)};
    }
    this.anchor=[...place.hook,this.rail];
    this.velocity=[...place.velocity];
    this.point=place.offset.map((x,k)=>this.anchor[k]+x);
    this.length=place.length;
    if(place.motor){
      const [a,b,dx,dy,t]=place.motor;
      this.carriage={a,b,dx,dy,t,travel:trip(dx,dy)};
    }
    // Quand la page est fermée, il ne retient plus la balle. Au retour
    // intégrer le pendule libre sans attribuer un impact à qui que ce soit.
    // Au-delà du temps d'amortissement, utiliser son équilibre statique.
    const remaining=this.carriage?this.carriage.travel+2*up-this.carriage.t:0;
    if(seconds>24+remaining){
      const c=this.carriage;
      if(c)this.anchor=[c.a+c.dx,c.b+c.dy,this.rail];
      this.carriage=null;
      this.point=[this.anchor[0],this.anchor[1],this.height];
      this.velocity=[0,0,0];
      this.length=rest;
    }else{
      if(seconds>32){
        // Pour un très long rail, repartir à l'aplomb du chariot un
        // temps d'amortissement avant la fin de l'absence.
        const c=this.carriage;
        this.reel(seconds-24);
        const u=clamp((c.t-up)/c.travel,0,1);
        const rate=30*u*u*(1-u)*(1-u)/c.travel;
        this.velocity=[c.dx*rate,c.dy*rate,0];
        this.point=[this.anchor[0],this.anchor[1],this.rail-this.length-mass*gravity/stiffness];
        seconds=24;
      }
      const free={dt:p.dt,model:{ngeom:0},data:{}};
      const count=Math.round(seconds/p.dt);
      for(let i=0;i<count;i++)this.step(free);
    }
    // Une main a pu quitter le passage, ou le corps reprendre appui
    // sous le fil. Éviter de créer un choc en démarrant en pénétration.
    if(this.contact(p,null)){
      const [a,b]=this.anchor;
      this.length=.23;
      this.point=[a,b,this.rail-this.length-mass*gravity/stiffness];
      this.velocity=[0,0,0];
      this.carriage={a,b,dx:0,dy:0,t:up+1.7,travel:1.7};
    }
  }
  hold(){
    this.target=[...this.point];
  }
  release(){
    this.target=null;
    this.userForce=null;
  }
  recall([x,y]){
    if(this.carriage||this.target)return;
    const [a,b]=this.anchor,dx=x-a,dy=y-b;
    this.carriage={a,b,dx,dy,t:0,travel:trip(dx,dy)};
    this.lastTouch=-Infinity;
  }
  // Treuil et chariot motorisés. Hissage, translation au-dessus de la
  // tête, puis descente. La commande porte sur le fil et son point fixe,
  // jamais sur la position ou la vitesse de la balle.
  reel(dt){
    const motor=this.carriage;
    const {a,b,dx,dy,travel}=motor;
    const t=motor.t+=dt;
    const u=ramp((t-up)/travel);
    this.anchor[0]=a+dx*u;
    this.anchor[1]=b+dy*u;
    this.length=cable(t,travel);
    if(t>=up*2+travel)this.carriage=null;
  }
  step(p){
    const {point:q,velocity:v,target,anchor,length,radius,force}=this;
    // dt traverse la liaison WASM. Une seule lecture pour le treuil,
    // la vitesse relative et les trois composantes de l'intégration.
    const dt=p.dt,ax=anchor[0],ay=anchor[1];
    if(this.carriage)this.reel(dt);
    const dx=q[0]-anchor[0],dy=q[1]-anchor[1],dz=q[2]-anchor[2];
    const distance=Math.hypot(dx,dy,dz);
    const stretch=distance-this.length;
    const vx=v[0]-(anchor[0]-ax)/dt,vy=v[1]-(anchor[1]-ay)/dt;
    const speed=stretch>0?(vx*dx+vy*dy+v[2]*dz)/distance-(this.length-length)/dt:0;
    const tension=stretch>0?Math.max(0,stiffness*stretch+3.6*speed)/distance:0;
    const drag=.084+.035*Math.hypot(v[0],v[1],v[2]);
    force[0]=-dx*tension-drag*v[0];
    force[1]=-dy*tension-drag*v[1];
    force[2]=-dz*tension-drag*v[2]-mass*gravity;
    if(target){
      // La main du visiteur est reliée par un second ressort amorti.
      this.userForce=spring(this.userForce??[0,0,0],q,target,v,60,4.5,12);
      for(let k=0;k<3;k++)force[k]+=this.userForce[k];
    }
    if(q[2]<radius)force[2]+=Math.max(0,2400*(radius-q[2])-12*v[2]);
    this.onGrab=null;
    const impact=this.contact(p,force);
    for(let k=0;k<3;k++){
      v[k]+=force[k]*dt/mass;
      q[k]+=v[k]*dt;
    }
    if(impact){
      this.hits++;
      this.lastHit=p.data.time;
    }
    return impact;
  }
  contact(p,force){
    const hit=sphereContacts(p,this,force);
    if(!force)return hit;
    return hit&&hit.speed>.14&&hit.load>1&&p.data.time-this.lastHit>.19?hit:null;
  }
}
