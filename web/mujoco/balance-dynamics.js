// Commande instantanée du mannequin libre. Les forces d'appui calculées
// ici restent des inconnues du solveur. Seuls les 21 moteurs sont pilotés.
import {projectQP} from './r28-inverse.js';
import {vec,tilt} from './recovery.js';

const N=27;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function dot(x,y){
  let s=0;
  for(let i=0;i<x.length;i++)s+=x[i]*y[i];
  return s;
}
function spatial(J,k,v){
  let s=0;
  for(let j=0;j<N;j++)s+=J[N*k+j]*v[j];
  return s;
}
const up=[0,0,1];
// Centre décalé vers l’extérieur du pied et demi-largeur admissible
// de la pression, dans le même repère que le choix du pied porteur.
const soleOffset=.010;
export const pressureHalfWidth=.012;
export const outerEdge=soleOffset+pressureHalfWidth;

// Effort du ressort au même instant que Physics.step, exprimé au point de prise.
export function external(p){
  const g=p.grab;
  if(g){
    const point=p.worldPoint(g.body,g.local);
    const raw=point.map((x,k)=>120*(g.target[k]-x)-12*(x-g.previous[k])/p.dt);
    const scale=180/Math.max(180,Math.hypot(...raw));
    return {body:g.body,point,force:raw.map(x=>x*scale)};
  }
  if(p.push)return {body:p.push.body,point:vec(p.data.xipos,3*p.push.body),force:p.push.force};
  return {body:0,point:[0,0,0],force:[0,0,0]};
}

