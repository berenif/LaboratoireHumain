import test from 'node:test';
import assert from 'node:assert/strict';
import {auditEuler, auditSystem} from '../scripts/reprise-numeric.mjs';

const n=27, h=.00125;
const zeros=(size=n)=>new Float64Array(size);
const check=({M,D,v0,v,a,s,c,J,f})=>auditSystem(M,D,h,v0,v,a,s,c,J,f);
function fixture() {
  const M=zeros(n*n), D=zeros(), v0=zeros(), v=zeros(), a=zeros(), s=zeros(), c=zeros();
  for (let i=0;i<n;i++) M[i*n+i]=2;
  return {M,D,v0,v,a,s,c,J:zeros(0),f:zeros(0)};
}

// For the scalar fixture, every number in this conversion is exactly a
// multiple of 2^-120. No floating-point solver or interval code as oracle.
const S=2n**120n;
function exact(x) {
  const k=BigInt(x*2**120);
  assert.equal(Number(k)*2**-120,x);
  return k;
}

test('independent dyadic bound includes the exact damped update and its perturbation',()=>{
  const z=fixture(), i=26;
  z.D[i]=.2; z.a[i]=1; z.s[i]=1; z.c[i]=1;
  z.J=zeros(); z.J[i]=.5; z.f=Float64Array.of(2);
  z.v0[i]=.75;
  const d=2n*S*S+exact(h)*exact(z.D[i]);
  for (const delta of [0,2**-46,2**-44,-.01]) {
    z.v[i]=z.v0[i]+h*2/(2+h*z.D[i])+delta;
    const r=check(z);
    const num=(exact(z.v[i])-exact(z.v0[i]))*d-2n*exact(h)*S*S;
    assert((num<0n?-num:num)<=exact(r.velocityErrorUpper)*d);
    assert.equal(r.passed,Math.abs(delta)<128*Number.EPSILON);
  }
});

test('coupled inertia with cancellation, separate constraint, mass and velocity faults',()=>{
  const z=fixture();
  for (let i=0;i<n;i++) {
    if (i) z.M[i*n+i-1]=z.M[(i-1)*n+i]=.25;
    z.a[i]=i-13;
    z.v0[i]=(-1)**i;
    z.v[i]=z.v0[i]+h*z.a[i];
  }
  for (let i=0;i<n;i++) for (let j=0;j<n;j++) z.s[i]+=z.M[i*n+j]*z.a[j];
  const ok=check(z);
  assert(ok.passed && ok.inverseDefect<1 && ok.conditionUpper>=1);
  for (let i=0;i<n;i++) {
    const corrupt=structuredClone(z);
    corrupt.v[i]+=1e-9;
    assert(check(corrupt).velocityRatio>1);
  }
  z.a[3]=0;
  const mass=check(z);
  assert(!mass.passed && mass.massBackwardError>.01 && mass.velocityRatio<1);
  z.a[3]=-10; z.c[8]=.5; z.s[8]-=.5;
  const contact=check(z);
  assert(!contact.passed && contact.constraintResidualUpper>=.5 && contact.velocityRatio<1);
});

test('wrong dimensions, rank, asymmetric inertia, unsupported damping and nonfinite inputs fail',()=>{
  const z=fixture();
  for (const [field,k,value] of [['M',0,0],['M',1,.5],['D',0,.1],['D',17,-1],['v',0,NaN],['s',9,Infinity]]) {
    const corrupt=structuredClone(z);
    corrupt[field][k]=value;
    assert.equal(check(corrupt).passed,false);
  }
  z.M[1]=z.M[27]=2;
  assert.equal(check(z).passed,false);
  assert.equal(check({...fixture(),J:zeros(1)}).passed,false);
});

test('pre-step world rotation, local angular velocity, exact clock and scalar positions',()=>{
  const z=fixture(), q=zeros(28), k=Math.SQRT1_2;
  q[3]=k; q[6]=k; z.v0[3]=z.v[3]=1;
  const before={time:1,qpos:q,qvel:z.v0};
  const data={efm_active:0,nefc:0,efc_force:z.f,efc_J:z.J,qacc:z.a,qfrc_smooth:z.s,
    qfrc_constraint:z.c,qvel:z.v,qpos:q.slice(),time:1+h,xpos:zeros(6),xmat:zeros(18)};
  data.xmat.set([0,-1,0,1,0,0,0,0,1],9);
  data.qpos[3]=data.qpos[6]=k*Math.cos(h/2);
  data.qpos[4]=data.qpos[5]=k*Math.sin(h/2);
  let releases=0;
  const mj={DoubleBuffer:class {GetView(){return z.M;} delete(){releases++;}},mj_fullM(){}};
  const model={nq:28,nv:27,nu:21,dof_damping:z.D,dof_dampingpoly:zeros(),jnt_actuatorid:[-1],
    opt:{integrator:0,disableflags:0,enableflags:0,timestep:h}};
  const audit=()=>auditEuler({model,data,mj},before);
  assert(audit().passed);
  data.qpos[5]*=-1;
  assert(!audit().passed);
  data.qpos[5]*=-1;
  data.xmat[9]=1;
  assert(!audit().passed);
  data.xmat[9]=0;
  data.time+=h;
  assert(!audit().passed);
  data.time=1+h;
  data.qpos[27]=1e-15;
  assert(!audit().passed);
  assert.equal(releases,5);
  model.opt.disableflags=1;
  assert(!audit().passed);
  assert.equal(releases,5);
});
