// Rattrapage sous une poussée qui change brutalement de cap.
// Les entrées sont la pose, le dernier contact résolu et l’effort au torse.
// Les sorties sont des objectifs pour les 21 moteurs du solveur habituel.
import {origin,sole} from './recovery.js';
import {landingGuard,supportOf,turnAngle} from './movement-state.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1]];
const diff=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=v=>Math.hypot(v[0],v[1]);
const bound=(v,limit)=>v.map(x=>x*Math.min(1,limit/Math.max(1e-10,length(v))));
const side=id=>id===10?1:-1;
const goal=s=>add(add(s.start,s.delta),s.correction??[0,0]);
const loadThreshold=30,deadband=.004,stepLimit=4;

// Écart à la zone de pression utilisable. Interpoler le décalage des
// chevilles, même si les pieds ne sont pas sur une ligne transversale.
export function placementError(ref,u,feet=ref.feet){
 const {axis,left,world}=ref;
 const span=diff(feet[10],feet[7]),width=Math.max(.10,dot(span,left));
 const from=diff(u,feet[7]),y=dot(from,left);
 const x=dot(from,axis)-dot(span,axis)*clamp(y/width,0,1);
 return world(x-clamp(x,-.045,.085),y-clamp(y,-.012,width+.012));
}

function supportPressure(ref,id){
 const {axis,left,world,feet,xi,beta}=ref;
 const offset=diff(add(xi,beta),feet[id]);
 const x=clamp(dot(offset,axis),-.05,.085);
 const y=clamp(side(id)*dot(offset,left),0,.017);
 return add(feet[id],world(x,side(id)*y));
}

// Pendule à la hauteur mesurée. Prolonger seulement l’effort présent,
// sans supposer de prochain cap ni d’heure de lâcher.
function forecast(ref,id,remaining){
 const pressure=supportPressure(ref,17-id);
 const gain=Math.exp(ref.omega*Math.max(0,remaining-.015));
 return add(pressure,diff(add(ref.xi,ref.beta),pressure),gain);
}

function residual(ref,s){
 const u=add(ref.xi,ref.beta);
 if(!s)return placementError(ref,u);
 const when=s.duration-(ref.time-s.begin);
 return placementError(ref,forecast(ref,s.id,when),{...ref.feet,[s.id]:goal(s)});
}

// La pose engagée peut encore finir après le lâcher. Ne pas transmettre
// le raccord ni la consigne de relais à un effort ultérieur.
export function clearTurn(a){
 if(a.swing?.redirect)a.swing.redirect=null;
 a.adaptive=null;
}

