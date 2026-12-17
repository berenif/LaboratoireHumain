// Rattrapage et relevage dans un seul monde MuJoCo, à 800 Hz.
import {Recovery,vec,origin,sole,tilt} from './recovery.js';
import {Dynamics,external,outerEdge,pressureHalfWidth} from './balance-dynamics.js';
import {BalanceGetUp} from './balance-getup.js';
import {followGait,gather} from './pull-gait.js';
import {clearance,groundFrame,inclineStep,rampRoom} from './terrain-walk.js';
import {abruptAngle,capturePoint,landingGuard} from './movement-state.js';
import {clearTurn,connector,coordinateTurn,lateralStep,observeTurn,planCorrection,redirectSwing,sampleCurve,transferStep} from './turn-recovery.js';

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

// Marge dans l’axe du corps, au droit du point de capture. Avec des
// appuis décalés, la ligne joignant les pieds est oblique.
function foreAft(along,across,width,stagger){
  return along-stagger*clamp(across/Math.max(.1,width),-.5,.5);
}

// Le point de capture inclut le moment cinétique autour du centre de masse.
// beta est le déplacement de pression dû à l'effort actuel, en mètres.
function measure(p,axis,c,v,feet,mid,ground){
  const left=[-axis[1],axis[0]];
  const world=(x,y)=>add([axis[0]*x,axis[1]*x],left,y);
  const level=ground?.z??0;
  const {xi,omega}=capturePoint(p,ground?[c[0],c[1],c[2]-level]:c,v),mass=p.model.body_subtreemass[1];
  const effort=external(p);
  const {force:f,point:pt}=effort;
  const beta=[0,1].map(k=>((pt[2]-level)*f[k]-(pt[k]-c[k])*f[2])/(9.81*mass));
  const neutral=add(mid,axis,.006),e=diff(xi,neutral);
  const across=diff(feet[10],feet[7]);
  const width=dot(across,left),stagger=dot(across,axis);
  const threat=add(e,beta,p.push ? .155 : 1);
  // Mesurer la marge dans le repère des pieds, même en appui décalé.
  const lat=dot(threat,left);
  const pitch=foreAft(dot(threat,axis),lat,width,stagger);
  const risk=Math.hypot(pitch/.054,lat/Math.max(.054,.34*width));
  return {axis,left,world,c,v,feet,mid,omega,xi,effort,beta,neutral,e,width,stagger,threat,lat,risk,ground};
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
  let sign=Math.abs(lat)>(hand===13||hand===16 ? .014 : .004) ? Math.sign(lat) : preferred;
  // Le milieu du pied n’est pas sa limite d’appui. Tant que la
  // pression peut contenir le point de capture, garder la jambe chargée
  // au sol et libérer l’autre, en particulier si elle porte peu.
  const margin=.5*width-Math.abs(lat);
  const loadedFoot=sign>0?10:7,loads=p.reactions.normalLoads;
  const planted=brake&&margin> -outerEdge&&loads[loadedFoot]>180
    &&(margin<.060||(loads[17-loadedFoot]??0)<125);
  if(planted)sign=-sign;
  const id=sign>0?10:7,start=feet[id],stance=feet[17-id];
  const duration=p.grab ? .215 : .195;
  const pred=add(xi,beta,p.push ? .30 : 1.65);
  const press=add(stance,axis,clamp(dot(diff(pred,stance),axis),-.042,.045));
  const aim=add(press,diff(pred,press),Math.exp((duration+.008)*omega));
  // Sur un porteur presque seul, donner du bras de levier au pied libre
  // pour reprendre du poids sans pivoter sur le bord de la semelle.
  const forward=planted?clamp((dot(diff(xi,stance),axis)-.035)/.035,0,1):0;
  const reach=p.grab||planted ? 1.35+.80*forward : 1;
  const dx=clamp((dot(diff(aim,start),axis)-.008)*reach,-.235,.24);
  const reachY=sign*dot(diff(aim,start),left)+.036;
  const pulse=p.push&&length(p.push.force)>60+1e-8;
  const span=p.grab ? .37 : pulse ? .38 : .39;
  const dy=sign*clamp(reachY,.15+.03*forward-width,span-width);
  a.gripped=!!p.grab;
  a.impulse=pulse ? {foot:id,along:dot(p.push.force,axis)} : null;
  begin(a,ref,id,world(dx,dy),duration,'Pas de rattrapage');
  a.swing.braced=planted;
  if(a.impulse)a.swing.extra=sign*clamp(width+reachY-span,0,.03);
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
  // Réévaluer le point de capture en vol. Donner au pied le temps de
  // ralentir si l’effort persiste, sans présumer la durée de la poussée.
  const delay=.10;
  if(s.extra!=null&&t>=delay&&s.extend===undefined){
    const {feet,xi,beta,axis,omega}=ref;
    const support=feet[17-s.id],future=add(xi,beta,.30);
    const pressure=add(support,axis,clamp(dot(diff(future,support),axis),-.042,.045));
    const aim=add(pressure,diff(future,pressure),Math.exp((s.duration-t)*omega));
    const gap=dot(diff(aim,add(s.start,s.delta)),axis);
    const sign=Math.sign(dot(beta,axis));
    const room=Math.max(0,.235-sign*dot(s.delta,axis));
    const extra=sign*clamp(.42*sign*gap,0,Math.min(.048,room));
    s.extend=pushing ? ref.world(extra,s.extra) : null;
  }
  if(s.extend){
    const omega=Math.PI/(s.duration-delay);
    const phi=Math.min(Math.PI,omega*(t-delay));
    for(let k=0;k<2;k++){
      const half=.5*s.extend[k];
      ref.desired[k]+=half*(1-Math.cos(phi));
      ref.speed[k]+=half*omega*Math.sin(phi);
      if(t<s.duration)ref.acc[k]+=half*omega*omega*Math.cos(phi);
    }
  }
}

