// Deux mondes MuJoCo, un compteur entier et un seul instant de lâcher.
// Aucun import de l'interface ni de l'horloge du navigateur.
import {Physics,add,mul} from './engine.js';
import {Decision} from './r29.js';
import {AdaptedStep} from './r30.js';
import {sole,tilt,vec} from './recovery.js';
import {HZ,PREPARE,LIMIT,OBSERVE,ramps} from './challenge.js';

export const missions=Object.freeze({
 15:{goal:16,radius:6},
 27:{goal:23,radius:5},
 33:{goal:30,radius:4}
});
const END=PREPARE+LIMIT;

// Un lien ne fournit que des réglages. Le résultat et les mesures doivent
// être calculés à nouveau sur le modèle, y compris au lâcher automatique.
export function readReplay(hash){
 const match=/^#duel\/r30\/(G|D)\/(15|27|33)\/([1-5]\d{3})$/.exec(hash);
 if(!match)return null;
 const tick=Number(match[3]);
 if(tick<=PREPARE||tick>END)return null;
 return {side:match[1]==='G'?'left':'right',cm:Number(match[2]),tick};
}

export function replayHash(duel){
 if(!duel?.done)throw Error('Manche non terminée');
 return '#duel/r30/'+(duel.side==='left'?'G':'D')+'/'+duel.cm+'/'+duel.release.tick;
}

const columns=['traction_N','gauche_N','droite_N','garde_G_m','garde_D_m','pied_en_vol',
 'avance_mm','inclinaison_rad','vitesse_m_s','chute','autre_appui','arret_controleur','calme_intervalles',
 'traction_x_N','traction_y_N','traction_z_N'];
const forceIndex=columns.indexOf('traction_x_N');

// Le score ne dépend jamais du sort du témoin. Les valeurs sont mesurées
// avant la coupure du ressort et après 3 secondes entières de récupération.
export function grade(mission,release,recovered){
 if(!release)return null;
 const error=release.mm==null?null:release.mm-mission.goal;
 const reason=release.auto?'timeout':!release.air?(release.touched?'late':'early'):
  !Number.isFinite(error)||Math.abs(error)>mission.radius?'miss':!recovered?'unstable':'hit';
 return {reason,error,points:reason==='hit'?100-Math.round(50*Math.abs(error)/mission.radius):0};
}

export class Flight {
 foot=null;
 start=null;
 lift=null;
 touch=null;
 advance=null;
 charge=null;
 both=0;
 streak=[0,0];
 origins=[0,0];

 // Garde, position et réaction du même intervalle. Prendre le premier vol
 // continu de 50 ms et conserver son origine, même après un second décollage.
 observe(i,before,loads){
  if(i<PREPARE)return;
  const [left,right]=loads;
  for(let k=0;k<2;k++){
   const load=loads[k],other=loads[1-k],{z,x}=before[k];
   if(this.foot==null){
    if(!this.streak[k])this.origins[k]=x;
    this.streak[k]=z>0&&load<1&&other>=30?this.streak[k]+1:0;
    if(this.streak[k]===40){
     this.foot=k===0?10:7;
     this.start=i-39;
     this.lift=i+1;
    }
   }
   if(this.foot===(k===0?10:7)&&this.touch==null){
    if(z<=0||load>=1)this.touch=i;
    else this.advance=1000*(x-this.origins[k]);
   }
  }
  if(this.lift!=null){
   this.both=left>30&&right>30?this.both+1:0;
   if(this.both===40)this.charge??=i+1;
  }
 }
 get air(){return this.lift!=null&&this.touch==null}
}

// Réservé au témoin à effort imposé. L'adaptateur applique les trois
// composantes enregistrées à l'origine matérielle de la main courante.
// La position dans le monde, les couples et les contacts restent libres.
class PrescribedForce extends Physics{
 apply(body,point){
  if(body!==this.grab?.body||!this.imposed)throw Error('Effort témoin non identifié');
  this.lastForce=Math.hypot(...this.imposed);
  super.apply(body,point,this.imposed);
 }
}

class Lane {
 flight=new Flight();
 quiet=0;
 fall=null;
 other=null;
 abort=null;
 peak=0;
 force=0;
 loads=[null,null];
 separated=0;
 ledger=new Float64Array((END+OBSERVE)*columns.length);

