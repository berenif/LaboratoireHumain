// R29 · cap fixé à la saisie, tâches et torseurs exprimés dans ce repère.
// Hérite de l'intégration et des tampons de R26. Le noyau de tâches ci-dessous
// est dérivé de 573a57c, isolé pour préserver son empreinte et ses verdicts.
import {Recovery,vec,origin,tilt} from './recovery.js';
import {assess} from './r28.js';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const smooth=u=>{u=clamp(u,0,1);return u*u*u*(10+u*(6*u-15))};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const delta=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const plus=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s];
const unit=(a,fallback)=>Math.hypot(...a)>1e-8?a.map(x=>x/Math.hypot(...a)):fallback;
const side=b=>b===7?-1:1;
const foot=b=>+(b===10);


const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const sum=(a,b)=>a.map((v,i)=>v+b[i]);
const scale=(a,k)=>a.map(x=>k*x);
const N=27;


function spatial(J,k,v){
  let a=0;
  for(let j=0;j<N;j++)a+=J[N*k+j]*v[j];
  return a;
}
function traction(p){
  const g=p.grab;
  if(!g)return [0,0,0];
  const pt=p.worldPoint(g.body,g.local);
  const f=sub(scale(sub(g.target,pt),120),scale(sub(pt,g.previous),12/p.dt));
  return scale(f,180/Math.max(180,Math.hypot(...f)));
}


// Redistribution des deux couples cibles avant écrêtage (N m).
// Les réactions du sol restent à mesurer. Solution minimax pour deux axes parallèles de capacité identique.
// Le facteur 0,7 réserve une partie du bras géométrique aux termes inertiels.
export function redistribute(u,v,F,G,x,y){
 const lo=Math.max(F*(-.07-x),G*(y-.14));
 const hi=Math.min(F*(.14-x),G*(y+.07));
 if(lo>0||hi<0||F<30||G<30)return 0;
 return clamp((v-u)/2,.7*lo,.7*hi);
}

// Distance signée à l'enveloppe convexe des contacts chargés, en mètres.
// Tester les deux normales de chaque corde d'appui, sans trier les points.
export function margin(points,q){
 if(points.length<3)return -1;
 let best=Infinity;
 for(const p of points)for(const r of points){
   const dx=r[0]-p[0],dy=r[1]-p[1],l=Math.hypot(dx,dy);
   if(l<1e-8)continue;
   const h=u=>(dx*(u[1]-p[1])-dy*(u[0]-p[0]))/l;
   if(points.every(u=>h(u)>=-1e-10))best=Math.min(best,h(q));
 }
 return Number.isFinite(best)?best:-1;
}

