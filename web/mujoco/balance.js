// Rattrapage et relevage dans un seul monde MuJoCo, à 800 Hz.
import {Recovery,vec,origin,sole,tilt} from './recovery.js';
import {Dynamics,external} from './balance-dynamics.js';
import {BalanceGetUp} from './balance-getup.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1]];
const diff=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=v=>Math.hypot(v[0],v[1]);
const side=id=>id===10?1:-1;
function unit(x,y){
  const n=Math.hypot(x,y);
  return n>1e-8?[x/n,y/n]:[1,0];
}

// Le point de capture inclut le moment cinétique autour du centre de masse.
// beta est le déplacement de pression dû à l'effort actuel, en mètres.
function measure(p,axis,c,v,feet,mid){
  const left=[-axis[1],axis[0]];
  const world=(x,y)=>add([axis[0]*x,axis[1]*x],left,y);
  const h=vec(p.data.subtree_angmom,3),mass=p.model.body_subtreemass[1];
  const height=Math.max(.35,c[2]),omega=Math.sqrt(9.81/height);
  const xi=add(c,add(v,[h[1],-h[0]],1/(mass*height)),1/omega);
  const effort=external(p);
  const {force:f,point:pt}=effort;
  const beta=[0,1].map(k=>(pt[2]*f[k]-(pt[k]-c[k])*f[2])/(9.81*mass));
  const neutral=add(mid,axis,.006),e=diff(xi,neutral);
  const across=diff(feet[10],feet[7]);
  const width=dot(across,left),stagger=dot(across,axis);
  const threat=add(e,beta,p.push ? .155 : 1);
  // Mesurer la marge dans le repère des pieds, même en appui décalé.
  const lat=dot(threat,left);
  const pitch=dot(threat,axis)-stagger*clamp(lat/Math.max(.1,width),-.5,.5);
  const risk=Math.hypot(pitch/.054,lat/Math.max(.054,.34*width));
  return {axis,left,world,c,v,feet,mid,omega,xi,effort,beta,neutral,e,width,stagger,threat,lat,risk};
}

function begin(a,ref,id,delta,duration,phase){
  a.swing={id,start:ref.feet[id],delta:[...delta,.025],begin:ref.time,duration,phase};
  a.support=17-id;
  a.returning=null;
  a.phase=phase;
}

// Prévoir la dérive pendant le vol du pied libre autour de l'appui restant.
// La prise à ressort et une impulsion brève n'ont pas la même persistance.
function catchStep(a,ref,p,brake){
  const {feet,axis,left,lat,world,xi,beta,omega,width}=ref;
  // Pour une traction presque axiale, avancer du côté de la main sollicitée
  // limite le couple de lacet et évite de toujours privilégier le pied gauche.
  const hand=p.grab?.body;
  const preferred=hand===13 ? -1 : hand===16 ? 1 : a.last===10 ? -1 : 1;
  let sign=Math.abs(lat)>.004 ? Math.sign(lat) : preferred;
  // Au freinage en reculant, le point de capture peut rester entre les
  // pieds, juste à l’intérieur du pied chargé. Le garder au sol et avancer
  // l’autre évite de basculer brutalement sur le pied presque déchargé.
  const margin=.5*width-Math.abs(lat);
  if(brake&&dot(ref.e,axis)>.03&&margin>0&&margin<.06&&p.reactions.normalLoads[sign>0?10:7]>180)
    sign=-sign;
  const id=sign>0?10:7,start=feet[id],stance=feet[17-id];
  const duration=p.grab ? .215 : .195;
  const pred=add(xi,beta,p.push ? .30 : 1.65);
  const press=add(stance,axis,clamp(dot(diff(pred,stance),axis),-.042,.045));
  const aim=add(press,diff(pred,press),Math.exp((duration+.008)*omega));
  const reach=p.grab ? 1.35 : 1;
  const dx=clamp((dot(diff(aim,start),axis)-.008)*reach,-.235,.24);
  const reachY=sign*dot(diff(aim,start),left)+.036;
  const dy=sign*clamp(reachY,.15-width,(p.grab ? .37 : .39)-width);
  a.gripped=!!p.grab;
  a.impulse=p.push&&length(p.push.force)>60+1e-8 ? {foot:id,along:dot(p.push.force,axis)} : null;
  begin(a,ref,id,world(dx,dy),duration,'Pas de rattrapage');
  if(a.impulse)a.swing.extra=sign*clamp(width+reachY-.39,0,.02);
}

