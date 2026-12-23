import {Activity,asSign,offerArm,palm,side,stable} from './presence-activity.js';
import {catalogue} from './presence-catalog.js';
import {sole} from './recovery.js';

const required={pats:3,rock:3,squats:2,reconcile:2,surprise:4};
const targets={highFive:13,shoulder:11,forearm:12,elbow:11,pats:2,rock:1,
  liftFoot:7,oneLeg:7,weight:1,squats:13,resist:12,reconcile:2,surprise:1};

export function checkBalance(game,g){
  const {c}=game;
  if(g.kind!=='foot'||!g.raised||g.impulse<.04||g.transferred>=g.raised||
    sole(c.p,g.body)<.008||c.p.reactions.normalLoads[g.body]>5){
    game.miss('Le pied a repris appui trop tôt. Lâchez dès qu’il se soulève.',game.retryFoot);
    return;
  }
  game.set('evaluation','balance','Il tient seul sur le pied '+(g.body===7?'gauche.':'droit.'),1.8);
  game.target={...game.goal?.(),body:17-g.body};
  game.support=17-g.body;
  game.progress.held=0;
}

export function balancing(game){
  const {c:{p},support}=game;
  const {normalLoads:load,supportedBodies}=p.reactions;
  const steady=!p.grab&&!p.push&&!game.c.contact.current&&load[support]>.67*p.model.body_subtreemass[1]*9.81&&
    supportedBodies.every(b=>b===support)&&sole(p,17-support)>.005&&p.balance?.tilt<.24;
  if(!steady){
    game.miss('Il a dû reposer le pied pour se rattraper.',game.retryFoot);
    return;
  }
  game.progress.held+=p.dt;
  return game.progress.held>=.85;
}

const resisted=g=>g.braced>.06&&g.tension>.45&&g.peak>6;
const armMoved=g=>g.moved&&g.displacement>.026;

