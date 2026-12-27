import {CompactBalance,CompactIntent} from './compact.js';
import {reuseBuffers} from './wasm-views.js';
import {PresenceBall} from './presence-ball.js';
import {Balloon} from './presence-balloon.js';
import {Wobbler} from './presence-wobbler.js';
import {playSpace,toySide} from './presence-toy.js';
import {prepareContacts} from './presence-collision.js';
import {batPose,observeHit,tryToy} from './presence-bat.js';
import {invitations,invite,offerCheek,startFlight,updateFlight} from './presence-curiosity.js';
import {PresenceContact} from './presence-interaction.js';
import {approachPossible,walkToBall,walkToPoint} from './presence-stride.js';
import {PresenceActivities} from './presence-activities.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const mix=(from,to,k)=>from+k*(to-from);
const duration={...invitations,offer:3.3,guard:2.9,stretch:3.9,play:1.75,bat:1.55,steady:1.94,echo:3.3,
  doze:5.2,wake:3.8,bow:2.5,greet:2.7,ask:4.3,company:6};
const mirror=arm=>[-arm[0],-arm[1],arm[2]];

class PresenceIntent extends CompactIntent {
  addTasks(c,ref,tasks){
    // Atteindre dans le plan horizontal amplifierait le moindre bruit
    // latéral pendant la levée. Laisser le coude accompagner ce geste.
    const held=c.contact.current;
    if(this.action==='reach'&&held?.dz>.035&&held.dz>Math.abs(held.dx))return;
    super.addTasks(c,ref,tasks);
  }
}