// Une impulsion peut durer presque tout le vol. Si le point de capture
// dépasse déjà le nouveau pied porteur, envoyer l'autre pied sans attendre
// la fin de la réception. Le support doit avoir repris du poids.
function followThrough(p,a,ref){
  const first=a.impulse;
  if(!first||a.swing)return;
  const {age,feet,xi,axis,left,omega,world}=ref;
  if(age>.25||p.grab||a.returning||first.foot!==a.last){
    a.impulse=null;
    return;
  }
  if(age<.055||!(p.reactions.normalLoads[first.foot]>100))return;
  const id=17-first.foot,sign=side(id);
  const gap=diff(xi,feet[first.foot]),x=dot(gap,axis),y=dot(gap,left);
  const beyond=x*Math.sign(first.along) >= (x>=0 ? .025 : .030);
  if(!beyond||sign*y<-.01||Math.abs(first.along)<20)return;

  const duration=.20,scale=Math.exp((duration+.008)*omega);
  const press=clamp(x,-.042,.045);
  const between=diff(feet[first.foot],feet[id]);
  const dx=clamp(dot(between,axis)+press+scale*(x-press),-.32,.32);
  const dy=dot(between,left)+sign*clamp(sign*y*scale+.03,.15,.36);
  begin(a,ref,id,world(dx,dy),duration,'Pas de rattrapage');
  a.impulse=null;
}

function swing(ref,s,t,pushing){
  const u=Math.min(1,t/s.duration);
  ref.free=s.id;
  ref.desired=[];ref.speed=[];ref.acc=[];
  for(let k=0;k<3;k++){
    const w=k===2?2*Math.PI:Math.PI;
    const omega=w/s.duration,phase=u*w;
    const delta=s.delta[k];
    ref.desired[k]=s.start[k]+delta*.5*(1-Math.cos(phase));
    ref.speed[k]=delta*.5*omega*Math.sin(phase);
    ref.acc[k]=u===1?0:delta*.5*omega*omega*Math.cos(phase);
  }
  ref.desired[2]+=(.025-s.start[2])*u;
  // Réévaluer l'effort en cours de vol. Un pas large dès le départ peut
  // décharger le pied porteur. Allonger la course latérale en douceur
  // seulement si la poussée persiste après les 100 premières millisecondes.
  const delay=.10;
  if(s.extra&&t>=delay){
    s.extend??=pushing;
    if(s.extend){
      const omega=Math.PI/(s.duration-delay);
      const phi=Math.min(Math.PI,omega*(t-delay));
      for(let k=0;k<2;k++){
        const half=.5*s.extra*ref.left[k];
        ref.desired[k]+=half*(1-Math.cos(phi));
        ref.speed[k]+=half*omega*Math.sin(phi);
        if(t<s.duration)ref.acc[k]+=half*omega*omega*Math.cos(phi);
      }
    }
  }
}

function trackLanding(p,a,ref){
  const s=a.swing;
  const t=ref.time-s.begin,loads=p.reactions.normalLoads;
  const load=loads[s.id]??0;
  if(sole(p,s.id)>.008&&load<1)s.clear=true;
  if(t>=s.duration+.06||(s.stop||t>=.66*s.duration)&&load>10){
    a.returned=s.phase==='Rapprochement';
    a.swing=null;a.landing=ref.time;a.support=null;a.last=s.id;
    a.pending=s.clear&&length(diff(ref.feet[s.id],s.start))>.03;
    a.reloaded=0;
    a.phase='Réception';
    return;
  }
  a.phase=s.phase;
  swing(ref,s,t,!!p.push);
  ref.stop=s.stop;
  const support=ref.feet[a.support];
  ref.cop=add(support,ref.axis,clamp(dot(diff(ref.walking?add(ref.xi,ref.beta):ref.xi,support),ref.axis),-.043,.045));
}