// État borné à quatre pas correctifs et moins d’une seconde. Ne pas importer
// l’observateur, qui peut être absent ou n’avoir commencé qu’en cours de geste.
export function observeTurn(p,a,ref){
 const f=ref.effort.force,s=a.swing,force=length(f);
 if(!p.push?.held||p.grab||p.push.body!==1||a.motion?.input!==p.push||!a.motion.active||
    force<20||force>60+1e-8||ref.c[2]<.64||length(ref.e)>.48||s&&s.phase!=='Marche'){
  clearTurn(a);
  return;
 }
 const change=turnAngle(a.force,f);
 const guard=ref.guardS??landingGuard;
 if(Math.abs(change)>.55&&length(a.force)>=20){
  const error=residual(ref,s);
  const delta=diff(f,a.force);
  const phase=s?(s.duration-(ref.time-s.begin)>guard?'early':'late'):
   supportOf(p.reactions.normalLoads)==='double'?'double':'unplanned';
  // Sur les appuis, laisser le transfert habituel absorber les petits
  // défauts longitudinaux. Si le mannequin avance à peine ou si la
  // seconde semelle n’a pas encore repris sa charge, garder la marge
  // de l’avant-pied avant de redemander un départ.
  const allowance=phase==='unplanned'||length(ref.v)<.06 ? .085 : .030;
  const transfer=!s&&Math.abs(dot(error,ref.left))<=deadband&&Math.abs(dot(error,ref.axis))<allowance;
  const sideShift=dot(ref.beta,ref.left),towards=sideShift>0?10:7;
  const inside=length(error)<=deadband;
  const offset=side(towards)*dot(diff(add(ref.xi,ref.beta),ref.mid),ref.left);
  // Si la pression reste entre les semelles, un changement du pied de
  // départ peut suffire. Ouvrir le pas ou, jambes déjà écartées, ramener
  // le pied arrière. La marche garde ses propres conditions de départ.
  if(!s&&inside&&Math.abs(sideShift)>.04&&offset>ref.width/3)a.motion.next=ref.width>.26?17-towards:towards;
  // Une poussée vers le porteur peut masquer un écart pendant le vol.
  // Confirmer le transfert à la réception avant de conclure à la stabilité.
  const onStance=phase==='early'&&inside&&offset>.080&&side(s.id)*sideShift<-.065;
  // Un deuxième virage peut arriver pendant le raccord du même pas.
  // Garder la courbe actuelle jusqu’à la construction de la suivante.
  if(s?.redirect)s.redirect.revise=phase==='early';
  const correct=!!s?.redirect||onStance||!transfer&&!inside;
  a.adaptive=correct?{direction:delta.map(x=>x/length(delta)),phase,onStance,
   start:ref.time,steps:0,residual:bound(error,.3),pending:null,lateral:false}:null;
 }
 const r=a.adaptive;
 if(!r)return;
 r.residual=bound(residual(ref,s),.3);
 // Une ouverture de 12 cm reste possible si les pieds sont à moins de
 // 27 cm. Éviter la suspension si les jambes sont déjà très écartées.
 const lateral=dot(r.residual,ref.left);
 if(!r.steps&&!s&&ref.width<.27&&Math.abs(lateral)>.012)r.lateral=true;
 // Si la jambe vole déjà du bon côté, elle peut amorcer le pas chassé.
 // Exiger une sortie effective de la zone de pression en plus de la
 // prévision. Ne pas déclencher un transfert sur la seule extrapolation.
 if(!r.steps&&s?.clear&&s.duration-(ref.time-s.begin)>guard&&
    side(s.id)*lateral>.04&&side(s.id)*dot(placementError(ref,add(ref.xi,ref.beta)),ref.left)>deadband){
  r.lateral=true;
  r.steps=1;
 }
 const loads=p.reactions.normalLoads;
 const confirmed=!r.onStance||r.steps>0||ref.age>.05;
 const stable=confirmed&&!s&&loads[7]>loadThreshold&&loads[10]>loadThreshold&&length(r.residual)<deadband;
 if(stable||ref.time-r.start>.83||!s&&r.steps>=stepLimit){
  clearTurn(a);
  return;
 }
 if(s){
  // Conserver la destination en fin de vol. Dès la reprise de charge, les
  // deux placements possibles seront évalués avec les contacts mesurés.
  const id=Math.abs(lateral)>.02?(lateral>0?10:7):17-s.id;
  r.pending=length(r.residual)>deadband&&r.steps<stepLimit?{id,delta:r.residual}:null;
 }
}

// Portée hanche-semelle du mannequin. Prévoir le déplacement du bassin
// pendant le vol et autoriser 25 mm de flexion supplémentaire à la pose.
export function reachable(p,ref,id,aim,dt,start){
 const {left,axis,feet,world}=ref,sign=side(id);
 const stance=feet[17-id],hip=origin(p,id-2);
 const pelvis=add(hip,ref.v,dt);
 const z=Math.max(0,hip[2]-.027-.025);
 if(z>.791)return null;
 const reach=Math.sqrt(.791**2-z*z);
 const outward=sign*dot(diff(pelvis,stance),left);
 // Limites de l’abduction du MJCF, 5° vers l’intérieur et 25° vers
 // l’extérieur. Le solveur vérifie ensuite les axes de la pose courante.
 const lo=Math.max(.15,outward-Math.min(reach,.791*Math.sin(5*Math.PI/180)));
 const hi=Math.min(.39,outward+Math.min(reach,.791*Math.sin(25*Math.PI/180)));
 if(lo>hi)return null;
 const width=clamp(sign*dot(diff(aim,stance),left),lo,hi);
 const room=Math.sqrt(Math.max(0,reach*reach-(width-outward)**2));
 const offset=dot(diff(start,pelvis),axis);
 // Un refus brutal vers l’arrière laisse davantage de course au pied
 // qui se trouve encore en avant du point de capture.
 const retreat=dot(diff(add(ref.xi,ref.beta),start),axis)<-.14&&dot(ref.beta,axis)<-.04;
 const back=Math.max(-room,offset-(retreat ? .30 : .26)),front=Math.min(room,offset+.26);
 if(back>front)return null;
 const x=clamp(dot(diff(aim,pelvis),axis),back,front);
 return add(pelvis,world(x,sign*(width-outward)));
}

function destination(p,ref,id,dt,start,lateral){
 const u=forecast(ref,id,dt);
 const aim=add(u,ref.world(lateral ? -.040 : -.014,side(id)*.045));
 const target=reachable(p,ref,id,aim,dt,start);
 if(!target)return null;
 const error=placementError(ref,u,{...ref.feet,[id]:target});
 return {id,target,error};
}

