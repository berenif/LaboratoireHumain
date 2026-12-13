// Expérience R28. Optimisation instantanée, sans appel à mj_step ni à mj_forward.
// Inconnues x = (accélérations généralisées, poids des arêtes de friction).
// Les couples sont éliminés exactement par les 21 lignes actionnées de la dynamique.
const N=27;
const zeros=n=>new Float64Array(n);
const dot=(u,v)=>{
  let t=0;
  for(let i=0;i<u.length;i++)t+=u[i]*v[i];
  return t;
};
function add(u,v,s){
  for(let i=0;i<u.length;i++)u[i]+=s*v[i];
}

// Problème strictement convexe. H, triangle inférieur, et g sont consommés.
// Cholesky H=LLᵀ puis projection en coordonnées y=Lᵀx. Les contraintes
// d'égalité viennent en premier. Les autres sont de la forme row.x <= limit.
export function projectQP(H,g,rows,equalities){
  const n=g.length,active=[],basis=[],dual=[],x=zeros(n);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let a=H[i*n+j];
    for(let k=0;k<j;k++)a-=H[i*n+k]*H[j*n+k];
    H[i*n+j]=i===j?Math.sqrt(a):a/H[j*n+j];
  }
  function whiten(v){
    for(let i=0;i<n;i++){
      let a=v[i];
      for(let j=0;j<i;j++)a-=H[i*n+j]*v[j];
      v[i]=a/H[i*n+i];
    }
    return v;
  }
  const y=whiten(g);
  function unwhiten(){
    for(let i=n-1;i>=0;i--){
      let a=y[i];
      for(let j=i+1;j<n;j++)a-=H[j*n+i]*x[j];
      x[i]=a/H[i*n+i];
    }
  }
  // QR des normales actives. Une seconde passe protège les axes presque liés.
  function orthogonal(r){
    const q=whiten(r.row.slice()), coeff=zeros(basis.length);
    for(let pass=0;pass<2;pass++)for(let i=0;i<basis.length;i++){
      const t=dot(basis[i].q,q);
      coeff[i]+=t;
      add(q,basis[i].q,-t);
    }
    const length=Math.sqrt(dot(q,q));
    if(length>1e-10)for(let k=0;k<n;k++)q[k]/=length;
    return {q,length,coeff};
  }
  let iterations=0,ok=false;
  unwhiten();
  while(++iterations<=120){
    let candidate=active.length<equalities?rows[active.length]:null;
    if(!candidate){
      let worst=1e-8;
      for(let i=equalities;i<rows.length;i++){
        const r=rows[i];
        if(r.selected)continue;
        const gap=dot(r.row,x)-r.limit;
        if(gap>worst){candidate=r;worst=gap;}
      }
      if(!candidate){ok=true;break;}
    }
    let multiplier=0;
    // Avance sur le dual jusqu'à la limite candidate ou jusqu'à ce
    // qu'une ancienne inégalité doive quitter l'ensemble actif.
    for(;;){
      const b=orthogonal(candidate),dir=b.coeff.slice();
      for(let i=dir.length-1;i>=0;i--){
        const amount=dir[i]/basis[i].length;
        dir[i]=amount;
        for(let k=0;k<i;k++)dir[k]-=basis[i].coeff[k]*amount;
      }
      let t=b.length>1e-10?(dot(candidate.row,x)-candidate.limit)/(b.length*b.length):Infinity;
      let remove=-1;
      for(let i=equalities;i<dir.length;i++)if(dir[i]>1e-12&&dual[i]/dir[i]<t){
        t=Math.max(0,dual[i]/dir[i]);remove=i;
      }
      if(!Number.isFinite(t))return {ok:false,x,iterations,active};
      add(y,b.q,-t*b.length);
      multiplier+=t;
      for(let i=0;i<dir.length;i++)dual[i]-=t*dir[i];
      unwhiten();
      if(remove<0){
        candidate.selected=true;
        active.push(candidate);basis.push(b);dual.push(multiplier);
        break;
      }
      active.splice(remove,1)[0].selected=false;
      dual.splice(remove,1);
      basis.length=remove;
      for(let i=remove;i<active.length;i++)basis.push(orthogonal(active[i]));
    }
  }
  let residual=0;
  for(let i=0;i<rows.length;i++){
    const e=dot(rows[i].row,x)-rows[i].limit;
    residual=Math.max(residual,i<equalities?Math.abs(e):e);
  }
  return {x,active,iterations,residual,ok:ok&&residual<=1e-6&&x.every(Number.isFinite)};
}

// Le modèle verrouillé a un jacobien dense et une friction pyramidale.
// Les trois premières composantes d'une ligne donnent la force monde
// exercée sur le corps, car les translations de la base sont libres.
function floorEdges(m,d){
  if((m.opt.cone.value??m.opt.cone)!==0||d.efc_J.length!==N*d.nefc)
    throw Error('R28 requiert les pyramides et le jacobien dense du modèle R26');
  const edges=[],contacts=d.contact;
  try{
    for(let i=0;i<d.ncon;i++){
      const c=contacts.get(i);
      try{
        const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2],body=a+b;
        if(a*b!==0||![7,10].includes(body)||c.efc_address<0)continue;
        if(c.dim!==3)throw Error('Dimension de contact inattendue');
        const pos=Array.from(c.pos);
        for(let j=0;j<4;j++)edges.push({body,pos,offset:(c.efc_address+j)*N});
      }finally{c.delete();}
    }
  }finally{contacts.delete();}
  return edges;
}

function smooth(t){
  t=Math.min(1,Math.max(0,t));
  return t*t*t*(10+t*(6*t-15));
}

