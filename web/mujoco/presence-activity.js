import {catalogue,continuation,sideName,signName} from './presence-catalog.js';
import {confidence} from './presence-experience.js';
import {limitArm} from './presence-memory.js';
import {origin} from './recovery.js';

export const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
export const ease=n=>clamp(n)**2*(3-2*clamp(n));
export const mirror=arm=>[-arm[0],-arm[1],arm[2]];
export const side=(body,arm)=>body===13?arm:mirror(arm);
export const palm=body=>({kind:'tap',body});
export const five=body=>({kind:'five',body});
export const lift=body=>({kind:'lift',body,arm:side(body,[-.48,-.67,-.38]),tempo:.62});
export const same=(a,b)=>a?.kind===b?.kind&&a?.body===b?.body;
export const highArm=[-1.08,-.09,-1.02];
export const offerArm=[.11,-.48,-.59];

export function stable(c,speed=.065){
  const {p,memory:m}=c,loads=p.reactions.normalLoads;
  return !p.fallen&&!p.grab&&!p.push&&!m.gait&&!m.swing&&!m.returning&&!m.pending&&
    !c.contact.current&&p.balance?.tilt<.22&&loads[7]>40&&loads[10]>40&&
    Math.hypot(...p.data.subtree_linvel.subarray(3,6))<speed;
}

export function asSign(g){
  if(g.kind!=='hand'||g.impulse<=.04||g.guided||g.peak>=38)return;
  if(g.five&&g.start[2]>.107+1.133*(g.scale??1)&&g.impulse>.22&&g.peak>4&&!g.moved)return five(g.body);
  if(g.lift>.075*(g.scale??1)&&g.arm)return {kind:'lift',body:g.body,arm:limitArm(g.body,g.arm),tempo:clamp(g.tempo??.76,.42,1.55)};
  if(!g.moved&&!g.bent)return palm(g.body);
}

export function freeSign(g){
  if(g.kind==='head'&&g.impulse>.04&&g.duration>=.34&&!g.excess)return {kind:'stroke',body:2};
  return asSign(g);
}

export const keyFor=sign=>(sign.body===16?'Maj + ':'')+(sign.kind==='lift'?'↑':'M');
const ended=['completed','interrupted','declined','retry'];

