// Géométrie du jeu libre dans le repère des appuis. Le point de départ
// reste dans la pièce lorsque le compagnon marche ou tourne la tête.
export function playSpace(c,body=13){
  const [a,b]=c.memory.frame??[1,0],com=c.p.data.subtree_com;
  return {x:com[3],y:com[4],a,b,side:body===13?-1:1};
}
export function toySide(c){
  const {xpos:p,xmat:r}=c.p.data,[x,y]=c.toy.point;
  return r[10]*(x-p[3])+r[13]*(y-p[4])<0?13:16;
}
export function localPoint(space,front,lateral,height){
  const {x,y,a,b}=space;
  return [x+a*front-b*lateral,y+b*front+a*lateral,height];
}
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
// Comme la balle suspendue, les jouets sont dessinés à l'extérieur du
// pelage. Inverser le même élargissement lors d'un glissement latéral.
export const spread=.355,shoulder=.405,playDepth=.155;
export const lateral=({x,y,a,b},p)=>(p[1]-y)*a-(p[0]-x)*b;
export function toyDrag(g){
  const {toy,start,u,dx,dz}=g,{space,target}=toy;
  const {a,b}=space;
  if(toy.kind==='balloon'||toy.base){
    const side=lateral(space,g.center);
    const scale=Math.max(.4,u[1]*a-u[0]*b);
    // Une frappe de biais peut rapprocher le ballon de la caméra. Seul
    // un glissé latéral ramène la cible du ressort dans le plan de jeu.
    // Compenser sa projection sur l’écran pour rester sous le doigt.
    let depth=0;
    if(!toy.base){
      const front=(g.center[0]-space.x)*a+(g.center[1]-space.y)*b;
      const t=Math.min(1,Math.abs(dx)/.68);
      depth=clamp(playDepth-front,-.32,.32)*t*t*(3-2*t);
    }
    const span=side*scale+spread*clamp(side/shoulder,-1,1)+dx-depth*(a*u[0]+b*u[1]);
    // Garder le centre du socle sur le tapis. La tête du culbuto peut
    // parcourir encore quarante centimètres au-delà de son point d'appui.
    const edge=toy.base?.525:.67;
    const position=clamp(Math.abs(span)<scale*shoulder+spread?span/(scale+spread/shoulder):
      (span-Math.sign(span)*spread)/scale,-edge,edge);
    const delta=position-side;
    // Le socle contourne les pieds quand on le fait glisser devant lui.
    const arc=y=>toy.base?.24*Math.max(0,1-(y/.44)**2)**2:0;
    const curve=toy.base?arc(position)-arc(side):depth;
    target[0]=start[0]-b*delta+a*curve;
    target[1]=start[1]+a*delta+b*curve;
  }else{
    target[0]=start[0]+u[0]*dx;
    target[1]=start[1]+u[1]*dx;
  }
  target[2]=toy.base?start[2]:clamp(start[2]+dz,.106,1.31);
}
export function spring(out,from,to,velocity,k,damping,limit){
  for(let i=0;i<3;i++)out[i]=k*(to[i]-from[i])-damping*velocity[i];
  const size=Math.hypot(out[0],out[1],out[2]);
  if(size>limit)for(let i=0;i<3;i++)out[i]*=limit/size;
  return out;
}

// Partage des contraintes du visiteur, pas de l'historique de la balle.
// Une commande courte est une poussée étalée sur plusieurs pas et non
// une correction instantanée de la vitesse ou de la trajectoire.
export class FreeToy {
  velocity=[0,0,0];
  force=[0,0,0];
  manual=[0,0,0];
  target=null;
  userForce=null;
  lastTouch=-Infinity;
  lastHit=-Infinity;
  hits=0;
  contacts=[];
  constructor(kind,space){
    this.kind=kind;
    this.space=space;
  }
  // Le tapis change de repère après une marche. Le ressort vise le
  // nouveau point tout de suite. L'écartement visuel devant la fourrure
  // rejoint ce même repère sans déplacer le jouet d'une image à l'autre.
  recall(space){
    this.cancel();
    this.shift={from:this.space,progress:0};
    this.space=space;
  }
  advanceSpace(dt){
    if(this.shift&&(this.shift.progress+=dt/.55)>=1)this.shift=null;
  }
  hold({point=this.point,offset=0,base=false}={}){
    this.cancel();
    this.target=[...point];
    this.offset=offset;
    this.base=base;
    return [...this.target];
  }
  release(){
    this.target=this.userForce=null;
    this.base=false;
  }
  cancel(){
    this.release();
    this.push=null;
    this.returning=null;
    this.onGrab=null;
    this.contacts.length=0;
  }
  impulse(impulse,duration){
    this.push={impulse,duration,t:0};
  }
  pulse(dt){
    const {push}=this;
    if(!push)return null;
    const {t,duration,impulse}=push;
    const gain=2*Math.sin(Math.PI*(t+.5*dt)/duration)**2/duration;
    for(let i=0;i<3;i++)this.manual[i]=gain*impulse[i];
    if((push.t+=dt)>=duration-1e-10)this.push=null;
    return this.manual;
  }
  record(hit,now){
    if(!hit||hit.speed<=.06||hit.load<.04||now-this.lastHit<.13)return;
    this.lastHit=now;
    this.hits++;
    return hit;
  }
}
