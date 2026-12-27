import {limitArm} from './presence-memory.js';
import {clamp} from './presence-toy.js';
import {addTorque} from './presence-collision.js';

// Dans le modèle, le deuxième axe de l'épaule et celui du coude
// sont parallèles. Les deux segments de même longueur se replient
// symétriquement autour de leur bissectrice. Inverser le geste dans ce
// plan, puis orienter le plan avec la première rotation de l'épaule.
// Ce calcul ne donne qu'une consigne : le solveur reste libre de la rater.
const skew=Math.atan2(Math.SQRT2,1),base=Math.PI/2-skew;
export function aimArm(c,body,point){
  const {xpos:p,xmat:r}=c.p.data,i=3*(body-2),sign=body===13?1:-1;
  const dx=point[0]-p[i],dy=point[1]-p[i+1],dz=point[2]-p[i+2];
  const x=r[9]*dx+r[12]*dy+r[15]*dz;
  const y=sign*(r[10]*dx+r[13]*dy+r[16]*dz);
  const z=r[11]*dx+r[14]*dy+r[17]*dz;
  const along=(2*x+y+z)/Math.sqrt(6);
  const across=(-x+y+z)/Math.sqrt(3),depth=(z-y)/Math.SQRT2;
  const roll=Math.atan2(-depth,-across);
  const bend=2*(Math.acos(clamp(Math.hypot(x,y,z)/(.36*Math.sqrt(3)*c.scale),0,1))-skew);
  const pitch=base-Math.atan2(Math.hypot(across,depth),along)-.5*bend;
  return limitArm(body,[sign*roll,sign*pitch,bend]);
}

function choosePaw(c,q,radius){
  const {xpos:p}=c.p.data;
  let best=Infinity,hand;
  for(const body of [13,16]){
    const i=3*(body-2);
    const reach=Math.hypot(q[0]-p[i],q[1]-p[i+1],q[2]-p[i+2]);
    const gap=reach-radius-.04*c.scale-.61*c.scale;
    if(gap>.035)continue;
    const cost=gap+(body===c.life.favorite?0:.023*c.life.relationship.confidence);
    if(cost<best){best=cost;hand=body}
  }
  return hand;
}

// Au plus 25 estimations par seconde, uniquement depuis decide(), sur
// deux appuis libres. Le ballon doit être en train de revenir à portée.
export function tryToy(c,solo=false){
  const {time,toy,life,attempt}=c,{traits:t,relationship:r}=life;
  if(!c.freeToy||c.wary||t.energy<.25||toy.target||toy.returning||toy.push)return false;
  // Après une proposition déclinée, continuer à respecter le silence.
  // Une passe volontaire peut recevoir une réponse, sans relance solo.
  if(r.quiet&&(solo||toy.lastTouch<c.selectedAt))return false;
  const balloon=toy.kind==='balloon';
  const trigger=Math.max(c.selectedAt,toy.lastTouch);
  const player=toy.lastTouch>=c.selectedAt;
  const delay=(player?.28:.78)+.38*t.alarm+.21*(1-t.trust);
  if(!solo&&(trigger<c.lastInput||time-trigger>5.4||time-trigger<delay))return false;
  if(!solo&&trigger<=attempt?.since){
    // Au deuxième passage, lui laisser la main pendant cinq secondes
    // après son lâcher. Seul face au ballon, il peut relancer plus tôt.
    // Une seule décision de rejouer par échange.
    if(!balloon||r.quiet||attempt.solo||attempt.result!=='returned'||t.energy<.56||
      time-trigger<(player?5:3.64)||time-attempt.contact.at<1.92)return false;
    attempt.again??=c.random()<.08+.39*t.play+.24*r.confidence+.17*t.joy;
    if(!attempt.again)return false;
    solo=true;
  }
  if(balloon&&toy.velocity[2]>.115)return false;
  if(!balloon&&time-trigger<(toy.lastTouch>=c.selectedAt?.48:1.55))return false;
  const pace=clamp(1.09-.12*t.energy-.062*t.play+.18*t.alarm,.88,1.24);
  const prediction=toy.predict(.54*pace);
  if(balloon&&(prediction[2]<.603||prediction[2]>1.01))return false;
  const body=choosePaw(c,prediction,balloon?toy.radius:toy.spheres.at(-1).radius);
  if(!body)return false;
  const side=body===13?-1:1;
  const steady=!balloon&&!solo&&toy.speed>.22&&time-toy.lastTouch<2.8;
  const [a,b]=c.memory.frame??[1,0];
  const offset=(point,out,z)=>[point[0]-side*b*out,point[1]+side*a*out,point[2]+z];
  // Pour le freiner, présenter une paume presque immobile à l'endroit
  // où le culbuto reviendra, au lieu de pousser jusqu'au socle.
  const target=balloon?offset(prediction,.003,.022):steady?
    offset([toy.pivot[0],toy.pivot[1],.643],-.206,0):offset(prediction,.023,.005);
  // La paume décrit un arc devant le coude. Garder la cible légèrement
  // en retrait pour présenter le coussinet plutôt que l'avant-bras.
  const back=balloon?.019:steady?0:.028;
  target[0]-=back*a;
  target[1]-=back*b;
  const aim=aimArm(c,body,target);
  const prepare=balloon?aimArm(c,body,offset(prediction,-.032,-.27)):null;
  c.act(steady?'steady':'bat',body);
  c.gesture.reach={prediction,aim,prepare,pace};
  c.attempt={kind:c.gesture.kind,body,since:time,solo,result:'reaching'};
  return true;
}