// Transférer le poids vers le pied avancé avant de rapprocher le second.
// Une nouvelle perturbation interrompt la préparation.
function regroup(p,a,ref){
  const {e,v,width,stagger,feet,left,world,xi,time,age}=ref;
  const loads=p.reactions.normalLoads;
  // Après un grand pas latéral, préparer le retour dès que le centre
  // de masse revient entre les pieds, sans attendre une seconde oscillation.
  const incoming=width>.36&&Math.abs(stagger)<.13&&dot(e,v)<0;
  const ready=age>.24&&loads[7]>40&&loads[10]>40&&length(e)<.04&&Math.hypot(...v)<(incoming ? .16 : .10);
  if(p.grab||p.push||a.swing)a.returning=null;
  else if(ready&&a.last&&!a.returned&&(Math.abs(width-.18)>.026||Math.abs(stagger)>.035))a.returning??=time;
  if(!a.returning)return;
  const lead=a.last,trail=17-lead;
  ref.target=add(feet[lead],world(0,-side(lead)*.045));
  // Après GetUp, des pieds décalés peuvent faire passer le point de capture
  // juste au-delà de la cible. S’il est entre la cible et le pied porteur
  // et que celui-ci a pris la charge, rapprocher le pied libre.
  const gap=diff(xi,ref.target),towardLead=side(lead)*dot(gap,left);
  const loaded=loads[lead]>250&&towardLead>0&&towardLead<.025&&Math.abs(dot(gap,ref.axis))<.020;
  if(loaded||length(gap)<.013&&loads[lead]>160){
    const move=add(diff(feet[lead],feet[trail]),left,-side(lead)*.18);
    begin(a,ref,trail,move,.23,'Rapprochement');
  }else if(time-a.returning>1.3){
    a.returning=null;a.returned=true;a.landing=time;
    // Annuler aussi la consigne et le délai déjà calculés pour cet intervalle.
    // Sinon le rattrapage peut lever le porteur au moment de l’abandon.
    ref.target=ref.neutral;ref.age=0;
  }
}

// Une cible programmée peut s'arrêter sans que le ressort soit relâché.
// Filtrer la vitesse en temps simulé pour ne pas dépendre du taux de rendu.
function handDirection(p,motion,time){
  const pos=p.grab.target;
  const delta=diff(pos,motion.hand);
  motion.hand=pos.slice();
  if(length(delta)>1e-8)motion.moved=time;
  const v=[delta[0]/p.dt,delta[1]/p.dt];
  motion.dir=add(motion.dir,diff(v,motion.dir),p.dt/.16);
  if(time-(motion.moved??-1)>.12||length(motion.dir)<.04)return null;
  return motion.dir;
}

function stopWalk(a,time){
  if(!a.motion?.active)return;
  a.motion.active=false;
  a.motion.next=null;
  a.returned=false;
  a.brake=time;
  if(a.swing?.phase==='Marche')a.swing.stop=true;
}