export function solveInverse(p,t,f,a,ref){
  const {mj,model:m,data:d}=p;
  const edges=floorEdges(m,d),J=d.efc_J;
  const n=N+edges.length,H=zeros(n*n),g=zeros(n),rows=[];
  const equation=Array.from({length:N},()=>zeros(n));
  const M=new mj.DoubleBuffer(N*N),F=new mj.DoubleBuffer(N);
  const bias=zeros(N);
  try{
    mj.mj_fullM(m,d,M);
    F.GetView().fill(0);
    if(p.grab)mj.mj_applyFT(m,d,f,[0,0,0],p.worldPoint(p.grab.body,p.grab.local),p.grab.body,F);
    if(p.push)mj.mj_applyFT(m,d,p.push.force,[0,0,0],Array.from(d.xipos.slice(3*p.push.body,3*p.push.body+3)),p.push.body,F);
    const inertia=M.GetView(),external=F.GetView(),passive=d.qfrc_passive,coriolis=d.qfrc_bias;
    for(let i=0;i<N;i++){
      const r=equation[i];
      r.set(inertia.subarray(i*N,i*N+N));
      for(let k=0;k<edges.length;k++)r[N+k]=-J[edges[k].offset+i];
      bias[i]=coriolis[i]-passive[i]-external[i];
      if(i<6)rows.push({row:r,limit:-bias[i]});
      H.set(t.H.subarray(i*N,i*N+i+1),i*n);
      g[i]=t.rhs[i];
    }
  }finally{M.delete();F.delete();}

  let angleMargin=Infinity;
  const ranges=m.jnt_range,q=d.qpos,v=d.qvel;
  for(const j of p.joints){
    const r=equation[j.v];
    rows.push({row:r,limit:j.gear-bias[j.v],joint:j,sign:1},
      {row:r.map(x=>-x),limit:j.gear+bias[j.v],joint:j,sign:-1});
    // Barrière d'accélération locale de second ordre sur l'amplitude.
    const lo=q[j.q]-ranges[2*j.j],hi=ranges[2*j.j+1]-q[j.q];
    angleMargin=Math.min(angleMargin,lo,hi);
    const up=zeros(n),down=zeros(n),w=35;
    up[j.v]=1;down[j.v]=-1;
    rows.push({row:up,limit:w*w*hi-2*w*v[j.v]},{row:down,limit:w*w*lo+2*w*v[j.v]});
  }

  // La positivité des poids impose simultanément une normale positive,
  // la pyramide locale de friction et un centre de pression réalisable.
  for(let k=N;k<n;k++){
    const r=zeros(n);r[k]=-1;rows.push({row:r,limit:0});
    H[k*n+k]=.0002;
  }
  const elapsed=(p.steps-a.since)*p.dt;
  const recover=a.phase==='Pose'?smooth((elapsed-.28)/.2):a.phase==='Retour'?1:0;
  const inset=.017*ref.full*(1-recover);
  for(const body of [7,10]){
    const center=d.xpos[3*body+1]+(body===7?-1:1)*(.01-inset);
    const load=zeros(n),moment=zeros(n);
    let contacts=false;
    for(let k=0;k<edges.length;k++)if(edges[k].body===body){
      contacts=true;
      load[N+k]=-J[edges[k].offset+2];
      moment[N+k]=(center-edges[k].pos[1])*load[N+k];
    }
    if(!contacts)continue;
    // Même intention latérale que R26, avec un coût souple par pied.
    for(let i=N;i<n;i++)for(let j=N;j<=i;j++)H[i*n+j]+=.25*moment[i]*moment[j];
    if(a.support===17-body){
      const preload=a.phase==='Transfert'?6:a.phase==='Flexion'?6*(1-smooth(elapsed/.035)):
        a.phase==='Retour'&&a.landed>=40&&p.grab ? .09*m.body_subtreemass[1]*9.81:0;
      if(preload>0)rows.push({row:load,limit:-preload});
      if(a.phase==='Flexion'||a.phase==='Avancée'){
        for(let i=N;i<n;i++){
          g[i]-=.1*load[i]*preload;
          for(let j=N;j<=i;j++)H[i*n+j]+=.1*load[i]*load[j];
        }
      }
    }
  }
  const sol=projectQP(H,g,rows,6);
  const {x,ok,iterations,residual=Infinity}=sol,active=[];
  const forces={7:[0,0,0],10:[0,0,0]},cop=[0,0,0];
  for(let i=0;i<edges.length;i++){
    const {body,pos,offset}=edges[i];
    const normal=J[offset+2]*x[N+i];
    for(let k=0;k<3;k++)forces[body][k]+=J[offset+k]*x[N+i];
    cop[0]+=pos[0]*normal;cop[1]+=pos[1]*normal;
  }
  const normalLoads={7:forces[7][2],10:forces[10][2]},total=normalLoads[7]+normalLoads[10];
  if(total>1e-6){cop[0]/=total;cop[1]/=total;}
  p.command=[];
  for(const j of p.joints){
    const bound=sol.active.find(r=>r.joint===j);
    const tau=dot(equation[j.v],x)+bias[j.v];
    // Une borne active doit être comptée, y compris si l'arrondi du produit
    // scalaire tombe juste à l'intérieur de l'intervalle de commande.
    const requested=ok&&bound?bound.sign*j.gear:tau;
    const applied=ok?Math.max(-j.gear,Math.min(j.gear,requested)):0;
    if(Math.abs(applied)===j.gear)active.push(j.name);
    d.ctrl[j.a]=applied/j.gear;
    p.command.push({name:j.name,requested,applied});
  }
  return {cop,forces,normalLoads,active,ok,iterations,residual,angleMargin,acc:Array.from(x.slice(0,N))};
}