export class Dynamics {
  constructor(controller){
    this.ctl=controller;
    this.inertia=new controller.p.mj.DoubleBuffer(N*N);
  }
  dispose(){this.inertia.delete()}
  // Au départ le mannequin est en vol. Avant le premier impact, viser le
  // point où le moment au sol changerait de signe. La descente réduit la
  // distance de capture : h*sqrt(g/h) - vz ≈ 4,96 m/s à la réception.
  flight(ref){
    const {p,tasks:t,buffers:[P,R,DP,DR]}=this.ctl;
    const {data:d,model:m,mj}=p,{axis,c,v,effort,feet}=ref;
    const left=[-axis[1],axis[0]],mass=m.body_subtreemass[1];
    const h=vec(d.subtree_angmom,3),vel=d.qvel,mat=d.xmat;
    const dx=(.85*v[0]+h[1]/mass)/4.96,dy=(.85*v[1]-h[0]/mass)/4.96;
    const x=clamp(dx*axis[0]+dy*axis[1],-.12,.12);
    const y=clamp(dx*left[0]+dy*left[1],-.10,.10);
    // Si l’effort va se poursuivre au sol, répartir l’écart entre
    // les deux jambes pendant le vol. Plus on descend vite, moins
    // il reste de temps pour décaler les deux pieds ensemble.
    const loaded=ref.preload;
    const fx=dot(axis,ref.beta),fy=dot(left,ref.beta);
    const lateral=Math.abs(fy)/Math.max(.001,Math.hypot(fx,fy));
    const spread=loaded ? Math.min(1,lateral/(fx>0 ? 1 : .33)) : 0;
    const down=.30*clamp(-v[2]/2,0,1);
    const advance=loaded ? (x>0 ? .76 : 1.25)*x-.006 : (x>0 ? .76 : 1.04)*x-.012;
    const half=.09+(.45+1.05*spread)*Math.abs(y)+.72*spread*Math.abs(fy);
    const kp=loaded ? 225 : 1500,kd=loaded ? 30 : 72;
    const dz=new Float64Array(N);
    let drift=0;
    for(const id of [7,10]){
      const foot=feet[id],sign=id===7?-1:1;
      const offset=(loaded ? .30 : .50)*y+sign*half;
      mj.mj_jacBody(m,d,P,R,id);
      mj.mj_jacDot(m,d,DP,DR,foot,id);
      const J=P.GetView(),W=R.GetView(),u=9*id;
      const angle=[-mat[u+5],mat[u+2],left[0]*mat[u]+left[1]*mat[u+3]];
      for(let k=0;k<2;k++){
        // Une poussée maintenue dès le départ persiste après le contact.
        const shift=loaded ? ((fx>0 ? .60 : .35)-down)*fx*axis[k]+(.12-down)*fy*left[k] :
          p.push?.held ? .30*ref.beta[k] : 0;
        const goal=c[k]+advance*axis[k]+offset*left[k]+shift;
        const acc=kp*(goal-foot[k])+kd*(v[k]-spatial(J,k,vel))+effort.force[k]/mass;
        t.row(J,k,acc-spatial(DP.GetView(),k,vel),10);
      }
      for(let k=0;k<3;k++){
        const acc=-1000*angle[k]-62*spatial(W,k,vel);
        t.row(W,k,acc-spatial(DR.GetView(),k,vel),4);
      }
      for(let j=0;j<N;j++)dz[j]+=sign*J[2*N+j];
      drift+=sign*spatial(DP.GetView(),2,vel);
    }
    // Garder les semelles à même hauteur sans contraindre la chute libre.
    t.row(dz,0,1600*(feet[7][2]-feet[10][2])-78*spatial(dz,0,vel)-drift,12);
  }
  // Estimer la vitesse tangentielle restante à la pose, rotation comprise.
  // La courbe freine déjà la cheville. Ne compléter ce freinage que dans
  // le dernier centimètre, quand il resterait plus de 25 cm/s au sol.
  slowSole(ref,id){
    const {p,tasks:t,buffers:[P,R,DP,DR]}=this.ctl;
    const {mj,model:m,data:d}=p;
    const {touch,acc}=ref;
    mj.mj_jac(m,d,P,R,touch,id);
    const J=P.GetView(),v=d.qvel;
    const vx=spatial(J,0,v),vy=spatial(J,1,v),vz=spatial(J,2,v);
    const speed=Math.hypot(vx,vy);
    const gap=touch[2]-(ref.ground?.[id].z??0);
    const delay=clamp(gap/Math.max(.15,-vz),0,.035);
    const along=(vx*acc[0]+vy*acc[1])/Math.max(.01,speed);
    const arrival=speed+delay*Math.min(0,along)*.9;
    const risk=clamp((arrival-.25)/(.55-.25),0,1);
    if(!risk)return;
    const weight=36*clamp((.010-gap)/.010,0,1)*risk;
    mj.mj_jacDot(m,d,DP,DR,touch,id);
    for(let k=0;k<2;k++){
      const brake=clamp(-70*(k===0?vx:vy),-250,250);
      t.row(J,k,brake-spatial(DP.GetView(),k,v),weight);
    }
  }
  // En course, deux trajectoires de pied peuvent se chevaucher. Un pied
  // libre ne fournit aucun torseur au solveur, y compris pendant le vol.
  stride(ref,stance){
    const {p,tasks:t,buffers:[P,R,DP,DR]}=this.ctl;
    const {mj,model:m,data:d}=p;
    const {gait:g,left,feet,time}=ref;
    const {qvel:qd,xmat:mat}=d;
    const cos=Math.cos(g.footYaw),sin=Math.sin(g.footYaw);
    for(const id of [7,10]){
      const f=g.swing[id],foot=feet[id];
      const floor=ref.ground?.[id];
      mj.mj_jacBody(m,d,P,R,id);
      mj.mj_jacDot(m,d,DP,DR,foot,id);
      const jp=P.GetView(),jr=R.GetView(),i=9*id;
      const rot=[-mat[i+5],mat[i+2],cos*mat[i+3]-sin*mat[i]];
      for(let k=0;k<3;k++){
        const vel=spatial(jp,k,qd),omega=spatial(jr,k,qd);
        let acc;
        if(f&&k<2){
          // Raccord cubique depuis la vitesse mesurée vers une pose à
          // vitesse nulle. Garder un horizon minimal au ras du sol.
          const h=Math.max(.048,f.end-time-(f.lead??.025));
          acc=f.hold?-65*vel:6*(f.goal[k]-foot[k])/(h*h)-4*vel/h;
        }else if(f)acc=f.az+100*(f.vz-vel)+2500*(f.z-foot[2]);
        else acc=700*(k===2 ? .026+(floor?.z??0)-foot[k] : 0)-60*vel;
        t.row(jp,k,acc-spatial(DP.GetView(),k,qd),f?35:120);
        // Tourner le pied libre et laisser le porteur dans son orientation.
        const toe=(f&&k<2?f.toe*left[k]:0)-(floor&&k===1?Math.sin(floor.angle):0);
        const ang=-(f?1000:k===2?0:450)*(rot[k]-toe)-(f?64:58)*omega;
        t.row(jr,k,ang-spatial(DR.GetView(),k,qd),k===2?5:12);
      }
      if(!f)stance.push(id);
    }
    mj.mj_jacSubtreeCom(m,d,P,1);
    for(let k=0;k<3;k++){
      // Les trois lignes de translation de la base donnent le terme
      // convectif du centre de masse une fois la gravité retirée.
      const bias=d.qfrc_bias[k]/m.body_subtreemass[1]+m.opt.gravity[k];
      t.row(P.GetView(),k,g.acc[k]-bias,k===2?38:20);
    }
  }
  solve(ref){
    const {p,tasks:t,buffers:[P,R,DP,DR,,G]}=this.ctl;
    const {mj,model:m,data:d}=p;
    const {c,v,axis,side,feet,free,effort}=ref;
    const left=[-axis[1],axis[0]];
    const posture=ref.posture;
    const q=d.qpos,qd=d.qvel,mat=d.xmat;
    const orientation=id=>{
      const i=9*id;
      return [-mat[i+5],mat[i+2],left[0]*mat[i]+left[1]*mat[i+3]];
    };
    t.clear();
    const stance=[];
    const air=ref.airborne,gait=ref.gait;
    if(gait)this.stride(ref,stance);
    else if(air)this.flight(ref);
    else{
      for(const id of [7,10]){
        const foot=feet[id],rot=orientation(id),swing=id===free;
        const floor=ref.ground?.[id],level=floor?.z??0;
        if(floor)rot[1]+=Math.sin(floor.angle);
        mj.mj_jacBody(m,d,P,R,id);
        mj.mj_jacDot(m,d,DP,DR,foot,id);
        const jp=P.GetView(),jr=R.GetView();
        // Relever la pointe en avançant et le talon en reculant.
        // La hauteur projetée à 60 ms ramène la semelle à plat à la pose.
        let rock=0;
        if(swing&&ref.walking&&ref.striding){
          const along=spatial(jp,0,qd)*axis[0]+spatial(jp,1,qd)*axis[1];
          const descent=Math.min(0,spatial(jp,2,qd));
          const clearance=clamp((foot[2]-level+.06*descent-.028)/.018,0,1);
          rock=clearance*clamp(-.063*along,-.085,.06);
          if(floor?.angle)rock*=.5;
        }
        // Le rayon des deux capsules du pied est de 27 mm. Quand le
        // porteur remonte vers cette hauteur pendant une impulsion,
        // freiner sa vitesse verticale sur le prochain intervalle.
        const damping=ref.impulse&&!swing ? (1/p.dt)*clamp((foot[2]-level-.0268)/.0002,0,1) : 0;
        for(let k=0;k<3;k++){
          const speed=spatial(jp,k,qd),omega=spatial(jr,k,qd);
          const position=swing?ref.desired[k]:k===2 ? .026+level : foot[k];
          const rising=Math.max(0,speed);
          const hold=id===ref.guarded ? Math.max(ref.tip,(ref.unload??0)*rising/p.dt) : 0;
          const brake=k===2&&!swing ? damping*rising+hold : 0;
          const acc=swing&&ref.stop?-60*speed+(k===2?1500*(.022+level-foot[2]):0):swing?
            ref.acc[k]+90*(ref.speed[k]-speed)+2025*(position-foot[k]):
            700*(position-foot[k])-52*speed-brake;
          t.row(jp,k,acc-spatial(DP.GetView(),k,qd),swing?52:120);
          // Amortir le lacet du pied porteur en marche. Préserver le
          // déroulé talon-pointe et la liberté de la cheville en vol.
          const rate=swing?62:ref.walking&&k===2?42+68*ref.room:42;
          const ang=-(swing?1000:450)*(rot[k]-(k<2 ? rock*left[k] : 0))-rate*omega;
          t.row(jr,k,ang-spatial(DR.GetView(),k,qd),k===2?5:12);
        }
        if(swing&&ref.touch)this.slowSole(ref,id);
        if(!swing)stance.push(id);
      }
      mj.mj_jacSubtreeCom(m,d,P,1);
      for(let k=0;k<2;k++){
        const target=36*(ref.target[k]-c[k])-12*v[k];
        t.row(P.GetView(),k,target,20);
      }
      // La correction horizontale doit conserver une réserve de charge verticale.
      const span=Math.hypot(feet[7][0]-feet[10][0],feet[7][1]-feet[10][1]);
      const height=.807+.005*posture.rest-.17*Math.max(0,span*span-.18*.18);
      t.row(P.GetView(),2,120*(height+(ref.ground?.z??0)-c[2])-22*(v[2]-(ref.ground?.rate??0)),25);
    }
    mj.mj_jacBody(m,d,P,R,1);
    const torso=orientation(1);
    const lateral=gait&&ref.lateral;
    for(let k=0;k<3;k++){
      const desired=air ? (k===2?0:.075*left[k]) :
        k===2 ? posture.twist : posture.lean*left[k]-posture.roll*axis[k];
      const speed=spatial(R.GetView(),k,qd);
      // Relever la priorité du tronc pendant le pas chassé, sans modifier
      // les contraintes de pression, de couple ou de base flottante.
      const acc=(air?300:gait?230:144)*(desired-torso[k])-(air?36:gait?30:24)*speed;
      const weight=lateral?12:8;
      t.row(R.GetView(),k,acc,ref.preload ? 7 : air ? 2.5 : k===2 ? (gait?6:4) : weight);
    }
    const ranges=m.jnt_range;
    for(const j of p.joints){
      const name=j.name,pos=q[j.q],vel=qd[j.v];
      let target=0,weight=air ? .12 : .08,kp=air?160:80;
      if(name.includes('knee')){
        target=ref.preload ? -.085 : air ? -.16 : posture.knee;
        weight=gait ? .13 : (j.a===6?7:10)===free ? .1 : 1;
        if(gait?.plan){
          // La flexion accompagne la levée de la cheville. Éviter
          // l'extension complète du porteur pendant le transfert.
          const id=j.a===6?7:10;
          const f=gait.swing[id];
          if(f){
            target=-.52-5*Math.max(0,f.z-f.from[2]);
            kp=260;
            weight=pos>-.36?2:.55;
          }else if(pos>-.25){
            kp=350;
            weight=2;
          }
        }
        if(air)kp=550;
      }
      if(name.includes('abdomen')){
        target=name==='abdomen_y' ? -.08 : air ? 0 : name==='abdomen_x' ? .5*posture.roll : -posture.twist;
        weight=air ? .35 : gait||name==='abdomen_x'?3:1;
        if(gait)kp=175;
      }
      if(j.a>=15){
        target=air ? (name.endsWith('elbow')?-.22:0) : posture.arms[j.a-15];
        weight=ref.preload ? .025 : air ? .09 : gait ? 2.5 : 1;
        kp=air?70:lateral?175:gait?480:125;
      }
      t.joint(j.v,kp*(target-pos)-2*Math.sqrt(kp)*vel,weight);
      const lo=ranges[j.j*2]+.025,hi=ranges[j.j*2+1]-(name.includes('knee')?(air||gait ? .06 : .18):.025);
      const future=pos+(gait ? .035 : .065)*vel;
      if(future<lo||future>hi){
        const edge=clamp(future,lo,hi);
        t.joint(j.v,625*(edge-pos)-50*vel,3*clamp(Math.abs(future-edge)/.035,0,1));
      }
    }

    // Variables : accélérations et torseur en chaque centre de semelle.
    // Les six lignes de base flottante sont des égalités, sans moteur fictif.
    const n=N+6*stance.length;
    const zeros=()=>new Float64Array(n);
    const H=new Float64Array(n*n),g=zeros(),rows=[];
    const eq=Array.from({length:N},zeros),bias=new Float64Array(N);
    mj.mj_fullM(m,d,this.inertia);
    G.GetView().fill(0);
    if(effort.body)mj.mj_applyFT(m,d,effort.force,[0,0,0],effort.point,effort.body,G);
    // L’effort complet entre dans le bilan. La souplesse du bras vient
    // de sa consigne articulaire, même si la main est tirée vers le haut.
    const M=this.inertia.GetView(),ext=G.GetView(),b=d.qfrc_bias,passive=d.qfrc_passive;
    for(let i=0;i<N;i++){
      eq[i].set(M.subarray(i*N,i*N+N));
      bias[i]=b[i]-passive[i]-ext[i];
      H.set(t.H.subarray(i*N,i*N+i+1),i*n);
      g[i]=t.rhs[i];
      if(i<6)rows.push({row:eq[i],limit:-bias[i]});
    }
    const zero=[0,0,0],dirs=[[...axis,0],[...left,0],up];
    const moment=[zeros(),zeros()];
    for(const [index,id] of stance.entries()){
      const start=N+6*index;
      const center=feet[id].map((x,k)=>k===2?(ref.ground?.[id].z??0):x+(id===7?-soleOffset:soleOffset)*left[k]);
      for(let k=0;k<6;k++){
        G.GetView().fill(0);
        mj.mj_applyFT(m,d,k<3?dirs[k]:zero,k>=3?dirs[k-3]:zero,center,id,G);
        const jac=G.GetView();
        for(let i=0;i<N;i++)eq[i][start+k]=-jac[i];
        H[(start+k)*(n+1)]=[.001,.001,.0002,1,.05,.2][k];
      }
      // Pression dans la semelle, frottement et couple de lacet limités.
      for(const [k,min,max] of [[0,-.52,.52],[1,-.52,.52],[3,-pressureHalfWidth,pressureHalfWidth],[4,-.127,.059],[5,-.038,.038]]){
        const upper=zeros(),lower=zeros();
        upper[start+k]=1;upper[start+2]=-max;
        lower[start+k]=-1;lower[start+2]=min;
        rows.push({row:upper,limit:0},{row:lower,limit:0});
      }
      for(let k=0;k<2;k++){
        moment[k][start+2]=center[k]-ref.cop[k];
        moment[k][start+3]=left[k];
        moment[k][start+4]=-axis[k];
      }
    }
    for(const r of moment)for(let i=N;i<n;i++)for(let j=N;j<=i;j++)H[i*n+j]+=8*r[i]*r[j];
    for(const j of p.joints){
      const r=eq[j.v];
      rows.push({row:r,limit:j.gear-bias[j.v]},{row:r.map(x=>-x),limit:j.gear+bias[j.v]});
    }
    const result=projectQP(H,g,rows,6);
    p.command=[];p.balance={com:c,velocity:v,support:side?feet[side]:ref.mid,tilt:tilt(p),saturated:[]};
    if(!result.ok)return false;
    for(const j of p.joints){
      const requested=dot(eq[j.v],result.x)+bias[j.v];
      const applied=clamp(requested,-j.gear,j.gear);
      d.ctrl[j.a]=applied/j.gear;
      if(Math.abs(applied)>=j.gear-1e-6)p.balance.saturated.push(j.name);
      p.command.push({name:j.name,requested,applied});
    }
    return true;
  }
}
