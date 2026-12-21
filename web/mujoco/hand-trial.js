import {origin} from './recovery.js';
import {intentions} from './hand-intent.js';

const hz=800,settle=1600,ramp=320;
const center=p=>Array.from(p.data.subtree_com.subarray(3,6));

// La position de la cible d’un ressort ordinaire ne fixe pas sa force.
// Inverser F = 120 (cible − point) − 12 v au centre matériel de la main.
// Le moteur applique toujours le ressort, y compris son plafond de 180 N.
export class HandTrial {
  constructor(p,{body,intent,newtons,degrees=0,ticks=2400}){
    if(![13,16].includes(body)||!Object.hasOwn(intentions,intent)||intent==='standard'||
       !Number.isFinite(newtons)||newtons<1||newtons>30||!Number.isFinite(degrees)||
       !Number.isInteger(ticks)||ticks<ramp||ticks>8000||p.dt!==1/hz)
      throw Error('Essai de traction invalide');
    const angle=degrees*Math.PI/180;
    this.axis=[Math.cos(angle),Math.sin(angle),0];
    this.newtons=newtons;
    this.body=body;
    this.intent=intent;
    this.start=p.steps;
    this.cut=settle+ticks;
    this.title=intentions[intent]+' · main '+(body===13?'droite':'gauche');
    this.measures={radiusM:0,reachM:0,dropM:0};
  }
  get onset(){return settle/hz}
  get end(){return this.cut+4*hz}
  get schedule(){
    return [[0,'Mise en charge','Départ de face, sans effort'],
      [2,'Traction',this.title+' · '+this.newtons+' N'],
      [this.cut/hz,'Lâcher','Mesure de l’arrêt pendant 4 s'],
      [this.end/hz,'Bilan','Fin de l’observation']];
  }
  reach(p){
    const hand=origin(p,this.body),shoulder=origin(p,this.body-2);
    return (hand[0]-shoulder[0])*this.axis[0]+(hand[1]-shoulder[1])*this.axis[1];
  }
  prepare(p){
    const n=p.steps-this.start;
    if(n===settle){
      this.from=center(p);
      this.initialReach=this.reach(p);
      p.beginGrab(this.body,origin(p,this.body));
    }
    if(n>=settle&&n<this.cut){
      const u=Math.min(1,(n-settle+1)/ramp);
      const f=this.newtons*(1-Math.cos(Math.PI*u))/2;
      this.force=this.axis.map(x=>x*f);
      const point=origin(p,this.body);
      p.moveGrab(point.map((x,k)=>x+this.force[k]/120+.1*(x-p.grab.previous[k])/p.dt));
    }
    if(n===this.cut)p.release();
    return n+1===this.end;
  }
  observe(p){
    if(!p.grab||!this.from)return;
    const c=p.data.subtree_com,m=this.measures;
    m.radiusM=Math.max(m.radiusM,Math.hypot(c[3]-this.from[0],c[4]-this.from[1]));
    m.reachM=this.reach(p)-this.initialReach;
    m.dropM=this.from[2]-c[5];
  }
  release(p){
    if(!p.grab)return;
    this.interrupted=true;
    p.release();
    this.cut=p.steps-this.start;
  }
}

export function intentionalSuccess(intent,m){
  if(!m.stop)return false;
  switch(intent){
    case 'resist':return m.steps===0&&m.radiusM<=.05;
    case 'follow':return m.walk;
    case 'reach':return m.reachM>=.10;
    case 'crouch':return m.dropM>=.04;
    case 'recover':
    case 'auto':return true;
    default:return false;
  }
}
