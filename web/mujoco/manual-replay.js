// Le banc de similarité P1 conserve son journal et son lecteur d'origine.
// Le marqueur du début de prise détermine la version du contrôleur.
import {startWaiting} from './waiting.js';
import {CommandTape,ReplayPair} from './command-replay.js';
import {beginDrag,ManualInteraction} from './manual-interaction.js';
import {ManualInteraction as LegacyLimb} from './manual-interaction-v1.js';

// Les prises de 0538440 utilisent les mêmes efforts sans le freinage
// anticipé des articulations en pas de rattrapage.
class LimbV2 extends ManualInteraction {
  brakeJoints(){}
}
const responses={'limb-v1':LegacyLimb,'limb-v2':LimbV2,'limb-v3':ManualInteraction};

export class InteractionTape extends CommandTape {
  finish(){
    const tape=super.finish();
    if(tape)tape.morphology=this.morphology??'reference';
    if(tape&&this.waiting)tape.waiting=true;
    return tape;
  }
  record(p,pad,drag,adaptive){
    this.morphology??=p.morphology?.id??'reference';
    super.record(p,pad,drag,adaptive);
    const entry=this.changes.at(-1);
    if(entry.tick===this.ticks-1&&entry.kind==='drag'&&entry.start&&drag instanceof ManualInteraction)
      entry.interaction='limb-v3';
  }
}

export class InteractionPair extends ReplayPair {
  constructor(lab,tape){
    super(lab,tape);
    if(tape.waiting)for(const world of this.worlds)startWaiting(world.controller);
  }
  advance(){
    for(const world of this.worlds){
      const entry=this.tape.changes[world.index];
      if(entry?.tick!==this.tick||!Object.hasOwn(responses,entry.interaction))continue;
      // Réutiliser la prise locale, l'origine et le décodage relatif du
      // lecteur. Consommer cette entrée avant l'unique pas des deux mondes.
      world.change(entry);
      world.index++;
      const {origin,point}=world.drag;
      world.drag=beginDrag(world.controller,origin,true,responses[entry.interaction]);
      world.drag.point=point;
    }
    return super.advance();
  }
}
