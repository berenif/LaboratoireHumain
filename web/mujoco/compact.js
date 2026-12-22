// Adaptateur des deux salles. Les sept sujets P2, le MJCF d'origine et
// le contrôleur publié restent des entrées immuables des expériences.
import {bodyXML as experimentXML,morphology as experiment} from './morphology.js';
import {AdaptiveBalance} from './adaptive-balance.js';
import {HandIntent} from './hand-intent.js';
import {controls} from './local-getup/slow.js';
import {BalanceGetUp} from './balance-getup.js';

const scale=.764;
const ankle=.08,soleRadius=.027;
const reference=experiment('reference');
// Seuls les 80 mm de cheville et les capsules de la semelle sont conservés.
// Même garde initiale que le témoin, y compris les deux rotations de taille.
const turn=2*Math.atan(.002);
const drop=(1-scale)*(.260+.165*Math.cos(turn)+(.040+.713)*Math.cos(2*turn));
export const compact=Object.freeze({
  id:'compact',label:'Petit compagnon',spine:scale,arms:scale,legs:scale,
  rootZ:reference.rootZ-drop,heightM:reference.heightM-drop-.28*(1-scale),massKG:reference.massKG
});
export const morphology=id=>id===compact.id?compact:experiment(id);
export function bodyXML(xml,id){
  if(id!==compact.id)return experimentXML(xml,id);
  if(!xml.includes('<mujoco model="humanoid">')||xml.includes('<compiler'))
    throw Error('Modèle de référence attendu');
  // Sur le modèle distribué, les deux derniers corps de jambes n'ont
  // pas d'enfants. Ne réduire que le tibia au-dessus de la cheville.
  const bodies=[];
  let count=0;
  const result=xml.replace(/<\/?body\b[^>]*>|<(?:joint|geom|site)\b[^>]*>/g,tag=>{
    if(tag==='</body>'){bodies.pop();return tag}
    if(tag.startsWith('<body ')){
      const name=tag.match(/name="([^"]+)"/)[1];
      count++;
      bodies.push(name);
      if(name==='torso')return tag.replace('pos="0 0 1.5"','pos="0 0 '+compact.rootZ+'"');
      if(name.endsWith('_foot'))return tag.replace(/pos="0 0 ([^"]+)"/,(_,z)=>
        'pos="0 0 '+((Number(z)+ankle)*scale-ankle)+'"');
    }
    if(!bodies.length)return tag;
    if(bodies.at(-1).endsWith('_foot')){
      // Même fraction de masse dans chaque pied. La semelle garde ses
      // dimensions, donc son inertie est recalculée avec sa vraie forme.
      return tag.replace('<geom ','<geom density="'+1000*scale**3+'" ');
    }
    return tag.replace(/ (pos|fromto|size)="([^"]+)"/g,(_,key,values)=>
      ' '+key+'="'+values.trim().split(/\s+/).map(n=>Number(n)*scale).join(' ')+'"');
  });
  if(count!==16||bodies.length)throw Error('Structure du mannequin incompatible');
  return result.replace('<mujoco model="humanoid">',s=>s+'\n  <compiler settotalmass="'+compact.massKG+'"/>');
}

const offset=(1-scale)*(ankle+soleRadius);
const isCompact=p=>p.morphology?.id===compact.id;
const center=.807*scale+offset;
const cadence=Math.sqrt(center/.807);
const projection=Math.sqrt(center/9.81);

export class CompactIntent extends HandIntent {
  addTasks(c,ref,tasks){
    if(!isCompact(c.p)||this.action!=='reach'||!this.level)return super.addTasks(c,ref,tasks);
    const level=this.level;
    this.level*=scale;
    try{super.addTasks(c,ref,tasks)}
    finally{this.level=level}
  }
}

class CompactDrive {
  constructor(p,drive){this.p=p;this.drive=drive}
  dispose(){this.drive.dispose()}
  solve(ref){
    const {feet,c,gait}=ref;
    if(ref.airborne)return this.drive.solve(ref);
    const span2=(feet[7][0]-feet[10][0])**2+(feet[7][1]-feet[10][1])**2;
    const spread=Math.max(0,span2-.18**2);
    const lower=.807-center+.17*(1/scale-1)*spread;
    if(gait){
      // Le temps du pendule décroît comme la racine de la hauteur.
      // Conserver la phase de vol des courses et la marge de semelle.
      if(gait.start===ref.time&&!gait.plan&&gait.compactStart!==ref.time){
        gait.compactStart=ref.time;
        gait.period=.30+cadence*(gait.period-.30);
        gait.transfer*=cadence;
        gait.width=.135+scale*(gait.width-.135);
      }
      // Au freinage garder une réserve de flexion proportionnelle à
      // la vitesse résiduelle. L'élan et la pression restent mesurés.
      const brake=!gait.demand||gait.braking;
      const flex=brake?.014*Math.min(1,Math.hypot(ref.v[0],ref.v[1])):0;
      // Une prise peut faire réessayer la même référence au même pas.
      const acceleration=gait.acc[2];
      gait.acc[2]-=300*(lower+flex);
      try{return this.drive.solve(ref)}
      finally{gait.acc[2]=acceleration}
    }
    // Dynamics prend une erreur à la cible de 807 mm. Lui exprimer
    // l'erreur relative à la consigne compacte. Les observations, les
    // Jacobiennes, les contacts et les bilans restent en mètres réels.
    const ok=this.drive.solve({...ref,c:[c[0],c[1],c[2]+lower]});
    this.p.balance.com=c;
    return ok;
  }
}

