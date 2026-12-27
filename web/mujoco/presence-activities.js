import {responseWeight} from './presence-relationship.js';
import {catalogue} from './presence-catalog.js';
import {freeSign,ease,mirror,offerArm,side,stable} from './presence-activity.js';
import {BodyGame} from './presence-body-games.js';
import {SequenceGame} from './presence-sequences.js';
import {RouteGame} from './presence-routes.js';
import {BallGame} from './presence-rally.js';
import {confidence} from './presence-experience.js';

const releaseTime=.42;
function strength(m,t,since){
  const duration=m.release??releaseTime;
  return (m.peak??ease((t-(m.since??since))/m.rise))*ease(((m.fall??Infinity)+duration-t)/duration);
}

const quiet=['reconcile','pats','shoulder','greeting','practice','surprise'];
const energetic=['rally','duel','obstacle','cooperative','oneLeg','path','stopGo','moving','squats'];
function gameClass(id){
  const family=catalogue.get(id).family;
  if(family==='imitation'||['teach','practice','greeting','secret','duel'].includes(id))return SequenceGame;
  if(family==='travel'||['tiles','obstacle'].includes(id))return RouteGame;
  if(family==='objects'||id==='cooperative')return BallGame;
  return BodyGame;
}

export function propose(life,random,ritual=false){
  const {traits:t}=life;
  const pool=life.wary?['reconcile','pats','shoulder']:
    t.energy<.32?['pats','greeting','double','practice']:
    ['highFive','double','mirror','leftBall','rhythm','squats','oneLeg','come','pats','greeting','target'];
  const favorites=life.favorites.filter(id=>!['invite','ritual','surprise','reconcile'].includes(id)&&
    (!life.wary||quiet.includes(id))&&(t.energy>=.32||!energetic.includes(id)));
  favorites.sort((a,b)=>responseWeight(life.relationship,b)-responseWeight(life.relationship,a));
  if(ritual&&favorites.length)return favorites.find(id=>!life.proposals.includes(id))??
    favorites.find(id=>id!==life.proposals[0])??favorites[0];
  const choices=[...new Set([...pool,...favorites])].filter(id=>!life.proposals.includes(id));
  if(!choices.length)return pool.find(id=>id!==life.proposals[0]);
  const weights=choices.map(id=>{
    const f=life.familiarity[id];
    const play=catalogue.get(id).family==='objects'?t.play:0;
    const favorite=life.recent.filter(item=>item===id).length;
    return (.4+confidence(life,id)+play+.28*favorite)*(1-.88*(f?.fatigue??0))*
      responseWeight(life.relationship,id);
  });
  let draw=random()*weights.reduce((s,n)=>s+n,0);
  return choices.find((_,i)=>(draw-=weights[i])<=0)??choices.at(-1);
}