// Les intentions ne sont que des références articulaires souples. Le
// solveur d'équilibre conserve les appuis, les couples et la base libre.
export class PresenceBalance extends CompactBalance {
  constructor(p,options,life,random=Math.random){
    super(p,options);
    this.intent=new PresenceIntent('auto');
    this.life=life;
    this.random=random;
    this.scale=p.morphology?.spine??1;
    this.ball=new PresenceBall(this.scale);
    this.toy=this.ball;
    this.toys={ball:this.ball};
    this.ownsRoom=true;
    this.contact=new PresenceContact(this);
    this.activities=new PresenceActivities(this);
    this.lastInput=this.quiet=0;
    this.askAfter=0;
    this.moreAfter=0;
    this.wonderAfter=11;
    this.departure=Infinity;
    this.route=null;
    this.next=5.8+random()*2;
    this.gesture=this.pending=this.reaction=null;
    this.agenda=[];
    const drive=this.drive,restore=reuseBuffers([...this.buffers,p.contactBuffer]);
    this.drive={
      solve:ref=>this.pose(ref,drive),
      dispose:()=>{restore();drive.dispose()}
    };
  }
  get time(){return this.p.data.time}
  get wary(){return this.life.wary}
  snapshot(){
    const {xpos:x}=this.p.data,[a,b]=this.memory.frame??[1,0];
    return this.ball.snapshot([.5*(x[21]+x[30]),.5*(x[22]+x[31])],Math.atan2(b,a));
  }
  // La pièce sauvegardée contient toujours le pendule. Les autres jouets
  // n'existent que pour cette visite, chacun figé tant qu'il est rangé.
  selectToy(kind,body=13){
    if(!['ball','balloon','wobbler'].includes(kind)||this.toy.kind===kind)return;
    this.contact.end(true);
    this.activities.dropRest();
    this.contact.finishWalk();
    this.toy.cancel?.();
    if(this.toy===this.ball)this.ball.lastTouch=-Infinity;
    const space=playSpace(this,body);
    if(!this.toys[kind])this.toys[kind]=kind==='balloon'?new Balloon(space):new Wobbler(space);
    this.toy=this.toys[kind];
    this.checkPlacement=true;
    this.attempt=null;
    this.strike=this.afterReel=this.route=this.pending=this.gesture=this.reaction=null;
    this.agenda=[];
    this.departure=Infinity;
    if(this.life.goal?.kind==='ball'&&this.life.goal.stage<2){
      this.life.goal=null;
      this.life.changed=true;
    }
    this.lastInput=this.selectedAt=this.time;
    this.next=this.time+4.8;
    this.quiet=0;
  }
  get freeToy(){return this.toy!==this.ball}
  interruptLeisure(){
    const g=this.gesture;
    if(g&&(invitations[g.kind]||g.reach||g.solo||g.calm))this.gesture=null;
    if(this.pending?.kind==='more')this.pending=null;
    if(this.attempt?.result==='reaching')this.attempt=null;
    const kind=this.reaction?.kind;
    if(kind==='bounce'||kind==='rocked'||kind==='steady')this.reaction=null;
  }
  get resting(){
    return this.gesture?.kind==='doze'||this.pending?.kind==='wake'||
      this.gesture?.kind==='wake'&&this.time-this.gesture.since<1.12;
  }
  get attending(){
    if(this.contact.current&&!['toy','ball'].includes(this.contact.current.kind))return false;
    if(this.freeToy){
      const {time,toy}=this;
      return !this.activities.occupied&&
        (!!this.gesture?.reach||!!toy.target||!!toy.returning||time-this.selectedAt<2.4||time-toy.lastTouch<4||time-toy.lastHit<1.6);
    }
    const {ball}=this;
    return this.activities.occupied&&!!this.activities.current.target?.hand||!!this.route||this.gesture?.kind==='play'||this.gesture?.kind==='ask'||ball.target||ball.carriage||this.time-ball.lastTouch<3||
      this.time-ball.lastHit<1.6;
  }
  get hook(){return this.hookFor(this.activities.hand)}
  hookFor(body){
    const [a,b]=this.memory.frame??[1,0],offset=body===13?.575:-.575;
    const com=this.p.data.subtree_com;
    return [com[3]+this.scale*(.18*a+offset*b),com[4]+this.scale*(.18*b-offset*a)];
  }
  get canRecall(){
    if(this.activities.occupied||this.route||this.p.fallen||this.toy.carriage||this.contact.current||this.quiet<.35)return false;
    if(this.freeToy)return this.toy.needsRecall(this);
    const [x,y]=this.hook;
    return Math.hypot(x-this.ball.anchor[0],y-this.ball.anchor[1])>.074;
  }
  recall(){
    if(!this.canRecall)return;
    this.activities.dropRest();
    if(this.freeToy){
      this.interruptLeisure();
      this.gesture=null;
      this.attempt=null;
      this.toy.recall(playSpace(this,toySide(this)));
      this.lastInput=this.selectedAt=this.time;
      this.next=this.time+5;
      return;
    }
    const request=this.gesture?.kind==='ask'&&!this.wary?this.gesture:null;
    this.ownsRoom=true;
    this.departure=Infinity;
    this.ball.recall(this.hook);
    this.gesture=this.pending=null;
    this.agenda=[];
    this.reaction={kind:request?'accepted':'recall',at:this.time};
    this.afterReel=request;
    this.lastInput=this.time;
    this.next=this.time+6;
  }
  queue(kind,body=0,delay=.25,lesson,task){
    this.pending={kind,body,lesson,task,after:this.time+delay,expires:this.time+delay+6};
    this.gesture=null;
    this.agenda=[];
  }
  welcome({seconds,rested,slept,waking=slept,kind,body}){
    this.lastInput=this.time;
    const {life}=this;
    if(this.freeToy&&kind==='ball'){
      kind='quiet';
      if(life.goal?.kind==='ball')life.goal=null;
    }
    const {goal}=life;
    if(this.route&&goal?.since===this.route.task.since)return;
    this.departure=Infinity;
    if(this.activities.reunion&&life.ritual&&!this.wary){
      // La salutation ne doit pas se superposer au projet de la nuit.
      life.goal=null;
      this.strike=this.afterReel=this.route=this.pending=this.gesture=null;
      this.agenda=[];
      if(!this.freeToy)this.ball.lastTouch=-Infinity;
      this.reaction={kind:'welcome',at:this.time};
      if(waking)this.queue('wake',0,.1);
      return;
    }
    if(seconds<30&&(!goal||goal.stage===2)){
      if(!this.freeToy&&life.rally&&!this.wary)this.reaction={kind:'rally',at:this.time};
      return;
    }
    // Une ancienne impulsion du visiteur ne vaut pas une nouvelle partie.
    if(!this.freeToy)this.ball.lastTouch=-Infinity;
    this.strike=this.afterReel=null;
    if(seconds>=30)this.askAfter=this.time;
    const task=(from=0,to=2,discovery=null,side=body)=>goal&&
      {since:goal.since,from,to,discovery,body:side};
    // Au réveil il revient doucement à lui. Le sujet de sa dernière
    // rêverie détermine ce qu'il propose ensuite. Un contact interrompt
    // cette intention et les appuis gardent la priorité à chaque instant.
    const cautious=this.wary||kind==='quiet';
    const reunion=[];
    if(waking)reunion.push(['wake',0,.1]);
    if(cautious)reunion.push(['guard',0,.32,null,task()]);
    else if(seconds>=14*86400)reunion.push(['bow',0,.8],['offer',body,.9,null,task()]);
    else{
      if(kind==='lesson'&&life.lesson){
        const first=life.lesson;
        // Ne pas promettre une suite qu'il ne souhaite pas essayer.
        // S'il l'a déjà préparée, garder cette intention entre deux visites.
        const pair=goal?.stage===1||goal?.readiness>.52&&life.traits.trust>.51;
        if(!goal?.stage)reunion.push(['echo',first.body,.62-.37*first.confidence,first,task(0,pair?1:2)]);
        if(pair){
          reunion.push(this.continuation(goal.stage?.3:1.3));
        }
      }
      else if(kind==='ball')reunion.push(['play',13,.34,null,task(0,2,'play',13)]);
      else if(kind==='walk'||kind==='hand')reunion.push(['offer',body,.54,null,task()]);
      else if(rested&&!waking)reunion.push(['stretch',0,.2,null,task()],['offer',life.favorite,.6]);
      else reunion.push(['greet',life.favorite,.6,null,task()]);
    }
    if(!reunion.length)return;
    this.queue(...reunion.shift());
    this.agenda=reunion;
    this.reaction={kind:'welcome',at:this.time};
  }
  continuation(delay){
    // Combiner les gestes appris ou essayer le premier de l'autre côté.
    // La deuxième étape ne peut être validée qu'après la première.
    const {goal,lesson,older}=this.life;
    const other=older[goal.partner-1];
    const second=other??{...lesson,body:lesson.body===13?16:13,arm:mirror(lesson.arm)};
    return ['echo',second.body,delay,second,{since:goal.since,from:1,to:2,
      discovery:other?'pair':'mirror',body:second.body}];
  }
  // Retrouver l'action déjà entamée. Courte intégration des vrais appuis,
  // des moteurs et du pendule, sans écrire de pose dans le corps vivant.
  beginActivity(arrival,advance){
    this.welcome(arrival);
    if(!this.pending||!arrival.rested||this.p.fallen||this.memory.gait||this.toy.carriage)return;
    const {kind}=this.pending;
    if(kind==='bow')return;
    this.pending.after=this.time+.1;
    const lead=kind==='wake'?.52:kind==='play'?.47:.58+.37*(this.life.goal?.readiness??0);
    const steps=Math.round(lead/this.p.dt);
    if(advance)return advance(steps);
    for(let i=0;i<steps;i++)this.step();
  }
  notice(body){
    if(this.activities.occupied||this.gesture?.task||this.pending?.task||this.agenda.length)return;
    if(this.wary)this.queue('guard');
    else if(this.life.traits.trust>.51&&!this.life.relationship.quiet)
      this.queue('offer',body,.34+this.life.hesitation);
  }
  experience(kind,detail={}){
    this.ownsRoom=true;
    this.life.remember(kind,detail);
    this.lastInput=this.time;
    // Le contact qui clôt une activité reste dans le carnet. Conserver
    // sa réaction et ne pas programmer aussitôt un second salut libre.
    const game=this.activities.current;
    if(game?.ended&&game.since===this.time&&!['fall','startle'].includes(kind))return;
    this.reaction={kind,at:this.time,body:detail.body};
    if(this.activities.occupied){
      if(kind==='fall')this.activities.current.interrupt('Il cherche à se relever. Reprenez après le retour des appuis.');
      else if(kind==='startle'&&this.activities.current.id!=='surprise')this.activities.current.interrupt('Il a besoin de souffler.');
      return;
    }
    if(kind==='startle'||kind==='fall'){
      this.activities.breakSequence();
      this.queue('guard',0,.12);
    }
    const brief=kind==='stroke'&&(this.contact.recent?.mode==='tap'||this.contact.recent?.region==='antenna');
    if(!brief&&['push','rise','stroke','handshake'].includes(kind)){
      if(kind!=='stroke'||!offerCheek(this))this.queue('bow');
    }
    if(kind==='stroke'&&this.life.goal?.stage===1&&!this.wary)this.agenda.push(this.continuation(.7));
    if(kind==='lift')this.queue('echo',detail.body,2.4);
    if(kind==='walk'||kind==='palm')this.queue(this.wary?'guard':'offer',detail.body,kind==='walk'?2.6:.4);
    if(kind==='swing')this.queue(this.wary?'guard':'play',this.wary?0:13,.08);
    // Une paume touchée lui rappelle ce que vous avez fait de ce côté.
    // Le salut et le rappel restent interrompus par une nouvelle prise.
    if((kind==='palm'||kind==='handshake')&&!this.wary&&
      this.life.traits.trust>.5&&this.life.traits.energy>.28){
      const lesson=this.life.recall({body:detail.body,random:this.random});
      if(lesson)this.agenda.push(['echo',lesson.body,.55,lesson]);
    }
  }
  reachable(body=13){
    if(this.freeToy)return false;
    // La balle reste sous son crochet, même après la marche. Ne pas
    // frapper dans le vide si l'épaule est trop loin ou tournée ailleurs.
    const {xpos:x,xmat:r}=this.p.data,q=this.ball.point;
    // Anticiper la position à l'arrivée de la paume (environ 0,52 s).
    // Approximation du pendule amorti, le contact reste résolu au pas réel.
    const [vx,vy]=this.ball.velocity,[ax,ay]=this.ball.anchor;
    // Au lancer libre, la petite paume risque de passer sous la balle
    // côté torse. Attendre le passage depuis l’extérieur de l’épaule.
    if(this.scale<1&&!this.activities.occupied&&this.time-this.ball.lastTouch<2.8&&
      this.ball.lastHit<this.ball.lastTouch&&r[10]*(q[0]-ax)+r[13]*(q[1]-ay)>.025)return false;
    const dx=ax+.13*(q[0]-ax)+.31*vx-x[3],dy=ay+.13*(q[1]-ay)+.31*vy-x[4];
    const front=r[9]*dx+r[12]*dy,side=r[10]*dx+r[13]*dy;
    return Math.hypot(front-.18*this.scale,side+this.scale*(body===13?.565:-.565),q[2]-x[5]+.255*this.scale)<.074;
  }
  approach(task){
    this.ball.lastTouch=-Infinity;
    this.route={start:this.time,steps:this.stepsTaken,task};
    this.pending=this.gesture=null;
    this.agenda=[];
    this.ownsRoom=true;
  }
  decide(){
    if(this.activities.occupied){
      this.quiet=0;
      this.next=this.time+4;
      this.lastInput=this.time;
      return;
    }
    const {p,life,memory:a,time,contact,ball}=this;
    if(this.route&&(contact.current||p.fallen||this.wary||life.goal?.since!==this.route.task.since)){
      this.route=null;
    }
    const g=this.gesture;
    if(g&&time-g.since>=duration[g.kind]){
      this.gesture=null;
      if(this.agenda.length){
        const [kind,body,delay,lesson,task]=this.agenda.shift();
        this.pending={kind,body,lesson,task,after:time+delay,expires:time+delay+5};
      }
      if(g.kind==='ask'){
        if(life.goal?.kind==='ball'&&life.goal.since===g.task?.since){
          life.goal=null;
          life.changed=true;
          if(approachPossible(this))this.departure=time+3.45;
        }
        this.queue('bow',0,.35);
      }
    }
    const {normalLoads:load}=p.reactions;
    const stable=!p.fallen&&!a.gait&&!a.swing&&!a.returning&&!p.grab&&
      !this.intent.recovering&&load[7]>40&&load[10]>40&&p.balance?.tilt<.22;
    if(!stable||p.push||contact.current){
      // Garder le freinage du bras sous la main posée sur le front,
      // mais rendre les deux bras à l'équilibre dès la perte d'un appui.
      if(!stable||p.push&&p.push!==contact.current?.load)this.activities.dropRest();
      this.interruptLeisure();
      if(contact.current){
        this.departure=Infinity;
        this.afterReel=false;
        this.askAfter=Math.max(this.askAfter,time+8);
        this.lastInput=time;
        if(this.agenda.length)this.agenda=[];
        this.pending=null;
      }
      this.quiet=0;
      this.gesture=null;
      return;
    }
    this.quiet+=p.dt;
    if(this.quiet<.22||this.gesture||this.waiting||this.toy.carriage||this.toy.returning)return;
    if(this.route){
      if(!this.route.braking)return;
      const {task,steps}=this.route;
      this.route=null;
      if(this.reachable()){
        this.queue('play',13,.4,null,{...task,steps:this.stepsTaken-steps});
      }else{
        life.goal=null;
        life.changed=true;
        this.reaction={kind:'missed',at:time};
        this.queue('bow',0,.35);
      }
      return;
    }
    if(time>=this.departure){
      this.departure=Infinity;
      if(!life.goal&&!this.reachable()&&this.canRecall&&approachPossible(this)){
        this.approach(life.seekBall(true));
        return;
      }
    }
    if(this.afterReel){
      if(!this.wary)this.queue('play',13,.24,null,this.afterReel.task);
      this.afterReel=null;
    }
    const pending=this.pending;
    if(pending&&(time>=pending.expires||pending.task&&
      (pending.task.since!==life.goal?.since||pending.task.from!==life.goal.stage))){
      this.pending=null;
      this.agenda=[];
    }
    if(this.pending){
      if(time<pending.after)return;
      if(pending.kind==='play'&&!this.reachable()){
        if(life.goal?.approach&&approachPossible(this)){
          if(time>=.65)this.approach(pending.task);
          return;
        }
        if(this.canRecall&&time>=this.askAfter&&!this.wary){
          this.pending=null;
          this.act('ask',13,null,pending.task);
        }
        return;
      }
      this.pending=null;
      this.act(pending.kind,pending.body,pending.lesson,pending.task);
      if(pending.kind==='more')this.gesture.side=pending.side;
    }else if(life.goal&&life.goal.stage<2&&this.quiet>1.3&&time-this.lastInput>4){
      // Une prise annulée, un appui perdu ou une balle ratée peuvent
      // interrompre une initiative sans la valider. Un seul nouvel essai
      // par étape, puis il la laisse de côté sans inscrire de réussite.
      const {since,kind,stage,body}=life.goal;
      if(this.retry?.since===since&&this.retry.stage===stage){
        life.goal=null;
        life.changed=true;
        this.reaction={kind:'missed',at:time};
        this.queue('bow',0,.35);
      }else{
        this.retry={since,stage};
        this.welcome({seconds:0,kind,body});
        this.reaction={kind:'retry',at:time};
      }
    }else if(this.freeToy&&p.steps%32===0&&tryToy(this)){
      return;
    }else if(!this.freeToy&&!life.relationship.quiet&&!this.wary&&time>=this.askAfter&&this.canRecall&&life.traits.energy>.32&&
      (life.traits.play>.38||life.moments[0]?.kind==='walk')){
      this.act('ask',13);
    }else if(time>=this.next){
      const {play,energy,trust}=life.traits;
      const last=this.previous;
      if(this.wary&&last!=='guard')this.act('guard');
      else if(energy<.29){
        this.act(last==='doze'?'stretch':'doze');
        this.gesture.calm=true;
        this.next+=5;
      }
      else if(last!=='doze'&&time-this.lastInput>55&&this.random()<.33)
        this.act('doze');
      else if(life.relationship.quiet)this.act('company');
      else if(!this.wary&&last!=='echo'&&life.lesson&&this.random()<.65){
        const chosen=life.recall({previous:this.lastEcho,random:this.random});
        if(chosen){
          // Un essai spontané de l'autre côté reste un entraînement.
          const vary=life.relationship.confidence>.48&&this.random()<.28;
          const practice=vary?{...chosen,body:29-chosen.body,arm:mirror(chosen.arm)}:chosen;
          this.act('echo',practice.body,practice);
          this.gesture.variation=vary;
        }
      }
      else if(!this.wary&&last!=='play'&&this.reachable()&&time-ball.lastHit>2&&
        (!last||energy>.45&&this.random()<.24+.52*play)){
        this.act('play',13);
        this.gesture.solo=true;
      }
      else if(invite(this))return;
      else if(last!=='offer'&&!this.wary&&this.random()<trust)
        this.act('offer',life.traits.preference?life.favorite:this.random()<.5?13:16);
      else this.act(last==='stretch'?'company':'stretch');
    }
  }
  act(kind,body=0,lesson=this.life.lesson,task){
    if(kind!=='bow'&&kind!=='more')this.activities.dropRest();
    this.previous=kind;
    this.gesture={kind,body,since:this.time};
    if(kind==='firefly')startFlight(this.gesture,this.random);
    if(kind==='offer'||kind==='greet'||kind==='echo')this.gesture.pace=this.life.pace;
    if(kind==='ask'){
      this.askAfter=this.time+60;
      task??=this.life.seekBall();
    }
    if(task){
      this.gesture.task=task;
      const k=(body||13)*3;
      this.gesture.start=Array.from(this.p.data.xpos.subarray(k,k+3));
    }
    if(kind==='echo'){
      this.gesture.lesson=this.lastEcho=lesson;
      this.gesture.older=lesson!==this.life.lesson;
    }
    const pause=this.random();
    if(kind==='company'){
      // Pendant une accalmie, se poser un peu d'un côté, puis revenir
      // au centre. Réutiliser la variation de la pause entre deux gestes.
      const {energy,preference}=this.life.traits;
      this.gesture.calm=true;
      this.gesture.settle={
        turn:(.82*(2*pause-1)+.18*preference)*(.018+.024*energy),
        lean:.009+.016*(1-energy)+.004*pause,
        rise:1.55+.87*pause+.42*(1-energy)
      };
    }
    this.next=this.time+duration[kind]+4+pause*7;
  }
  pose(ref,drive){
    const {gesture:g,p,contact:{current:held}}=this;
    if(p.fallen||ref.free||ref.gait||ref.walking||ref.airborne||!ref.posture)
      return drive.solve(ref);
    const play=this.activities.pose(ref);
    if(play&&(!g||!this.activities.lowering?.free))return drive.solve(play)||drive.solve(ref);
    if(held?.kind==='hand'&&!held.moved){
      // Une paume immobile lui laisse l'initiative. Maintenir le bras
      // offert, puis répondre à la prise s'il se sent en confiance.
      const {trust,energy}=this.life.traits;
      const age=this.time-held.begin;
      const i=held.body===13?0:3,side=i===0?1:-1;
      const arms=ref.posture.arms.slice();
      arms.splice(i,3,...held.initialArm);
      if(age>.57&&age<1.6&&p.grab&&!this.wary&&trust>.38&&energy>.25){
        held.offered??=p.data.xpos[3*held.body+2];
        const k=Math.sin(Math.PI*(age-.57)/1.03)**2*(.76+.4*trust);
        const across=side*held.initialArm[1]>-.08;
        arms[i]-=side*k*(across?.04:.205);
        arms[i+1]+=side*k*(across?.15:.04);
        arms[i+2]+=.19*k;
      }
      return drive.solve({...ref,posture:{...ref.posture,arms}})||drive.solve(ref);
    }
    if(p.push)return drive.solve(ref);
    if(p.grab){
      if(held?.limb)return drive.solve(ref);
      // La main est guidée vers le haut. Accompagner la traction du
      // ressort en fléchissant le coude, sans prescrire sa position.
      const recovering=this.intent.action==='recover';
      if(!held?.pull||recovering&&(this.time>=.75||p.balance?.tilt>.18)||
        held.dz<.035||held.dz<Math.abs(held.dx))
        return drive.solve(ref);
      const goalZ=p.grab.lift??p.grab.target[2];
      const dz=goalZ-held.start[2];
      // Une paume déjà levée pour saluer a encore de la course au-dessus
      // de l'épaule. Poursuivre la rotation en ouvrant progressivement le
      // coude, dans les limites du bras, sans déplacer la racine.
      const level=.107+(goalZ-.107)/this.scale;
      const high=clamp((level-1.20)/.36);
      const gain=ease(dz/.09)*(.77+.23*mix(this.life.traits.trust,1,high));
      const height=clamp((level-.72)/.48);
      // Si l'avant-bras est replié devant la poitrine, monter de ce
      // côté. Passer par l'extérieur ferait balayer le visage par la main.
      const across=(held.body===13?1:-1)*held.initialArm[1]>-.08&&held.start[2]>.107+.993*this.scale;
      const right=across?[.75-.08*high,.055+.9*high,-.10]:
        [.58-1.08*height-.86*high,-.64-.15*Math.sin(height*Math.PI)+.28*high,
          -1.23+1.57*height-.45*high*high];
      const goal=held.body===13?right:mirror(right);
      const arms=ref.posture.arms.slice(),index=held.body===13?0:3;
      // Pendant le salut, maintenir le poignet à sa pose d'accueil jusqu'à
      // l'acquisition des appuis. Éviter la chute initiale vers le repos.
      const progress=ease((this.time-Math.max(.42,held.begin))/.34);
      for(let j=0;j<3;j++)arms[index+j]=mix(held.initialArm[j],mix(arms[index+j],goal[j],gain),progress);
      return drive.solve({...ref,posture:{...ref.posture,arms}})||drive.solve(ref);
    }
    if(!g)return drive.solve(ref);
    const {kind,body,since}=g,t=this.time-since;
    const rise=Math.min(1.62,(kind==='echo'?(g.lesson?.tempo??.76):kind==='play'?.55:.76)*(g.pace??1));
    const k=ease(t/rise)*ease((duration[kind]-t)/.77);
    // Le salut ou la joue offerte après une caresse se superpose à la
    // descente de la patte. Partir de la posture déjà freinée.
    const posture=play?.posture??{...ref.posture,arms:ref.posture.arms.slice()};
    function arm(id,angles,amount=k){
      const start=id===13?0:3;
      for(let i=0;i<3;i++)posture.arms[start+i]=mix(posture.arms[start+i],angles[i],amount);
    }
    function both(angles){arm(13,angles);arm(16,mirror(angles))}
    switch(kind){
      case 'company': {
        const {turn,lean,rise}=g.settle;
        const rest=ease(t/rise)*ease((duration.company-t)/2.05);
        posture.lean+=rest*lean;
        posture.twist+=rest*turn;
        break;
      }
      case 'guard':
        both([.57,-.19,-.45]);
        posture.lean+=k*.102;
        posture.knee-=k*.18;
        break;
      case 'stretch':
        if(g.calm){
          both([.54,-.74,-1.23]);
          posture.lean-=k*.045;
          posture.twist+=k*.07*Math.sin(t*1.14);
          break;
        }
        // Dégager l'épaule côté balle et s'étirer du côté libre.
        arm(13,[.59,.48,-.17]);
        arm(16,mirror([-.83,-.44,-.92]));
        posture.lean-=k*.095;
        posture.twist+=k*.15*Math.sin(t*1.6);
        break;
      case 'doze':
        both([.70,-.47,-1.15]);
        posture.lean+=k*.13;
        posture.knee-=k*.135;
        break;
      case 'wake': {
        const open=ease((t-.85)/1.62);
        const closed=[.74,-.36,-1.11],guard=[.57,-.19,-.45];
        const unfold=goal=>closed.map((a,i)=>mix(a,goal[i],open));
        arm(13,unfold(this.wary?guard:[.67,.51,-.16]));
        arm(16,mirror(unfold(this.wary?guard:[-.69,-.54,-.93])));
        posture.lean+=k*mix(.125,-.09,open);
        posture.knee-=k*.115*(1-open);
        break;
      }
      case 'bow':
        // Après la marche le torse penche déjà un peu en avant.
        // Garder de la marge avant le seuil de reprise d'équilibre.
        posture.lean+=k*.135;
        posture.knee-=k*.17;
        both([.63,-.44,-1.08]);
        break;
      case 'offer':
      case 'ask':
      case 'greet': {
        const wave=kind==='greet'?.18*Math.sin(t*9):0;
        const goal=kind==='greet'?[-.64+wave,-.39,-.40]:kind==='ask'?[.22,-.51,-.47]:[.11,-.48,-.59];
        arm(body,body===13?goal:mirror(goal));
        posture.twist+=k*(body===13?.11:-.11);
        break;
      }
      case 'echo':
        if(g.lesson)arm(body,g.lesson.arm);
        break;
      case 'play':
        arm(body,body===16?mirror([-.25,-.66,-.99]):[-.25,-.66,-.99]);
        break;
      case 'more':
        posture.lean+=k*.046;
        posture.twist-=k*g.side*.062;
        break;
      case 'choice': {
        const show=ease(t/1.065)*ease((3.83-t)/1.13);
        // Présenter le coussinet sous la joue. La patte doit laisser
        // voir ses deux yeux quand il baisse la tête pour la regarder.
        const goal=[.145,-.57,-.76];
        arm(body,body===13?goal:mirror(goal),.8*show);
        posture.twist+=show*(body===13?.062:-.062);
        break;
      }
      case 'firefly': {
        const raise=ease((t-2.37)/1.85)*ease((9.54-t)/1.72);
        const goal=[-.415,-.41,-.615];
        arm(body,body===13?goal:mirror(goal),raise);
        posture.lean+=.036*raise;
        break;
      }
      case 'bat':
      case 'steady':
        batPose(g,arm,t);
        break;
    }
    return drive.solve({...ref,posture})||drive.solve(ref);
  }
  control(){
    if(this.route&&!this.route.braking)this.route.braking=!walkToBall(this);
    const navigation=this.activities.navigation;
    if((!this.route||this.route.braking)&&(!navigation||!walkToPoint(this,navigation)))super.control();
    // Physics.step a effacé les forces du pas précédent. Appliquer la
    // réaction du seul jouet actif avant l'intégration.
    if(this.freeToy&&this.activities.suspendsToy){
      this.checkPlacement=true;
      return;
    }
    if(this.checkPlacement){
      this.checkPlacement=false;
      // Si les pieds occupent le socle ou le ballon posé, les dégager
      // avec le ressort de rappel. Garder la position et l'élan réels.
      if(prepareContacts(this.p,this.toy)&&this.freeToy&&!this.toy.push&&this.toy.needsRecall(this))
        this.toy.recall(playSpace(this,toySide(this)));
    }
    const recalling=this.toy.returning;
    const hit=this.toy.step(this.p);
    if(this.freeToy){
      if(recalling&&!this.toy.returning){
        this.selectedAt=this.time;
        this.next=this.time+5.4;
      }
      observeHit(this);
      return;
    }
    if(this.activities.occupied){
      if(hit)this.activities.current.impact?.(hit);
      return;
    }
    if(this.strike&&this.time-this.strike.at>.055){
      const {normal}=this.strike;
      const departing=normal.reduce((sum,n,k)=>sum+n*this.ball.velocity[k],0);
      if(!this.ball.target&&departing>.16&&this.ball.speed>.24){
        if(this.strike.returning){
          this.experience('return',{body:this.strike.body});
          this.ball.lastTouch=-Infinity;
        }else if(this.strike.task){
          this.life.advanceGoal(this.strike.task);
          this.reaction={kind:this.life.rally?'rally':'invite',at:this.time};
        }
      }
      this.strike=null;
    }
    if(!hit)return;
    if(hit.body===this.gesture?.body&&hit.approach>.14&&this.gesture?.kind==='play'){
      const returning=this.life.moments[0]?.kind==='swing'&&this.time-this.ball.lastTouch<9;
      // Une frappe solitaire sans objectif ne laisse pas de renvoi en attente.
      if(returning||this.gesture.task)
        this.strike={at:this.time,body:hit.body,normal:hit.normal,task:this.gesture.task,returning};
    }else{
      // Une paume qui descend vite sur une balle presque immobile ne
      // traduit pas un lancer brutal. Ne compter que la vitesse entrante
      // de la balle, limitée à la vitesse de rapprochement mesurée.
      const incoming=hit.speed-Math.max(0,hit.approach);
      if(incoming<=1.3)return;
      this.reaction={kind:'impact',at:this.time,body:hit.body};
      this.life.traits.alarm=Math.max(this.life.traits.alarm,Math.min(.8,.19*incoming));
    }
  }
  checkGoal(){
    const {gesture:g,p,life}=this;
    if(!g?.task||g.kind==='play'||g.kind==='ask'||!life.goal||g.task.from!==life.goal.stage)return;
    const k=3*(g.body||13);
    const moved=Math.hypot(...g.start.map((x,j)=>p.data.xpos[k+j]-x));
    if(moved<.065*this.scale||this.time-g.since<.6)return;
    if(g.kind==='echo'){
      const i=g.body===13?15:18;
      if(g.lesson.arm.some((x,j)=>Math.abs(p.data.qpos[p.joints[i+j].q]-x)>.24))return;
    }
    life.advanceGoal(g.task);
  }
  step(inspect){
    const {contact,p,life}=this;
    const wasDown=p.fallen;
    contact.before();
    this.decide();
    const measure=this.activities.occupied&&this.activities.current.inspect;
    super.step(measure&&inspect?()=>{measure();inspect()}:measure||inspect);
    if(this.gesture?.light)updateFlight(this);
    contact.after();
    this.activities.tick();
    if(wasDown!==p.fallen)this.experience(p.fallen?'fall':'rise');
    if(p.steps%16===0){
      this.checkGoal();
      const speed=Math.hypot(...this.state.velocity);
      const acting=this.gesture&&!this.resting||this.activities.occupied&&this.activities.current.motion;
      const effort=p.fallen?1:Math.min(1,speed+.005*p.lastForce+(acting?.09:0));
      life.elapse(p.dt*16,effort);
    }
  }
}