export class BodyGame extends Activity {
  // Le signal disparaît avec la prise, même après une annulation tactile.
  // Il dépend du même effort mesuré que la réussite au lâcher.
  get armRelease(){
    if(this.stage!=='touch')return;
    const g=this.c.contact.current;
    if(!g?.limb||!g.pull.arm||!(g.impulse>.04))return;
    if(this.id==='resist'&&resisted(g))return 'Il résiste. Relâchez doucement.';
    if(!armMoved(g))return;
    if(this.id==='forearm'&&g.kind==='forearm')return 'Il suit votre main. Relâchez doucement.';
    if(this.id==='elbow'&&g.kind==='upper'&&g.compensation>.03)return 'Son autre épaule a suivi. Relâchez doucement.';
  }
  start(){
    const {id,c}=this;
    this.progress.total=required[id]??1;
    this.set('response','touch',catalogue.get(id).help);
    if(targets[id])this.target={body:targets[id]};
    if(id==='highFive')this.requestFive(c.life.favorite);
    if(id==='weight'){
      this.support=c.life.favorite===13?7:10;
      this.target={body:this.support};
      this.hint='Poussez le torse vers son pied '+(this.support===7?'droit (Q).':'gauche (S).');
    }
    if(id==='freeze')this.command('stop','Stop');
    if(id==='reconcile')this.initialTrust=c.life.traits.trust;
  }
  signal(action){
    if(this.id!=='freeze'||action!=='stop')return;
    if(!this.moving||this.time-this.moving>.55)return this.miss('Il était déjà immobile. Faites-le bouger avant le signal.');
    this.c.contact.end(true);
    this.evaluate('Il s’immobilise et reprend appui.','Il est resté immobile.',.5);
  }
  evaluate(hint,result,dwell=.25){
    this.set('evaluation','settle',hint,7);
    this.result=result;
    this.dwell=dwell;
  }
  contact(g){
    const {c,id,progress}=this;
    const {body,kind,impulse,peak,displacement,compensation}=g;
    if(id==='freeze')return;
    if(['balance','rise','settle','show'].includes(this.stage))return this.interrupt();
    if(impulse<=.04)return;
    const soft=kind==='head'&&!g.excess&&g.duration>.34;
    const rough=kind==='torso'&&(peak>56||impulse>6)&&!g.soft;
    if(rough&&id!=='surprise')return this.interrupt('La poussée l’a surpris. Laissez-le reprendre appui.');
    if(id==='surprise'||id==='reconcile'){
      if(id==='surprise'&&progress.done<2){
        if(!rough){
          if(kind!=='torso')this.interrupt('Il a suspendu le jeu. Vous pouvez recommencer doucement.');
          return;
        }
        progress.done++;
        this.hint=progress.done===1?'Une deuxième poussée brusque ?':'Il retire les mains. Apaisez-le d’une caresse lente.';
        if(progress.done===2){
          this.target={body:2};
          this.initialTrust=c.life.traits.trust;
          this.motion={both:[.57,-.19,-.45],lean:.10,knee:-.18,rise:.42,since:this.time};
        }
        return;
      }
      if(rough||g.excess)return this.miss('Il a encore besoin de douceur.');
      if(!soft&&!(this.lastSoft&&asSign(g)?.kind==='tap'))return;
      if(this.lastSoft&&this.time-this.lastSoft<(soft?.72:.38)){
        this.hint='Laissez-le souffler entre deux contacts.';
        return;
      }
      this.lastSoft=this.time;
      g.soothing=true;
      progress.done++;
      this.motion=null;
      if(progress.done>=progress.total){
        this.evaluate('Il vérifie qu’il peut se détendre.','Vous avez retrouvé sa confiance.',.48);
      }else{
        this.hint='Encore une caresse ou touchez sa paume quand il est prêt.';
        this.target={body:c.life.favorite};
        this.motion={body:c.life.favorite,arm:side(c.life.favorite,offerArm),rise:.65,since:this.time};
      }
      return;
    }
    switch(id){
      case 'highFive':
        if(asSign(g)?.kind!=='five'||this.stage!=='five'||this.waitingFive!==body)
          return this.miss('Vos mains se sont manquées. Attendez la paume levée.');
        this.evaluate('Il a senti la tape !','Tape m’en cinq réussie.',.6);
        this.recoil(g);
        return;
      case 'shoulder':
        if(kind!=='shoulder'||g.moved)break;
        this.look={body,until:this.time+.72};
        return this.play([palm(body+2)],()=>this.finish('Il vous a tendu la main du côté touché.'));
      case 'forearm':case 'elbow':
        if(id==='forearm'?kind!=='forearm':kind!=='upper')break;
        if(!armMoved(g))return this.miss('Le bras a peu bougé. Soulevez-le doucement.');
        if(id==='elbow'&&!(compensation>.03))return this.miss('L’autre épaule n’a pas eu le temps de compenser.');
        Object.assign(progress,{distance:displacement,compensation,tension:g.tension});
        return this.evaluate('Il ramène le bras.',id==='elbow'?'Son autre épaule a compensé.':
          g.tension>.7?'Il a freiné votre geste.':'Il a suivi votre main.');
      case 'resist':
        if(!g.limb||!g.pull.arm)break;
        if(!resisted(g))return this.miss('Il n’a pas eu à résister. Tirez un peu plus.');
        progress.tension=g.tension;
        return this.evaluate('La tension est retombée. Il se redresse.','Il a résisté puis relâché le bras.',.38);
      case 'pats':
        if(kind!=='head')break;
        if(g.excess)return this.miss('Ça fait beaucoup. Laissez-le se reposer.');
        if(soft){
          progress.done=1;
          this.hint='Maintenant, deux petites tapes sur sa tête.';
        }else if(progress.done&&g.duration<=.34){
          progress.done=this.lastPat&&this.time-this.lastPat>1.8?2:progress.done+1;
          this.lastPat=this.time;
          this.hint='Encore une petite tape.';
          if(progress.done===3)this.evaluate('Il relève la tête.','Il a reconnu la caresse et les deux tapes.');
        }else this.hint='Commencez par une longue caresse.';
        return;
      case 'rock':
        if(kind!=='torso'||!g.moved||Math.abs(g.lateral??0)<.42)break;
        if(this.direction===Math.sign(g.lateral))return this.miss('La pression est revenue du même côté.');
        this.direction=Math.sign(g.lateral);
        this.pressure=-this.direction*.014;
        this.bounce=this.time;
        progress.done++;
        this.hint='Poussez doucement de l’autre côté ('+(this.direction>0?'Q':'S')+').';
        if(progress.done===3)this.evaluate('Il retrouve le centre.','Vous avez trouvé le même balancement.');
        return;
      case 'weight':
        if(kind==='torso'&&g.moved&&this.shifted){
          return this.evaluate('Il répartit à nouveau son poids.','Le bon pied a pris le relais.');
        }
        return this.miss('Gardez la pression vers le pied indiqué un peu plus longtemps.');
      case 'liftFoot':
        if(kind!=='foot'||!g.raised||g.transferred>=g.raised)break;
        progress.clearance=g.clearance;
        return this.evaluate('Il repose son pied.','Il a transféré son poids avant de lever le pied.');
      case 'oneLeg':return checkBalance(this,g);
      case 'squats':
        if(!g.bent||kind!=='hand'||g.dz>-.035)break;
        this.restHeight=g.height;
        this.set('evaluation','rise','Laissez-le se redresser.',6);
        return;
    }
    this.miss('Il n’a pas reconnu ce geste. Essayez encore.');
  }
  tick(){
    super.tick();
    const {c,id,stage,progress}=this,{p}=c,g=c.contact.current;
    if(stage==='settle'){
      if(!this.sustain(stable(c,id==='freeze'?.03:.075),this.dwell))return;
      if(id==='reconcile'||id==='surprise'){
        const {trust,alarm}=c.life.traits;
        if(c.wary||alarm>.27||trust<Math.min(.38,this.initialTrust+.015)){
          progress.done=progress.total-1;
          this.set('response','touch','Il hésite encore. Une autre caresse lente ?');
          this.target={body:2};
          return;
        }
      }
      return this.finish(this.result);
    }
    if(stage==='balance'){
      if(balancing(this))this.evaluate('Il repose doucement le pied.','Il a tenu seul sur un pied.');
      return;
    }
    if(stage==='rise'){
      if(this.sustain(stable(c)&&p.data.subtree_com[5]>this.restHeight-.023,.16)){
        if(++progress.done===2)this.finish('Deux flexions ensemble.',{score:2});
        else{
          this.set('response','touch','Il est prêt. Abaissez la main une deuxième fois.');
          this.target={hands:true};
        }
      }
      return;
    }
    if(!g&&this.bounce&&this.time-this.bounce>.45)this.pressure=0;
    if(id==='freeze'&&Math.hypot(...p.data.subtree_linvel.subarray(3,6))>.10&&this.time>.65){
      this.moving=this.time;
      this.hint='À votre signal, il s’arrête (Entrée).';
    }
    if(g?.kind==='torso'&&g.soft){
      const sign=Math.sign(g.lateral??0);
      if(Math.abs(g.lateral)>.12)this.pressure=(id==='weight'?.044:.025)*sign;
      if(id==='weight'&&sign===(this.support===7?-1:1)){
        const loads=p.reactions.normalLoads;
        const ratio=(loads[this.support]??0)/Math.max(1,(loads[7]??0)+(loads[10]??0));
        if(this.sustain(ratio>.62&&Math.abs(g.lateral)>.25,.10)){
          this.shifted=true;
          progress.load=ratio;
          this.hint='Il prend appui. Relâchez.';
        }
      }
    }
    if(g?.raised)this.hint='Son pied est levé. Lâchez maintenant.';
    if(g?.braced>.06&&!['forearm','elbow','resist'].includes(id))this.hint='Il résiste. Relâchez doucement.';
    if(id==='squats'&&g?.bent)this.hint='Relâchez la main pour le laisser remonter.';
  }
}