export class PresenceActivities {
  current=null;
  next=26;
  pats=[];
  constructor(c){
    this.c=c;
    this.arrive();
  }
  arrive(){
    const {life}=this.c;
    this.reunion=!!life.reunionPending;
    life.reunionPending=false;
  }
  breakSequence(){
    this.lastTap=null;
    this.trail=[];
  }
  answer(reply){
    const game=this.current;
    if(!game?.awaiting)return;
    game.awaiting=false;
    if(reply!=='accepted')game.reunion=false;
    this.c.life.remember('answer',{id:game.id,reply});
  }
  get occupied(){return !!this.current&&!this.current.ended}
  // La main tendue réserve son attention. Le jouet reste à portée
  // jusqu'à la réponse, et le reprendre vaut « Plus tard ».
  get suspendsToy(){return this.occupied&&this.current.state!=='invitation'}
  get guidance(){return this.occupied&&this.current.guidance||null}
  get gentlePressure(){return this.occupied&&['weight','rock'].includes(this.current.id)}
  get navigation(){return this.occupied&&this.current.navigation||null}
  get hand(){return this.occupied&&this.current.ballHand||13}
  highFive(body){
    const game=this.current;
    return game?.waitingFive===body&&game.readyFive();
  }
  // Une consigne interrompue ne doit pas laisser tomber la main sur
  // la balle. Repartir de l'amplitude atteinte, même en pleine montée.
  lowerHand(){
    const {c,current:g}=this;
    if(!g?.motion?.high||this.lowering||c.p.fallen||c.p.grab)return;
    const peak=strength(g.motion,c.time,g.since);
    if(peak>0)this.lowering={...g.motion,peak,fall:c.time,until:c.time+releaseTime};
  }
  // Une caresse interrompt l'élan. Freiner à partir des angles mesurés,
  // sans garder de cible de frappe. Le même retour au repos que pour
  // une paume tendue lui laisse le temps de sentir le contact.
  restPaw(body,arm){
    if(this.current||this.lowering||this.c.p.fallen||this.c.p.grab)return;
    const fall=this.c.time+.54,release=.87;
    this.lowering={body,arm,peak:1,fall,release,until:fall+release,free:true};
  }
  dropRest(){
    if(this.lowering?.free)this.lowering=null;
  }
  clear(reply='declined'){
    const {c}=this;
    this.answer(reply);
    this.breakSequence();
    this.lowerHand();
    this.reunion=false;
    this.current=null;
    this.next=c.time+28;
    c.lastInput=c.time;
    c.next=Math.max(c.next,c.time+3);
  }
  start(id,routine,automatic=false){
    if(!catalogue.has(id))return;
    this.dropRest();
    this.answer('declined');
    this.breakSequence();
    this.lowerHand();
    const {c}=this,{life}=c,{traits:t}=life;
    this.reunion=false;
    c.contact.end(true);
    c.interruptLeisure?.();
    c.toy?.cancel?.();
    c.attempt=null;
    c.contact.finishWalk();
    c.pending=c.gesture=c.route=c.strike=c.afterReel=null;
    c.agenda=[];
    c.ownsRoom=true;
    c.lastInput=c.time;
    c.departure=Infinity;
    if(!automatic)life.goal=null;
    const origin=id;
    if(id==='invite'||id==='ritual')id=propose(life,c.random,id==='ritual');
    const Game=gameClass(id);
    const game=this.current=new Game(this,id,origin);
    game.routine=routine;
    game.automatic=automatic;
    game.awaiting=id!==origin||automatic&&id==='greeting';
    this.next=c.time+40;
    if(c.p.fallen)return game.interrupt('Il cherche encore ses appuis.');
    if(id!==origin){
      life.remember('proposal',{id});
      const line=origin==='ritual'&&life.familiarity[id]?.successes?'Il aimerait refaire':'Il propose';
      game.set('invitation','ask',line+' « '+game.title+' ». On joue ?',automatic?9:24);
      game.command('accept','Accepter');
      game.command('other','Autre idée','v');
      const body=id==='leftBall'?16:life.favorite;
      game.invited=id;
      // Près du jouet, offrir la patte sous la joue, le coude encore
      // plié. La balle suspendue conserve le geste qui dégage sa corde.
      const arm=c.freeToy?[.31,-.52,-1.15]:offerArm;
      game.motion={body,arm:side(body,arm),rise:.66*life.pace+life.hesitation};
      game.target={body:catalogue.get(id).family==='objects'?0:body};
      return;
    }
    const fatigue=life.familiarity[id]?.fatigue??0;
    const tired=t.energy<.19&&energetic.includes(id);
    if(!quiet.includes(id)&&(c.wary||tired||fatigue>.88&&t.energy<.5)){
      game.set('declined','rest',c.wary?'Il retire ses mains. Une caresse le rassurerait.':
        tired?'Il a besoin de souffler.':'Il préfère changer de jeu.',16);
      game.command('quiet',c.wary?'Le rassurer':'Un jeu calme');
      game.command('retry','Réessayer','v');
      c.queue(c.wary?'guard':'bow');
      return;
    }
    game.start(routine);
  }
  signal(action){
    const game=this.current;
    if(!game)return;
    const {c}=this;
    if(action==='quit')return this.clear();
    if(action==='other')return this.start('invite');
    if(action==='quiet')return this.start(c.wary?'reconcile':'pats');
    if(action==='again')return this.start(game.origin,game.routine);
    if(action==='next'&&game.next)return this.start(game.next.id,game.routine);
    if(action==='retry'){
      if(c.p.fallen)return;
      if(game.resume){
        const resume=game.resume;
        game.resume=null;
        c.gesture=c.pending=c.route=c.strike=null;
        c.agenda=[];
        return resume();
      }
      return this.start(game.id,game.routine);
    }
    if(action==='accept'&&game.state==='invitation'){
      this.answer('accepted');
      game.invited=null;
      game.start();
      return;
    }
    if(!game.ended||game.commands.some(command=>command.action===action))game.signal?.(action);
  }
  begin(g){
    this.reunion=false;
    const game=this.current;
    // Un troisième signe libre prime sur sa reprise spontanée du double
    // salut. Il peut ainsi reconnaître une suite de trois ou quatre tapes.
    if(game?.freeDouble){
      this.current=null;
      return;
    }
    g.inGame=this.occupied;
    if(game?.state==='invitation'){
      if(g.body===game.target?.body){
        g.invitation=game;
        return;
      }
      this.clear();
    }else if(game?.ended)this.clear();
    if(this.occupied)this.current.begin?.(g);
  }
  contact(g){
    const {c}=this;
    this.next=c.time+26;
    if(g.invitation){
      if(this.current===g.invitation&&(g.impulse>.04||g.kind==='ball'))this.signal('accept');
      return;
    }
    if(g.kind==='head'&&g.impulse>.04){
      this.pats=g.duration>.34?[]:[...this.pats.filter(t=>c.time-t<3.2),c.time].slice(-6);
      g.excess=this.pats.length>=5;
      this.patReaction={kind:g.excess?'enough':this.pats.length>=2?'playful':'soft',at:c.time};
    }
    if(this.occupied)return this.current.contact?.(g);
    if(g.inGame)return;
    // Exploration libre. Ne pas répéter le second contact quand le carnet
    // rassemble deux tapes sur la même main.
    if(g.kind==='shoulder'&&g.impulse>.04&&!g.moved){
      this.start('shoulder');
      return this.current.contact(g);
    }
    const sign=freeSign(g);
    if(!sign||c.wary){
      this.breakSequence();
      return;
    }
    if(!this.trail||c.time-this.lastSign>5)this.breakSequence();
    const signs=this.trail=[...this.trail,sign].slice(-4);
    this.lastSign=c.time;
    c.life.remember('free',{signs,seconds:sign.tempo??g.duration});
    if(sign.kind==='tap'&&g.duration<.35){
      if(this.lastTap&&c.time-this.lastTap.time<1.4){
        const first=this.lastTap;
        this.lastTap=null;
        this.start('double');
        const game=this.current;
        game.freeDouble=true;
        this.trail=signs;
        if(!game.ended){
          game.signs=[first.sign,sign];
          game.times=[first.time,c.time];
          game.replay();
        }
      }else this.lastTap={sign,time:c.time};
    }else this.lastTap=null;
  }
  tick(){
    const {c,current:game}=this;
    if(this.lowering&&(c.time>=this.lowering.until||c.p.grab||c.p.fallen))this.lowering=null;
    if(!game){
      const greeting=this.reunion&&c.time>1.5&&!c.wary;
      if(!c.life.erased&&!c.life.relationship.quiet&&(greeting||c.time>=this.next&&c.time-c.lastInput>22)&&!c.gesture&&!c.pending&&!c.route&&
        !c.toy?.carriage&&!c.toy?.returning&&!c.toy?.target&&!c.contact.walk&&!c.agenda.length&&
        !Number.isFinite(c.departure)&&(!c.life.goal||c.life.goal.stage===2)&&stable(c)){
        const {life}=c,{routines,proposals,traits}=life;
        const familiar=routines.some(r=>r.successes>=2);
        const ritual=life.favorites.some(id=>life.familiarity[id].successes>=2&&!proposals.includes(id));
        if(greeting||familiar&&!c.wary&&!proposals.includes('greeting')){
          life.remember('proposal',{id:'greeting'});
          this.start('greeting',greeting?life.ritual:null,true);
          this.current.reunion=greeting;
        }else if(!c.wary&&traits.energy>.33&&routines.length&&!proposals.includes('practice')&&
            (life.familiarity.practice?.fatigue??0)<.58&&c.random()<.46){
          // Il peut s'exercer en votre présence, sans inscrire de nouveau
          // contact ni compter cet essai comme un salut fait à deux.
          life.remember('proposal',{id:'practice'});
          this.start('practice',null,true);
        }else this.start(ritual&&c.random()<.38?'ritual':'invite',null,true);
      }
      return;
    }
    if(c.time>=game.deadline){
      if(game.ended||game.state==='invitation')return this.clear('ignored');
      if(game.awaiting)this.answer('ignored');
      return game.timeout();
    }
    if(game.state==='retry'&&game.retryAt&&c.time>=game.retryAt&&stable(c)&&!c.wary)
      return this.signal('retry');
    if(game.ended||game.state==='invitation')return;
    if(c.p.fallen||c.p.balance?.tilt>.48){
      game.interrupt('Il a perdu l’équilibre. Laissez-le reprendre appui.');
      return;
    }
    game.tick();
  }
  // Ces références s'ajoutent avant la résolution dynamique. Le contrôle
  // des pas, la récupération et les gestes tenus restent prioritaires.
  pose(ref){
    const game=this.current;
    if((!this.occupied&&!this.lowering)||ref.gait||ref.walking||ref.free||ref.airborne||!ref.posture||this.c.p.grab)return;
    const m=this.lowering??game?.motion,pressure=game?.pressure;
    if(!m&&!pressure)return;
    const posture={...ref.posture,arms:ref.posture.arms.slice()};
    const result={...ref,posture};
    if(pressure){
      result.target=ref.target.map((x,k)=>x+pressure*ref.left[k]);
      result.cop=ref.cop.map((x,k)=>x-1.3*pressure*ref.left[k]);
      posture.roll-=1.4*pressure;
    }
    if(m){
      const k=strength(m,this.c.time,game?.since);
      const arm=(index,angles)=>angles.forEach((v,i)=>{
        const j=index+i;
        posture.arms[j]+=k*(v-posture.arms[j]);
      });
      if(m.both){arm(0,m.both);arm(3,mirror(m.both))}
      if(m.arm)arm(m.body===13?0:3,m.arm);
      if(m.high){
        // Amener d'abord la main devant soi pour dégager le pendule.
        // La correction s'annule à la pose visée comme au repos.
        const arc=4*k*(1-k);
        const j=m.body===13?0:3;
        const sign=j?-1:1;
        posture.arms[j]-=sign*.19*arc;
        posture.arms[j+1]+=sign*.36*arc;
        posture.arms[j+2]+=.37*arc;
      }
      posture.lean+=k*(m.lean??0);
      posture.knee+=k*(m.knee??0);
      posture.twist+=k*(m.twist??0);
    }
    return result;
  }
}
