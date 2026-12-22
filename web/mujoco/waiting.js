// Le mannequin consulte son poignet droit avant de remarquer le visiteur.
import {sampleExpression} from './expression.js';
import {sole} from './recovery.js';

const wrist=[.77,.12,-.11];
export function startWaiting(controller,{wristRaised=true,place}={}){
 const {p,memory}=controller;
 const q=p.data.qpos;
 // Torse, taille et jambes en radians. Les deux semelles restent horizontales.
 const pitch=.055;
 const a=Math.cos(pitch/2),b=Math.sin(pitch/2);
 const angle=place?.yaw??0,c=Math.cos(angle/2),s=Math.sin(angle/2);
 q.set([c*a,-s*b,c*b,s*a],3);
 q.set([0,-.076,0],7);
 const leg=[0,0,-.167,-.396,-.20,0];
 const right=wristRaised?wrist:[.645,-.64,-1.30];
 q.set([...leg,...leg,...right,-.645,.64,-1.30],10);
 p.forward();
 if(place){
  // Reconstruire l'appui initial à l'endroit où il s'était arrêté.
  // Les coordonnées conservées sont le milieu des deux pieds, au sol.
  const feet=p.data.xpos;
  for(let i=0;i<2;i++)q[i]+=place.feet[i]-.5*(feet[21+i]+feet[30+i]);
  memory.frame=[Math.cos(angle),Math.sin(angle)];
 }
 q[2]-=Math.min(sole(p,7),sole(p,10));
 p.forward();
 // Déjà en appui, sans la phase balistique du départ de laboratoire.
 memory.touched=memory.disturbed=true;
 if(wristRaised)attachGreeting(controller);
}

export function attachGreeting(controller){
 const {drive,p}=controller;
 const solve=drive.solve.bind(drive);
 controller.waiting=true;
 drive.solve=ref=>{
  const t=p.data.time;
  if(t>=1.35||p.push||p.grab||ref.walking||p.fallen){
   controller.waiting=false;
   drive.solve=solve;
  }else{
   const u=Math.max(0,(t-.52)/.83),hold=1-u*u*(3-2*u);
   const {arms}=ref.posture;
   for(let i=0;i<3;i++)arms[i]+=hold*(wrist[i]-arms[i]);
  }
  return solve(ref);
 };
}

// Annoter uniquement les images de l'atelier, sans modifier l'enregistreur P1.
export function captureGreeting(rec,controller){
 const frame=rec.frames.at(-1),previous=rec.frames.at(-2);
 if(controller?.waiting)frame.waiting=true;
 if(frame.waiting||previous?.expression.wrist)frame.expression=sampleExpression(frame,previous);
 return frame;
}
