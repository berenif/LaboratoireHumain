// V4. La politique n'a accès qu'aux angles du bras et aux cibles déjà
// calculées par Balance. Le réglage est appris hors ligne sur des essais
// entiers. Aucune exploration aléatoire pendant une interaction.
export const maxResidual=.05, slew=.5;
// Gain de développement gelé avant les 24 paires de validation.
// verify:p2 refait la sélection et contrôle l'autorisation de diffusion.
export const approvedArmGain=.25;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

export class ArmCorrection {
  delta=new Float64Array(6);
  active=false;
  reason='idle';
  constructor(gain){this.gain=gain}
  withdraw(reason){
    this.delta.fill(0);
    this.active=false;
    this.reason=reason;
    return null;
  }
  propose(p,ref){
    const {gain}=this;
    if(!Number.isFinite(gain)||gain<=0||gain>.55)return this.withdraw('model');
    if(p.morphology&&p.morphology.id!=='reference'||p.dt!==1/800||p.terrain)
      return this.withdraw('domain');
    const {push,reactions,data,model,joints}=p;
    if(!push?.held||push.pad||push.body!==1||p.grab||!ref.walking||ref.gait||p.fallen)
      return this.withdraw('idle');
    if(!push.force||!ref.posture?.arms||ref.posture.arms.length!==6)return this.withdraw('model');
    const [x,y,z]=push.force,n=Math.hypot(x,y);
    if(!(n>=35-1e-8&&n<=45+1e-8&&z===0))return this.withdraw('force');
    const loads=reactions.normalLoads;
    if(!((loads[7]??0)+(loads[10]??0)>80)||reactions.supportedBodies.some(b=>b!==7&&b!==10))
      return this.withdraw('support');
    const arms=ref.posture.arms.slice();
    for(let i=0;i<6;i++){
      const {j,q}=joints[15+i],angle=data.qpos[q],target=arms[i];
      const min=model.jnt_range[2*j]+.025,max=model.jnt_range[2*j+1]-.025;
      const desired=clamp(gain*(angle-target),-maxResidual,maxResidual);
      const step=slew*p.dt;
      const change=clamp(desired,this.delta[i]-step,this.delta[i]+step);
      if(!Number.isFinite(angle)||!(target+change>=min&&target+change<=max))
        return this.withdraw('range');
      this.delta[i]=change;
      arms[i]+=change;
    }
    this.active=true;
    this.reason=null;
    return {...ref,posture:{...ref.posture,arms}};
  }
}

// Le solveur garde les contraintes de pression, de frottement et de couple.
// Sur refus, il reconstruit le problème d'origine avant le même mj_step.
export class CorrectedDrive {
  constructor(drive,p,policy,options={}){
    this.drive=drive;
    this.p=p;
    this.policy=policy;
    this.options=options;
  }
  solve(ref){
    const candidate=this.options.adaptiveRecovery===false?
      this.policy.withdraw('domain'):this.policy.propose(this.p,ref);
    if(candidate){
      if(this.drive.solve(candidate))return true;
      this.policy.withdraw('solver');
    }
    return this.drive.solve(ref);
  }
  dispose(){this.drive.dispose()}
}