// Recalculer le point d’arrivée en fonction du porteur et du mouvement
// réels. La correction ne peut commencer qu’une fois le pied dégagé.
// La garder en fin de vol pour que le pied puisse freiner avant le contact.
function steer(ref,s,t,support){
  const {axis,left,xi,beta,omega,world}=ref;
  const remaining=Math.max(0,s.duration-t);
  s.heading??=ref.heading;
  if(!s.clear||remaining>landingGuard){
    let u=add(xi,beta,.8);
    if(ref.growth)u=add(u,ref.heading,ref.growth);
    const delta=diff(u,support);
    const pressure=add(support,axis,clamp(dot(delta,axis),-.043,.045));
    const forecast=add(pressure,diff(u,pressure),Math.exp(remaining*omega));
    if(!s.clear||!s.expected){
      s.expected=forecast;
      return;
    }
    const sign=side(s.id),shift=diff(forecast,s.expected);
    // Un virage vers la jambe libre demande plus d’espace. Respecter
    // l’écartement minimal des pieds et la portée latérale de la hanche.
    const change=diff(ref.heading,s.heading);
    const turn=clamp((sign*dot(change,left)-.025)/.22,0,1);
    let x=clamp(.30*dot(shift,axis),-.025,.025)+.024*dot(change,axis);
    let y=clamp(.30*dot(shift,left),-.025,.025)+sign*.088*turn;
    if(ref.growth){
      // Sous un effort croissant, le point de capture peut sortir du
      // prochain appui pendant le vol. Ne prolonger que dans le sens
      // de cette croissance, dans la limite de 9 cm et de la hanche.
      const ahead=diff(forecast,add(s.start,s.delta));
      const facing=dot(ref.heading,axis),outward=sign*dot(ref.heading,left);
      const reach=amount=>clamp(3.2*amount*ref.growth,0,.09);
      const direction=Math.sign(facing);
      const forward=clamp(direction*dot(ahead,axis),0,reach(Math.abs(facing)));
      const lateral=clamp(sign*dot(ahead,left)+ref.growth,0,reach(outward));
      if(forward>0)x=direction*Math.max(direction*x,.7*forward);
      if(lateral>0)y=sign*Math.max(sign*y,lateral);
    }
    const gap=dot(diff(add(s.start,s.delta),support),left)*sign;
    s.correction=world(x,sign*clamp(sign*y,Math.min(0,.15-gap),Math.max(0,.39-gap)));
  }
  if(s.correction)for(let k=0;k<2;k++)ref.desired[k]+=s.correction[k];
}

// Décalage du point le plus bas des deux capsules par rapport à la cheville,
// dans les axes du monde. Recalculer ce point quand la semelle bascule.
function soleOffset(p,id,foot){
  const {model:m,data:d}=p;
  let z=Infinity,x=0,y=0;
  for(let i=m.body_geomadr[id];i<m.body_geomadr[id]+m.body_geomnum[id];i++){
    const j=9*i,k=3*i;
    const h=m.geom_size[k+1]*(d.geom_xmat[j+8]>0?-1:1);
    const low=d.geom_xpos[k+2]+d.geom_xmat[j+8]*h-m.geom_size[k]-foot[2];
    if(low<z){
      z=low;
      x=d.geom_xpos[k]+d.geom_xmat[j+2]*h-foot[0];
      y=d.geom_xpos[k+1]+d.geom_xmat[j+5]*h-foot[1];
    }
  }
  return [x,y,z];
}

