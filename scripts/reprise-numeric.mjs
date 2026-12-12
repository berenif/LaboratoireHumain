// Offline, read-only, immediately after Physics.step(), BEFORE refreshing FK.
// See docs/experiments/reprise-numeric.md for the bounds and their scope.
const N = 27, EPS = Number.EPSILON, GATE = 128 * EPS;
const {abs, max, sqrt, hypot} = Math;
const inflated = x => x * (1 + 512 * EPS) + 1e-74;
const bounded = x => abs(x) <= 1e40;
const vector = () => new Float64Array(N);
const matrix = () => new Float64Array(N*N);

// TwoProduct (Dekker) followed by TwoSum. All accepted operands have
// magnitude <=1e40. Omitted tiny products are covered by the additive bound.
function productLow(a,b,p) {
  const u = a*134217729, v = b*134217729;
  const ah = u-(u-a), al = a-ah, bh = v-(v-b), bl = b-bh;
  return al*bl - (((p-ah*bh) - al*bh) - ah*bl);
}
class Dot {
  clear() { this.hi = this.lo = this.terms = 0; }
  add(a,b) {
    if (abs(a)<1e-120 || abs(b)<1e-120) return;
    const p=a*b, e=productLow(a,b,p);
    const t=this.hi+p, z=t-this.hi, f=(this.hi-(t-z))+(p-z);
    this.hi=t;
    this.lo+=e;
    this.lo+=f;
    this.terms+=abs(e)+abs(f);
  }
  get value() { return this.hi + this.lo; }
  get radius() { return 512*EPS*(this.terms + abs(this.value)) + 1e-74; }
  get upper() { return inflated(abs(this.value) + this.radius); }
}

// B = L^-T L^-1, generated independently of MuJoCo's sparse LDL^T.
// No accuracy assumption on B. Its measured defect is enclosed below.
function inverse(H) {
  const L=matrix(), T=matrix(), B=matrix();
  for (let i=0;i<N;i++) {
    for (let j=0;j<=i;j++) {
      let a=H[i*N+j];
      for (let k=0;k<j;k++) a-=L[i*N+k]*L[j*N+k];
      L[i*N+j]=i===j?sqrt(a):a/L[j*N+j];
    }
    for (let j=0;j<=i;j++) {
      let a=+(i===j);
      for (let k=j;k<i;k++) a-=L[i*N+k]*T[k*N+j];
      T[i*N+j]=a/L[i*N+i];
    }
  }
  for (let i=0;i<N;i++) for (let j=0;j<=i;j++) {
    let a=0;
    for (let k=i;k<N;k++) a+=T[k*N+i]*T[k*N+j];
    B[i*N+j]=B[j*N+i]=a;
  }
  return B;
}

function norm(A) {
  let result=0;
  for (let i=0;i<N;i++) {
    let row=0;
    for (let j=0;j<N;j++) row+=abs(A[i*N+j]);
    result=max(result,row);
  }
  return result;
}

function certify(H,r,radius,v) {
  const B=inverse(H);
  if (!B.every(bounded)) return {passed:false};
  const scale=inflated(inflated(norm(H))*inflated(norm(B)));
  let defect=0, brUpper=0;
  const components=vector();
  for (let i=0;i<N;i++) {
    let row=0;
    for (let j=0;j<N;j++) {
      let a=+(i===j);
      for (let k=0;k<N;k++) a-=B[i*N+k]*H[j*N+k]; // symmetric H
      row+=abs(a);
    }
    defect=max(defect,row);
    let a=0, uncertain=0, products=0;
    for (let j=0;j<N;j++) {
      const b=B[i*N+j], p=b*r[j];
      a+=p;
      products+=abs(p);
      uncertain+=abs(b)*radius[j];
    }
    components[i]=inflated(abs(a)+uncertain+128*EPS*products);
    brUpper=max(brUpper,components[i]);
  }
  // Includes forming the diagonal of H and roundoff in the matrix products.
  const inverseDefect=inflated(defect+128*EPS*(1+scale));
  if (!(inverseDefect<1)) return {passed:false,inverseDefect};
  const conditionUpper=inflated(scale/(1-inverseDefect));
  const velocityErrorUpper=inflated(brUpper/(1-inverseDefect));
  let velocityRatio=0;
  for (let i=0;i<N;i++) {
    const error=inflated(components[i]+inverseDefect*velocityErrorUpper);
    velocityRatio=max(velocityRatio,inflated(error/(GATE*max(1,abs(v[i])))));
  }
  return {passed:velocityRatio<=1,velocityErrorUpper,velocityRatio,inverseDefect,conditionUpper};
}