// Lors d'un effort continu, alterner les appuis autour de la ligne du déplacement.
function walk(p,a,ref){
  const {time,age,axis,left,world,xi,beta,effort,feet}=ref;
  const grip=p.grab,input=grip??p.push;
  if(!input){
    stopWalk(a,time);
    a.motion=null;
    return false;
  }
  if(a.motion?.input!==input){
    a.motion={input,start:time,hand:grip?.target.slice(),dir:[0,0],count:0,
      rest:grip&&diff(grip.target,ref.c)};
    a.brake=undefined;
    a.returning=null;
  }
  const motion=a.motion;
  const dir=grip ? handDirection(p,motion,time) : effort.force;
  if(!dir){
    stopWalk(a,time);
    return false;
  }
  const force=length(effort.force);
  // Les seuils de force sont indépendants du sens, y compris pour les
  // composantes obliques dont la norme est arrondie en virgule flottante.
  const strong=force>=22-1e-8;
  const delay=grip ? .65 : strong ? .05 : .16;
  if(time-motion.start<delay)return false;
  if(time<.65&&(!p.push?.held||time<.35||!motion.active&&tilt(p)>.18))return false;
  if(force<3&&(!grip||length(dir)<.06)||!grip&&force>60+1e-8)return false;

  motion.active=true;
  // Suivre également la position. Une faible erreur latérale de vitesse
  // s'accumule à chaque pas et finit sinon par tendre le ressort de côté.
  let demand=dir;
  if(grip){
    const gap=diff(diff(grip.target,ref.c),motion.rest);
    const error=add(gap,dir,-.25);
    demand=add(dir,error,.45);
  }
  const forward=unit(demand[0],demand[1]);
  const x=dot(forward,axis),y=dot(forward,left);
  const gamma=grip ? .8 : 1;
  const u=add(xi,beta,gamma);
  const firstFoot=Math.abs(y)>.05 ? (y>0 ? 10 : 7) : (a.last===10 ? 7 : 10);
  const id=motion.next??firstFoot;
  const stance=17-id,sign=side(id);
  const rate=grip ? clamp(length(demand),.10,.33) : 0;
  const stride=grip ? clamp(rate*(x<0 ? .40 : .51),.055,.128) : x<0 ? .13 : .105;
  const widen=grip ? clamp(.82*rate,.075,.19) : .14;
  const leading=sign*y>0;
  let dx=x*stride,dy=sign*(.18+Math.max(0,sign*y)*widen);
  const first=!grip&&!motion.count&&strong;
  if(first){
    dx=clamp(1.6*dot(diff(u,feet[stance]),axis),-.21,.21);
    dy=sign*(.18+clamp(.027+1.5*Math.abs(dot(diff(u,ref.mid),left)),0,.235));
  }else if(!grip&&!leading){
    // Garder une réserve d'appui si la poussée cesse pendant le transfert.
    dy-=dot(beta,left)*.55;
    dx-=dot(beta,axis)*.60*Math.abs(y);
  }
  const pitch=x<0 ? .83 : .85;
  const lateral=.36+(leading ? .03 : .20)*sign*y;
  const goal=add(feet[stance],world(pitch*dx+.005,dy*lateral));
  const error=diff(u,goal),ex=dot(error,axis),ey=dot(error,left);
  const elapsed=time-(motion.since??motion.start);
  const gate=age>.10&&p.reactions.normalLoads[stance]>45;
  const ready=Math.abs(ey)<.016&&(Math.abs(ex)<(x>=0 ? .022 : .038)||x*ex>0);
  const urgent=x<-.1&&ex<-.025&&Math.abs(ey)<.10||x>.1&&ex>.016&&Math.abs(ey)<.026;
  if(!a.swing&&(first||gate&&(ready||urgent||elapsed>.58))){
    const launch=p.push?.held&&motion.start<.60;
    // Au-delà de 35 N, raccourcir progressivement le temps en appui simple
    // au départ et en marche arrière. Une prise suit la vitesse de sa cible.
    const excess=grip ? 0 : clamp((force-35)/10,0,1);
    const firstTime=launch ? .175 : .205-.030*excess;
    const timing=first ? firstTime : x<-.1 ? .20-.017*excess : .225;
    const destination=add(feet[stance],world(dx,dy));
    let movement=diff(destination,feet[id]);
    const extend=!first&&x<0 ? clamp(ex*1.6,-.095,0) : 0;
    movement=add(movement,axis,Math.max(extend,-.27-dot(movement,axis)));
    if(!first&&!grip){
      // La cible de pression sous effort sert au transfert du poids. Le pied
      // doit aussi rester à portée du point de capture sans cet effort.
      const offset=dot(diff(xi,add(feet[id],movement)),axis);
      const limit=.065+.055*(1-Math.abs(y));
      movement=add(movement,axis,offset-clamp(offset,-limit,limit));
    }
    begin(a,ref,id,movement,timing,'Marche');
    // Un premier pas en diagonale arrière peut toucher avant que le pied
    // ait ralenti. Ajouter de la garde là où recul et écartement se combinent.
    if(first)a.swing.delta[2]+=.075*excess*Math.min(Math.max(-x,0),Math.abs(y));
    motion.next=stance;
    motion.count++;
    motion.since=time;
  }
  ref.target=add(goal,beta,-gamma);
  ref.cop=add(u,error,1.8);
  return true;
}