 constructor(mj,xml,name){
  this.name=name;
  const p=this.p=name==='hold'?new PrescribedForce(mj,xml):new Physics(mj,xml);
  try{
   p.setMode('balance');
   this.controller=name==='R30'?new AdaptedStep(p):new Decision(p,{action:name==='hold'?'hold':'step'});
  }catch(e){p.dispose();throw e}
 }
 step(i,hand,target,force=null){
  const {p,controller:c,flight:g}=this,d=p.data;
  if(i===PREPARE){
   this.anchor=p.worldPoint(hand,[0,0,0]);
   p.beginGrab(hand,this.anchor);
  }
  if(this.name==='hold')p.imposed=force;
  else if(target!=null)p.moveGrab(add(this.anchor,mul([1,0,0],target)));
  const before=[{z:sole(p,10),x:d.xpos[30]},{z:sole(p,7),x:d.xpos[21]}];
  c.step();
  if(p.steps!==i+1)throw Error('Horloges désynchronisées');
  const reaction=p.reactions,normal=reaction.normalLoads;
  if(!Object.values(normal).every(z=>z>=0&&Number.isFinite(z)))throw Error('Charge non valide');
  const left=normal[10]??0,right=normal[7]??0;
  this.loads=[left,right];
  if(i>=PREPARE&&before.some((foot,k)=>foot.z>0&&this.loads[k]<1))this.separated++;
  this.force=p.lastForce;
  this.peak=Math.max(this.peak,this.force);
  g.observe(i,before,this.loads);
  const angle=tilt(p),speed=Math.hypot(...vec(d.subtree_linvel,3));
  if(!Number.isFinite(angle+speed+this.force))throw Error('Mesure non finie');
  if(i>=PREPARE){
   if(p.fallen)this.fall??=i+1;
   if(reaction.supportedBodies.some(b=>b!==7&&b!==10))this.other??=i+1;
   if(c.memory.abort)this.abort??=i+1;
  }
  this.quiet=!p.grab&&i>=PREPARE&&left>30&&right>30&&angle<.2&&speed<.03?this.quiet+1:0;
  const vector=d.xfrc_applied.subarray(6*hand,6*hand+3);
  if(force&&vector.some((x,k)=>x!==force[k]||x!==c.memory.force[k]))
   throw Error('Effort différent du relevé');
  this.ledger.set([this.force,left,right,before[0].z,before[1].z,g.air?g.foot:0,g.advance??NaN,
   angle,speed,+(this.fall!=null),+(this.other!=null),+(this.abort!=null),this.quiet,...vector],i*columns.length);
 }
 get recovered(){return !this.fall&&!this.other&&!this.abort&&this.quiet>=HZ}
 get status(){
  return this.fall?'Chute':this.other?'Autre appui':this.abort?'Contrôle interrompu':
   this.quiet>=HZ?'Équilibre retrouvé':this.quiet?'Stabilisation':this.flight.air?'Pied levé':
   this.flight.charge?'Pied reposé':this.p.grab?'En traction':this.p.steps<PREPARE?'Préparation':'En mouvement';
 }
 frame(){
  const {p,flight:g}=this,d=p.data;
  return {xpos:d.xpos.slice(),xmat:d.xmat.slice(),geometries:p.geometries(),com:vec(d.subtree_com,3),
    status:this.status,loads:this.loads,force:this.force,peak:this.peak,
    foot:g.foot,air:g.air,mm:g.advance,quiet:this.quiet,fallen:!!this.fall,
    tilt:tilt(p),target:p.grab?[...p.grab.target]:null,hand:p.grab?.body};
 }
 snapshot(){
  const {p,flight:g}=this;
  return {name:this.name,steps:p.steps,resets:p.resets,fall:this.fall,abort:this.abort,other:this.other,
   lift:g.lift,touch:g.touch,charge:g.charge,air:g.air,foot:g.foot,mm:g.advance,quiet:this.quiet,
   force:this.force,peak:this.peak,grip:!!p.grab,pose:[...p.data.qpos,...p.data.qvel]};
 }
 dispose(){this.controller.dispose();this.p.dispose()}
}

export class Duel {
 lanes=[];
 frames=[];
 tick=0;
 release=null;
 result=null;

 constructor(mj,xml,side,cm){
  if(!['left','right'].includes(side)||!Number.isInteger(cm)||!Object.hasOwn(missions,cm))
   throw Error('Épreuve inconnue');
  this.side=side;
  this.hand=side==='left'?16:13;
  this.cm=cm;
  this.mission=missions[cm];
  try{
   for(const name of ['R29','R30'])this.lanes.push(new Lane(mj,xml,name));
   this.frames.push(this.current());
  }catch(e){this.dispose();throw e}
 }

 get ready(){return !this.release&&this.tick>PREPARE&&this.tick<END}
 get done(){return this.result!=null}
 get rate(){return !this.release&&this.lanes[1].flight.air ? .25 : 1}
 get left(){return Math.max(0,((this.release?.tick??END)+(this.release?OBSERVE:0)-this.tick)/HZ)}

 drop(){
  if(!this.ready)return false;
  this.#letGo(false);
  return true;
 }

