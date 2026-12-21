// Le banc de similarité P1 conserve son journal et son lecteur d'origine.
// Le marqueur du début de prise détermine la version du contrôleur.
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
  record(p,pad,drag,adaptive){
    super.record(p,pad,drag,adaptive);
    const entry=this.changes.at(-1);
    if(entry.tick===this.ticks-1&&entry.kind==='drag'&&entry.start&&drag instanceof ManualInteraction)
      entry.interaction='limb-v3';
  }
}

export class InteractionPair extends ReplayPair {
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
