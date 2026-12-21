import {morphology} from './morphology.js';

// Lecture après mj_step, à 800 Hz, indépendante du débit d'affichage.
export class AdaptationMeter {
  ticks=0;
  activeTicks=0;
  armSum=0;
  actions={};
  observe(p,controller){
    this.ticks++;
    for(let i=15;i<21;i++)this.armSum+=p.data.ctrl[i]**2;
    if(controller.correction?.active)this.activeTicks++;
    const action=controller.intent?.action;
    if(action)this.actions[action]=(this.actions[action]??0)+1;
  }
  snapshot(){
    return {ticks:this.ticks,activeTicks:this.activeTicks,actions:{...this.actions},
      armEffort:this.ticks?this.armSum/this.ticks:null};
  }
}

// Seules des constantes de l'atelier et des grandeurs mesurées sont ajoutées.
// Garder inchangé l'export des prises historiques et du contrôleur par défaut.
export function experimentCSV(rec){
  const original=rec.csv();
  if(!rec.frames[0].adaptation)return original;
  const rows=original.split('\r\n');
  rows[0]+=';corps;taille_m;masse_kg;v4;correction_active;intention;action;portee_m;descente_m';
  const number=x=>x==null?'':String(x).replace('.',',');
  rec.frames.forEach(({adaptation:a,measurement:m},i)=>{
    const b=morphology(a.body);
    rows[i+1]+=';'+[a.body,b.heightM,b.massKG,+a.learned,+a.correcting,a.intent,a.action,
      m?.hand?.reachM,m?.hand?.dropM].map(number).join(';');
  });
  return rows.join('\r\n');
}