// Pure entry point for independent fault injection without altering a live world.
export function auditSystem(M,D,h,v0,v,a,smooth,constraint,J,lambda) {
  if (!(h===.00125 && M.length===N*N && lambda.length<=128 && J.length===N*lambda.length
    && [D,v0,v,a,smooth,constraint].every(x=>x.length===N)
    && [M,D,v0,v,a,smooth,constraint,J,lambda].every(x=>x.every(bounded)))) return {passed:false};
  const H=new Float64Array(M), r=vector(), radius=vector(), sum=new Dot();
  let massResidualUpper=0, implicitResidualUpper=0, constraintResidualUpper=0;
  let smoothNorm=0, constraintNorm=0, accNorm=0, constraintScale=0;
  for (let i=0;i<N;i++) {
    if (!(M[i*N+i]>0 && D[i]>=0 && (i>=6 || D[i]===0))) return {passed:false};
    const hd=h*D[i], low=productLow(h,D[i],hd);
    H[i*N+i]+=hd;
    sum.clear();
    for (let j=0;j<N;j++) {
      const m=M[i*N+j];
      if (m!==M[j*N+i]) return {passed:false};
      sum.add(m,v[j]);
      sum.add(-m,v0[j]);
    }
    sum.add(hd,v[i]); sum.add(-hd,v0[i]);
    sum.add(low,v[i]); sum.add(-low,v0[i]);
    sum.add(-h,smooth[i]); sum.add(-h,constraint[i]);
    r[i]=sum.value;
    radius[i]=sum.radius;
    implicitResidualUpper=max(implicitResidualUpper,sum.upper);

    sum.clear();
    for (let j=0;j<N;j++) sum.add(M[i*N+j],a[j]);
    sum.add(-1,smooth[i]); sum.add(-1,constraint[i]);
    massResidualUpper=max(massResidualUpper,sum.upper);
    smoothNorm=max(smoothNorm,abs(smooth[i]));
    constraintNorm=max(constraintNorm,abs(constraint[i]));
    accNorm=max(accNorm,abs(a[i]));

    sum.clear();
    let scale=0;
    for (let j=0;j<lambda.length;j++) {
      sum.add(J[j*N+i],lambda[j]);
      scale+=abs(J[j*N+i]*lambda[j]);
    }
    sum.add(-1,constraint[i]);
    constraintScale=max(constraintScale,scale);
    constraintResidualUpper=max(constraintResidualUpper,sum.upper);
  }
  const massBackwardError=inflated(massResidualUpper/max(1,norm(M)*accNorm+smoothNorm+constraintNorm));
  const constraintBackwardError=inflated(constraintResidualUpper/max(1,constraintScale+constraintNorm));
  const result=certify(H,r,radius,v);
  return {...result,implicitResidualUpper,massResidualUpper,massBackwardError,
    constraintResidualUpper,constraintBackwardError,
    passed:result.passed && massBackwardError<=GATE && constraintBackwardError<=GATE};
}

function pose(before,d,h) {
  const q=before.qpos, v=d.qvel, out=d.qpos;
  let positionError=0, frameError=0;
  for (let i=0;i<N;i++) {
    if (i>=3 && i<6) continue;
    const k=i<3?i:i+1;
    positionError=max(positionError,abs(q[k]+h*v[i]-out[k]));
    if (i<3) frameError=max(frameError,abs(q[i]-d.xpos[3+i]));
  }
  const w=q[3],x=q[4],y=q[5],z=q[6];
  const R=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
    2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
    2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
  for (let i=0;i<9;i++) frameError=max(frameError,abs(R[i]-d.xmat[9+i]));
  // The angular velocity is body-local, so right multiply by exp(h*omega/2).
  const speed=hypot(v[3],v[4],v[5]), angle=speed*h/2;
  const s=speed?Math.sin(angle)/speed:h/2;
  const a=Math.cos(angle), b=v[3]*s, c=v[4]*s, e=v[5]*s;
  const next=[w*a-x*b-y*c-z*e, w*b+x*a+y*e-z*c, w*c+y*a+z*b-x*e, w*e+z*a+x*c-y*b];
  let quaternionError=max(abs(hypot(w,x,y,z)-1),abs(hypot(out[3],out[4],out[5],out[6])-1));
  for (let i=0;i<4;i++) quaternionError=max(quaternionError,abs(next[i]-out[i+3]));
  return {positionError,quaternionError,frameError,timeError:abs(d.time-(before.time+h))};
}

export function auditEuler(p,before) {
  const {mj,model:m,data:d}=p, h=m.opt.timestep;
  if (m.nq!==28 || m.nv!==N || m.nu!==21 || (m.opt.integrator.value??m.opt.integrator)!==0
    || m.opt.disableflags!==0 || m.opt.enableflags!==0 || d.efm_active!==0
    || !m.dof_dampingpoly.every(x=>x===0) || !m.jnt_actuatorid.every(x=>x===-1)
    || d.efc_force.length!==d.nefc || before.qpos.length!==28) return {passed:false};
  const buffer=new mj.DoubleBuffer(N*N);
  try {
    mj.mj_fullM(m,d,buffer);
    const result=auditSystem(buffer.GetView(),m.dof_damping,h,before.qvel,d.qvel,d.qacc,
      d.qfrc_smooth,d.qfrc_constraint,d.efc_J,d.efc_force);
    const check=pose(before,d,h);
    const passed=result.passed && check.timeError===0 && check.positionError===0
      && check.quaternionError<=GATE && check.frameError<=GATE;
    return {...result,...check,passed};
  } finally { buffer.delete(); }
}