function rolling(p,id,foot){
  const [x,y,z]=soleOffset(p,id,foot);
  const [wx,wy,wz]=vec(p.data.cvel,6*id);
  return [wy*z-wz*y,wz*x-wx*z];
}

function approach(p,s,ref,t){
  const left=s.duration-t;
  if(!s.clear||!s.approach&&left<.060)return;
  // Lors d’un grand écart à vitesse élevée, la hanche ne dispose plus
  // de la marge nécessaire pour accélérer puis freiner sur le même pas.
  const outward=side(s.id)*dot(s.delta,ref.left)/s.duration;
  if(outward>.80||outward< -1.10)return;
  ref.nominal=[ref.desired,ref.speed,ref.acc];
  ref.desired=ref.desired.slice();
  ref.speed=ref.speed.slice();
  ref.acc=ref.acc.slice();

  // Une cheville en flexion peut amener la pointe au sol avant le freinage.
  // Restituer une partie de la garde perdue puis la relâcher à la descente.
  const loss=ref.feet[s.id][2]-.027-sole(p,s.id);
  const buffer=clamp(loss-.004,0,.032);
  const descent=clamp((.55*s.duration-left)/.02,0,1)*clamp((left-.004)/.028,0,1);
  ref.desired[2]+=.60*buffer*descent;

  // Réserver plus de temps au ralentissement quand la durée du pas le permet.
  const lead=.011+.007*clamp((s.duration-.185)/.015,0,1);
  if(s.approach){
    const a=s.approach,near=t>=a.t+a.h;
    const h=near?lead:a.h;
    const u=clamp((t-a.t-(near?a.h:0))/h,0,1);
    for(let k=0;k<2;k++){
      [ref.desired[k],ref.speed[k],ref.acc[k]]=sampleCurve(near?a.settle[k]:a.path[k],u,h);
    }
    if(left<=landingGuard){
      // Le but est fixé. Si la pointe ou le talon arrive en avance,
      // amortir le mouvement réel au ras du sol sans décaler le but.
      if(left>0){
        const foot=ref.feet[s.id],offset=soleOffset(p,s.id,foot);
        if(foot[2]+offset[2]-(ref.ground?.[s.id].z??0)<.010)ref.touch=foot.map((x,k)=>x+offset[k]);
      }
      return;
    }
  }
  // Jusqu’à la dernière correction de direction, rejoindre le nouveau
  // but sans rupture de commande. Annuler la vitesse due à la rotation
  // de la semelle, puis revenir au repos si le contact se fait attendre.
  const h=left-lead;
  const spin=rolling(p,s.id,ref.feet[s.id]);
  const desired=ref.world(clamp(-dot(spin,ref.axis),-.06,.06),clamp(-dot(spin,ref.left),-.06,.06));
  const goal=add(add(s.start,s.delta),s.correction??[0,0]);
  const path=goal.map((x,k)=>connector(ref.desired[k],ref.speed[k],ref.acc[k],x,desired[k],h));
  const settle=goal.map((x,k)=>connector(x,desired[k],0,x,0,lead));
  s.approach={t,h,path,settle};
}

// Freiner la remontée de la semelle entière. En double appui, anticiper
// le rebond jusqu’à 5 ms pour laisser la nouvelle jambe prendre la charge.
// Un pivot qui garde un point au sol reste possible.
function supportRise(p,ref,track,id,margin){
  const z=clearance(p,id),rise=Math.max(0,z-(track.z??z));
  track.z=z;
  ref.guarded=id;
  const ahead=2+(ref.free?1:2)*ref.room;
  ref.tip=clamp((z+margin+ahead*rise)/(p.dt*p.dt),0,45+30*ref.room);
}

function trackLanding(p,a,ref){
  const s=a.swing;
  const t=ref.time-s.begin,loads=p.reactions.normalLoads;
  const load=loads[s.id]??0;
  if(clearance(p,s.id)>.008&&load<1)s.clear=true;
  if(t>=s.duration+.06||(s.stop||t>=.66*s.duration)&&load>10){
    a.braced=s.braced;
    a.returned=s.phase==='Rapprochement';
    a.swing=null;a.landing=ref.time;a.support=null;a.last=s.id;
    a.pending=s.clear&&length(diff(ref.feet[s.id],s.start))>.03;
    a.reloaded=0;
    a.phase='Réception';
    if(a.adaptive&&transferStep(p,a,ref,load))trackLanding(p,a,ref);
    return;
  }
  a.phase=s.phase;
  swing(ref,s,t,!!p.push);
  ref.impulse=s.extra!=null;
  ref.stop=s.stop;
  const support=ref.feet[a.support];
  if(ref.walking&&s.phase==='Marche'){
    supportRise(p,ref,s,a.support,.00004);
    ref.unload=clamp(1-(loads[a.support]??0)/200,0,1);
  }
  if(!ref.walking||s.stop||load>0)s.approach=null;
  ref.cop=add(support,ref.axis,clamp(dot(diff(ref.walking?add(ref.xi,ref.beta):ref.xi,support),ref.axis),-.043,.045));
  if(ref.walking&&!s.stop){
    if(a.adaptive)redirectSwing(p,ref,s,t);
    else steer(ref,s,t,support);
    if(!load&&s.phase==='Marche')approach(p,s,ref,t);
    if(a.adaptive)lateralStep(p,a.adaptive,ref,s,t);
  }
  inclineStep(ref,s,t);
}