// Le réseau SLOW a été entraîné sur le témoin. Seules ses observations
// en mètres sont ramenées à cette échelle, jamais la pose dans MuJoCo.
// L'échantillon comprend les deux mains, les deux pieds par rapport au
// tronc, puis la vitesse linéaire du centre de masse et de la racine.
function infer(actor,input){
  input[21]=(input[21]-offset)/scale;
  for(let i=22;i<34;i++)input[i]/=scale;
  for(let i=37;i<43;i++)input[i]/=scale;
  return actor.infer(input);
}

export class CompactGetUp extends BalanceGetUp {
  constructor(p,assets){
    super(p,{...assets,actor:{infer:input=>infer(assets.actor,input)}});
  }
  control(){
    const {p}=this,{data:d,reactions:{normalLoads:load,supportedBodies}}=p;
    const release=p.grab?'GetUp · lâcher la prise':p.push?.held?'GetUp · relâcher la poussée':null;
    const down=supportedBodies.some(b=>b!==7&&b!==10);
    const slow=Math.hypot(...d.subtree_linvel.subarray(3,6))<.08&&Math.hypot(...d.qvel.subarray(3,6))<.5;
    const high=d.xpos[8]>1.4*scale+offset;
    const landed=!down&&high&&d.xmat[17]>.98&&load[7]>40&&load[10]>40;
    p.command=[];
    if(this.frame===null){
      if(release){this.wait();this.phase=release;return}
      this.phase='GetUp · chute';
      this.rest=down&&slow?this.rest+1:0;
      if(this.rest*p.dt<.1&&!(this.ticks*p.dt>2&&down)){
        this.ticks++;
        return;
      }
      const roll=d.xmat[16]+.5*d.xmat[43];
      this.mirror=roll<-.1;
      this.frame=d.xmat[15]>.45?(Math.abs(roll)>.6?260:255):(Math.abs(roll)>.4?275:286);
      this.ticks=0;
      this.attempts++;
    }
    const period=20;
    if(this.ticks%period===0){
      const k=this.frame+this.ticks/period;
      const after=k-this.assets.reference.data.qpos.length;
      if((after>=10&&down)||(after>=30&&d.xpos[8]<scale+offset)){
        this.wait();
        return;
      }
      this.holding=after>=0;
      this.decide(k,landed);
      if(after<10&&d.xpos[8]<=1.3&&d.xpos[8]>1.3*scale+offset&&!(load[7]>30&&load[10]>30)){
        const gap=Math.hypot(d.xpos[21]-d.xpos[30],d.xpos[22]-d.xpos[31]);
        const excess=gap/scale-.06*(d.qvel[9]+d.qvel[15])-.36;
        const adjust=Math.min(.8,Math.max(0,8*excess));
        this.ref[3]+=adjust;
        this.ref[9]+=adjust;
      }
    }
    const u=controls(this.ref,this.residual,d.qpos.subarray(7),d.qvel.subarray(6),this.holding);
    d.ctrl.set(u);
    const damping=this.holding?.2:.1;
    p.command=p.joints.map(j=>{
      const i=j.q-7,requested=(this.ref[i]+this.residual[i]-d.qpos[j.q]-damping*d.qvel[j.v])*j.gear;
      if(Math.abs(requested)>j.gear)p.balance.saturated.push(j.name);
      return {name:j.name,requested,applied:u[j.a]*j.gear};
    });
    this.ticks++;
    this.hold=this.holding&&!release?this.hold+1:0;
    this.planted=this.hold&&landed?this.planted+1:0;
    this.stable=this.planted&&slow?this.stable+1:0;
    this.phase=this.holding?(release??'GetUp · stabilisation'):'GetUp · relevage';
    if(this.stable*p.dt>=.3){
      const drift=i=>d.subtree_com[3+i]+projection*d.subtree_linvel[3+i]-.5*(d.xpos[21+i]+d.xpos[30+i]);
      this.done=Math.hypot(drift(0),drift(1))<.085;
    }
    if(this.hold*p.dt>=5&&!this.done){
      if(this.planted*p.dt>=.3)this.done=true;
      else this.wait();
    }
  }
}

export class CompactBalance extends AdaptiveBalance {
  fallen(c,v,mid){
    if(isCompact(this.p)&&this.options.assets)this.getup??=new CompactGetUp(this.p,this.options.assets);
    super.fallen(c,v,mid);
  }
  constructor(p,options={}){
    super(p,options);
    if(!isCompact(p))return;
    this.controllerName='Équilibre compact';
    this.drive=new CompactDrive(p,this.drive);
    if(this.intent)this.intent=new CompactIntent(options.intent);
  }
}