// En double appui, favoriser le pied allégé, sauf si le point de capture
// sort de son côté opposé. Une jambe en l’air ne peut pas servir de porteur.
export function planCorrection(p,a,ref){
 const r=a.adaptive;
 if(!r||a.swing)return null;
 const loads=p.reactions.normalLoads;
 const total=Math.max(1,(loads[7]??0)+(loads[10]??0));
 const lateral=Math.abs(dot(r.residual,ref.left));
 const duration=r.lateral ? .169 : .175-.035*clamp(lateral/.065,0,1);
 let best;
 for(const id of [7,10]){
  const plan=destination(p,ref,id,duration,ref.feet[id],r.lateral);
  if(!plan)continue;
  const delta=diff(plan.target,ref.feet[id]),weight=(loads[id]??0)/total;
  // Une petite variation de charge ne doit pas faire alterner le choix à
  // chaque intervalle. Une marge de 12 mm suffit à réviser le pas préparé.
  const change=r.pending&&id!==r.pending.id ? .012 : 0;
  const outside=side(id)*dot(r.residual,ref.left)<-deadband ? (r.lateral ? .13 : !r.steps ? .080 : 0) : 0;
  const follow=r.lateral&&r.steps>0&&id===a.last ? .23 : 0;
  const cost=follow+length(plan.error)+.12*length(delta)+.035*weight+change+outside;
  if(!best||cost<best.cost)best={id,cost,delta,duration};
 }
 if(!best){clearTurn(a);return null}
 const {id,delta}=best;
 r.pending={id,delta};
 // Allonger progressivement le transfert de charge avec l’écartement.
 // Le pas chassé démarre plus tôt, avec un peu de marge pour amortir
 // un effort qui fait aussi basculer le corps vers les talons ou la pointe.
 const transfer=.012+.068*clamp((ref.width-.25)/.13,0,1);
 const delay=r.lateral ? (Math.abs(dot(ref.beta,ref.axis))>.06 ? .035 : .010) : transfer;
 const ready=ref.age>delay&&(loads[17-id]??0)>loadThreshold;
 if(ready){r.steps++;r.pending=r.relay=null}
 return {id,delta,duration,ready};
}

// Un pas chassé peut comporter une courte suspension. La même tâche
// cinématique que pour la course libère alors les deux pieds. Le solveur
// ne suppose aucune réaction sous une jambe libre. Seuls les contacts
// résolus par MuJoCo permettront de transférer effectivement la charge.
export function lateralStep(p,r,ref,s,t){
 if(!r.lateral||!r.steps)return;
 const {c,v,axis,omega,width,effort}=ref;
 const acc=diff(c,ref.cop).map((x,k)=>x*omega*omega+effort.force[k]/p.model.body_subtreemass[1]);
 // Garder davantage de hauteur quand la poussée se prolonge vers
 // l’avant et fléchir davantage à mesure que les pieds s’écartent.
 const forward=clamp(dot(ref.beta,axis)/.045,0,1);
 const height=.777+.013*forward-.17*Math.max(0,width*width-.18*.18);
 acc.push(300*(height-c[2])-31*v[2]);
 const land=goal(s);
 const swing={[s.id]:{end:s.begin+s.duration,goal:land,z:ref.desired[2],vz:ref.speed[2],az:ref.acc[2],toe:0}};
 ref.gait={acc,footYaw:Math.atan2(axis[1],axis[0]),swing};
 const overlap=.081,span=.190,lift=.035;
 const repeat=r.steps===3&&side(s.id)*dot(ref.beta,ref.left)>.035;
 if(r.steps!==1&&!repeat||t<=s.duration-overlap)return;
 const id=17-s.id,from=ref.feet[id];
 if(!r.relay){
  const projected={...ref,feet:{...ref.feet,[s.id]:land}};
  const aim=add(land,ref.world(0,side(id)*.207));
  const next=reachable(p,projected,id,aim,span,from);
  if(!next)return;
  r.relay={from,goal:next,id,begin:s.begin+s.duration-overlap,duration:span,lift};
 }
 const w=2*Math.PI/span,phi=Math.min(2*Math.PI,w*(t-s.duration+overlap)),high=.5*lift;
 swing[id]={end:r.relay.begin+span,goal:r.relay.goal,
  z:r.relay.from[2]+high*(1-Math.cos(phi)),vz:high*w*Math.sin(phi),az:high*w*w*Math.cos(phi),toe:0};
}

// Une fois la charge revenue, prolonger le vol de l’autre jambe avec
// son instant de départ réel. Ne pas recommencer son pas à la réception.
export function transferStep(p,a,ref,load){
 const r=a.adaptive,q=r?.relay;
 if(!q||load<=10||q.id===a.last||r.steps>=stepLimit)return false;
 const {id,from,begin,duration,lift}=q;
 a.support=a.last;
 a.swing={id,start:from,begin,duration,phase:'Marche',stride:true,
  delta:[...diff(q.goal,from),lift],clear:sole(p,id)>.008};
 r.steps++;
 r.pending=r.relay=null;
 a.motion.next=a.last;
 a.motion.since=ref.time;
 return true;
}