// Transférer le poids vers le pied avancé avant de rapprocher le second.
// Une nouvelle perturbation interrompt la préparation.
function regroup(p,a,ref){
  const {e,v,width,stagger,feet,left,world,xi,time,age}=ref;
  const loads=p.reactions.normalLoads;
  // Après un grand pas latéral, préparer le retour dès que le centre
  // de masse revient entre les pieds, sans attendre une seconde oscillation.
  const incoming=width>.36&&Math.abs(stagger)<.13&&dot(e,v)<0;
  const ready=age>.24&&loads[7]>40&&loads[10]>40&&length(e)<(a.straddle ? .025:.04)&&Math.hypot(...v)<(incoming ? .16 : .10);
  // Si la nouvelle jambe porte déjà le corps, ramener l’autre pied
  // directement au lieu de renvoyer le poids vers le milieu de l’écart.
  const lead=a.last;
  if(!lead)return;
  const trail=17-lead;
  const ahead=diff(feet[lead],xi);
  const inward=side(lead)*dot(ahead,left);
  // Tester la position du point de capture sur toute la largeur utile
  // avant de décider de soulever un pied qui porte encore le corps.
  const near=age>.22&&width>.31&&Math.abs(stagger)<.13&&loads[lead]>250
    &&inward>0&&inward<.115&&Math.abs(dot(ahead,ref.axis))<.055&&Math.hypot(...v)<.24;
  if(p.grab&&!(a.straddle&&p.grab.pace)||p.push||a.swing)a.returning=null;
  else if((ready||near)&&!a.returned&&!a.returning){
    // L’appui est déjà confortable. Une dérive lente de quelques dixièmes
    // de millimètre pendant le repos ne doit pas relancer un transfert.
    if(Math.abs(width-.18)<=.026&&Math.abs(stagger)<=.035)a.returned=true;
    else a.returning=time;
  }
  if(!a.returning)return;
  ref.target=add(feet[lead],a.straddle?world(.045,-side(lead)*.023):world(0,-side(lead)*.045));
  // Après GetUp, des pieds décalés peuvent faire passer le point de capture
  // juste au-delà de la cible. S’il est entre la cible et le pied porteur
  // et que celui-ci a pris la charge, rapprocher le pied libre.
  const gap=diff(xi,ref.target),towardLead=side(lead)*dot(gap,left);
  const loaded=loads[lead]>250&&towardLead>0&&towardLead<.025&&Math.abs(dot(gap,ref.axis))<.020;
  const supported=near&&Math.abs(dot(gap,ref.axis))<.03&&inward<.078;
  if(loaded||supported||length(gap)<.013&&loads[lead]>160){
    if(a.straddle)return gather(a,ref,lead);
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
  if(a.swing?.phase==='Marche'){a.swing.stop=true;a.swing.approach=null}
}

// Estimer la variation du déplacement de pression dès que l’effort
// commence à tourner ou à grandir. Le filtrage se fait à 800 Hz même
// quand le pointeur n’émet que quelques positions par seconde.
function anticipate(motion,ref,force,dt,u){
  const {heading,beta}=ref;
  const previous=motion.heading??heading;
  const angle=Math.atan2(previous[0]*heading[1]-previous[1]*heading[0],dot(previous,heading));
  const delta=force-(motion.level??force);
  motion.heading=heading;
  motion.level=force;
  // Une rupture franche n’indique pas que la rotation va se poursuivre.
  const smooth=(last=0,change)=>last+(change/dt-last)*(dt/.07);
  motion.spin=Math.abs(angle)<abruptAngle?smooth(motion.spin,angle):0;
  motion.rise=Math.abs(delta)<6?smooth(motion.rise,delta):0;
  if(Math.abs(motion.spin)>.01){
    const turn=clamp(.16*motion.spin,-.4,.4);
    u=add(u,[-beta[1],beta[0]],turn);
  }
  if(motion.rise>1){
    ref.growth=Math.min(.060,.24*motion.rise*length(beta)/force);
    u=add(u,heading,ref.growth);
  }
  return u;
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
    a.motion={input,start:time,hand:grip?.target.slice(),dir:[0,0],fromAir:ref.preload,
      rest:grip&&diff(grip.target,ref.c)};
    if(!grip?.pace)a.brake=undefined;
    a.braced=false;
    a.returning=null;
  }
  const motion=a.motion;
  const dir=grip?.pace ? null : grip ? handDirection(p,motion,time) : effort.force;
  if(!dir){
    stopWalk(a,time);
    return false;
  }
  const force=length(effort.force);
  // Les seuils de force sont indépendants du sens, y compris pour les
  // composantes obliques dont la norme est arrondie en virgule flottante.
  const strong=force>=22-1e-8;
  // Si la poussée exige déjà une pression au-delà du milieu du
  // pied extérieur, tenir compte du transfert en cours. Un centre de
  // masse décalé dans ce sens laisse moins de temps pour ouvrir le pas.
  const offset=dot(beta,left);
  const bias=dot(diff(ref.c,ref.mid),left)*Math.sign(offset);
  const opening=clamp((Math.abs(offset)-.5*ref.width)/.040,0,1);
  const readyTime=.05-opening*clamp((bias-.004)*4,0,.044);
  const delay=grip ? .65 : strong ? readyTime : .16;
  if(time-motion.start<delay)return false;
  if(time<.65&&(!p.push?.held||time<.35||!motion.active&&tilt(p)>.18))return false;
  if(force<3&&(!grip||length(dir)<.06)||!grip&&force>60+1e-8)return false;

  // Le délai de détection d’une traction n’est pas un transfert de poids.
  // Démarrer l’attente du premier appui lorsque la direction est connue.
  if(!motion.active)motion.since=time;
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
  ref.heading=unit(dir[0],dir[1]);
  const x=dot(forward,axis),y=dot(forward,left);
  const gamma=grip ? .8 : 1;
  let u=add(xi,beta,gamma);
  if(!grip&&!a.swing&&rampRoom(ref,forward)<.42){
    ref.room=1;
    ref.target=add(ref.neutral,beta,-.38);
    ref.cop=add(u,diff(xi,ref.target),1.5);
    return true;
  }
  if(!grip&&p.push.held)u=anticipate(motion,ref,force,p.dt,u);
  const correction=planCorrection(p,a,ref);
  if(correction?.ready){
    const {id,delta,duration}=correction;
    begin(a,ref,id,delta,duration,'Marche');
    a.swing.stride=true;
    if(a.adaptive.lateral)a.swing.delta[2]=.033;
    motion.next=17-id;
    motion.since=time;
  }
  // Au départ presque axial, libérer la jambe déjà allégée. Une vraie
  // composante latérale prime pour pouvoir élargir le polygone d’appui.
  const body=a.body;
  const light=body?.ease>.20&&Math.abs(body.load)>.06 ? (body.load>0 ? 7 : 10) : null;
  const firstFoot=Math.abs(y)>.05 ? (y>0 ? 10 : 7) : light??(a.last===10 ? 7 : 10);
  // Une réception déjà large remplit le rôle du premier appui latéral.
  // Garder le pied avancé et transférer le poids avant de lever l’autre.
  if(motion.fromAir&&!motion.next&&ref.width>.22)motion.next=17-firstFoot;
  const id=motion.next??firstFoot;
  const stance=17-id,sign=side(id);
  const rate=grip ? clamp(length(demand),.10,.33) : 0;
  // Sous un faible effort, la cheville absorbe une part du déséquilibre.
  // Ajuster l’amplitude au déplacement de pression dû à la force réelle.
  // Dans une descente, un transfert trop lent laisse le corps pivoter
  // au-delà du bord latéral de la semelle avant la pose du pied libre.
  const downhill=(ref.ground?.[stance].angle??0)*forward[0]<0;
  const reserve=grip ? 0 : clamp(1-length(beta)/.080,0,downhill ? .24:1);
  const stride=grip ? clamp(rate*(x<0 ? .40 : .51),.055,.128) :
    (x<0 ? .13 : .105)*(1-.52*reserve);
  const widen=grip ? clamp(.82*rate,.075,.19) : .14*(1-.50*reserve);
  const leading=sign*y>0;
  let dx=x*stride,dy=sign*(.18+Math.max(0,sign*y)*widen);
  const first=!grip&&!motion.next&&strong;
  if(first){
    dx=clamp(1.6*dot(diff(u,feet[stance]),axis),-.21,.21);
    dy=sign*(.18+clamp(.027+1.5*Math.abs(dot(diff(u,ref.mid),left)),0,.203));
  }else if(!grip&&!leading){
    // Garder une réserve d'appui si la poussée cesse pendant le transfert.
    dy-=dot(beta,left)*.55;
    dx-=dot(beta,axis)*.60*Math.abs(y);
  }
  const pitch=x<0 ? .83 : .85;
  const lateral=.36+(leading ? .03 : .20)*sign*y;
  const goal=add(feet[stance],world(pitch*dx+.005,dy*lateral));
  const error=diff(u,goal),ex=dot(error,axis),ey=dot(error,left);
  const elapsed=time-motion.since;
  const gate=age>.10&&p.reactions.normalLoads[stance]>45;
  const ready=Math.abs(ey)<.016&&(Math.abs(ex)<(x>=0 ? .022 : .038)||x*ex>0);
  const urgent=x<-.1&&ex<-.025&&Math.abs(ey)<.10||x>.1&&ex>.016&&Math.abs(ey)<.026;
  if(!a.swing&&!correction&&(first||gate&&(ready||urgent||elapsed>.58))){
    const launch=p.push?.held&&motion.start<.60;
    // Au-delà de 35 N, raccourcir progressivement le temps en appui simple
    // au départ et en marche arrière. Une prise suit la vitesse de sa cible.
    const excess=grip ? 0 : clamp((force-35)/10,0,1);
    // Une ouverture rapide sollicite fortement les hanches. Donner un
    // peu plus de temps et de garde pour charger la nouvelle jambe sans
    // décoller le porteur. En reculant, la pointe limite déjà la garde.
    const wide=first&&!launch ? excess*clamp((Math.abs(dy)-.32)/.04,0,1) : 0;
    const advance=clamp((Math.hypot(Math.max(0,dx),Math.abs(dy)-.18)-.205)/.025,0,1);
    const firstTime=launch ? .175 : .205-.030*excess+(.008+.015*advance)*wide;
    if(wide)dy+=sign*wide*opening*clamp(bias-.004,0,.008);
    const timing=first ? firstTime : (x<-.1 ? .20-.017*excess : .225)+.025*reserve;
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
    // Garder de la marge au sol en fonction de la distance à parcourir.
    // Au départ, le risque de contact précoce est en diagonale arrière.
    if(!first)a.swing.delta[2]+=Math.min(.012,.025*length(movement));
    else{
      const backward=clamp(-x/.45,0,1);
      const diagonal=Math.min(Math.max(-x,0),Math.abs(y));
      a.swing.delta[2]+=(.005-.015*backward)*wide+.075*excess*diagonal;
    }
    a.swing.stride=!!motion.next;
    motion.next=stance;
    motion.since=time;
  }
  // Près de la portée latérale des hanches, contrarier le pivot du pied
  // ou le transfert de charge peut empêcher la jambe suivante de se poser.
  // Revenir progressivement au maintien d’origine, dès l’ouverture du pas
  // et jusqu’au rapprochement des pieds.
  const s=a.swing;
  const span=s?side(s.id)*dot(diff(add(s.start,s.delta),feet[a.support]),left):ref.width;
  ref.room=clamp((.37-Math.max(span,ref.width))/.04,0,1);
  ref.target=add(goal,beta,-gamma);
  ref.cop=add(u,error,1.8);
  if(a.adaptive){
    ref.target=xi;
    ref.cop=diff(u,a.adaptive.residual);
  }
  // Le pied posé peut rouler de la pointe au talon avant la pleine
  // charge. Freiner une séparation imminente pendant le double appui.
  if(!a.swing&&a.last&&age<.10)supportRise(p,ref,motion,a.last,.00006);
  else motion.z=null;
  if(!a.swing&&a.last&&age<.25){
    // Quand le point de capture sous effort revient entre les pieds,
    // ramener la pression vers le nouvel appui au lieu de demander au
    // porteur de la déplacer au-delà de son bord externe.
    const support=feet[17-a.last],sign=side(a.last);
    const inside=sign*dot(diff(u,support),left);
    const wanted=sign*dot(diff(ref.cop,support),left);
    const transfer=clamp(inside/.020,0,1)*clamp(.006-wanted,0,.15);
    ref.cop=add(ref.cop,left,sign*transfer);
  }
  return true;
}

