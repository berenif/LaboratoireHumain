// No dynamics solve, warm-start update or alteration of the integration state.
export function syncKinematics({mj,model:m,data:d}) {
  mj.mj_kinematics(m,d);
  mj.mj_comPos(m,d);
  mj.mj_comVel(m,d);
  mj.mj_subtreeVel(m,d);
}

export const vec = (v,i=0) => [v[i],v[i+1],v[i+2]];
export const origin = (p,b) => vec(p.data.xpos,3*b);
export const tilt = p => Math.acos(Math.max(-1,Math.min(1,p.data.xmat[17])));

// Reconstruct the two capsule endpoints from the current body frame.
// geom_xpos may belong to the previous contact solve.
export function sole(p,b) {
  const m=p.model;
  let z=Infinity;
  for(let i=m.body_geomadr[b]; i<m.body_geomadr[b]+m.body_geomnum[b]; i++){
    const [w,x,y]=vec(m.geom_quat,4*i), q=m.geom_quat[4*i+3];
    const axis=[2*(x*q+w*y),2*(y*q-w*x),1-2*(x*x+y*y)];
    const r=p.data.xmat, k=9*b+6;
    const dz=Math.abs(r[k]*axis[0]+r[k+1]*axis[1]+r[k+2]*axis[2])*m.geom_size[3*i+1];
    z=Math.min(z,p.worldPoint(b,vec(m.geom_pos,3*i))[2]-dz-m.geom_size[3*i]);
  }
  return z;
}

const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
const smooth=u=>{u=clamp(u,0,1);return u*u*u*(10+u*(6*u-15))};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const sum=(a,b)=>a.map((v,i)=>v+b[i]);
const scale=(a,k)=>a.map(x=>k*x);
const N=27;

// Damped least squares for spatial accelerations. A row is a task Jacobian.
// Center-of-mass / foot tasks are in m/s², orientation and posture in rad/s².
class Tasks {
  H=new Float64Array(N*N);
  rhs=new Float64Array(N);
  clear(){
    this.H.fill(0);this.rhs.fill(0);
    for(let i=0;i<N;i++)this.H[i*N+i]=.0001;
  }
  joint(i,target,w){
    this.H[i*N+i]+=w*w;this.rhs[i]+=target*w*w;
  }
  row(J,k,target,w){
    const l=k*N;
    for(let i=0;i<N;i++){
      const a=J[l+i]*w*w;
      if(a===0)continue;
      this.rhs[i]+=a*target;
      for(let j=0;j<=i;j++)this.H[i*N+j]+=a*J[l+j];
    }
  }
  solve(){
    const L=this.H,b=this.rhs;
    for(let i=0;i<N;i++){
      for(let j=0;j<=i;j++){
        let a=L[i*N+j];
        for(let k=0;k<j;k++)a-=L[i*N+k]*L[j*N+k];
        L[i*N+j]=i===j?Math.sqrt(a):a/L[j*N+j];
      }
      for(let j=0;j<i;j++)b[i]-=L[i*N+j]*b[j];
      b[i]/=L[i*N+i];
    }
    for(let i=N-1;i>=0;i--){
      for(let j=i+1;j<N;j++)b[i]-=L[j*N+i]*b[j];
      b[i]/=L[i*N+i];
    }
    return b;
  }
}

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