 #letGo(auto){
  const g=this.lanes[1].flight;
  this.release={tick:this.tick,auto,mm:g.advance,air:g.air,touched:g.touch!=null,
   forces:this.lanes.map(l=>l.force)};
  // Conserver l'ultime intervalle chargé à l'instant exact, y compris si
  // celui-ci tombe entre deux échantillons de la relecture.
  if(this.frames.at(-1).tick!==this.tick)this.frames.push(this.current());
  for(const l of this.lanes)l.p.release();
 }

 step(){
  if(this.done)return;
  const i=this.tick,u=Math.min(1,(i-PREPARE)/ramps[this.cm]);
  const target=i>=PREPARE&&!this.release?(this.cm/100)*(u*u*u*(10+u*(6*u-15))):null;
  for(const lane of this.lanes)lane.step(i,this.hand,target);
  this.tick++;
  if(!this.release&&this.tick===END)this.#letGo(true);
  if(this.release&&this.tick===this.release.tick+OBSERVE){
   const recovered=this.lanes.map(l=>l.recovered);
   this.result={recovered,...grade(this.mission,this.release,recovered[1])};
  }
  if((this.tick%8===0||this.done)&&this.frames.at(-1).tick!==this.tick)this.frames.push(this.current());
 }

 current(){
  const last=this.frames.at(-1);
  return last?.tick===this.tick?last:{tick:this.tick,lanes:this.lanes.map(l=>l.frame())};
 }
 at(tick){
  let lo=0,hi=this.frames.length;
  while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(this.frames[mid].tick<=tick)lo=mid+1;else hi=mid;
  }
  return this.frames[Math.max(0,lo-1)];
 }
 // Une valeur par intervalle à partir de la prise. La séparation du pied
 // est observée en début d'intervalle, la vitesse en fin d'intervalle.
 series(name){
  const col=columns.indexOf(name);
  if(col<0||!this.done)throw Error('Mesure indisponible');
  return this.lanes.map(lane=>Float64Array.from({length:this.tick-PREPARE},(_,i)=>{
   const base=(PREPARE+i)*columns.length;
   if(name==='avance_mm'&&!lane.ledger[base+columns.indexOf('pied_en_vol')])return NaN;
   return lane.ledger[base+col];
  }));
 }
 csv(controls=null){
  const lanes=controls?[...this.lanes,...controls]:this.lanes;
  const names=lanes.flatMap(l=>columns.map(c=>l.name+'_'+c));
  const rows=[['intervalle','debut_s','fin_s','main','cible_cm','objectif_mm','tolerance_mm','dernier_intervalle_tire','auto',...names].join(';')];
  for(let i=0;i<this.tick;i++){
   const cells=[i,i/HZ,(i+1)/HZ,this.side==='left'?'G':'D',this.cm,this.mission.goal,this.mission.radius,
    +(i+1===this.release?.tick),+(this.release?.auto??false)];
   for(const l of lanes)cells.push(...l.ledger.subarray(i*columns.length,(i+1)*columns.length));
   rows.push(cells.map(x=>Number.isNaN(x)?'':String(x).replace('.',',')).join(';'));
  }
  return '\ufeff'+rows.join('\r\n')+'\r\n';
 }
 snapshot(){
  return {tick:this.tick,side:this.side,cm:this.cm,rate:this.rate,lanes:this.lanes.map(l=>l.snapshot()),
   release:structuredClone(this.release),result:structuredClone(this.result),frames:this.frames.length};
 }
 dispose(){for(const l of this.lanes)l.dispose();this.lanes=[];this.frames=[]}
}

// Deux nouveaux témoins sans demande de pas. Chaque témoin reçoit
// l'historique de son propre côté, au même intervalle de calcul.
export class HoldTest{
 lanes=[];
 tick=0;
 constructor(mj,xml,duel){
  if(!duel?.done||duel.lanes.length!==2)throw Error('Manche terminée requise');
  this.duel=duel;
  try{
   for(let i=0;i<2;i++)this.lanes.push(new Lane(mj,xml,'hold'));
  }catch(error){this.dispose();throw error}
 }
 get done(){return this.tick===this.duel.tick}
 step(){
  if(this.done)return;
  const i=this.tick,k=i*columns.length+forceIndex,{release,hand,lanes}=this.duel;
  for(let n=0;n<2;n++){
   const witness=this.lanes[n],source=lanes[n];
   if(i===release.tick)witness.p.release();
   const force=i>=PREPARE&&i<release.tick?Array.from(source.ledger.subarray(k,k+3)):null;
   witness.step(i,hand,null,force);
   for(let j=k;j<k+3;j++)if(witness.ledger[j]!==source.ledger[j])
    throw Error('Efforts désynchronisés');
  }
  this.tick++;
 }
 results(){
  if(!this.done)throw Error('Témoins encore en cours');
  return this.lanes.map((l,i)=>({name:'maintien_effort_R'+(i+29),ledger:l.ledger,
   recovered:l.recovered,fall:l.fall,other:l.other,abort:l.abort,quiet:l.quiet,separated:l.separated}));
 }
 dispose(){for(const lane of this.lanes)lane.dispose();this.lanes=[]}
}