// Une fois le poids repris par les deux pieds, soulager progressivement
// la jambe la plus sollicitée. L’intégrale de la différence de charge
// détermine le changement de côté, y compris si un effort l’interrompt.
function posture(p,a,ref){
  const {axis,left,e,v,stagger,feet,effort}=ref,dt=p.dt;
  const loads=p.reactions.normalLoads;
  const l=loads[10]??0,r=loads[7]??0;
  const body=a.body??={ease:0,rest:0,burden:0,bias:1,load:0,separation:stagger,pace:0};
  const calm=!p.push&&!p.grab&&!a.swing&&!a.returning&&l>100&&r>100&&length(e)<.027&&Math.hypot(...v)<.026;
  const share=(l-r)/Math.max(100,l+r);
  body.load+=(share-body.load)*dt/.084;
  body.ease+=((calm?1:0)-body.ease)*dt/(calm ? .40 : .08);
  if(calm){
    body.burden=clamp(body.burden+body.load*dt,-.21,.21);
    if(body.burden*body.bias>.20)body.bias=-body.bias;
  }else body.burden*=1-dt/.40;
  body.rest+=(body.ease*body.bias-body.rest)*dt/(calm ? .70 : .085);
  const base=diff(feet[10],feet[7]);
  ref.target=add(ref.target,base,.010*body.rest/Math.max(.15,length(base)));

  // Distinguer une perte d’équilibre de la vitesse déjà acquise en marche.
  // Les bras compensent le décalage des pieds et sa variation mesurée.
  const x=dot(e,axis),y=dot(e,left);
  const vx=dot(v,axis),vy=dot(v,left);
  const push=dot(effort.force,axis),side=dot(effort.force,left);
  body.pace+=((a.motion?.active ? vx : 0)-body.pace)*dt/.26;
  const bend=clamp(4*Math.abs(x)+2*Math.abs(y)+.55*length(v),0,1);
  const front=clamp(1.40*x+.46*(vx-body.pace)+.001*push,-.22,.24);
  const across=clamp(1.20*y+.36*vy+.001*side,-.23,.23);
  body.separation+=(stagger-body.separation)*dt/.050;
  // Filtré sur 50 ms, le retard du décalage donne le sens et l’amplitude
  // de l’avancée. Le bras opposé accompagne cette jambe, même en reculant.
  const lead=clamp(1.10*stagger+3.6*(stagger-body.separation),-.32,.32);
  const roll=.027*body.load+.019*body.rest-.18*across;
  const lean=.050+.027*(1-body.ease)-.18*front;
  const arms=[];
  for(const sign of [-1,1]){
    const id=sign>0 ? 14 : 11;
    const held=p.grab&&p.grab.body>=id&&p.grab.body<=id+2;
    const reach=held ? clamp(.004*push,-.22,.22) : front-sign*lead;
    const spread=held ? clamp(.003*sign*side,-.04,.22)
      : .16*bend+.10*Math.abs(body.load)+Math.abs(across)+.65*sign*across;
    const flex=held ? .005*length(effort.force) : .24*bend+.28*Math.max(0,reach);
    const q=[-sign*(.65-.41*reach-spread),-sign*(-.64+.85*reach-.32*spread),-1.30+flex];
    if(held){
      // Si la main est déjà haute à la prise, préserver la configuration
      // saisie au lieu de tirer sur le ressort en rabattant le bras.
      const index=sign>0 ? 18 : 15;
      const arm=a.motion.arm??=q.map((_,k)=>p.data.qpos[p.joints[index+k].q]);
      const dz=a.motion.handHeight??=p.data.xpos[3*(id+2)+2]-p.data.xpos[3*id+2];
      const high=clamp((dz+.46)/.43,0,1);
      const give=[sign*(.41*reach+spread),-sign*(.85*reach-.32*spread),flex];
      for(let k=0;k<3;k++)q[k]+=high*(arm[k]+.5*give[k]-q[k]);
    }
    arms.push(...q);
  }
  ref.posture={arms,lean,roll,twist:.20*lead,knee:-.44+.065*body.ease,rest:body.ease};
}