// Une activité ne possède ni horloge murale, ni accès au DOM. Les phases
// changent au pas de MuJoCo, y compris si plusieurs contacts sont regroupés
// à la prochaine image. La vue ne reçoit jamais les fonctions de reprise.
export class Activity {
  constructor(manager,id,originId=id){
    this.manager=manager;
    this.c=manager.c;
    this.id=id;
    this.origin=originId;
    this.started=this.c.time;
    this.progress={done:0,total:1};
    this.familiarity=confidence(this.c.life,id);
  }
  get time(){return this.c.time}
  get age(){return this.time-this.since}
  get ended(){return ended.includes(this.state)}
  get title(){return catalogue.get(this.id).title}
  set(state,stage,hint,timeout=32){
    this.state=state;
    this.stage=stage;
    this.hint=hint;
    this.since=this.time;
    this.deadline=this.time+timeout;
    this.target=null;
    this.commands=[];
    this.player=this.motion=this.pressure=this.waitingFive=null;
    this.retryAt=null;
    this.hold=0;
  }
  command(action,label,key='Enter'){
    this.commands.push({action,label,key});
  }
  observe(){
    return {id:this.id,origin:this.origin,title:this.title,state:this.state,stage:this.stage,automatic:this.automatic,
      hint:this.hint,started:this.started,since:this.since,deadline:this.deadline,
      commands:this.commands,progress:this.progress,target:this.target,familiarity:this.familiarity,
      signs:this.signs,expected:this.expected,demonstrating:this.player?.sign,invited:this.invited,
      next:this.next?.id,retryAt:this.retryAt};
  }
  sustain(test,seconds){
    this.hold=test?this.hold+this.c.p.dt:0;
    return this.hold>=seconds;
  }
  finish(text,{signs,score}={}){
    if(this.ended||this.c.p.fallen)return;
    this.set('completed','done',text,7);
    this.progress.done=this.progress.total;
    this.manager.answer('accepted');
    this.c.life.remember('activity',{id:this.id,success:true,signs,score,
      ritual:this.ritual?.key,reunion:this.reunion,solo:this.automatic&&this.id==='practice'});
    if(this.origin!==this.id)this.c.life.remember('activity',{id:this.origin,success:true});
    this.command('again','Rejouer');
    this.next=continuation(this.id,this.c.life);
    if(this.next)this.command('next',this.next.title,'v');
    this.c.reaction={kind:'success',at:this.time};
  }
  miss(text,resume,state='retry'){
    if(this.ended)return;
    this.manager.lowerHand();
    if(state==='interrupted')this.manager.answer('declined');
    if(state==='retry')this.c.life.remember('activity',{id:this.id,success:false});
    this.set(state,'pause',text,32);
    this.resume=resume;
    this.command('retry',resume?'Reprendre':'Réessayer');
    this.c.reaction={kind:'missed',at:this.time};
  }
  interrupt(text='Il s’arrête. Vous pouvez reprendre.',resume){
    this.miss(text,resume,'interrupted');
  }
  tryAgain(){
    // Une seule reprise spontanée, réservée à sa propre tentative.
    // L'entrée du visiteur reste nécessaire pour un nouveau lancer.
    const {energy,joy}=this.c.life.traits;
    if(this.retried||this.c.wary||energy<.32||joy<.6&&this.familiarity<.28)return;
    this.retried=true;
    this.retryAt=this.time+2.6;
  }
  timeout(){
    this.miss('Il a attendu votre geste. On réessaie ?');
  }
  // Présenter une paume exige une montée réelle, puis un contact sur
  // cette main pendant la fenêtre d'attente. La fin du délai est un échec.
  requestFive(body){
    this.set('demonstration','raising','Il lève la main '+sideName(body)+'. Attendez son signal.',4);
    this.waitingFive=body;
    const since=this.manager.lowering?.until??this.time;
    this.motion={body,arm:side(body,highArm),rise:.76,high:true,since};
    this.target={body};
  }
  recoil({body,impulse}){
    this.progress.impulse=impulse;
    // La pression a déjà déplacé le bras. Laisser passer le choc avant
    // de le ramener par la même courbe, poignet encore ouvert.
    this.motion={body,arm:side(body,highArm),high:true,rise:.76,since:this.time-.76,fall:this.time+.055};
    if(this.player)this.player.restUntil=this.time+.64;
  }
  readyFive(){
    const body=this.waitingFive;
    return this.stage==='five'&&this.time<=this.deadline&&this.c.p.data.xpos[body*3+2]>.107+1.133*this.c.scale;
  }
  checkFive(){
    if(!this.waitingFive||this.stage!=='raising')return;
    const z=this.c.p.data.xpos[3*this.waitingFive+2];
    const speed=Math.abs(z-(this.lastHeight??z))/this.c.p.dt;
    this.lastHeight=z;
    if(this.sustain(this.time-this.motion.since>.76&&stable(this.c,.13)&&z>.107+1.193*this.c.scale&&speed<.16,.06)){
      this.stage='five';
      this.state='response';
      this.deadline=this.time+7;
      this.hint='Maintenant ! Tapez dans sa paume '+sideName(this.waitingFive)+' ('+keyFor(five(this.waitingFive))+').';
    }
  }
  // Le bras revient au repos entre deux signes, y compris deux tapes du
  // même côté. On attend l'appui et la pose mesurée avant de continuer.
  play(signs,next,intervals){
    this.set('demonstration','show','Regardez ses mains.',5+signs.length*5);
    this.player={signs,next,intervals,index:0,restUntil:this.time+.2};
    this.progress.showing=0;
  }
  show(){
    const {player:d,c,time}=this;
    if(!d)return;
    if(c.contact.current)return;
    if(!d.sign){
      if(time<d.restUntil||!stable(c,.125))return;
      if(d.index===d.signs.length){
        delete this.progress.showing;
        this.set('evaluation','check','Il reprend ses appuis.',3);
        d.next();
        return;
      }
      const sign=d.sign=d.signs[d.index],{body,kind}=sign;
      this.progress.showing=d.index+1;
      this.target={body};
      this.hint=(d.index+1)+' / '+d.signs.length+' · '+signName(sign);
      d.from=origin(c.p,body);
      d.began=time;
      d.reached=false;
      // Un geste familier est plus vif. Le tempo enregistré est borné
      // pour garder assez de temps de vol et de freinage pour chaque bras.
      const pace=(1.09-.18*this.familiarity+.25*(.72-c.life.traits.energy))*c.life.pace;
      if(kind==='stroke'){
        // Il baisse la tête pour retrouver la caresse. La pose est
        // validée sur son déplacement réel, sans simuler un toucher.
        d.rise=.72*pace;
        this.motion={both:[.63,-.44,-1.08],lean:.13,knee:-.15,rise:d.rise,since:time};
        return;
      }
      d.rise=clamp((sign.tempo??(kind==='five'?.76:.43))*pace,.36,1.48);
      d.goal=kind==='lift'?sign.arm:side(body,kind==='five'?highArm:offerArm);
      this.motion={body,arm:d.goal,rise:d.rise,since:time,high:kind==='five'};
      return;
    }
    const {body,kind}=d.sign,k=body===13?15:18,p=c.p;
    const age=time-d.began;
    if(!d.reached){
      if(age<d.rise*.8)return;
      const moved=Math.hypot(...d.from.map((v,i)=>p.data.xpos[3*body+i]-v));
      const error=kind==='stroke'?0:Math.max(...d.goal.map((v,i)=>Math.abs(p.data.qpos[p.joints[k+i].q]-v)));
      if(moved>(kind==='stroke'?.015:.06)*c.scale&&error<.21&&(kind!=='five'||p.data.xpos[3*body+2]>.107+1.153*c.scale)){
        d.reached=true;
        this.motion.fall=time+(kind==='tap'?.07:.19);
      }else if(age>d.rise+1.25){
        this.miss('Son bras n’a pas atteint la pose. On reprend ?',()=>this.play(d.signs,d.next,d.intervals));
        this.tryAgain();
        if(this.retryAt)this.hint='La pose lui a échappé. Il va réessayer.';
      }
      return;
    }
    if(time<this.motion.fall+.43)return;
    const rhythm=d.intervals?.[d.index];
    d.restUntil=Math.max(time+.09,d.began+(rhythm??0));
    d.index++;
    this.motion=d.sign=null;
  }
  tick(){
    this.show();
    this.checkFive();
  }
}
