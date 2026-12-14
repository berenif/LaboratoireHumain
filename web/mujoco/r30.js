// R30 est une variante volontaire de R29 en pas demandé. Les mouvements
// viennent toujours de Physics.step. Les seules sorties sont les 21 moteurs.
import {Decision} from './r29.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const smooth=t=>{t=clamp(t,0,1);return t*t*t*(10+t*(6*t-15))};
const dot=(u,v)=>u[0]*v[0]+u[1]*v[1];
const along=(a,b,f)=>(a[0]-b[0])*f[0]+(a[1]-b[1])*f[1];
const offset=(ref,axis,x,y=0)=>{
 ref.x+=x*axis[0]-y*axis[1];
 ref.y+=x*axis[1]+y*axis[0];
};

export class AdaptedStep extends Decision {
 constructor(physics){
  super(physics,{action:'step'});
 }

 reference(c,v,feet,force){
  const {p,memory:a}=this;
  // Seule la main tenue est connue, jamais la suite du programme de traction.
  if(p.grab&&!a.gripped){
   this.plan=[13,16].includes(p.grab.body)&&a.phase==='Station'?
    {load:0,carry:0,pitch:0,startFlight:null,release:null}:null;
  }
  const plan=this.plan;
  if(plan&&a.gripped&&!p.grab&&a.support&&a.commit){
   plan.release=p.steps;
   plan.soften=['Transfert','Flexion','Avancée','Pose'].includes(a.phase);
   if(a.phase==='Transfert'){
    const load=p.reactions.normalLoads[17-a.support]??0;
    plan.roll=(a.support===7?1:-1)*.040*plan.load*smooth((65-load)/50);
   }
   if(plan.startFlight!=null&&a.takeoff){
    const moving=feet[a.support===7?1:0];
    plan.carry=clamp(along(moving,a.takeoff,a.frame),0,a.travel);
   }
  }
  const ref=super.reference(c,v,feet,force);
  if(!plan||!a.frame||p.push)return ref;
  const axis=a.frame;
  const elapsed=t=>t==null?0:(p.steps-t)*p.dt;
  const age=elapsed(plan.release),returning=1-smooth(age/.8);
  // Si la traction cesse pendant la décharge, conserver brièvement le
  // roulis du côté porteur limite la demande sur la hanche d'appui.
  if(plan.roll)ref.roll+=plan.roll*smooth(age/.36)*(1-smooth((age-.56)/.65));

  if(!a.commit||a.support==null){
   if(plan.release!=null&&a.phase==='Station'&&!p.grab){
    // Retrouver la station sans demander d'un coup une forte accélération
    // vers l'avant à la cheville du pied qui vient de se poser.
    ref.pitch+=plan.pitch*returning;
    const dx=(ref.x-c[0])*axis[0]+(ref.y-c[1])*axis[1];
    const correction=Math.min(0,(.18-24*dx+10*dot(v,axis))/24);
    offset(ref,axis,correction*(1-smooth((age-.65)/.55)));
    if(age>=1.2)this.plan=null;
   }
   return ref;
  }
  if(a.phase==='Flexion')plan.startFlight??=p.steps;
  // Le bras de levier équivalent de l'effort est celui calculé par R29.
  // Se rapprocher de la cible limite le recul en appui simple. Cette
  // stratégie change la tension du ressort, même à consigne identique.
  plan.load=Math.max(plan.load,clamp((this.assessment.mx-.030)/.060,0,1));
  const reach=smooth((elapsed(a.begin)-.3)/.75)*returning*plan.load;
  const lateral=.006*ref.full*smooth(elapsed(plan.startFlight)/.45);
  offset(ref,axis,.035*ref.full*reach,-ref.sign*lateral);
  ref.pitch+=.10*reach;
  if(p.grab)plan.pitch=.10*reach;

  if(ref.swing&&plan.release!=null){
   // La semelle garde pour objectif l'avance déjà réalisée. Le contact
   // reste libre. Le mouvement latéral et la garde restent ceux de R29.
   const advance=along(ref.swing,a.takeoff,axis);
   const adjust=Math.max(0,plan.carry-advance)*smooth(age/.05);
   ref.swing[0]+=adjust*axis[0];
   ref.swing[1]+=adjust*axis[1];
  }
  const target=ref.x*axis[0]+ref.y*axis[1];
  if(p.grab)plan.lastTarget=target;
  else if(plan.lastTarget!=null&&plan.soften){
   // Lisser la rupture de la consigne sagittale. L'effort extérieur,
   // lui, s'annule dès le premier intervalle sans prise.
   plan.gap??=plan.lastTarget-target;
   const fade=a.phase==='Retour'?1-smooth(elapsed(a.since)/.2):1;
   offset(ref,axis,plan.gap*(1-smooth(age/.52))*fade);
  }
  return ref;
 }

 control(){
  super.control();
  const {p,memory:a,plan}=this;
  if(plan?.release==null||!a.support||p.grab||p.push||!p.command.length||
     a.phase!=='Retour'||a.landed<40)return;
  // Compenser une décharge après réception. Une paire de torseurs opposés
  // au même point donne un effort généralisé nul sur les six axes libres.
  // mj_applyFT ne fait ici qu'une projection dans un tampon de travail.
  // Seuls les couples articulaires bornés sont transmis au moteur.
  const free=17-a.support,age=(p.steps-a.since)*p.dt;
  const normal=p.reactions.normalLoads[free]??0;
  const load=12*(1-smooth((age-.3)/.35))*clamp(1-normal/24,0,1);
  if(!load)return;
  const x=p.data.xpos,k=3*free,work=this.buffers[5],tau=work.GetView();
  const point=[x[k]-.025*a.frame[0],x[k+1]-.025*a.frame[1],0];
  tau.fill(0);
  p.mj.mj_applyFT(p.model,p.data,[0,0,load],[0,0,0],point,free,work);
  p.mj.mj_applyFT(p.model,p.data,[0,0,-load],[0,0,0],point,a.support,work);
  for(const j of p.joints){
   const u=p.command[j.a];
   u.requested-=tau[j.v];
   u.applied=clamp(u.requested,-j.gear,j.gear);
   p.data.ctrl[j.a]=u.applied/j.gear;
  }
  p.balance.saturated=p.command.filter(u=>u.requested!==u.applied).map(u=>u.name);
 }
}
