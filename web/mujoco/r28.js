// Une seule commande de couples. La boucle de tâches, les barrières
// articulaires et toutes les coupures physiques de Recovery restent actives.
import {Recovery} from './recovery.js';

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const smooth=u=>{u=clamp(u,0,1);return u*u*u*(10+u*(6*u-15))};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const delta=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const plus=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s];
const unit=(a,fallback)=>Math.hypot(...a)>1e-8?a.map(x=>x/Math.hypot(...a)):fallback;
const side=b=>b===7?-1:1;
const foot=b=>+(b===10);

// Longueurs en m. Le centre de pression de capture est une approximation
// locale, pas une garantie. Les limites de cheville s'ajoutent à la géométrie.
export function assess({c,v,feet,forward,loads,f,point,weight,limit,contacts}){
 const left=[-forward[1],forward[0]],mid=plus(feet[0],delta(feet[1],feet[0]),.5);
 const xi=plus(c,v,Math.sqrt(Math.max(.1,c[2])/9.81));
 const beta=[0,1].map(k=>(point[2]*f[k]-(point[k]-c[k])*f[2])/weight);
 const capture=plus(xi,beta),relative=delta(capture,mid);
 const x=dot(relative,forward),y=dot(relative,left),mx=dot(beta,forward),my=dot(beta,left);
 const arm=delta(point,mid),yaw=(arm[0]*f[1]-arm[1]*f[0])/weight;
 const direction=unit(beta,forward);
 const extent=contacts.length?Math.max(...contacts.map(q=>dot(delta(q,mid),direction))):0;
 const geometric=extent-dot(relative,direction);
 const width=Math.max(.08,dot(delta(feet[1],feet[0]),left)+.02);
 const share=clamp(.5+y/width,0,1);
 // Estimation du couple sagittal au maintien. Le retour latéral du CDM
 // ne suffit pas pour garantir une solution pendant l'appui unipodal.
 const reserve=limit-weight*Math.max(share,1-share)*Math.abs(x);
 const choices=[7,10].map(b=>{
   const sign=side(b),load=(loads[b]??0)/weight;
   const lateral=dot(delta(capture,feet[foot(b)]),left);
   const swing=feet[1-foot(b)],along=dot(delta(capture,swing),forward);
   const travel=clamp(.032+.39*Math.max(0,along)-.8*Math.max(0,mx-.065),.038,.072);
   const spread=clamp(my*.55,-.018,.018);
   const reach=plus(plus(swing,forward,travel),left,spread);
   const separation=-sign*dot(delta(reach,feet[foot(b)]),left);
   const torque=weight*Math.abs(mx-.032);
   // Coût du déplacement latéral, de la décharge, de la torsion de la
   // main et d'une éventuelle insuffisance de couple ou de largeur.
   const cost=Math.abs(lateral)-.035*load-1.6*sign*yaw+
     Math.max(0,torque-limit)/weight+Math.max(0,.12-separation);
   return {b,cost,travel,spread,separation,torque};
 });
 const best=choices[0].cost<=choices[1].cost?choices[0]:choices[1];
 return {forward,left,mid,xi,capture,beta,mx,my,x,y,yaw,geometric,reserve,choices,best};
}

