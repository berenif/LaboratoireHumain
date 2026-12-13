// Audit du MJCF construit et, en option, relecture cinématique hors ligne de F04.
// Aucune méthode d'intégration, aucune nouvelle résolution des efforts de contact.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import load from '../web/dist/vendor/mujoco.js';
import {Physics,add,sub,mul,cross,inverseRotate} from '../web/dist/engine.js';

const sha=x=>createHash('sha256').update(x).digest('hex');
const xml=read('web/dist/humanoid.xml','utf8');
assert.equal(sha(xml),'7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765');
const mj=await load(),p=new Physics(mj,xml),{model:m,data:d}=p;
const indices=n=>Array.from({length:n},(_,i)=>i);
const vec=(x,i,n=3)=>Array.from(x.slice(n*i,n*(i+1)));
const norm=x=>Math.hypot(...x);
const mass=mj.mj_getTotalmass(m),g=vec(m.opt.gravity,0);
const delta=(x,y)=>Math.max(...sub(x,y).map(Math.abs));
const matrix=f=>indices(9).map(k=>f(Math.floor(k/3),k%3));
const zero=()=>[0,0,0],sum=v=>v.reduce(add,zero());
const geom=p.geometries();
const bodies=[],errors={massKg:0,comM:0,tensorKgM2:0};
assert.equal(mj.mj_versionString(),'3.17.0');
assert.deepEqual([m.nbody-1,m.nq,m.nv,m.nu,m.ngeom,m.npair,m.nexclude],[16,28,27,21,20,0,0]);
assert.equal(m.opt.cone,0);
assert.equal(m.opt.integrator,0);
assert.equal(m.opt.timestep,1/800);
assert(m.geom_contype.every(x=>x===1)&&m.geom_conaffinity.every(x=>x===1));
assert(m.geom_priority.every(x=>x===0));
const pairs={same:0,parent:0,eligible:0};
for(const a of geom)for(const b of geom){
  if(a.id>=b.id)continue;
  const i=m.body_weldid[a.body],j=m.body_weldid[b.body];
  if(i===j)pairs.same++;
  else if(m.body_weldid[m.body_parentid[i]]===j||m.body_weldid[m.body_parentid[j]]===i)pairs.parent++;
  else pairs.eligible++;
}

