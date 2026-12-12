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