// Raccord quintique de la semelle et de la correction en temps normalisé.
// Les trois consignes sont issues du même polynôme, sans accélération finale.
export function connector(x,v,a,target,endSpeed,h){
 const b=v*h,c=.5*a*h*h,d=target-x,m=endSpeed*h;
 return [x,b,c,10*d-6*b-3*c-4*m,-15*d+8*b+3*c+7*m,6*d-3*b-c-3*m];
}

export function sampleCurve([x,b,c,d,e,f],u,h){
 return [x+u*(b+u*(c+u*(d+u*(e+u*f)))),
  (b+u*(2*c+u*(3*d+u*(4*e+u*5*f))))/h,
  (2*c+u*(6*d+u*(12*e+u*20*f)))/(h*h)];
}

function offsetAt({path,start,span},t,k){
 return sampleCurve(path[k],clamp((t-start)/span,0,1),span);
}

// Plafonner l’écart selon le temps disponible pour freiner. Lors d’une
// révision, repartir de la consigne courante jusque dans ses deux dérivées.
export function redirectSwing(p,ref,s,t){
 const left=s.duration-t;
 if(s.clear&&left>(ref.guardS??landingGuard)&&(!s.redirect||s.redirect.revise)){
  const plan=destination(p,ref,s.id,left,s.start,ref.lateral);
  if(plan){
   const old=s.correction??[0,0];
   const offset=diff(plan.target,add(s.start,s.delta));
   const span=left-.015;
   const change=bound(diff(offset,old),Math.min(.165,(ref.lateral?16:8)*span*span));
   s.correction=add(old,change);
   const path=s.correction.map((target,k)=>{
    const initial=s.redirect?offsetAt(s.redirect,t,k):[old[k],0,0];
    return connector(...initial,target,0,span);
   });
   s.redirect={path,change,start:t,span};
  }
 }
 // Lors des grands écarts, le raccord de la semelle est indisponible.
 // Donner aussi à la trajectoire nominale un décalage C² borné, qui
 // finit avant le contact. Une consigne tardive reste inchangée.
 if(s.redirect){
  for(let k=0;k<2;k++){
   const [x,v,acc]=offsetAt(s.redirect,t,k);
   ref.desired[k]+=x;
   ref.speed[k]+=v;
   ref.acc[k]+=acc;
  }
 }else if(s.correction)for(let k=0;k<2;k++)ref.desired[k]+=s.correction[k];
 ref.cop=supportPressure(ref,17-s.id);
 // Viser l’accélération que permet cet appui. Tenter de bloquer le CdM
 // au-dessus d'un porteur décalé reporte l'écart sur la rotation du tronc.
 const acc=diff(add(ref.c,ref.beta),ref.cop);
 ref.target=add(add(ref.c,ref.v,1/3),acc,ref.omega*ref.omega/36);
}

// Le bras opposé accompagne l’avancée de la jambe de rattrapage. Incliner
// le tronc contre la perturbation, en diminuant l’effort au second appui.
export function coordinateTurn(p,a,ref){
 const r=a.adaptive,s=a.swing;
 if(!r)return;
 ref.lateral=r.lateral&&r.steps>0;
 const {arms}=ref.posture;
 const gain=clamp((ref.time-r.start)/.05,0,1)*(r.steps>1 ? .55 : 1);
 const sideward=gain*dot(r.direction,ref.left),forward=gain*dot(r.direction,ref.axis);
 const phase=s?clamp((ref.time-s.begin)/s.duration,0,1):0;
 const lead=s?gain*Math.sin(Math.PI*phase)*side(s.id)*clamp(dot(diff(goal(s),s.start),ref.axis),-.24,.24):0;
 ref.posture.lean=clamp(ref.posture.lean-.055*forward,-.16,.19);
 ref.posture.roll=clamp(ref.posture.roll-.06*sideward,-.15,.15);
 ref.posture.twist=clamp(ref.posture.twist+.20*lead,-.15,.15);
 for(let i=0;i<6;i++){
  const sign=i<3?-1:1;
  const spread=.10*gain+.07*sign*sideward;
  const delta=[sign*spread-.3*lead,.85*lead-.3*sign*spread,.09*gain][i%3];
  const j=p.joints[15+i].j,range=p.model.jnt_range;
  arms[i]=clamp(arms[i]+delta,range[2*j]+.025,range[2*j+1]-.025);
 }
}