const ease=x=>clamp(x,0,1)**2*(3-2*clamp(x,0,1));
export function batPose(g,arm,age){
  const {pace,prepare,aim}=g.reach;
  const t=age/pace;
  if(prepare)arm(g.body,prepare,.72*ease(t/.26)*ease((.58-t)/.32));
  const steady=g.kind==='steady';
  arm(g.body,aim,ease((t-(prepare?.17:steady?.028:.05))/(prepare?.36:steady?.302:.49))*
    ease(((steady?1.84:1.45)-age)/.64));
}

// Après le véritable contact, attendre la séparation. Un raté, un jouet
// saisi, une frappe de l'avant-bras ou un simple passage près de la patte
// ne sont jamais des renvois. Aucun événement de balle dans le carnet.
export function observeHit(c){
  const {gesture:g,attempt:a,toy,time}=c;
  if(!g?.reach||!a||a.result!=='reaching')return;
  const balloon=toy.kind==='balloon';
  // Plusieurs primitives peuvent toucher ensemble. Cumuler seulement
  // l'impulsion de la paume choisie, même si le coude l'a précédée.
  for(const hit of toy.contacts){
    if(hit.body!==g.body||time-g.since<.14||toy.target)continue;
    if(!a.contact){
      if(hit.speed<.06||hit.approach<=.045&&g.kind!=='steady')continue;
      a.contact={at:time,...hit,impulse:0,up:0,angular:[0,0,0],
        omega:!balloon?[...toy.omega]:undefined};
    }
    const contact=a.contact,dt=c.p.dt;
    contact.impulse+=dt*hit.load;
    contact.up+=dt*hit.force[2];
    if(!balloon)addTorque(contact.angular,toy.pivot,hit.point,hit.force.map(v=>v*dt));
  }
  const impact=a.contact;
  if(impact&&time-impact.at>.093){
    const {omega:w,angular:j}=impact;
    const success=balloon?impact.up>.006&&toy.velocity[2]>.115:
      g.kind==='steady'?j[0]*w[0]+j[1]*w[1]<-.001&&Math.hypot(...toy.omega)<Math.hypot(...w)-.075:
      j[0]*(toy.omega[0]-w[0])+j[1]*(toy.omega[1]-w[1])>.001;
    a.result=success?'returned':'contact';
    if(success)c.reaction={kind:balloon?'bounce':g.kind==='steady'?'steady':'rocked',body:g.body,at:time};
  }else if(!impact&&time-g.since>(g.kind==='steady'?1.5:1.08))a.result='miss';
}
