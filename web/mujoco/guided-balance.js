import {Balance} from './balance.js';
import {compatibleProfile} from './gait-profile.js';
import {WholeBodyCoordination} from './coordination.js';

// Un paquet incomplet ne doit pas empêcher le démarrage du témoin.
const {cmuProfile=null}=await import('./cmu-profile.js').catch(()=>({}));

// Le solveur commence chaque tentative par clear(). Ajouter les tâches
// après cet effacement, avant la construction du même problème sous
// contraintes. Aucun changement dans les modules historiques signés.
class GuidedTasks {
 constructor(tasks,controller){
  this.base=tasks;
  this.controller=controller;
  this.H=tasks.H;
  this.rhs=tasks.rhs;
 }
 clear(){
  this.base.clear();
  if(this.reference)this.controller.coordination.addTasks(this.controller,this.reference,this.base);
 }
 row(j,k,a,w){this.base.row(j,k,a,w)}
 joint(i,a,w){this.base.joint(i,a,w)}
 solve(){return this.base.solve()}
}

class GuidedDrive {
 constructor(controller,drive){
  this.controller=controller;
  this.base=drive;
 }
 dispose(){this.base.dispose()}
 solve(ref){
  const c=this.controller,guide=c.coordination;
  // Le disque en direct peut changer de cap en un seul intervalle.
  // Réserver la commande témoin dès la prise, tant que l'assistance
  // de direction n'est pas explicitement confirmée par le pilote.
  if(c.p.push?.pad&&c.options.assistedPad!==true){
   if(guide.state.reason!=='direct-pad')guide.reset('direct-pad');
   return this.base.solve(ref);
  }
  const period=ref.gait?.period;
  const state=guide.update(c.p,c.memory,ref);
  if(!state.weight)return this.base.solve(ref);
  c.tasks.reference=ref;
  try{
   if(this.base.solve(guide.reference(c.p,ref)))return true;
  }finally{c.tasks.reference=null}
  // Si les tâches supplémentaires empêchent une résolution, restituer
  // la demande initiale sur le même intervalle, sans avancer le monde.
  if(ref.gait)ref.gait.period=period;
  guide.reset('solver');
  return this.base.solve(ref);
 }
}

export class GuidedBalance extends Balance {
 constructor(p,options={}){
  super(p,options);
  const {guided=true,profile=cmuProfile}=options;
  this.controllerName='GuidedBalance';
  this.profileId=null;
  if(!guided||!compatibleProfile(p,profile)){
   this.fallback=guided?'incompatible-profile':'disabled';
   return;
  }
  this.profileId=profile.id;
  this.coordination=new WholeBodyCoordination(profile);
  this.tasks=new GuidedTasks(this.tasks,this);
  this.drive=new GuidedDrive(this,this.drive);
 }
 control(){
  if(this.generation!==this.p.resets||this.getup?.done)this.coordination?.reset();
  super.control();
 }
 fallen(c,v,mid){
  if(!this.p.fallen)this.coordination?.reset('getup');
  super.fallen(c,v,mid);
 }
}
