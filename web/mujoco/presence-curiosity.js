// Les initiatives sont des gestes ordinaires de PresenceBalance. Elles
// empruntent sa file, ses délais, ses priorités et son horloge MuJoCo.
import {tryToy} from './presence-bat.js';

export const invitations={more:3.35,choice:4.8,firefly:10.6};
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(x,y,k)=>x+(y-x)*k;

export function offerCheek(c){
  const touch=c.contact.recent,{traits:t,relationship:r,goal}=c.life;
  if(!touch||touch.mode!=='stroke'||!['cheek','forehead'].includes(touch.region)||
    touch.duration<.48||touch.travel<.045||touch.travel/touch.duration>1.16||
    c.wary||r.quiet||t.energy<.28||t.trust<.36||goal?.stage===1||c.time<c.moreAfter)return false;
  const chance=.3+.36*t.trust+.22*r.confidence+.17*t.joy-.2*t.alarm;
  if(c.random()>chance)return false;
  c.queue('more',0,.54+c.life.hesitation);
  c.pending.side=touch.side||(c.life.favorite===13?-1:1);
  c.moreAfter=c.time+13+12*c.random();
  return true;
}

function toySide(c){
  const {xpos:p,xmat:r}=c.p.data,[x,y]=c.toy.point;
  return r[10]*(x-p[3])+r[13]*(y-p[4])<0?13:16;
}

export function invite(c){
  const {life,time,previous:last}=c,{traits:t,relationship:r}=life;
  if(time-c.lastInput<5||c.wary||r.quiet||t.energy<.32||c.toy.target||c.toy.returning)return false;
  if(c.freeToy&&t.energy>.53&&time-(c.attempt?.since??0)>8&&
      c.random()<.19+.45*t.play+.3*r.confidence&&tryToy(c,true))return true;
  if(time<c.wonderAfter||!last||c.attending||c.activities.reunion)return false;
  const other=toySide(c);
  const fly=c.wonder!=='firefly'&&t.energy>.38&&c.random()<.55+.24*t.joy;
  const choice=!fly&&c.wonder!=='choice'&&!c.canRecall&&t.trust>.34&&c.random()<.27+.38*t.play+.15*r.confidence;
  if(!fly&&!choice)return false;
  const kind=fly?'firefly':'choice';
  // La luciole vient du côté libre. L'autre patte peut frôler le jouet.
  c.act(kind,fly?29-other:other);
  c.wonder=kind;
  c.wonderAfter=time+invitations[kind]+22+18*c.random();
  c.activities.next=Math.max(c.activities.next,time+invitations[kind]+8);
  return true;
}

export function startFlight(g,random){
  g.light={body:g.body,phase:random()*Math.PI*2,point:[0,0,0],velocity:[0,0,0],perch:0,alpha:0};
}

// Le doigt guide seulement la partie libre du vol. Un bref retard et
// une faible dérive évitent une poursuite mécanique du pointeur.
export function followLight(c,point){
  const g=c.gesture;
  if(!g?.light||c.contact.current||c.time-g.since>4.5)return;
  g.pointer={point,at:c.time};
}

export function updateFlight(c){
  const {p,gesture:g,time}=c,{light,body,pointer}=g;
  const age=time-g.since,side=body===13?-1:1;
  const [a,b]=c.memory.frame??[1,0],com=p.data.subtree_com,x=p.data.xpos;
  const {point:q,velocity:v,phase}=light;
  const approach=ease((age-3.68)/1.52),away=ease((age-6.93)/2.94);
  const pause=approach*(1-away);
  const front=.69+.09*Math.sin(2.3*age+phase);
  const lateral=side*(.66+.16*Math.cos(1.48*age+phase)+.28*away)-.19;
  const rise=.99+.17*Math.sin(1.62*age+.63*phase)+.047*Math.sin(4.4*age)+.36*away;
  const hover=pointer?.86*ease((pointer.at+1.18-time)/.7)*(1-approach):0;
  const hand=3*body;
  // La luciole ne peut se poser que si le moteur a vraiment levé la patte.
  const raised=ease((x[hand+2]-.79)/.136);
  light.perch=pause*raised;
  light.alpha=ease(age/.86)*ease((invitations.firefly-age)/1.08);
  light.beat=.5+.5*Math.sin(57*age+phase);
  light.intensity=.8+.14*Math.sin(3.75*age+phase)+.06*Math.sin(8*age);
  // Amortissement critique avec vitesse bornée. Un clic à l'autre bout
  // de la pièce ne peut pas faire traverser l'écran en une image.
  const rate=13;
  for(let i=0;i<3;i++){
    let goal=i===0?com[3]+a*front-b*lateral:i===1?com[4]+b*front+a*lateral:rise;
    if(hover)goal=mix(goal,pointer.point[i],hover);
    goal=mix(goal,x[hand+i]+(i===2?.106:0),pause*raised);
    if(age<=p.dt*1.5)q[i]=goal;
    v[i]+=p.dt*rate*(rate*(goal-q[i])-2*v[i]);
  }
  const limit=Math.max(1,Math.hypot(v[0],v[1],v[2])/1.84);
  for(let i=0;i<3;i++){
    v[i]/=limit;
    q[i]+=p.dt*v[i];
  }
}

// Une seule cible à la fois. La transition des pupilles et de la nuque
// reste assurée par les filtres usuels de PresenceAttention.
export function invitationLook(c){
  const g=c.gesture;
  if(!g||!invitations[g.kind]||c.contact?.current||c.activities?.occupied)return;
  const age=c.time-g.since,amount=ease(age/.72)*ease((invitations[g.kind]-age)/.9);
  if(g.light)return {subject:'firefly',point:g.light.point,amount,perch:g.light.perch,body:g.body};
  if(g.kind==='more')return {subject:'visitor',side:g.side,amount};
  if(age<1.46)return {subject:'paw',body:g.body,amount};
  if(age<2.94)return {subject:'toy',point:c.toy.point,amount};
  return {subject:'visitor',amount};
}