// A single, opt-in owner of Physics.control. The unchanged Physics.step
// applies the actual external force and calls the native integrator once.
export class Recovery {
  tasks=new Tasks();
  constructor(p){
    this.p=p;
    this.original=p.control;
    this.tolerance=p.model.opt.tolerance;
    p.model.opt.tolerance=1e-14;
    this.memory={phase:'Station',support:null,origin:p.steps,force:[0,0,0]};
    this.buffers=[81,81,81,81,27,27].map(n=>new p.mj.DoubleBuffer(n));
    p.control=()=>this.control();
    this.refresh([]);
  }
  dispose(){
    this.p.control=this.original;
    this.p.model.opt.tolerance=this.tolerance;
    this.buffers.forEach(b=>b.delete());
  }
  refresh(points){
    const p=this.p,{mj,model:m,data:d}=p;
    mj.mj_fwdPosition(m,d);mj.mj_fwdVelocity(m,d);mj.mj_subtreeVel(m,d);
    const a=this.memory;
    this.state={phase:a.phase,support:a.support,com:vec(d.subtree_com,3),velocity:vec(d.subtree_linvel,3),
      force:a.force,points,event:a.event};
  }
  step(inspect){
    const p=this.p, t=p.data.time;
    p.step();
    p.reactions.atTime=t;
    inspect?.();
    const points=[],cs=p.data.contact;
    try{
      for(let i=0;i<p.data.ncon;i++){
        const c=cs.get(i);
        try{
          const a=p.model.geom_bodyid[c.geom1], b=p.model.geom_bodyid[c.geom2];
          if(a*b!==0||![7,10].includes(a+b))continue;
          p.mj.mj_contactForce(p.model,p.data,i,p.contactBuffer);
          if(p.contactBuffer.GetView()[0]>.1)points.push(vec(c.pos));
        } finally { c.delete() }
      }
    } finally {cs.delete()}
    this.refresh(points);
  }
  reference(c,v,feet,f){
    const p=this.p,a=this.memory;
    const center=scale(sum(...feet),.5);
    const xi=c[0]+v[0]*Math.sqrt(Math.max(.1,c[2])/9.81);
    if(!p.grab)a.quiet=c[0];
    if(a.phase==='Station'&&p.grab&&f[0]>8&&f[0]>Math.abs(f[1])&&(xi-a.quiet>.008||v[0]>.02)){
      a.support=p.grab.body>=14?7:10;
      a.phase='Transfert';a.begin=p.steps;
    }
    const sign=a.support===7?-1:1;
    const dt=(p.steps-a.begin)*p.dt;
    const shift=a.phase==='Transfert'?smooth(dt/.56):0;
    const wantedX=center[0]+-.018+Math.min(.014,.0016*Math.max(0,f[0]));
    return {x:wantedX,y:center[1]+sign*shift*.052,roll:-sign*shift*.023,
      pitch:.095-.055*shift,shift};
  }
  control(){
    const p=this.p,{mj,model:m,data:d}=p,a=this.memory;
    const c=vec(d.subtree_com,3),v=vec(d.subtree_linvel,3),f=traction(p);
    a.force=f;
    if(p.fallen||d.time>.5&&(d.xpos[5]<.65||d.xmat[17]<.4)){
      p.fallen=true;a.phase='Chute';p.command=[];return;
    }
    if(d.time<.38){
      this.original.call(p);
      for(const j of p.joints)if(j.name.endsWith('knee')){
        d.ctrl[j.a]=clamp(d.ctrl[j.a]-.25,-1,1);
      }
      return;
    }
    const feet=[origin(p,7),origin(p,10)],ref=this.reference(c,v,feet,f);
    const t=this.tasks,[P,R,DP,DR,B,G]=this.buffers;
    t.clear();
    // Foot accelerations include the convective term Jdot v.
    for(let i=0;i<2;i++){
      const foot=i?10:7,point=feet[i];
      mj.mj_jacBody(m,d,P,R,foot);mj.mj_jacDot(m,d,DP,DR,point,foot);
      for(let k=0;k<3;k++){
        const vp=spatial(P.GetView(),k,d.qvel),w=spatial(R.GetView(),k,d.qvel);
        const ap=-30*vp,ar=-30*w;
        t.row(P.GetView(),k,ap-spatial(DP.GetView(),k,d.qvel),45);
        t.row(R.GetView(),k,ar-spatial(DR.GetView(),k,d.qvel),8);
      }
    }
    mj.mj_jacSubtreeCom(m,d,P,1);
    for(let k=0;k<2;k++){
      const target=k?ref.y:ref.x;
      t.row(P.GetView(),k,(k?64:24)*(target-c[k])-(k?16:10)*v[k],35);
    }
    mj.mj_jacBody(m,d,P,R,1);
    const orient=[-d.xmat[14],d.xmat[11],d.xmat[12]];
    for(let k=0;k<3;k++){
      const w=spatial(R.GetView(),k,d.qvel);
      t.row(R.GetView(),k,144*([ref.roll,ref.pitch,0][k]-orient[k])-24*w,8);
    }
    for(const j of p.joints){
      const name=j.name,q=d.qpos[j.q],dv=d.qvel[j.v];
      let target=0,weight=.08,kp=80;
      if(name.includes('knee')){target=-.38;weight=.8}
      if(name.includes('abdomen')){target=name==='abdomen_y'?-.08:0;weight=.8}
      if(j.a>=15){target=name.endsWith('elbow')?-.22:0;weight=2;kp=100}
      t.joint(j.v,kp*(target-q)-2*Math.sqrt(kp)*dv,weight);
    }
    const acc=t.solve();
    mj.mj_mulM(m,d,B,Array.from(acc));
    const b=B.GetView();
    for(let i=0;i<N;i++)b[i]+=d.qfrc_bias[i]-d.qfrc_passive[i];
    const g=G.GetView();g.fill(0);
    if(p.grab)mj.mj_applyFT(m,d,f,[0,0,0],p.worldPoint(p.grab.body,p.grab.local),p.grab.body,G);
    for(let i=0;i<N;i++)b[i]-=g[i]*(i>=21?.6:1);
    // Unactuated floating-base equations give the required ground wrench.
    // Allocate its vertical load at the foot centers and its yaw via friction.
    const F=vec(b),root=origin(p,1),mat=d.xmat;
    const torque=sum(cross(root,F),[0,1,2].map(k=>mat[9+3*k]*b[3]+mat[10+3*k]*b[4]+mat[11+3*k]*b[5]));
    const z=Math.max(50,F[2]),cop=[-torque[1]/z,torque[0]/z,0];
    const y0=feet[0][1]-.01,y1=feet[1][1]+.01;
    const left=clamp((cop[1]-y0)/Math.max(.08,y1-y0),0,1);
    const yaw=torque[2]-cross(cop,F)[2];
    const couple=clamp(yaw/Math.max(.08,y1-y0),-z*Math.min(left,1-left)*.55,z*Math.min(left,1-left)*.55);
    g.fill(0);
    for(let i=0;i<2;i++){
      const frac=i?left:1-left;
      const point=[cop[0],i?y1:y0,0],load=scale(F,frac);
      load[0]+=i?-couple:couple;
      mj.mj_applyFT(m,d,load,[0,0,0],point,i?10:7,G);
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
