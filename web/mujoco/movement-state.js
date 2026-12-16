// Grandeurs instantanées du modèle libre. Aucun historique de scénario.
export const landingGuard=.065;
export const abruptAngle=.12;
export const footName=id=>id===7?'right':id===10?'left':null;

export function supportOf(loads){
 const r=loads[7]>30,l=loads[10]>30;
 return l&&r?'double':l?'left':r?'right':'flight';
}

export function turnAngle(previous,current){
 if(!previous||!current||Math.hypot(previous[0],previous[1])<1e-8||
    Math.hypot(current[0],current[1])<1e-8)return 0;
 return Math.atan2(previous[0]*current[1]-previous[1]*current[0],
   previous[0]*current[0]+previous[1]*current[1]);
}

// Point de capture à hauteur instantanée, moment cinétique inclus.
export function capturePoint(p,c,v){
 const h=p.data.subtree_angmom,mass=p.model.body_subtreemass[1];
 const height=Math.max(.35,c[2]),omega=Math.sqrt(9.81/height);
 const scale=1/(mass*height);
 return {omega,xi:[c[0]+(1/omega)*(v[0]+scale*h[4]),c[1]+(1/omega)*(v[1]-scale*h[3])]};
}
