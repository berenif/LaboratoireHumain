// Les jouets ne modifient pas le modèle MuJoCo de l'Atelier. Ils échangent
// une force avec chaque primitive au même point, avant le pas du solveur.
// Les positions sont en mètres, les vitesses en m/s, les forces en N.
export function addTorque(out,pivot,point,force){
  const x=point[0]-pivot[0],y=point[1]-pivot[1],z=point[2]-pivot[2];
  out[0]+=y*force[2]-z*force[1];
  out[1]+=z*force[0]-x*force[2];
  out[2]+=x*force[1]-y*force[0];
}

// Il a pu marcher à l'emplacement d'un jouet rangé. Cette pénétration
// initiale ne correspond pas à de l'énergie emmagasinée lors d'un choc.
// Réengager la raideur progressivement, sans couper l'amortissement.
export function prepareContacts(p,toy){
  const touching=toy.spheres?toy.spheres.some(s=>sphereContacts(p,s,null)):sphereContacts(p,toy,null);
  toy.cushion=touching?{start:p.data.time-p.dt,duration:toy.pivot?.68:.26}:null;
  return !!touching;
}

// Une sphère seule en translation ou une des sphères d'un solide de
// pivot fixe. Sans accumulateur, simple test d'intersection à la reprise.
// Résoudre TOUS les contacts et rapporter le rapprochement le plus vif.
// L'interprétation de la frappe appartient au jeu et non au solveur.
export function sphereContacts(p,sphere,force,toy=sphere){
  const {model:m,data:d}=p,{geom_xpos:x,geom_xmat:r,cvel,subtree_com:com}=d;
  // Les accesseurs du modèle passent par Embind. Ne garder ces vues que
  // le temps du parcours, la mémoire WASM peut grandir entre deux pas.
  const {ngeom,geom_bodyid:bodies,geom_size:sizes,geom_type:types}=m;
  const {point:q,radius}=sphere,{velocity:v,omega,pivot}=toy;
  let impact=null;
  for(let i=0;i<ngeom;i++){
    const body=bodies[i];
    if(!body)continue;
    const a=i*3,b=i*9,limit=radius+sizes[a],half=types[i]===3?sizes[a+1]:0;
    let nx=q[0]-x[a],ny=q[1]-x[a+1],nz=q[2]-x[a+2];
    if(nx*nx+ny*ny+nz*nz>(limit+half)**2)continue;
    if(half){
      const u=Math.max(-half,Math.min(half,nx*r[b+2]+ny*r[b+5]+nz*r[b+8]));
      nx-=u*r[b+2];ny-=u*r[b+5];nz-=u*r[b+8];
    }
    const length=Math.hypot(nx,ny,nz);
    if(length>=limit)continue;
    if(!force)return true;
    if(length<1e-10){
      // Normale indéterminée sur l'axe. Choisir la perpendiculaire locale.
      nx=r[b];ny=r[b+3];nz=r[b+6];
    }else{
      nx/=length;ny/=length;nz/=length;
    }
    const point=[q[0]-radius*nx,q[1]-radius*ny,q[2]-radius*nz];
    // cvel est une vitesse spatiale au centre de masse de l'arbre libre.
    const ox=point[0]-com[3],oy=point[1]-com[4],oz=point[2]-com[5],k=6*body;
    const vx=cvel[k+3]+cvel[k+1]*oz-cvel[k+2]*oy;
    const vy=cvel[k+4]+cvel[k+2]*ox-cvel[k]*oz;
    const vz=cvel[k+5]+cvel[k]*oy-cvel[k+1]*ox;
    let tx=v[0],ty=v[1],tz=v[2];
    if(omega){
      const rx=point[0]-pivot[0],ry=point[1]-pivot[1],rz=point[2]-pivot[2];
      tx+=omega[1]*rz-omega[2]*ry;
      ty+=omega[2]*rx-omega[0]*rz;
      tz+=omega[0]*ry-omega[1]*rx;
    }
    const speed=nx*(vx-tx)+ny*(vy-ty)+nz*(vz-tz);
    const depth=limit-length;
    let stiffness=toy.stiffness??2400;
    if(toy.cushion){
      const {start,duration}=toy.cushion,t=(d.time-start)/duration;
      if(t>=1)toy.cushion=null;
      else stiffness*=t*t*(3-2*t);
    }
    const load=Math.max(0,stiffness*depth+(toy.damping??9)*speed);
    if(!load)continue;
    const applied=[load*nx,load*ny,load*nz];
    const reaction=[-applied[0],-applied[1],-applied[2]];
    for(let j=0;j<3;j++)force[j]+=applied[j];
    if(omega)addTorque(toy.torque,pivot,point,applied);
    p.apply(body,point,reaction);
    // Plusieurs primitives peuvent charger la même prise au même pas.
    if(body===p.grab?.body){
      if(!toy.onGrab)toy.onGrab=[...reaction];
      else for(let j=0;j<3;j++)toy.onGrab[j]+=reaction[j];
    }
    if(toy.contacts||!impact||speed>impact.speed){
      const sample={body,point,depth,speed,load,approach:vx*nx+vy*ny+vz*nz,normal:[nx,ny,nz],force:applied};
      toy.contacts?.push(sample);
      if(!impact||speed>impact.speed)impact=sample;
    }
  }
  return impact;
}