export const adaptiveRecoveryDefault=true;

export class Balance extends Recovery{
  constructor(p,options={}){
    super(p);
    this.options=options;
    this.generation=p.resets;
    this.drive=new Dynamics(this);
    this.stepsTaken=this.falls=this.rises=0;
  }
  dispose(){clearTurn(this.memory);this.drive.dispose();super.dispose()}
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
    // Une trajectoire en vol appartient au pas en cours. GetUp repart
    // de l’état physique à la chute, sans cible de marche à reprendre.
    a.support=a.swing=a.motion=a.gait=a.adaptive=null;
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
    // L’atelier peut changer ce réglage entre deux efforts sans recréer le contrôleur.
    const {adaptiveRecovery=adaptiveRecoveryDefault}=this.options;
    // L’atelier recrée le contrôleur à chaque remise à zéro. Couvrir aussi
    // le cas d’un appel direct à Physics.reset() entre deux commandes.
    if(this.generation!==p.resets){
      this.generation=p.resets;
      if(adaptiveRecovery)this.memory={phase:'Station',support:null,force:[0,0,0],loss:0};
    }
    if(this.memory.adaptive&&!p.push)clearTurn(this.memory);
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
    const ref=measure(p,a.frame,c,v,feet,mid,groundFrame(p,a,feet,c,v));
    ref.airborne=d.time<.38&&!a.touched;
    ref.preload=ref.airborne&&p.push?.held&&length(ref.effort.force)<=60+1e-8;
    ref.time=d.time;
    ref.age=d.time-(a.landing??-1);
    if(adaptiveRecovery){
      // L’essai de sensibilité peut fermer la fenêtre plus tôt. Conserver
      // le seuil historique comme protection minimale dans tous les cas.
      const guard=this.options.recoveryGuardS;
      ref.guardS=Number.isFinite(guard)?Math.max(landingGuard,guard):landingGuard;
      observeTurn(p,a,ref);
    }else if(a.adaptive)clearTurn(a);
    a.force=adaptiveRecovery?ref.effort.force.slice():ref.effort.force;
    if(a.pending){
      a.reloaded=loads[a.last]>30?a.reloaded+p.dt:0;
      if(a.reloaded>=.05){this.stepsTaken++;a.pending=false}
      if(ref.age>.45)a.pending=false;
    }
    if((p.grab?.pace||a.gait||ref.ground&&p.push?.held)&&followGait(p,a,ref)){
      if(!this.drive.solve(ref))a.phase='Appui indisponible';
      return;
    }
    if(!p.grab)a.gripped=false;
    const launch=p.push?.held&&d.time<.65;
    const fromAir=ref.preload||(a.motion?.fromAir&&a.motion.input===p.push);
    const shift=p.grab ? .30 : !launch ? 0 : fromAir ? .25 : .50;
    ref.target=add(ref.neutral,ref.beta,-shift);
    const walking=walk(p,a,ref);
    if(!walking){
      followThrough(p,a,ref);
      regroup(p,a,ref);
    }
    const need=p.grab&&a.gripped?length(ref.threat)>.18:ref.risk>1;
    const brake=a.brake!=null&&d.time-a.brake<1.55;
    // Garder une marge avant la bascule sur les talons ou la saturation
    // des chevilles en appui sur l’avant des pieds.
    const lat=dot(ref.e,ref.left);
    const along=foreAft(dot(ref.e,ref.axis),lat,ref.width,ref.stagger);
    const brakeRisk=Math.hypot(along/(along>0 ? .055 : .060),lat/(.5*ref.width+pressureHalfWidth));
    // La première réaction disponible au lâcher correspond encore à
    // l’effort précédent. Laisser la charge se répartir, puis réagir
    // avant que la cheville en butée ne fasse pivoter le pied délesté.
    const brakingStep=d.time>a.brake&&ref.age>.060&&brakeRisk>1;
    // Si le pied libre a repris du poids et que le corps dépasse encore
    // les chevilles, lui confier l’appui avant que l’autre pied pivote.
    const relay=a.braced&&a.reloaded>=.05&&ref.age>.12&&loads[a.last]>55&&Math.abs(along)>.055;
    // Sur un appui contraint, utiliser la longueur utile de la semelle
    // avant de risquer un pas de rattrapage sur une arête.
    const stable=ref.ground&&(a.straddle||a.returned)&&!p.grab&&!p.push&&loads[7]>30&&loads[10]>30
      &&along>-.055&&along<.105&&Math.abs(lat)<.5*ref.width+pressureHalfWidth;
    const due=brake ? brakingStep : (relay||ref.age>.38)&&need&&!stable;
    if(!walking&&!a.gait&&!a.swing&&!a.returning&&d.time>.79&&due&&weight>80){
      catchStep(a,ref,p,brake);
      a.brake=undefined;
    }
    posture(p,a,ref);
    if(a.adaptive)coordinateTurn(p,a,ref);
    if(!walking){
      const loaded=p.grab||p.push&&length(a.force)<=60+1e-8;
      ref.cop=add(add(ref.xi,diff(ref.xi,ref.target),1.3),ref.beta,loaded ? 1 : 0);
    }
    ref.striding=a.swing?.stride;
    ref.walking=walking;
    if(a.swing)trackLanding(p,a,ref);
    else if(walking)a.phase='Préparation';
    else if(ref.age>.38)a.phase=a.returning?'Transfert':'Station';
    ref.side=a.support;
    let ok=this.drive.solve(ref);
    if(!ok&&ref.nominal){
      // Le prochain raccord doit repartir de la commande réellement
      // suivie, sans prolonger la courbe que le solveur a refusée.
      a.swing.approach=null;
      delete ref.touch;
      [ref.desired,ref.speed,ref.acc]=ref.nominal;
      inclineStep(ref,a.swing,ref.time-a.swing.begin);
      ok=this.drive.solve(ref);
      p.balance.retried=true;
    }
    if(!ok)a.phase='Appui indisponible';
  }
}
