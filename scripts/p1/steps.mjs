import {BalanceMeter,balanceCriteria} from '../../web/dist/balance-meter.js';
import {horizontal} from './world.mjs';

// Le banc de l'atelier confirme chaque placement après 40 intervalles
// au-dessus de 30 N. Retenir aussi la date du premier toucher, qui peut
// précéder nettement cette confirmation. Les trois dates sont en ticks.
export class Steps extends BalanceMeter {
  placements=[];
  after(p,c){
    for(const f of this.feet){
      const load=p.reactions.normalLoads[f.id]??0;
      if(f.air&&!(f.z>0&&load<1))f.air.touch=this.ticks;
    }
    super.after(p,c);
  }
  step(foot,a){
    super.step(foot,a);
    const {from,to,lift,touch}=a;
    const advance=this.axis?(to[0]-from[0])*this.axis[0]+(to[1]-from[1])*this.axis[1]:null;
    this.placements.push({foot,lift,touch,loaded:this.ticks+1,advance,travel:horizontal(from,to)});
  }
  result(){
    const m=this.snapshot();
    return {ticks:this.ticks,placements:this.placements,walk:m.walk,stop:m.stop,checks:balanceCriteria(m),
      fall:m.fall,other:m.other,calm:m.calm,quiet:m.quiet,drift:m.drift,postDrift:m.postDrift,
      excursion:m.excursion,lastLift:m.lastLift,progress:m.progress??null,walking:m.walking,
      peak:m.peak,peakFoot:m.peakFoot,peakTime:m.peakTime,solver:m.solver};
  }
}