// Reconstitution dans le monde, en configuration XML. Densité uniforme 1000 kg/m³.
// Une capsule = cylindre + deux hémisphères. L'axe est normalisé avant projection.
function part({id,a,b,radius:r}){
  assert([2,3].includes(m.geom_type[id]));
  const length=norm(sub(a,b)),u=length?mul(sub(b,a),1/length):zero();
  const h=4/3*Math.PI*r**3*1000,c=Math.PI*r*r*length*1000;
  const axial=(.5*c+.4*h)*r*r;
  const transverse=c*(3*r*r+length**2)/12+h*(.4*r*r+length**2/4+3*r*length/8);
  const I=matrix((i,j)=>(i===j?transverse:0)+(axial-transverse)*u[i]*u[j]);
  return {mass:c+h,pos:mul(add(a,b),.5),I};
}
for(let b=1;b<m.nbody;b++){
  const pieces=geom.filter(x=>x.body===b).map(part);
  const kg=pieces.reduce((s,x)=>s+x.mass,0);
  const c=mul(sum(pieces.map(x=>mul(x.pos,x.mass))),1/kg);
  const computed=pieces.map(x=>{
    const v=sub(x.pos,c);
    return add(x.I,matrix((i,j)=>x.mass*((i===j?norm(v)**2:0)-v[i]*v[j])));
  }).reduce(add);
  const I=vec(m.body_inertia,b),R=vec(d.ximat,b,9);
  const compiled=matrix((i,j)=>I.reduce((s,a,k)=>s+a*R[i*3+k]*R[j*3+k],0));
  assert(I.every(v=>v>0&&2*v<I.reduce((a,b)=>a+b)));
  errors.massKg=Math.max(errors.massKg,Math.abs(m.body_mass[b]-kg));
  errors.comM=Math.max(errors.comM,delta(vec(d.xipos,b),c));
  errors.tensorKgM2=Math.max(errors.tensorKgM2,delta(computed,compiled));
  bodies.push({id:b,name:p.names[b],parent:m.body_parentid[b],weld:m.body_weldid[b],
    kg:m.body_mass[b],percent:100*m.body_mass[b]/mass,comLocal:vec(m.body_ipos,b),
    principal:I,quatWxyz:vec(m.body_iquat,b,4)});
}
assert(errors.massKg<1e-12&&errors.comM<1e-12&&errors.tensorKgM2<1e-9,JSON.stringify(errors));
assert(Math.abs(mass-40.8440212216)<1e-9);
assert.equal(new Set(p.joints.map(x=>x.v)).size,21);
const joints=p.joints.map(({a,j,name,v,gear})=>{
  const axis=vec(m.jnt_axis,j);
  assert(v>=6&&Math.abs(norm(axis)-1)<1e-12&&m.jnt_limited[j]);
  assert.deepEqual(vec(m.actuator_ctrlrange,a,2),[-1,1]);
  assert(m.actuator_ctrllimited[a]&&!m.actuator_forcelimited[a]);
  assert.deepEqual([m.actuator_gaintype[a],m.actuator_gainprm[10*a],m.actuator_dyntype[a],
    m.actuator_biastype[a],m.actuator_trntype[a]],[0,1,0,0,0]);
  return {name,motor:a,joint:j,axis,anchor:vec(m.jnt_pos,j),deg:vec(m.jnt_range,j,2).map(x=>x*180/Math.PI),
    Nm:gear,K:m.jnt_stiffness[j],D:m.dof_damping[v],armature:m.dof_armature[v]};
});
const span=(a,b)=>norm(sub(vec(d.xanchor,a),vec(d.xanchor,b)));
const at=name=>joints.find(j=>j.name==='right_'+name).joint;
const minZ=Math.min(...geom.map(q=>Math.min(q.a[2],q.b[2])-q.radius));
const maxZ=Math.max(...geom.map(q=>Math.max(q.a[2],q.b[2])+q.radius));
const dimensions={minZ,maxZ,height:maxZ-minZ,hipKnee:span(at('hip_y'),at('knee')),
  kneeAnkleY:span(at('knee'),at('ankle_y')),shoulderElbow:span(at('shoulder1'),at('elbow')),
  elbowHand:norm(sub(vec(d.xanchor,at('elbow')),vec(d.xpos,13)))};
const report={engine:mj.mj_versionString(),xml:sha(xml),wasm:sha(read('web/dist/vendor/mujoco.wasm')),
  gravity:g,dt:p.dt,mass,weight:mass*norm(g),comAtQpos0:vec(d.subtree_com,1),dimensions,errors,
  contacts:{pairs,cone:m.opt.cone,dim:[...m.geom_condim],floor:vec(m.geom_friction,0),body:vec(m.geom_friction,1),
    feet:geom.filter(q=>[7,10].includes(q.body)).map(({id,body,radius})=>({id,body,radius,
      center:vec(m.geom_pos,id),quatWxyz:vec(m.geom_quat,id,4),halfLength:m.geom_size[3*id+1]}))},
  bodies,joints};