export class Balance extends Recovery{
  constructor(p,options={}){
    super(p);
    this.options=options;
    this.drive=new Dynamics(this);
    this.stepsTaken=this.falls=this.rises=0;
  }
  dispose(){this.drive.dispose();super.dispose()}
  refresh(points){
    super.refresh(points);
    this.state.stepsTaken=this.stepsTaken??0;
    this.state.falls=this.falls??0;
    this.state.rises=this.rises??0;
  }
  // Pendant les 380 premières ms, le maintien hérité exprime les corrections
  // de cheville et de hanche dans les axes du monde. Les projeter dans le
  // repère de départ avant saturation, sans modifier la commande historique.
  settle(){
    const {p}=this,{data:d}=p;
    const axis=this.memory.initialAxis??=unit(d.xmat[9],d.xmat[12]);
    super.control();
    if(axis[0]===1&&axis[1]===0)return;
    const {com,velocity,support,saturated}=p.balance;
    const feedback=add(diff(com,support).map(x=>200*x),velocity,80);
    const left=[-axis[1],axis[0]];
    const pitch=dot(feedback,axis)-feedback[0];
    const roll=(feedback[1]-dot(feedback,left))/Math.sqrt(.8);
    const lean=10*((axis[0]-1)*d.xmat[11]+axis[1]*d.xmat[14]);
    saturated.length=0;
    for(const {a,name,gear} of p.joints){
      const u=p.command[a];
      if(name.endsWith('ankle_y'))u.requested+=pitch;
      if(name.endsWith('ankle_x'))u.requested+=roll;
      if(name.endsWith('hip_y'))u.requested+=lean;
      u.applied=clamp(u.requested,-gear,gear);
      d.ctrl[a]=u.applied/gear;
      if(u.applied!==u.requested)saturated.push(name);
    }
  }
  fallen(c,v,mid){
    const {p,options,memory:a}=this;
    if(!p.fallen)this.falls++;
    p.fallen=true;
    a.phase=options.loading ? 'GetUp · chargement' : options.assets ? 'Chute' : 'Chute · GetUp indisponible';
    a.support=null;
    p.command=[];
    p.balance={com:c,velocity:v,support:mid,tilt:tilt(p),saturated:[]};
    if(options.assets){
      this.getup??=new BalanceGetUp(p,options.assets);
      this.getup.control();
      a.phase=this.getup.phase;
    }
  }
  control(){
    const {p}=this,{data:d,reactions:{normalLoads:loads,supportedBodies}}=p;
    const weight=(loads[7]??0)+(loads[10]??0);
    if(d.time<.38){
      this.memory.touched ||= weight>20;
      this.memory.disturbed ||= !!(p.push||p.grab);
      if(!this.memory.disturbed)return this.settle();
    }
    const c=vec(d.subtree_com,3),v=vec(d.subtree_linvel,3);
    const feet={7:origin(p,7),10:origin(p,10)};
    const mid=add(feet[7],diff(feet[10],feet[7]),.5);
    const r=d.xmat;
    if(this.getup?.done){
      p.fallen=false;
      this.getup=null;
      this.rises++;
      // GetUp peut finir en grand écart, même avec deux pieds chargés.
      // Conserver l'appui le plus chargé pour le transfert de rapprochement.
      this.memory={phase:'Station',support:null,force:[0,0,0],landing:d.time,last:loads[7]>loads[10] ? 7 : 10,
        frame:unit(r[63]+r[90],r[66]+r[93])};
    }
    const down=supportedBodies.some(b=>b!==7&&b!==10);
    if(p.fallen||d.xpos[5]<.65||r[17]<.4||down&&d.xpos[5]<.95)return this.fallen(c,v,mid);

    const a=this.memory;
    a.frame??=unit(r[9],r[12]);
    const ref=measure(p,a.frame,c,v,feet,mid);
    ref.airborne=d.time<.38&&!a.touched;
    ref.time=d.time;
    ref.age=d.time-(a.landing??-1);
    a.force=ref.effort.force;
    if(a.pending){
      a.reloaded=loads[a.last]>30?a.reloaded+p.dt:0;
      if(a.reloaded>=.05){this.stepsTaken++;a.pending=false}
      if(ref.age>.45)a.pending=false;
    }
    if(!p.grab)a.gripped=false;
    const launch=p.push?.held&&d.time<.65;
    ref.target=add(ref.neutral,ref.beta,p.grab ? -.30 : launch ? -.50 : 0);
    const walking=walk(p,a,ref);
    if(!walking){
      followThrough(p,a,ref);
      regroup(p,a,ref);
    }
    const need=p.grab&&a.gripped?length(ref.threat)>.18:ref.risk>1;
    const brake=a.brake!=null&&d.time-a.brake<1.55;
    // Garder une marge avant la bascule sur les talons ou la saturation
    // des chevilles en appui sur l’avant des pieds.
    const along=dot(ref.e,ref.axis);
    const brakeRisk=Math.hypot(along/.060,dot(ref.e,ref.left)/(.5*ref.width+.012));
    const due=brake ? ref.age>.12&&brakeRisk>1 : ref.age>.38&&need;
    if(!walking&&!a.swing&&!a.returning&&d.time>.79&&due&&weight>80){
      catchStep(a,ref,p,brake);
      a.brake=undefined;
    }
    if(!walking){
      const loaded=p.grab||p.push&&length(a.force)<=60+1e-8;
      ref.cop=add(add(ref.xi,diff(ref.xi,ref.target),1.3),ref.beta,loaded ? 1 : 0);
    }
    ref.walking=walking;
    if(a.swing)trackLanding(p,a,ref);
    else if(walking)a.phase='Préparation';
    else if(ref.age>.38)a.phase=a.returning?'Transfert':'Station';
    ref.side=a.support;
    if(!this.drive.solve(ref))a.phase='Appui indisponible';
  }
}