// La fabrique permet d'utiliser le même décideur dans les sondes d'effort
// imposé. Dans l'application Base est toujours Recovery, sans autre moteur.
export const createAdaptive=Base=>class extends Base{
 constructor(p,options={}){
   super(p);
   this.options=options;
   this.limit=Math.min(...p.joints.filter(j=>j.name.endsWith('ankle_y')).map(j=>j.gear));
 }
 refresh(points){
   super.refresh(points);
   const a=this.memory;
   this.state.decision=this.p.fallen?'Chute':a.abort||a.event||(
     a.support&&a.phase!=='Double appui'?((a.commit?'Pas':'Transfert')+' · appui '+(a.support===7?'droit':'gauche')):
     'Maintien sur deux pieds');
 }
 reference(c,v,feet,f){
   const {p,memory:a,options:o}=this;
   // Même établissement de station que R26, sans nouveau réglage.
   if(!p.grab&&a.phase==='Station'){
     delete a.response;delete a.start;delete a.commit;delete a.line;delete a.hold;
     delete a.anchor;delete a.landed;delete a.begin;delete a.event;
     this.assessment=null;
     return super.reference(c,v,feet,f);
   }
   const r=p.data.xmat;
   const heading=unit([r[63]+r[90],r[66]+r[93]],[1,0]);
   const point=p.grab?p.worldPoint(p.grab.body,p.grab.local):c;
   const weight=p.model.body_subtreemass[1]*9.81;
   const loads=p.reactions.normalLoads;
   const d=this.assessment=assess({c,v,feet,point,f,weight,loads,forward:a.line??heading,
     limit:this.limit,contacts:this.state.points});
   const {forward,left,mid,mx,my}=d;
   const fx=dot(f,forward),fy=dot(f,left),mag=Math.hypot(fx,fy);
   const enter=phase=>{a.phase=phase;a.since=p.steps};
   const elapsed=()=>(p.steps-a.since)*p.dt;
   const policy=o.action??'auto';
   if(a.phase==='Station'){
     a.start??=c.slice();
     const e=delta(d.xi,a.start);
     if(mag>8&&((dot(v,f)>0&&Math.hypot(v[0],v[1])>.02)||(dot(e,f)>0&&Math.hypot(...e)>.008))){
       a.response??=p.steps;
       // Les pas croisés et arrière ne sont pas dans l'enveloppe validée.
       const acceptable=fx>0&&Math.abs(fy)<.75*fx&&d.best.separation>.12;
       // Faible demande de torsion et bonne réserve bilatérale.
       a.hold??=policy==='hold'||(policy==='auto'&&Math.abs(d.yaw)<.005&&d.reserve>8&&d.geometric>.04);
       if(a.hold&&policy==='auto'&&(d.reserve<2||d.geometric<.015))a.hold=false;
       if(!a.hold&&acceptable){
         a.support=d.best.b;
         a.line=forward;a.anchor=feet[foot(a.support)].slice();a.begin=p.steps;
         a.unloaded=a.clear=a.landed=a.loss=0;a.event=null;a.commit=false;a.risk=0;
         enter('Transfert');
       }
     }
   }
   const sign=side(a.support),free=17-a.support;
   const dt=a.begin===undefined?0:(p.steps-a.begin)*p.dt;
   const choice=d.choices[foot(a.support)];
   const load=loads[a.support]??0,other=loads[free]??0;
   if(a.phase==='Transfert'){
     // Risque au double appui recentré, sans confondre mouvement
     // volontaire du CDM et demande de capture au repos.
     const margin=this.limit/weight*2-Math.abs(mx-.004);
     const possible=fx>0&&Math.abs(my)<.018&&choice.separation>.12;
     a.risk=possible&&margin<.014&&d.reserve<5?a.risk+1:0;
     if(policy==='step'||policy==='auto'&&a.risk>=40&&dt<.56)a.commit=true;
     a.unloaded=load>100&&other<15?a.unloaded+1:0;
     if(!p.grab||!a.commit&&dt>=1.8)enter('Retour');
     else if(a.commit&&a.unloaded>=60){
       a.takeoff=feet[foot(free)].slice();
       a.travel=choice.travel;a.spread=choice.spread;
       a.duration=.46;enter('Flexion');
     }else if(dt>=2.3){a.event='Décharge non atteinte';enter('Retour')}
   }
   if(a.phase==='Flexion'){
     a.clear=a.lastClear>=.008&&other<1?a.clear+1:0;
     if(a.clear>=40)enter('Avancée');
     else if(elapsed()>=.7){a.event='Garde au sol insuffisante';enter('Pose')}
   }
   if(a.phase==='Avancée'&&elapsed()>=a.duration)enter('Pose');
   if(a.phase==='Pose'){
     a.landed=other>30?a.landed+1:0;
     if(a.landed>=40||elapsed()>=.8){
       if(a.landed<40)a.event='Réception non établie';
       enter('Retour');
     }
   }
   const e=elapsed(),returning=a.phase==='Retour'?1-smooth(e/.6):1;
   const active=a.support!==null&&a.phase!=='Double appui';
   const shift=active?smooth(dt/.56)*returning:0;
   const full=active&&a.commit?smooth((dt-.56)/1.04)*returning:0;
   const base=-.018+Math.min(.014,.0016*Math.max(0,fx));
   const sx=a.anchor?dot(delta(a.anchor,mid),forward)-.032:base;
   // Réserve de moment. La correction est une référence de tâche du CDM,
   // jamais une modification de pose ou une force appliquée à la racine.
   const ramp=a.response===undefined?0:smooth((p.steps-a.response)*p.dt/.35);
   let back=ramp*clamp(mx-(o.threshold??.045),0,.036);
   // Une réception chargée agrandit la zone accessible vers l’avant.
   // Restaurer progressivement la marge derrière le talon avancé.
   if(a.support!==null&&a.landed>=40){
     const extra=Math.max(0,dot(delta(feet[foot(free)],a.anchor),forward));
     const loadGain=a.phase==='Retour'?smooth(e/.6):1;
     back=Math.max(0,back-(o.heel??.16)*extra*loadGain);
   }
   const landing=a.phase==='Avancée'?smooth((e-a.duration+.22)/.76):a.phase==='Pose'?smooth((e+.22)/.76):a.phase==='Retour'?1:0;
   const q=plus(plus(mid,forward,base+(sx-base)*full-back),left,sign*(.052*shift+(.049-.036*landing)*full));
   const ref={x:q[0],y:q[1],roll:-sign*(shift*.023+full*.102),pitch:.095-.055*shift+.08*full,shift,full,sign};
   if(['Flexion','Avancée','Pose'].includes(a.phase)){
     // Continuer à réestimer la pose en vol, y compris au lâcher.
     // Réduire les corrections près du sol et figer dès la réception.
     const fade=a.phase==='Pose'?1-smooth(e/.25):1;
     const gain=p.dt*8*fade;
     a.travel+=gain*(choice.travel-a.travel);
     a.spread+=gain*(choice.spread-a.spread);
     const duration=clamp(.46+.8*(a.travel-.055)-.24*dot(v,forward),.37,.53);
     a.duration+=gain*(duration-a.duration);
     const swing=a.phase==='Avancée'?smooth(e/(a.duration-.06)):a.phase==='Pose'?1:0;
     const lift=a.phase==='Flexion'?smooth(e/.25):a.phase==='Pose'?1-smooth(e/.32):1;
     const target=plus(plus(a.takeoff,forward,swing*a.travel),left,swing*a.spread);
     ref.swing=[...target,a.phase==='Flexion'?a.takeoff[2]+lift*(.051-a.takeoff[2]):.0236+lift*.0274];
     ref.free=free;
     this.assessment.pose={goal:ref.swing,duration:a.duration,travel:a.travel,spread:a.spread};
   }
   if(a.phase==='Retour'&&e>=.6)enter('Double appui');
   if(a.phase==='Double appui'&&!p.grab&&Math.abs(dot(delta(c,mid),left))<.025){
     a.support=null;enter('Station');
   }
   return ref;
 }
};
export const AdaptiveRecovery=createAdaptive(Recovery);