// Relecture de copies en mémoire. Les états enregistrés au début d'intervalle
// alimentent uniquement les calculs cinématiques et la détection des collisions.
function replay(folder){
  let rows=[],files={};
  for(const n of [8240,8800,9600,10400,11200,12000,12800]){
    const f='trace-'+n+'.json.gz',bytes=read(join(folder,f));
    files[f]=sha(bytes);rows.push(...JSON.parse(gunzipSync(bytes)));
  }
  assert.equal(rows.length,4800);
  assert(rows.slice(0,3040).every(r=>r.grab&&r.grab.local.every(x=>x===0)));
  assert(rows.slice(3040).every(r=>!r.grab));
  assert(Math.abs(rows[400].grab.target[0]-rows[0].grab.point[0]-.25)<1e-12);
  assert(rows[0].free[1]>rows[0].foot[1]&&rows[0].grab.point[1]>0);
  const result={files,states:rows.length,integrations:0,dt:p.dt,pointCount:0,
    peakPyramidOver1N:0,peakPyramidAll:0,saturatedPointsOver1N:0,internalContacts:0,maxComError:0,
    slipMm:{7:0,10:0},netMm:{7:[0,0],10:[0,0]},maxMotorError:0,minClearanceLeft:Infinity,
    leftSlipBeforeMm:0,leftSlipAfterMm:0};
  let first,last,pending=[],impulse=zero(),angular=zero();
  const off=rows.findIndex(r=>r.F<1&&r.clear>0);
  assert(off>0);
  const on=rows.findIndex((r,i)=>i>off&&!(r.F<1&&r.clear>0));
  assert(on>off);
  result.leftSeparation=[off,on];
  const forces=[],velocities=[],moments=[],momenta=[];
  for(const [i,r] of rows.entries()){
    assert.equal(r.i,i);
    assert(r.check.passed);
    d.qpos.set(r.q);d.qvel.set(r.dq);
    mj.mj_fwdPosition(m,d);mj.mj_fwdVelocity(m,d);mj.mj_subtreeVel(m,d);
    const c=vec(d.subtree_com,1),v=vec(d.subtree_linvel,1),H=vec(d.subtree_angmom,1);
    result.maxComError=Math.max(result.maxComError,delta(r.c,c),delta(r.v,v));
    assert(result.maxComError<1e-11);
    for(const {a,v,gear} of p.joints)result.maxMotorError=Math.max(result.maxMotorError,Math.abs(r.ctrl[a]*gear-r.torque[v]));
    assert(r.ctrl.every(x=>Math.abs(x)<=1)&&r.torque.slice(0,6).every(x=>x===0));
    result.minClearanceLeft=Math.min(result.minClearanceLeft,r.clear);
    first??={H,v,c,feet:[r.foot,r.free],loads:[r.L,r.F],
      rightPatches:r.points.filter(q=>q.body===7).map(q=>({offset:sub(q.position,r.foot),load:q.load})),
      ankleY:p.joints.filter(j=>j.name.endsWith('ankle_y')).map(j=>r.torque[j.v])};
    last={H,v};
    for(const {body,point,local,weight} of pending){
      const [x,y]=sub(p.worldPoint(body,local),point);
      result.slipMm[body]+=1000*weight*Math.hypot(x,y);
      if(body===10)result[i-1<off?'leftSlipBeforeMm':'leftSlipAfterMm']+=1000*weight*Math.hypot(x,y);
      result.netMm[body]=add(result.netMm[body],mul([x,y],1000*weight));
    }
    pending=[];
    const contacts=d.contact,observed=[];
    try{
      for(let k=0;k<d.ncon;k++){
        const point=contacts.get(k);
        try{
          const a=m.geom_bodyid[point.geom1],b=m.geom_bodyid[point.geom2];
          if(a*b)result.internalContacts++;
          else {
            observed.push({pos:[...point.pos],frame:[...point.frame],body:a||b});
            result.firstContact??={frame:[...point.frame],solref:[...point.solref],solimp:[...point.solimp]};
          }
        }finally{point.delete()}
      }
    }finally{contacts.delete()}
    for(const q of r.points){
      assert(q.dim===3&&q.friction[0]===1&&q.friction[1]===1&&[7,10].includes(q.body));
      const match=observed.filter(x=>x.body===q.body&&delta(q.position,x.pos)<1e-11);
      assert.equal(match.length,1);
      const [normal,s,t]=indices(3).map(k=>vec(match[0].frame,k).reduce((a,y,j)=>a+y*q.forceWorld[j],0));
      assert(Math.abs(normal-q.load)<1e-10);
      const rho=(Math.abs(s/q.friction[0])+Math.abs(t/q.friction[1]))/normal;
      result.pointCount++;
      result.peakPyramidAll=Math.max(result.peakPyramidAll,rho);
      if(q.load>=1)result.peakPyramidOver1N=Math.max(result.peakPyramidOver1N,rho);
      if(q.load>=1&&rho>=1-1e-8)result.saturatedPointsOver1N++;
      const total=q.body===7?r.L:r.F;
      if(total>=1)pending.push({body:q.body,point:q.position,weight:q.load/total,
        local:inverseRotate(vec(d.xmat,q.body,9),sub(q.position,vec(d.xpos,q.body)))});
    }
    const external=add(add(mul(g,mass),r.force),sum(r.points.map(q=>q.forceWorld)));
    const torque=add(cross(sub(r.grab?.point??c,c),r.force),
      sum(r.points.map(q=>cross(sub(q.position,c),q.forceWorld))));
    forces.push(external);velocities.push(v);moments.push(torque);momenta.push(H);
    if(i===rows.length-1)break;
    impulse=add(impulse,mul(external,p.dt));angular=add(angular,mul(torque,p.dt));
  }
  assert(result.maxMotorError<1e-12&&result.peakPyramidAll<=1+128*Number.EPSILON);
  // Les trois hypothèses de synchronisation sont comparées sur le même support temporel.
  const rms=(y,f,k,shift)=>{
    const square=indices(y.length-2).map(j=>norm(sub(mul(sub(y[j+2],y[j+1]),k),mul(f[j+1+shift],p.dt)))**2);
    return Math.sqrt(square.reduce((s,v)=>s+v,0)/square.length);
  };
  result.synchronization=[-1,0,1].map(shift=>({shift,rmsNs:rms(velocities,forces,mass,shift),
    rmsNms:rms(momenta,moments,1,shift)}));
  // Trois instantanés distincts, sans intégration, pour tester les bases tangentes.
  const bases=deg=>{
    const theta=deg*Math.PI/180,C=Math.cos(theta),S=Math.sin(theta);
    const q=rows[0].q,[w,x,y,z]=q.slice(3,7),c=Math.cos(theta/2),s=Math.sin(theta/2);
    d.qpos.set(q);
    d.qpos.set([C*q[0]-S*q[1],S*q[0]+C*q[1],q[2],c*w-s*z,c*x-s*y,c*y+s*x,c*z+s*w]);
    mj.mj_fwdPosition(m,d);
    const cs=d.contact,all=[];
    try{
      for(let k=0;k<d.ncon;k++){
        const contact=cs.get(k);
        try{
          const v=contact.frame;
          all.push([contact.geom1,contact.geom2,...indices(3).flatMap(i=>
            [C*v[3*i]+S*v[3*i+1],C*v[3*i+1]-S*v[3*i],v[3*i+2]])]);
        }finally{contact.delete()}
      }
    }finally{cs.delete()}
    return all;
  };
  const base=bases(0);
  result.yaw=[45,90].map(deg=>{
    const x=bases(deg);
    assert.equal(x.length,base.length);
    return {deg,count:x.length,maxError:Math.max(...base.map((a,i)=>delta(a,x[i])))};
  });
  return {...result,first,intervals:rows.length-1,impulse,angular,
    deltaPminusImpulse:sub(mul(sub(last.v,first.v),mass),impulse),
    deltaHminusAngular:sub(sub(last.H,first.H),angular)};
}
try{
  if(process.argv[2])report.F04=replay(process.argv[2]);
  const print=(_,v)=>{
    if(typeof v!=='number')return v;
    assert(Number.isFinite(v));
    return Number(v.toPrecision(11));
  };
  console.log(JSON.stringify(report,print,2));
}finally{p.dispose()}
