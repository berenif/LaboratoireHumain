import {Balance} from './balance.js';
import {ArmCorrection,CorrectedDrive} from './arm-correction.js';
import {HandIntent,IntentDrive} from './hand-intent.js';

// Les essais P2 sont explicitement séparés du guidage CMU. Sans option,
// le chemin de calcul complet reste celui du témoin Balance.
export class AdaptiveBalance extends Balance {
  constructor(p,options={}){
    super(p,options);
    this.controllerName='Balance';
    if(options.armGain&&options.adaptiveRecovery!==false){
      this.controllerName='Balance · V4';
      this.correction=new ArmCorrection(options.armGain);
      this.drive=new CorrectedDrive(this.drive,p,this.correction,options);
    }
    if(options.intent&&options.intent!=='standard'){
      this.controllerName+=' · V5';
      this.intent=new HandIntent(options.intent);
      this.drive=new IntentDrive(this,this.drive);
    }
  }
  control(){
    if(this.generation!==this.p.resets||this.getup){
      this.correction?.withdraw('reset');
      this.intent?.clear();
    }
    const pace=this.intent?.prepare(this.p);
    if(!pace)return super.control();
    const {grab}=this.p,original=grab.pace;
    grab.pace=pace;
    try{super.control()}
    finally{
      if(original===undefined)delete grab.pace;
      else grab.pace=original;
    }
  }
  fallen(c,v,mid){
    this.correction?.withdraw('fall');
    this.intent?.clear();
    super.fallen(c,v,mid);
  }
}
