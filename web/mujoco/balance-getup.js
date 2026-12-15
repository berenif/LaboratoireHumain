// GetUp SLOW dans l'état vivant. La référence fournit des cibles articulaires.
// Physics garde l'intégration, les contacts et les forces de l'utilisateur.
import {DenseActor,controls,observation,physicalObservation,target} from './local-getup/slow.js';

const period=20; // Décisions à 40 Hz, couples à 800 Hz.

// Même identité que le paquet vérifié. Le relevage en direct n'a besoin
// ni du départ archivé ni d'un deuxième exemplaire du modèle physique.
export async function loadLiveAssets({assetBase}){
  const subtle=globalThis.crypto?.subtle;
  if(!subtle?.digest)throw Error('GetUp nécessite HTTPS ou localhost pour vérifier ses ressources.');
  async function verified(name,expected){
    const response=await fetch(new URL(name,assetBase));
    if(!response.ok)throw Error(`Ressource GetUp indisponible : ${name}`);
    const bytes=await response.arrayBuffer();
    const hash=new Uint8Array(await subtle.digest('SHA-256',bytes));
    if(Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')!==expected)
      throw Error(`Identité GetUp incorrecte : ${name}`);
    return bytes;
  }
  const [actor,reference,metadata]=await Promise.all([
    verified('student.bin','c489faed55bdab1669c51dab71a102db91ff2a55143789f682e45cd8169d6dbb'),
    verified('reference.json','ef1aaae307153c55afd9f8da37d63999e65ee06f51e1e694e12e7badbc436dee'),
    verified('getup-v1.json','1611ec8c988c1006b0a819ab21e2b7c410adaaf512080be425d6d6e235a8926a'),
  ]);
  const json=bytes=>JSON.parse(new TextDecoder().decode(bytes));
  return {actor:new DenseActor(actor),reference:json(reference),terminal:target(json(metadata).referenceMetadata.standingPose)};
}

// Symétrie sagittale dans l'ordre des 21 articulations du modèle GetUp.
// Les axes de hanche sont déjà opposés. Les chevilles X, les épaules,
// le roulis et le lacet du tronc changent de signe.
function mirrorJoints(q){
  return [
    -q[0],q[1],-q[2],
    ...q.slice(9,14),-q[14],...q.slice(3,8),-q[8],
    -q[18],-q[19],q[20],-q[15],-q[16],q[17],
  ];
}

function inBodyFrame(p,mirror){
  const o=physicalObservation(p),r=p.data.xmat;
  // Les vitesses linéaires du centre de masse et de la racine sont dans le
  // repère du monde. Retirer le lacet du tronc avant l'inférence.
  const yaw=Math.atan2(r[12]-r[10],r[9]+r[13]),c=Math.cos(yaw),s=Math.sin(yaw);
  for(const i of [37,40]){
    const x=o[i],y=o[i+1];
    o[i]=c*x+s*y;
    o[i+1]=c*y-s*x;
  }
  if(!mirror)return o;
  // Échanger les côtés, puis inverser les composantes Y des vecteurs
  // et X/Z de la vitesse angulaire. Le simulateur reste dans son repère.
  const mirrored=[...mirrorJoints(o),o[21],...o.slice(28,34),...o.slice(22,28),
    ...o.slice(34,46),...mirrorJoints(o.slice(46))];
  for(const i of [23,26,29,32,35,38,41,43,45])mirrored[i]=-mirrored[i];
  return mirrored;
}

function centered(d){
  // Projection à 300 ms, proche de la constante de temps du pendule debout.
  const e=[0,1].map(i=>d.subtree_com[3+i]+.3*d.subtree_linvel[3+i]-.5*(d.xpos[21+i]+d.xpos[30+i]));
  return Math.hypot(...e)<.085;
}

export class BalanceGetUp {
  constructor(p,assets){
    this.p=p;
    this.assets=assets;
    this.attempts=0;
    this.done=false;
    this.wait();
  }
  wait(){
    this.phase='GetUp · chute';
    this.ticks=0;
    this.rest=0;
    this.stable=0;
    this.planted=0;
    this.hold=0;
    this.flexion=0;
    this.frame=null;
  }
  target(k){
    const ref=this.assets.reference.data;
    return k>=ref.qpos.length ? this.assets.terminal :
      [...ref.qpos[k].slice(7),ref.com[k][2],...ref.com_ori[k]];
  }
  decide(k,landed){
    const now=this.target(k);
    const input=observation(inBodyFrame(this.p,this.mirror),now,this.target(k+5));
    const residual=this.assets.actor.infer(input).action;
    this.ref=this.mirror?mirrorJoints(now):now.slice(0,21);
    this.residual=this.mirror?mirrorJoints(residual):residual;
    // Avant de recharger les deux pieds, freiner l'écartement des jambes.
    // Les deux axes de hanche X sont opposés. Une vitesse négative écarte
    // le pied. Projection à 80 ms pour un bras de levier de 75 cm.
    const {data:d,reactions:{normalLoads:loads}}=this.p;
    if(k<this.assets.reference.data.qpos.length+10&&d.xpos[8]>1.3&&!(loads[7]>30&&loads[10]>30)){
      const gap=Math.hypot(d.xpos[21]-d.xpos[30],d.xpos[22]-d.xpos[31]);
      const excess=gap-.06*(d.qvel[9]+d.qvel[15])-.36;
      const adjust=Math.min(.8,Math.max(0,8*excess));
      this.ref[3]+=adjust;
      this.ref[9]+=adjust;
    }
    if(this.holding){
      // La pose terminale SLOW charge l'avant des pieds. Fléchir les genoux
      // sur une demi-seconde ramène le bassin avant de reprendre l'équilibre.
      if(landed)this.flexion=Math.min(.14,this.flexion+.007);
      this.ref[6]-=this.flexion;
      this.ref[12]-=this.flexion;
    }
  }
  control(){
    const {p}=this,{data:d,reactions:{normalLoads:loads,supportedBodies}}=p;
    const release=p.grab?'GetUp · lâcher la prise':p.push?.held?'GetUp · relâcher la poussée':null;
    const slow=Math.hypot(...d.subtree_linvel.slice(3,6))<.08 && Math.hypot(...d.qvel.slice(3,6))<.5;
    const down=supportedBodies.some(b=>b!==7&&b!==10);
    const landed=!down&&loads[7]>40&&loads[10]>40&&d.xpos[8]>1.4&&d.xmat[17]>.98;
    p.command=[];
    if(this.frame===null){
      if(release){
        this.wait();
        this.phase=release;
        return;
      }
      this.phase='GetUp · chute';
      this.rest=down&&slow?this.rest+1:0;
      // Attendre un appui autre que les pieds et la fin du choc. Après
      // deux secondes de roulement, un appui suffit pour tenter le geste.
      if(this.rest*p.dt<.1&&!(this.ticks*p.dt>2&&down)){
        this.ticks++;
        return;
      }
      // L'axe vertical exprimé dans le torse et le bassin indique de quel
      // côté rouler. Le choix reste fixe pendant toute la tentative.
      // Dans les 340 trames SLOW, prendre le retournement sur le dos
      // (255 ou 260), le passage de côté (275) ou l'appui des bras (286).
      const roll=d.xmat[16]+.5*d.xmat[43];
      this.mirror=roll<-.1;
      if(d.xmat[15]>.45)this.frame=Math.abs(roll)>.6?260:255;
      else this.frame=Math.abs(roll)>.4?275:286;
      this.ticks=0;
      this.attempts++;
    }
    if(this.ticks%period===0){
      const k=this.frame+this.ticks/period;
      const after=k-this.assets.reference.data.qpos.length;
      if((after>=10&&down)||(after>=30&&d.xpos[8]<1)){
        this.wait();
        return;
      }
      this.holding=after>=0;
      this.decide(k,landed);
    }
    const u=controls(this.ref,this.residual,d.qpos.slice(7),d.qvel.slice(6),this.holding);
    d.ctrl.set(u);
    const damping=this.holding ? .2 : .1;
    p.command=p.joints.map(j=>{
      const i=j.q-7,requested=(this.ref[i]+this.residual[i]-d.qpos[j.q]-damping*d.qvel[j.v])*j.gear;
      if(Math.abs(requested)>j.gear)p.balance.saturated.push(j.name);
      return {name:j.name,requested,applied:u[j.a]*j.gear};
    });
    this.ticks++;
    // Les sollicitations au cours du mouvement restent physiques. Reprendre
    // le décompte au lâcher de la prise ou du bouton de poussée.
    this.hold=this.holding&&!release?this.hold+1:0;
    this.planted=this.hold&&landed?this.planted+1:0;
    this.stable=this.planted&&slow?this.stable+1:0;
    this.phase=this.holding?(release??'GetUp · stabilisation'):'GetUp · relevage';
    const seconds=this.stable*p.dt;
    if((seconds>=.3&&centered(d))||seconds>=1.5)this.done=true;
    // Si la posture oscille encore, rendre les deux appuis au contrôleur
    // ou laisser se terminer une nouvelle chute avant de réessayer.
    if(this.hold*p.dt>=5&&!this.done){
      if(this.planted*p.dt>=.3)this.done=true;
      else this.wait();
    }
  }
}
