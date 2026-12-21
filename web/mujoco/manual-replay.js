// Le banc de similarité P1 conserve son journal et son lecteur d'origine.
// Le marqueur du début de prise détermine la version du contrôleur.
import {CommandTape,ReplayPair} from './command-replay.js';
import {beginDrag,ManualInteraction} from './manual-interaction.js';
import {ManualInteraction as LegacyLimb} from './manual-interaction-v1.js';

export class InteractionTape extends CommandTape {
  record(p,pad,drag,adaptive){
    super.record(p,pad,drag,adaptive);
    const entry=this.changes.at(-1);
    if(entry.tick===this.ticks-1&&entry.kind==='drag'&&entry.start&&drag instanceof ManualInteraction)
      entry.interaction='limb-v2';
  }
}

export class InteractionPair extends ReplayPair {
  advance(){
    for(const world of this.worlds){
      const entry=this.tape.changes[world.index];
      if(entry?.tick!==this.tick||!entry.interaction)continue;
      // Réutiliser la prise locale, l'origine et le décodage relatif du
      // lecteur. Consommer cette entrée avant l'unique pas des deux mondes.
      world.change(entry);
      world.index++;
      const {origin,point}=world.drag;
      const response=entry.interaction==='limb-v1'?LegacyLimb:ManualInteraction;
      world.drag=beginDrag(world.controller,origin,true,response);
      world.drag.point=point;
    }
    return super.advance();
  }
}