export function preview({d,loads,feet,points,H,reserves,friction,weight,omega,pressure}){
 // ξ̇ = ω(ξ − p + β). Après lâcher, β=0. CoP figé pendant 100 ms.
 const {forward,left,xi,beta,mid,mx,my}=d;
 const growth=Math.expm1(.1*omega);
 const coast=plus(xi,delta(xi,pressure),growth);
 const held=plus(coast,beta,1+growth);
 const mos=margin(points,held),release=margin(points,coast);
 const pitch=dot(delta(held,mid),forward);
 const roll=dot(delta(held,mid),left);
 // Les deux pieds ne peuvent dépasser 40 N m ensemble, même à charge égale.
 const bilateral=40-weight*Math.abs(pitch);
 const arm=clamp(reserves.arms/20,0,1),hip=clamp(reserves.hips/40,0,1);
 const spin=dot(H,left)/weight; // m s
 const choices=d.choices.map(ch=>{
   const b=ch.b,i=foot(b),sign=side(b);
   const ratio=clamp((loads[b]??0)/weight,0,1);
   const unload=.075+(1-ratio)/.55; // s, estimation de la rampe à partir de la charge
   const x=dot(delta(held,feet[i]),forward),lateral=dot(delta(held,feet[i]),left);
   const moment=weight*Math.abs(x);
   const reserve=20-moment;
   const landing=ch.travel;
   // Hypothèse optimiste : plafond bilatéral disponible jusqu'au décollage.
   // Le déficit résiduel diverge pendant le reste de la décharge.
   const deficit=Math.max(0,Math.abs(d.x)-40/weight);
   const runout=deficit*Math.expm1(omega*Math.max(0,unload-.1));
   const post=Math.min(.14+landing-x,x+.07)-runout;
   const collision=ch.separation<.12;
   const cost=Math.abs(lateral)+.02*unload-1.6*sign*d.yaw+
      Math.max(0,-reserve)/weight+Math.max(0,-post)+.02*(1-friction[i])+
      .001*(20-reserves.ankles[i])+(collision?1:0);
   return {b,cost,unload,reserve,post,runout,collision,travel:ch.travel,spread:ch.spread};
 });
 const best=choices[0].cost<=choices[1].cost?choices[0]:choices[1];
 const effort=Math.abs(mx)*weight;
 const overload=bilateral<0||mos<0||Math.min(...reserves.ankles)<.05;
 const current=40-weight*Math.abs(d.x);
 const critical=(current<0&&bilateral<0||mos<0&&current<0)&&overload;
 const ambiguous=Math.abs(choices[0].cost-choices[1].cost)<.001;
 const outside=Math.abs(roll)>.22||pitch>.26||pitch<-.19||
   critical&&(best.post<0||best.collision||release<-.10||hip<.02&&arm<.02);
 const strategy=outside?'hors enveloppe':current<0?'réserve épuisée':
   effort>18||Math.abs(my)>.035?'recentrage':'faible demande';
 return {mos,release,held,coast,current,ambiguous,bilateral,effort,spin,friction,reserves,arm,hip,
   choices,best,critical,outside,strategy,overload,pitch,roll};
}
export class Decision extends Recovery{
 constructor(p,o={}){
   super(p);
   this.options=o;
   this.limit=20;
   this.ankles=p.joints.filter(j=>j.name.endsWith('ankle_y'));
   this.friction=[1,1];
 }
 refresh(points){
   super.refresh(points);
   const a=this.memory,r=this.diagnostic;
   const label=a.phase==='Station'?'Maintien · '+(r?.strategy??'station'):
      a.support&&a.phase!=='Double appui'?((a.commit?'Pas':'Transfert')+' · appui '+(a.support===7?'droit':'gauche')):'Recentrage';
   this.state.decision=this.p.fallen?'Chute':a.abort||a.event||(r?.outside?'Hors capacité estimée':label);
   this.state.margin=r?.mos;
   this.state.reserve=r?.bilateral;
 }
 step(inspect){
   super.step(()=>{
     inspect?.();
     const {data:d,model:m,mj,contactBuffer:buf}=this.p;
     const contacts=d.contact,friction=[1,1],soles=[[],[]];let n=0,x=0,y=0;
     try{
       for(let i=0;i<d.ncon;i++){
         const c=contacts.get(i);
         try{
           const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
           if(a*b!==0||![7,10].includes(a+b))continue;
           mj.mj_contactForce(m,d,i,buf);
           const [z,u,v]=buf.GetView();
           if(z<=.1)continue;
           const k=foot(a+b);
           if(z>1)friction[k]=Math.min(friction[k],1-(Math.abs(u)+Math.abs(v))/(c.friction[0]*z));
           const frame=c.frame,sgn=a===0?1:-1;
           const tang=j=>sgn*(frame[3+j]*u+frame[6+j]*v);
           x+=c.pos[0]*z-c.pos[2]*tang(0);y+=c.pos[1]*z-c.pos[2]*tang(1);n+=z;
           soles[k].push([c.pos[0],c.pos[1],z]);
         }finally{c.delete()}
       }
     }finally{contacts.delete()}
     this.pressure=n>1?[x/n,y/n]:null;this.friction=friction;this.soles=soles;
   });
 }
 yawShare(left,width){
   if(!this.p.grab||this.memory.phase!=='Station')return 1;
   const between=left*(1-left)*width**2;
   const variance=(this.soles??[[],[]]).map(pts=>{
     let mass=0,sum=0;
     for(const q of pts){mass+=q[2];sum+=dot(q,this.memory.frame)*q[2]}
     if(!mass)return 0;
     return pts.reduce((v,q)=>v+q[2]*(dot(q,this.memory.frame)-sum/mass)**2,0)/mass;
   });
   return between/(between+(1-left)*variance[0]+left*variance[1]||1);
 }
 control(){
   const {p,memory:a}=this;
   // Même phase initiale que R26. Aucune intervention sur q ou v.
   if(!p.grab&&!p.push&&a.phase==='Station'&&!a.frame){super.control();return}
   this.drive();
   if(!a.cop||!p.command.length||!p.grab||a.phase!=='Station')return;
   const [r,l]=this.ankles,N=p.reactions.normalLoads;
   const u=p.command[r.a],v=p.command[l.a];
   const dist=b=>dot(delta(a.cop,origin(p,b)),a.frame);
   const demand=redistribute(u.requested,v.requested,N[7]??0,N[10]??0,dist(7),dist(10));
   const need=Math.max(0,Math.abs(u.requested)-18,Math.abs(v.requested)-18);
   const offset=clamp(demand,-need,need);
   if(this.diagnostic)this.diagnostic.offset=offset;
   for(const [j,z,sign] of [[r,u,1],[l,v,-1]]){
     z.requested+=sign*offset;
     z.applied=clamp(z.requested,-j.gear,j.gear);
     p.data.ctrl[j.a]=z.applied/j.gear;
   }
   p.balance.saturated=p.command.filter(x=>x.requested!==x.applied).map(x=>x.name);
 }
 reference(c,v,feet,f){
   const {p,memory:a,options:o}=this;
   if(!a.frame&&!p.grab&&!p.push)return super.reference(c,v,feet,f);
   const r=p.data.xmat;
   if(!a.frame||(p.grab&&!a.gripped&&a.phase==='Station')){
     a.frame=unit([r[63]+r[90],r[66]+r[93]],[1,0]);
     a.center=null;a.start=c.slice();
   }
   a.gripped=!!p.grab;
   const point=p.grab?p.worldPoint(p.grab.body,p.grab.local):p.push?vec(p.data.xipos,3*p.push.body):c;
   const weight=p.model.body_subtreemass[1]*9.81,loads=p.reactions.normalLoads;
   const d=this.assessment=assess({c,v,feet,point,f,weight,loads,forward:a.frame,
     limit:this.limit,contacts:this.state.points});
   const {forward,left,mid,mx,my}=d;
   a.center??=mid.slice();
   const reserve=j=>j.gear-Math.abs(p.command[j.a]?.applied??0);
   const group=re=>Math.min(...p.joints.filter(j=>re.test(j.name)).map(reserve));
   const reserves={ankles:this.ankles.map(reserve),hips:group(/hip/),arms:group(/shoulder|elbow/)};
   const diag=this.diagnostic=preview({d,loads,feet,points:this.state.points,H:vec(p.data.subtree_angmom,3),
     reserves,friction:this.friction,weight,omega:Math.sqrt(9.81/c[2]),pressure:this.pressure??mid});
   const fx=dot(f,forward),fy=dot(f,left),mag=Math.hypot(fx,fy);
   const enter=phase=>{a.phase=phase;a.since=p.steps};
   const elapsed=()=>(p.steps-a.since)*p.dt;
   const policy=o.action??'auto';
   if(a.phase==='Station'){
     if(!p.grab&&!p.push){
       delete a.response;delete a.start;delete a.begin;delete a.anchor;
       a.commit=false;a.risk=0;a.landed=0;a.event=null;
     }
     a.start??=c.slice();
     const e=delta(d.xi,a.start);
     if(mag>8&&((dot(v,f)>0&&Math.hypot(v[0],v[1])>.02)||(dot(e,f)>0&&Math.hypot(...e)>.008)))a.response??=p.steps;
     a.risk=diag.critical?(a.risk??0)+1:0;
     const need=a.risk>=64&&diag.best.post>0&&diag.release>-.07;
     const lateral=Math.abs(diag.roll)>.075&&diag.mos<.015;
     const step=policy==='step'||policy==='auto'&&need;
     const request=step||policy==='transfer'||policy==='auto'&&lateral;
     const choice=diag.best;
     if(a.response!=null&&request&&!diag.ambiguous&&fx>0&&Math.abs(fy)<.75*fx&&!choice.collision&&!diag.outside){
       a.support=choice.b;
       a.anchor=feet[foot(a.support)].slice();a.begin=p.steps;
       a.unloaded=a.clear=a.landed=a.loss=0;a.event=null;a.commit=step;
       a.rise=clamp(.56+.1*(choice.unload-1),.5,.65);
       a.rate=clamp(1.04+.2*(choice.unload-1),.94,1.14);
       enter('Transfert');
     }
   }
   const sign=side(a.support),free=17-a.support;
   const dt=a.begin===undefined?0:(p.steps-a.begin)*p.dt;
   const choice=diag.choices[foot(a.support)];
   const load=loads[a.support]??0,other=loads[free]??0;
   if(a.phase==='Transfert'){
     a.risk=diag.critical?a.risk+1:0;
     if(policy==='auto'&&!a.commit&&a.risk>=64&&dt<.5&&!diag.outside&&choice.post>0&&diag.release>-.07)a.commit=true;
     a.unloaded=load>100&&other<15?a.unloaded+1:0;
     if(!p.grab&&!p.push||fx<0||!a.commit&&dt>=1.8||a.commit&&mag<3||diag.outside)enter('Retour');
     else if(a.commit&&a.unloaded>=60&&!choice.collision){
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
   const shift=active?smooth(dt/a.rise)*returning:0;
   const full=active&&a.commit?smooth((dt-a.rise)/a.rate)*returning:0;
   const base=-.018+Math.min(.014,.0016*Math.max(0,fx));
   const sx=a.anchor?dot(delta(a.anchor,mid),forward)-.032:base;
   // Réserve de moment. La correction est une référence de tâche du CDM,
   // jamais une modification de pose ou une force appliquée à la racine.
   const ramp=a.response===undefined?0:smooth((p.steps-a.response)*p.dt/.35);
   let back=ramp*(mx>=0?clamp(mx-.045,0,.036):-clamp(-mx-.015,0,.05));
   // Une réception chargée agrandit la zone accessible vers l’avant.
   // Restaurer progressivement la marge derrière le talon avancé.
   if(a.support!==null&&a.landed>=40){
     const extra=Math.max(0,dot(delta(feet[foot(free)],a.anchor),forward));
     const loadGain=a.phase==='Retour'?smooth(e/.6):1;
     back=Math.max(0,back-.16*extra*loadGain);
   }
   const landing=a.phase==='Avancée'?smooth((e-a.duration+.22)/.76):a.phase==='Pose'?smooth((e+.22)/.76):a.phase==='Retour'?1:0;
   const q=plus(plus(mid,forward,base+(sx-base)*full-back),left,sign*(.052*shift+(.049-.036*landing)*full));
   const ref={x:q[0],y:q[1],roll:-sign*(shift*.023+full*.102),pitch:.095-.055*shift+.08*full,shift,full,sign};
   if(['Flexion','Avancée','Pose'].includes(a.phase)){
     // Continuer à réestimer la pose en vol, y compris au lâcher.
     // Réduire les corrections près du sol et figer dès la réception.
     const fade=a.phase==='Pose'?1-smooth(e/.25):1;
     const gain=p.dt*8*fade;
     const reversing=fx<0||!p.grab;
     a.travel+=gain*((reversing?0:choice.travel)-a.travel);
     a.spread+=gain*(choice.spread-a.spread);
     const duration=clamp(.46+.8*(a.travel-.055)-.24*dot(v,forward),.37,.53);
     a.duration+=gain*(duration-a.duration);
     const swing=a.phase==='Avancée'?smooth(e/(a.duration-.06)):a.phase==='Pose'?1:0;
     const lift=a.phase==='Flexion'?smooth(e/.25):a.phase==='Pose'?1-smooth(e/.32):1;
     const target=plus(plus(a.takeoff,forward,swing*a.travel),left,swing*a.spread);
     ref.swing=[...target,a.phase==='Flexion'?a.takeoff[2]+lift*(.051-a.takeoff[2]):.0236+lift*.0274];
     ref.swing[2]+=lift*clamp(Math.abs(a.spread)*.3,0,.005);
     ref.yaw=clamp(a.spread/.20,-.08,.08)*swing;
     ref.free=free;
     this.assessment.pose={goal:ref.swing,duration:a.duration,travel:a.travel,spread:a.spread};
   }
   if(a.phase==='Retour'&&e>=.6){
     a.two=other>30&&load>30?(a.two??0)+1:0;
     if(a.two>=40){a.two=0;enter('Double appui')}
   }
   if(a.phase==='Double appui'&&(load<1||other<1))a.event='Reprise de charge incomplète';
   if(a.phase==='Double appui'&&!p.grab&&Math.abs(dot(delta(c,mid),left))<.025){
     a.support=null;enter('Station');
   }
   return ref;
 }
  drive(){
    const p=this.p,{mj,model:m,data:d}=p,a=this.memory;
    const c=vec(d.subtree_com,3),v=vec(d.subtree_linvel,3),f=p.imposed??(!p.grab&&p.push?p.push.force:traction(p));
    a.force=f;
    if(a.support!==null){
      const foot=origin(p,a.support);
      a.loss=(p.reactions.normalLoads[a.support]||0)<1?a.loss+1:0;
      if(a.loss>=20||Math.hypot(foot[0]-a.anchor[0],foot[1]-a.anchor[1])>=.025)
        a.abort='Appui perdu';
    }
    if(d.time>.5 && (tilt(p)>=Math.PI/9||p.reactions.supportedBodies.some(b=>b!==7&&b!==10)))
      a.abort='Hors équilibre';
    if(p.fallen||d.time>.5&&(d.xpos[5]<.65||d.xmat[17]<.4))p.fallen=true;
    if(p.fallen||a.abort){
      a.phase=p.fallen?'Chute':a.abort;
      p.command=[];return;
    }
    if(d.time<.38){
      this.original.call(p);
      for(const j of p.joints)if(j.name.endsWith('knee')){
        const u=p.command[j.a];
        u.requested-=.25*j.gear;
        d.ctrl[j.a]=clamp(d.ctrl[j.a]-.25,-1,1);
        u.applied=d.ctrl[j.a]*j.gear;
      }
      return;
    }
    const feet=[origin(p,7),origin(p,10)],ref=this.reference(c,v,feet,f);
    const axis=a.frame??[1,0],normal=[-axis[1],axis[0]];
    const world=(x,y)=>[axis[0]*x+normal[0]*y,axis[1]*x+normal[1]*y];
    const orientation=(u,yaw=0)=>{
      const r=d.xmat,roll=-normal[0]*r[u+2]-normal[1]*r[u+5],pitch=axis[0]*r[u+2]+axis[1]*r[u+5];
      return [...world(roll,pitch),normal[0]*r[u]+normal[1]*r[u+3]-yaw];
    };
    const t=this.tasks,[P,R,DP,DR,B,G]=this.buffers;
    t.clear();
    // Foot accelerations include the convective term Jdot v.
    for(let i=0;i<2;i++){
      const foot=i?10:7,point=feet[i];
      mj.mj_jacBody(m,d,P,R,foot);mj.mj_jacDot(m,d,DP,DR,point,foot);
      for(let k=0;k<3;k++){
        const vp=spatial(P.GetView(),k,d.qvel),w=spatial(R.GetView(),k,d.qvel);
        const swinging=ref.free===foot;
        const ap=swinging?900*(ref.swing[k]-point[k])-60*vp:-30*vp;
        const ar=swinging?-400*orientation(9*foot,ref.yaw)[k]-40*w:-30*w;
        t.row(P.GetView(),k,ap-spatial(DP.GetView(),k,d.qvel),45);
        t.row(R.GetView(),k,ar-spatial(DR.GetView(),k,d.qvel),8);
      }
    }
    mj.mj_jacSubtreeCom(m,d,P,1);
    const diff=[ref.x-c[0],ref.y-c[1]];
    let ax=24*dot(diff,axis)-10*dot(v,axis),ay=64*dot(diff,normal)-16*dot(v,normal);
    if(['Avancée','Pose','Retour','Double appui'].includes(a.phase)){
      const lat=dot(delta(c,a.center),normal);
      const limit=clamp(.20+7*(.085-ref.sign*lat),.14,.55);
      ay=ref.sign*clamp(ref.sign*ay,-limit,.75);
      ax=clamp(ax,-.35,p.grab?.35:clamp(.10+4*(.05-dot(diff,axis)),.08,.35));
    }
    const accXY=world(ax,ay);
    for(let k=0;k<2;k++)t.row(P.GetView(),k,accXY[k],35);
    mj.mj_jacBody(m,d,P,R,1);
    const orient=orientation(9),torso=[...world(ref.roll,ref.pitch),0];
    for(let k=0;k<3;k++){
      const w=spatial(R.GetView(),k,d.qvel);
      t.row(R.GetView(),k,144*(torso[k]-orient[k])-24*w,8);
    }
    for(const j of p.joints){
      const name=j.name,q=d.qpos[j.q],dv=d.qvel[j.v];
      let target=0,weight=.08,kp=80;
      if(name.includes('knee')){target=-.38-.35*ref.full;weight=(a.support===7?j.name.startsWith('left'):j.name.startsWith('right'))?.8-.72*ref.full:.8}
      if(name.includes('abdomen')){target=name==='abdomen_y'?-.08:name==='abdomen_x'?-.04*ref.sign*ref.full:0;weight=name==='abdomen_x'?3:.8}
      if(j.a>=15){
        target=name.endsWith('elbow')?-.22:0;weight=2;kp=100;
        // Abduct the pulled arm instead of leaning farther away from it.
        if((a.support===7&&j.a>=18)||(a.support===10&&j.a<18)){
          target+=ref.full*(name.endsWith('elbow')?-.2:-ref.sign*(name.endsWith('1') ? .22 : .14));
        }
      }
      t.joint(j.v,kp*(target-q)-2*Math.sqrt(kp)*dv,weight);
      // Avoid adduction stops and knee singularities during reaching. The
      // barrier is an acceleration objective, never a state projection.
      if(name.endsWith('ankle_y')){
        const safe=m.jnt_range[2*j.j]+.06;
        const near=smooth((safe-q-.08*dv)/.06);
        if(near>0)t.joint(j.v,400*(safe-q)-40*dv,5*near);
      }
      if(name.endsWith('hip_x')||name.endsWith('knee')){
        const safe=name.endsWith('hip_x') ? .04 : -.20;
        const near=smooth((q+.08*dv-safe)/(safe>0?.035:.14));
        if(near>0)t.joint(j.v,400*(safe-q)-40*dv,5*near);
      }
    }
    const acc=t.solve();
    mj.mj_mulM(m,d,B,Array.from(acc));
    const b=B.GetView();
    for(let i=0;i<N;i++)b[i]+=d.qfrc_bias[i]-d.qfrc_passive[i];
    const g=G.GetView();g.fill(0);
    if(p.grab)mj.mj_applyFT(m,d,f,[0,0,0],p.worldPoint(p.grab.body,p.grab.local),p.grab.body,G);
    else if(p.push)mj.mj_applyFT(m,d,f,[0,0,0],vec(d.xipos,3*p.push.body),p.push.body,G);
    for(let i=0;i<N;i++)b[i]-=g[i]*(i>=21 ? .6 : 1);
    // Unactuated floating-base equations give the required ground wrench.
    // Allocate its vertical load at the foot centers and its yaw via friction.
    const F=vec(b),root=origin(p,1),mat=d.xmat;
    const torque=sum(cross(root,F),[0,1,2].map(k=>mat[9+3*k]*b[3]+mat[10+3*k]*b[4]+mat[11+3*k]*b[5]));
    const z=Math.max(50,F[2]),cop=[-torque[1]/z,torque[0]/z,0];
    const recoverLoad=a.phase==='Pose'?smooth(((p.steps-a.since)*p.dt-.28)/.2):a.phase==='Retour'?1:0;
    const inset=.017*ref.full*(1-recoverLoad);
    const y0=dot(feet[0],normal)-.01+inset,y1=dot(feet[1],normal)+.01-inset;
    // The desired wrench on the newly landed foot must not vanish when
    // torso angular momentum changes during straightening. This is a soft
    // torque objective. The contact solver remains free to separate or slip.
    // While counting the 60 low-load contacts, ask for a residual 6 N,
    // then taper the request during the first 35 ms of knee flexion.
    const preload=a.phase==='Transfert'?1:
      a.phase==='Flexion'?1-smooth((p.steps-a.since)*p.dt/.035):0;
    const retain=a.phase==='Retour' && a.landed>=40 && p.grab ? .09 : (6/z)*preload;
    const left=clamp((dot(cop,normal)-y0)/Math.max(.08,y1-y0),a.support===7?retain:0,a.support===10?1-retain:1);
    const yaw=torque[2]-cross(cop,F)[2];
    const couple=clamp(this.yawShare(left,y1-y0)*yaw/Math.max(.08,y1-y0),-z*Math.min(left,1-left)*.55,z*Math.min(left,1-left)*.55);
    g.fill(0);
    for(let i=0;i<2;i++){
      const frac=i?left:1-left;
      const lateral=(i?y1:y0)-(left*y1+(1-left)*y0);
      const point=[...plus(cop,normal,lateral),0],load=scale(F,frac);
      for(let k=0;k<2;k++)load[k]+=(i?-couple:couple)*axis[k];
      mj.mj_applyFT(m,d,load,[0,0,(yaw-couple*(y1-y0))*frac],point,i?10:7,G);
    }
    p.command=[];p.balance={com:c,velocity:v,support:feet[+(a.support===10)],tilt:tilt(p),saturated:[]};
    for(const j of p.joints){
      const requested=b[j.v]-g[j.v],applied=clamp(requested,-j.gear,j.gear);
      d.ctrl[j.a]=applied/j.gear;
      if(applied!==requested)p.balance.saturated.push(j.name);
      p.command.push({name:j.name,requested,applied});
    }
    a.cop=cop;
  }
}
