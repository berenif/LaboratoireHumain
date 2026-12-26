import {addTorque,sphereContacts} from './presence-collision.js';
import {FreeToy,clamp,localPoint,playDepth,spring} from './presence-toy.js';

// Culbuto à rotule sur un socle antidérapant. Le lest place le centre de
// masse à 71 mm sous le centre de courbure. Deux rotations libres, lacet
// bloqué. Chaque ligne décrit une sphère de l'enveloppe (hauteur, rayon).
const radius=.158,mass=.83,drop=.071,inertia=.028,gravity=9.81;
const profile=[[0,radius],[.105,.149],[.204,.121],[.287,.088],[.39,.116],[.458,.116]];
const height=profile.at(-1)[0];
function rotate(v,omega,dt,length){
  const [x,y,z]=v;
  v[0]+=dt*omega[1]*z;
  v[1]-=dt*omega[0]*z;
  v[2]+=dt*(omega[0]*y-omega[1]*x);
  const gain=length/(Math.hypot(...v)||1);
  for(let i=0;i<3;i++)v[i]*=gain;
}

export class Wobbler extends FreeToy {
  radius=radius;
  mass=mass;
  inertia=inertia;
  stiffness=570;
  damping=5.1;
  axis=[0,0,1];
  omega=[0,0,0];
  torque=[0,0,0];
  support=[0,0,mass*gravity];
  grip=[0,0,0];
  gripSpeed=[0,0,0];
  spheres=profile.map(([height,radius])=>({height,radius,point:[0,0,0]}));
  point=this.spheres.at(-1).point;
  constructor(space){
    super('wobbler',space);
    this.pivot=localPoint(space,playDepth,space.side*.47,radius);
    this.anchor=[...this.pivot];
    this.updateShape();
  }
  updateShape(){
    for(const s of this.spheres)for(let i=0;i<3;i++)s.point[i]=this.pivot[i]+this.axis[i]*s.height;
  }
  get speed(){return height*Math.hypot(...this.omega)+Math.hypot(...this.velocity)}
  predict(delay){
    // Oscillation amortie à petit angle, utilisée uniquement par le regard
    // et la préparation du geste. L'intégrateur garde le couple non linéaire.
    const {axis:n,omega:w,pivot:q}=this;
    const k=4.48*delay,a=Math.exp(-.78*delay);
    const x=a*(n[0]*Math.cos(k)+(w[1]+.78*n[0])*Math.sin(k)/4.48);
    const y=a*(n[1]*Math.cos(k)+(.78*n[1]-w[0])*Math.sin(k)/4.48);
    return [q[0]+height*x,q[1]+height*y,q[2]+height*Math.sqrt(Math.max(0,1-x*x-y*y))];
  }
  hold(location){
    const point=super.hold(location);
    this.lever=point.map((x,i)=>x-this.pivot[i]);
    this.length=Math.hypot(...this.lever);
    return point;
  }
  release(){
    if(this.base)this.anchor=[...this.pivot];
    super.release();
  }
  cancel(){
    if(this.returning)this.anchor=[...this.pivot];
    this.via=null;
    super.cancel();
  }
  tap(u,offset=this.offset){
    if(!this.lever){
      this.lever=this.axis.map(x=>height*x);
      this.length=height;
    }
    const sign=Math.abs(offset)>.08?-Math.sign(offset):this.space.side;
    this.impulse([.184*sign*u[0],.184*sign*u[1],0],.115);
  }
  needsRecall(c){
    const com=c.p.data.subtree_com,[x,y]=this.pivot;
    const d=Math.hypot(x-com[3],y-com[4]);
    return !this.target&&!this.returning&&(d>.74||d<.33);
  }
  recall(space){
    super.recall(space);
    this.anchor=localPoint(space,playDepth,space.side*.47,radius);
    // Tout près des appuis, le trajet direct traverse les orteils ou
    // les talons. Écarter d'abord le point que vise le même ressort.
    // N'imposer ni une vitesse ni une position au socle.
    const dx=this.pivot[0]-space.x,dy=this.pivot[1]-space.y;
    const front=dx*space.a+dy*space.b,side=dy*space.a-dx*space.b;
    if(Math.hypot(dx,dy)<.48&&side*space.side<.3)
      this.via=localPoint(space,front<0?-.35:.39,space.side*.41,radius);
    this.returning=true;
  }
  effort(dt){
    if(!this.target)return this.pulse(dt);
    const {lever:r,pivot,omega:w,grip,gripSpeed,velocity:v}=this;
    for(let i=0;i<3;i++)grip[i]=pivot[i]+r[i];
    gripSpeed[0]=v[0]+w[1]*r[2];
    gripSpeed[1]=v[1]-w[0]*r[2];
    gripSpeed[2]=v[2]+w[0]*r[1]-w[1]*r[0];
    const load=this.base?spring(this.manual,grip,this.target,gripSpeed,40,5,8):
      spring(this.manual,grip,this.target,gripSpeed,15,1.08,3.8);
    if(this.base)load[2]=0;
    return load;
  }
  step(p){
    const {pivot:q,axis:n,force,torque,omega:w,velocity:v,support,anchor}=this,{dt}=p;
    this.advanceSpace(dt);
    const lever=this.lever;
    force.fill(0);
    torque.fill(0);
    this.userForce=this.effort(dt);
    if(this.userForce){
      for(let i=0;i<3;i++){
        this.grip[i]=q[i]+lever[i];
        force[i]+=this.userForce[i];
      }
      addTorque(torque,q,this.grip,this.userForce);
    }
    this.onGrab=null;
    this.contacts.length=0;
    let hit;
    for(const sphere of this.spheres){
      const impact=sphereContacts(p,sphere,force,this);
      if(impact&&(!hit||impact.speed>hit.speed))hit=impact;
    }
    // Couple de pesanteur autour de la rotule, frottement et butée souple.
    // Amortir dès la compression de la butée. La détente du culbuto
    // reste libre et les petites oscillations gardent leur période.
    const stop=Math.max(0,.61-n[2]),closing=Math.max(0,w[1]*n[0]-w[0]*n[1]);
    const righting=mass*gravity*drop+13*stop+3*Math.max(0,.9-n[2])*closing;
    const drag=.044+.0025*Math.hypot(w[0],w[1])+.33*stop;
    let ax=(torque[0]+righting*n[1]-drag*w[0])/inertia;
    let ay=(torque[1]-righting*n[0]-drag*w[1])/inertia;
    // z du lest = z du pivot − drop * n.z. Le tapis peut pousser le
    // socle, jamais le tirer. Un choc par-dessous peut donc le soulever.
    // Résoudre ensemble la translation verticale et la bascule, avec
    // un atterrissage sans rebond sur le tapis.
    const az=ax*n[1]-ay*n[0]-(w[0]*w[0]+w[1]*w[1])*n[2];
    support[2]=mass*(gravity-drop*az)-force[2];
    if(support[2]<0||q[2]>radius||v[2]){
      const coupling=mass*drop/inertia;
      const effective=mass*(1-coupling*drop*(n[0]*n[0]+n[1]*n[1]));
      const free=v[2]-dt*support[2]/effective,landing=(radius-q[2])/dt;
      const next=Math.max(free,landing),acceleration=(next-v[2])/dt;
      support[2]=effective*(next-free)/dt;
      ax+=coupling*n[1]*acceleration;
      ay-=coupling*n[0]*acceleration;
      v[2]=next;
      q[2]=next===landing?radius:q[2]+next*dt;
    }
    // Le socle glisse si on le saisit par le bas. Le frottement du
    // tapis ne s'exerce que lorsque le socle est réellement en appui.
    if(this.via&&Math.hypot(q[0]-this.via[0],q[1]-this.via[1])<.085)this.via=null;
    const destination=this.via??anchor;
    for(let i=0;i<2;i++){
      support[i]=!support[2]?0:this.base?-2*v[i]:clamp(54*(destination[i]-q[i]),-8,8)-11.8*v[i];
      v[i]+=(force[i]+support[i])*dt/mass;
      q[i]+=v[i]*dt;
    }
    if(this.returning&&!this.via&&Math.hypot(q[0]-anchor[0],q[1]-anchor[1])<.02)this.returning=null;
    w[0]+=ax*dt;w[1]+=ay*dt;
    rotate(n,w,dt,1);
    if(this.target||this.push)rotate(lever,w,dt,this.length);
    this.updateShape();
    return this.record(hit,p.data.time);
  }
  sample(){
    return {kind:this.kind,point:[...this.point],velocity:[...this.velocity],radius,
      pivot:[...this.pivot],axis:[...this.axis],omega:[...this.omega],
      spheres:this.spheres.map(s=>({point:[...s.point],radius:s.radius})),
      target:this.target&&[...this.target],returning:!!this.returning};
  }
}
