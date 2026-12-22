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
    const {point:q,velocity:v,target,anchor,length,radius}=this;
    const ax=anchor[0],ay=anchor[1];
    if(this.carriage)this.reel(p.dt);
    const dx=q[0]-anchor[0],dy=q[1]-anchor[1],dz=q[2]-anchor[2];
    const distance=Math.hypot(dx,dy,dz);
    const stretch=distance-this.length;
    const vx=v[0]-(anchor[0]-ax)/p.dt,vy=v[1]-(anchor[1]-ay)/p.dt;
    const speed=stretch>0?(vx*dx+vy*dy+v[2]*dz)/distance-(this.length-length)/p.dt:0;
    const tension=stretch>0?Math.max(0,stiffness*stretch+3.6*speed)/distance:0;
    const drag=.084+.035*Math.hypot(...v);
    const force=[-dx*tension-drag*v[0],-dy*tension-drag*v[1],-dz*tension-drag*v[2]-mass*gravity];
    if(target){
      // La main du visiteur est reliée par un second ressort amorti.
      const mouse=target.map((x,k)=>60*(x-q[k])-4.5*v[k]);
      const gain=Math.min(1,12/Math.hypot(...mouse));
      for(let k=0;k<3;k++){
        mouse[k]*=gain;
        force[k]+=mouse[k];
      }
      this.userForce=mouse;
    }
    if(q[2]<radius)force[2]+=Math.max(0,2400*(radius-q[2])-12*v[2]);
    this.onGrab=null;
    const impact=this.contact(p,force);
    for(let k=0;k<3;k++){
      v[k]+=force[k]*p.dt/mass;
      q[k]+=v[k]*p.dt;
    }
    if(impact){
      this.hits++;
      this.lastHit=p.data.time;
    }
    return impact;
  }
  // Point le plus proche sur les sphères et capsules du modèle physique.
  // cvel est une vitesse spatiale au centre de masse de l'arbre libre.
  contact(p,force){
    const {model:m,data:d}=p,{geom_xpos:x,geom_xmat:r,cvel,subtree_com:com}=d;
    const {point:q,velocity:v,radius}=this;
    let impact=null;
    for(let i=0;i<m.ngeom;i++){
      const body=m.geom_bodyid[i];
      if(!body)continue;
      const a=i*3,b=i*9,limit=radius+m.geom_size[a],half=m.geom_type[i]===3?m.geom_size[a+1]:0;
      let nx=q[0]-x[a],ny=q[1]-x[a+1],nz=q[2]-x[a+2];
      if(nx*nx+ny*ny+nz*nz>(limit+half)**2)continue;
      const u=clamp(nx*r[b+2]+ny*r[b+5]+nz*r[b+8],-half,half);
      nx-=u*r[b+2];ny-=u*r[b+5];nz-=u*r[b+8];
      const length=Math.hypot(nx,ny,nz);
      if(length>=limit)continue;
      if(!force)return true;
      if(length<1e-10)continue;
      nx/=length;ny/=length;nz/=length;
      const point=[q[0]-radius*nx,q[1]-radius*ny,q[2]-radius*nz];
      const ox=point[0]-com[3],oy=point[1]-com[4],oz=point[2]-com[5],k=6*body;
      const vx=cvel[k+3]+cvel[k+1]*oz-cvel[k+2]*oy;
      const vy=cvel[k+4]+cvel[k+2]*ox-cvel[k]*oz;
      const vz=cvel[k+5]+cvel[k]*oy-cvel[k+1]*ox;
      const closing=nx*(vx-v[0])+ny*(vy-v[1])+nz*(vz-v[2]);
      const n=Math.max(0,2400*(limit-length)+9*closing);
      force[0]+=n*nx;force[1]+=n*ny;force[2]+=n*nz;
      const reaction=[-n*nx,-n*ny,-n*nz];
      p.apply(body,point,reaction);
      // Isoler cet impact de la traction du visiteur sur la même paume.
      if(body===p.grab?.body)this.onGrab=reaction;
      if(closing>.14&&n>1&&p.data.time-this.lastHit>.19&&closing>(impact?.speed??0)){
        impact={body,speed:closing,approach:vx*nx+vy*ny+vz*nz,normal:[nx,ny,nz]};
      }
    }
    return impact;
  }
}
