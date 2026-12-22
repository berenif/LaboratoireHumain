// Les souvenirs décrivent des contacts et des gestes mesurés. Ni positions
// du pointeur, ni identifiant, ni texte libre ne quittent la scène.
import {readRelationship,observeFree,record,response,favoriteRitual} from './presence-relationship.js';
import {readPlace} from './presence-ball.js';
import {favorites,readExperience,relaxActivities,rememberActivity} from './presence-experience.js';

export const memoryKey='laboratoire-humain/presence-v1';
const events=['palm','handshake','walk','lift','bend','stroke','push','startle','fall','rise','swing','return'];
const interests=['quiet','hand','lesson','ball','walk','company'];
const day=86400;
const unit=x=>Math.max(0,Math.min(1,x));
const hand=id=>id===13||id===16;
const stamp=t=>Number.isSafeInteger(t)&&t>=0&&t<=8.64e15;
const relax=(x,target,seconds,tau)=>target+(x-target)*Math.exp(-seconds/tau);
const initial={trust:.46,joy:.38,alarm:0,energy:.86,play:.28,preference:0};
const between=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const bounds=(body,i)=>i===2?[-90,50]:body===13?[-85,60]:[-60,85];
export const limitArm=(body,angles)=>angles.map((x,i)=>{
  const [lo,hi]=bounds(body,i);
  return Math.min(hi*Math.PI/180,Math.max(lo*Math.PI/180,x));
});
const inRange=(body,x,i)=>{
  const [lo,hi]=bounds(body,i);
  return between(x*180/Math.PI,lo-.01,hi+.01);
};
const alike=(a,b)=>a.body===b.body&&Math.abs(a.tempo-b.tempo)<.42&&
  a.arm.every((x,i)=>Math.abs(x-b.arm[i])<.24);

function decodeLesson({body,arm,tempo=.76,confidence=0}){
  if(hand(body)&&Array.isArray(arm)&&arm.length===3&&arm.every((x,i)=>inRange(body,x,i))&&
    between(tempo,.42,1.55)&&between(confidence,0,1))return {body,arm,tempo,confidence};
}

// Une ligne par échange suivi. Jusqu'à l'impact, le lancer reste un
// événement à part entière. Garder sa date pour mesurer l'espacement des
// gestes, y compris si la série a commencé lors d'une visite précédente.
function logMoment(history,event){
  if(event.kind==='return'&&event.launched===undefined){
    const [launch,prior]=history;
    event.passes??=1;
    if(launch?.kind==='swing'){
      event.launched=launch.at;
      history.shift();
      if(!launch.retry&&prior?.kind==='return'&&event.at>=prior.at&&event.at-prior.at<day*1000){
        event.passes=Math.min(Number.MAX_SAFE_INTEGER,Math.max(event.passes,prior.passes+1));
        history.shift();
      }
    }
  }
  history.unshift(event);
}

function decode(string){
  if(!string||string.length>24576)return;
  try{
    const data=JSON.parse(string);
    const {saved,paused,traits,lesson,older=[],moments,visits,thought,goal,discovery,place}=data;
    if(!stamp(saved)||typeof paused!=='boolean'||!Number.isSafeInteger(visits)||visits<1)return;
    const values={};
    for(const key of Object.keys(initial)){
      const x=traits[key];
      if(!Number.isFinite(x)||x>1||x<(key==='preference'?-1:0))return;
      values[key]=x;
    }
    if(!Array.isArray(moments)||moments.length>12)return;
    const history=[];
    for(const {kind,at,body,steps,passes,retry,launched} of moments.reverse()){
      if(!events.includes(kind)||!stamp(at)||!(hand(body)||body===0)||
        ['palm','handshake','walk','lift','bend','return'].includes(kind)&&!hand(body)||
        !Number.isSafeInteger(steps)||(kind==='walk'?steps<1:steps!==0))return;
      const event={kind,at,body,steps};
      if(kind==='return'){
        event.passes=Number.isSafeInteger(passes)&&passes>0?passes:1;
        if(stamp(launched))event.launched=launched;
      }
      if(kind==='swing'&&retry===true)event.retry=true;
      logMoment(history,event);
    }
    // Les premières sauvegardes ne contiennent qu'un geste.
    const latest=lesson?decodeLesson(lesson):null;
    if(lesson&&!latest||!Array.isArray(older)||older.length>(latest?2:0))return;
    const past=older.map(decodeLesson);
    if(!past.every(Boolean))return;
    let reflection=null;
    if(thought){
      const {at,seconds,kind,body,slept}=thought;
      if(!stamp(at)||!between(seconds,900,8.64e12)||!interests.includes(kind)||
        !hand(body)||typeof slept!=='boolean')return;
      reflection={at,seconds,kind,body,slept};
    }
    let plan=null,result=null;
    if(goal){
      const {kind,body,since,readiness,stage,partner}=goal;
      if(!interests.includes(kind)||!hand(body)||!stamp(since)||!between(readiness,0,1)||
        ![0,1,2].includes(stage)||!Number.isInteger(partner)||!between(partner,0,past.length)||
        kind==='lesson'&&latest?.body!==body)return;
      plan={kind,body,since,readiness,stage,partner};
      if(kind==='ball'&&goal.approach===true)plan.approach=true;
    }
    if(discovery){
      const {kind,body,at}=discovery;
      if(!['mirror','pair','play'].includes(kind)||!hand(body)||!stamp(at))return;
      result={kind,body,at};
      if(kind==='play'&&Number.isInteger(discovery.steps)&&between(discovery.steps,1,80))result.steps=discovery.steps;
    }
    return {saved,paused,visits,place:readPlace(place),traits:values,moments:history,goal:plan,discovery:result,
      thought:reflection,lesson:latest,older:past,experience:readExperience(data,decodeLesson),
      relationship:readRelationship(data,decodeLesson)};
  }catch{return}
}

// Une journée entière contient une nuit. Pour les absences plus courtes,
// ne compter que la partie passée entre 22 h et 7 h, en heure locale.
function nightRest(now,seconds){
  if(seconds>=day)return 9*3600;
  const d=new Date(now);
  const hour=d.getHours()+d.getMinutes()/60+d.getSeconds()/3600;
  const end=hour>=22?hour-24:hour;
  return 3600*Math.max(0,Math.min(end,7)-Math.max(-2,end-seconds/3600));
}

export class PresenceMemory {
  constructor({now=Date.now,storage=()=>localStorage}={}){
    this.now=now;
    this.storage=storage;
    this.persistent=true;
    this.reset();
    try{
      this.raw=storage().getItem(memoryKey);
      const data=decode(this.raw);
      if(data){
        this.restore(data);
        this.resume(data.paused);
      }
    }catch{this.persistent=false}
  }
  reset(){
    this.traits={...initial};
    this.lesson=this.arrival=this.thought=null;
    this.goal=this.discovery=this.place=null;
    this.older=[];
    Object.assign(this,readExperience());
    this.relationship=readRelationship();
    this.reunionPending=false;
    this.visits=1;
    this.moments=[];
    this.changed=false;
    this.pending=[];
    this.raw=null;
    this.erased=false;
    this.readOnly=false;
    this.saved=this.now();
  }
  restore(data){
    this.traits=data.traits;
    this.lesson=data.lesson;
    this.older=data.older;
    Object.assign(this,data.experience);
    this.relationship=data.relationship;
    this.thought=data.thought;
    this.goal=data.goal;
    this.discovery=data.discovery;
    this.place=data.place;
    this.moments=data.moments;
    this.visits=data.visits;
    this.saved=data.saved;
  }
  get ritual(){return favoriteRitual(this.relationship)}
  get pace(){return this.relationship.pace}
  get hesitation(){
    const {confidence,pace}=this.relationship;
    return (.18*(1-confidence)+.24*this.traits.alarm)*pace;
  }
  get favorites(){return favorites(this)}
  get favorite(){
    return this.traits.preference<0?16:13;
  }
  get repertoire(){
    return this.lesson?[this.lesson,...this.older]:[];
  }
  get rally(){
    // Garder le fil d'une partie interrompue, même si les premiers
    // échanges ont déjà quitté les douze dernières lignes du carnet.
    const last=this.moments[0];
    if(last?.kind==='return'&&this.now()-last.at<day*1000)return last.passes;
    return 0;
  }
  learn(body,arm,tempo){
    const gesture={body,arm:limitArm(body,arm),tempo:Math.max(.42,Math.min(1.55,tempo)),confidence:.12};
    const previous=this.repertoire;
    const same=previous.find(item=>alike(item,gesture));
    if(same)gesture.confidence=unit(same.confidence+.35);
    this.lesson=gesture;
    this.older=previous.filter(item=>item!==same);
    if(this.older.length>2){
      // Garder les gestes les plus familiers et au moins un de chaque
      // main s'il en a appris des deux côtés. À égalité, garder le récent.
      const score=item=>item.confidence+Number(item.body!==body&&
        this.older.filter(other=>other.body===item.body).length===1);
      const weakest=this.older.reduce((a,b)=>score(a)<score(b)?a:b);
      this.older.splice(this.older.indexOf(weakest),1);
    }
  }
  recall({body,previous,random=Math.random}={}){
    let choices=this.repertoire.filter(item=>!body||body===item.body);
    if(previous&&choices.length>1)choices=choices.filter(item=>!alike(item,previous));
    if(choices.length<2)return choices[0];
    // Fatigué, il préfère un geste lent et familier. D'humeur joyeuse,
    // il reprend plus volontiers les gestes vifs. La main que le visiteur
    // choisit souvent pèse aussi dans le choix d'une initiative spontanée.
    const {energy,joy,preference}=this.traits;
    const lively=unit(joy*energy);
    const weights=choices.map(item=>{
      const fast=unit((1.55-item.tempo)/1.13);
      const side=item.body===13?1:-1;
      return .24+item.confidence*(1.55-energy)+.48*(1+side*preference)+
        (1-Math.abs(fast-lively))*.87;
    });
    let draw=random()*weights.reduce((sum,w)=>sum+w,0);
    return choices.find((_,i)=>(draw-=weights[i])<=0)??choices.at(-1);
  }
  get wary(){
    const {alarm,trust}=this.traits;
    if(alarm>.3||trust<.28)return true;
    // Quand la surprise s'est dissipée, une mauvaise expérience laisse
    // une hésitation si la relation était encore fragile.
    if(trust>=.4)return false;
    const contact=this.moments.find(m=>m.kind!=='rise'&&m.kind!=='swing');
    return (contact?.kind==='startle'||contact?.kind==='fall')&&this.now()-contact.at<day*1000;
  }
  // Même évolution continue en présence et en absence. Une mise à jour
  // analytique suffit même après plusieurs années, sans rejouer 800 pas/s.
  elapse(seconds,effort=0){
    const t=this.traits;
    t.joy=relax(t.joy,.24+.31*t.trust,seconds,68);
    t.alarm*=Math.exp(-seconds/18);
    // Les émotions du jour s'estompent. La sécurité acquise reste un
    // point de départ pour les retrouvailles, même après plusieurs mois.
    const r=this.relationship;
    t.trust=relax(t.trust,initial.trust+.14*r.confidence,seconds,45*day);
    if(r.quiet)r.quiet=Math.max(0,r.quiet-seconds);
    t.play=relax(t.play,initial.play,seconds,12*day);
    t.preference*=Math.exp(-seconds/(30*day));
    t.energy=unit(relax(t.energy,.96,seconds,300)-seconds*effort*.034);
    relaxActivities(this,seconds);
  }
  resume(paused=false){
    const now=this.now();
    const seconds=paused?0:Math.max(0,(now-this.saved)/1000);
    const tired=this.traits.energy<.28;
    this.saved=now;
    this.elapse(seconds);
    if(seconds>=60)this.visits=Math.min(Number.MAX_SAFE_INTEGER,this.visits+1);
    const hour=new Date(now).getHours();
    const rested=seconds>=900,night=hour<7||hour>=22;
    const slept=rested&&(nightRest(now,seconds)>=900||seconds>=6*3600||tired);
    if(seconds>=30)this.prepare(seconds,slept,now);
    const kind=this.goal?.kind??this.interest();
    const body=this.goal?.body??(kind==='lesson'?this.lesson.body:this.favorite);
    const waking=slept&&(night||seconds<=12*3600);
    this.arrival={seconds,rested,night,slept,waking,kind,body};
    this.reunionPending=!paused&&!this.relationship.quiet&&!!(this.ritual||this.routines.some(r=>r.successes>=2));
    if(rested){
      // La nuit consolide un geste familier. Après plusieurs semaines,
      // il hésite à le refaire. Aucun mouvement ni contact n'est inventé.
      for(const memory of this.repertoire){
        const gain=(1-Math.exp(-seconds/7200))*(slept?.64:.3)*(memory===this.lesson?1:.5);
        memory.confidence=unit((memory.confidence+(1-memory.confidence)*gain)*Math.exp(-seconds/(25*day)));
      }
      this.thought={at:now,seconds,kind,body,slept};
      if(kind==='ball')this.traits.play=relax(this.traits.play,.8,Math.min(day,seconds),86400);
      if(slept)this.traits.energy=1;
    }
    return this.arrival;
  }
  // Le temps passé seul fait avancer une envie, jamais un succès moteur.
  // En l'absence du visiteur, il peut changer de projet, associer deux
  // gestes ou préparer un jeu. Les étapes 1 et 2 exigent le solveur.
  prepare(seconds,slept,now){
    const previous=this.goal;
    const quiet=this.wary;
    const keep=previous&&previous.stage<2&&(previous.kind==='quiet')===quiet&&
      now-previous.since<2*day*1000;
    if(!keep){
      this.goal=null;
      let kind=this.interest();
      const hour=new Date(now).getHours();
      if(!quiet&&seconds>=14*day)kind='hand';
      else if(!quiet&&this.rally&&previous?.kind!=='ball')kind='ball';
      else if(!quiet&&(previous?.stage===2||seconds>=day)){
        // Varier les occupations, même si le visiteur se contente de regarder.
        // Le matin il explore, l'après-midi il joue, le soir il révise.
        const options=hour<11?['company','walk','lesson','ball']:
          hour<18?['ball','lesson','hand']:['lesson','hand','company'];
        kind=options.find(k=>k!==previous?.kind&&(k!=='lesson'||this.lesson)&&
          (k!=='walk'||this.moments.some(m=>m.kind==='walk')))??kind;
      }else if(!quiet&&kind==='company'&&seconds>=900){
        kind=this.traits.energy>.6&&hour>=11&&hour<18?'ball':'company';
      }
      const body=kind==='lesson'?this.lesson.body:kind==='ball'?13:this.favorite;
      let partner=0;
      if(kind==='lesson'&&this.older.length){
        const other=this.recall({previous:this.lesson,random:()=>((this.visits*37+hour)%100)/100});
        partner=1+this.older.indexOf(other);
      }
      this.goal={kind,body,since:now-Math.round(1000*seconds),readiness:0,stage:0,partner};
    }
    const goal=this.goal;
    goal.readiness=relax(goal.readiness,1,seconds,slept?1800:3300);
    if(goal.kind==='ball')this.traits.play=relax(this.traits.play,.74,seconds,86400);
  }
  seekBall(approach=false){
    this.goal={kind:'ball',body:13,since:this.now(),readiness:1,stage:0,partner:0};
    if(approach)this.goal.approach=true;
    this.changed=true;
    return {since:this.goal.since,from:0,to:2,discovery:'play',body:13};
  }
  advanceGoal(task){
    const g=this.goal;
    if(!g||task.since!==g.since||task.from!==g.stage||g.stage===2)return;
    g.stage=task.to;
    if(task.discovery){
      this.discovery={kind:task.discovery,body:task.body,at:this.now()};
      if(task.steps>0)this.discovery.steps=task.steps;
      const milestone={play:'soloBall',pair:'soloPair',mirror:'soloMirror'}[task.discovery];
      record(this.relationship,milestone,this.discovery.steps??1,this.discovery.at);
      this.traits.joy=unit(this.traits.joy+.13);
    }
    this.changed=true;
  }
  interest(){
    const t=this.traits;
    if(this.wary)return 'quiet';
    if(this.goal&&this.goal.stage<2&&this.goal.kind!=='quiet')return this.goal.kind;
    // Le dernier échange compte davantage que les habitudes anciennes.
    for(const {kind,at} of this.moments.slice(0,4)){
      if(this.now()-at>7*day*1000)break;
      if(kind==='startle'||kind==='fall')break;
      if(kind==='stroke')break;
      if(kind==='walk')return 'walk';
      if(kind==='lift'&&this.lesson)return 'lesson';
      if(kind==='palm'||kind==='handshake')return 'hand';
      if(kind==='return'||kind==='swing')return 'ball';
    }
    if(this.lesson&&t.play<.74)return 'lesson';
    if(t.play>.5)return 'ball';
    return Math.abs(t.preference)>.25?'hand':'company';
  }
  remember(kind,detail={}){
    const event={kind,...detail,at:this.now()};
    this.pending.push(event);
    if(this.pending.length>12)this.pending.shift();
    this.erased=false;
    this.apply(event);
  }
  apply(event){
    const {kind,at,body=0,steps=0,arm,tempo=.76}=event;
    const r=this.relationship;
    if(kind==='free'||kind==='answer'){
      if(kind==='free')observeFree(r,event);
      else response(r,event.id,event.reply);
      this.changed=true;
      return;
    }
    if(kind==='activity'||kind==='proposal'){
      rememberActivity(this,event);
      if(kind!=='activity'||!event.success||['invite','ritual'].includes(event.id))return;
      record(r,event.id,event.score??1,at);
      if(event.id!=='practice')r.confidence=unit(r.confidence+.05*(1-r.confidence));
      if(event.id==='greeting'&&event.reunion){
        const ritual=r.rituals.find(t=>t.key===event.ritual);
        if(ritual)ritual.reunions=Math.min(9999,ritual.reunions+1);
        record(r,'reunion',(r.records.reunion?.best??0)+1,at);
      }
      return;
    }
    const t=this.traits;
    // Une caresse interrompt le mouvement en cours, mais il garde la
    // seconde moitié d'un enchaînement qu'il a effectivement commencé.
    if(kind!=='stroke'||this.goal?.kind!=='lesson'||this.goal.stage!==1)this.goal=null;
    const moment={kind,at,body,steps};
    // Des tapotements rapprochés forment une seule caresse. Le contact
    // apaise immédiatement, la confiance a besoin de temps pour grandir.
    const previous=this.moments.find(item=>item.kind===kind&&item.body===body||
      kind==='swing'&&item.launched!==undefined);
    const lastTime=kind==='swing'&&previous?.launched!==undefined?previous.launched:previous?.at;
    const fresh=previous?-Math.expm1(-Math.max(0,at-lastTime)/30000):1;
    if(kind==='lift')this.learn(body,arm,tempo);
    if(hand(body)&&['palm','handshake','lift','walk'].includes(kind)){
      const side=body===13?1:-1;
      t.preference+=.36*fresh*(side-t.preference);
    }
    // Une caresse apaise tout de suite. La confiance et la préférence
    // d'une main changent plus lentement que l'expression du visage.
    if(kind==='startle'||kind==='fall'){
      r.confidence*=kind==='fall'?.94:.8;
      t.alarm=kind==='fall'?1:Math.max(.82,t.alarm);
      t.trust=unit(t.trust-(kind==='fall'?.09:.14));
      t.joy*=.42;
    }else if(kind==='push'){
      t.alarm=Math.max(.31,t.alarm);
    }else if(kind==='rise'){
      t.alarm*=.68;
      t.joy=unit(t.joy+.14);
    }else if(kind==='swing'&&this.wary){
      // Il a vu la balle partir, sans avoir choisi de participer.
      t.alarm*=.98;
    }else{
      const soft=kind==='stroke',game=kind==='swing'||kind==='return';
      t.alarm*=soft?.28:game?.92:.65;
      t.joy=unit(t.joy+(game?.21:.25)*fresh);
      // Une vraie caresse ou un salut espacé demandé pour se réconcilier
      // reste utile même si le carnet fusionne les lignes voisines.
      const comfort=event.soothing&&t.trust<.4?Math.max(.45,fresh):fresh;
      t.trust=unit(t.trust+(soft?.105:game?.025:.08)*comfort);
      if(soft||kind==='palm'||kind==='handshake'||kind==='lift')
        r.confidence=unit(r.confidence+comfort*(soft?.12:.07)*(1-r.confidence));
      if(game)t.play=unit(t.play+.18*fresh);
    }
    // Regrouper les contacts rapprochés sans évincer les autres rencontres.
    const last=this.moments[0];
    if(last?.kind===kind&&last.body===body&&Math.abs(moment.at-last.at)<30000){
      moment.steps+=last.steps;
      if(kind==='swing')moment.retry=true;
      this.moments.shift();
    }
    logMoment(this.moments,moment);
    if(['walk','return','rise','handshake','lift'].includes(kind))record(r,kind,moment.passes??(steps||1),at);
    this.moments.length=Math.min(12,this.moments.length);
    this.changed=true;
  }
  get mood(){
    const t=this.traits;
    if(t.alarm>.62)return 'Surpris';
    if(this.wary)return 'Méfiant';
    if(t.energy<.28)return 'Fatigué';
    if(t.joy>.63)return t.play>.52?'Joueur':'Joyeux';
    if(t.trust>.56)return 'En confiance';
    return 'Curieux';
  }
  // Relire aussi avant chaque écriture. Un onglet en veille peut n'avoir
  // reçu aucun événement "storage". Seuls ses nouveaux contacts sont à
  // rejouer sur la version partagée, jamais son ancienne liste complète.
  sync(){
    // Si le navigateur permet encore la lecture mais refuse la suppression,
    // une sauvegarde automatique ne doit pas ressusciter le carnet effacé.
    if(this.readOnly)return;
    try{
      const raw=this.storage().getItem(memoryKey);
      if(raw===this.raw)return;
      if(!raw){
        this.reset();
        this.erased=true;
        return 'erased';
      }
      this.raw=raw;
      const data=decode(raw);
      if(data){
        this.restore(data);
        this.erased=false;
        for(const event of this.pending)this.apply(event);
        return 'updated';
      }
    }catch{this.persistent=false}
  }
  save(paused=false,room){
    const change=this.sync();
    this.saved=this.now();
    this.changed=false;
    if(this.erased||this.readOnly)return change;
    try{
      if(room&&!change)this.place=readPlace(room);
      const {saved,traits,lesson,older,moments,visits,thought,goal,discovery,place}=this;
      const {routines,familiarity,recent,proposals,achievements,relationship}=this;
      const raw=JSON.stringify({saved,paused,traits,lesson,older,moments,visits,thought,goal,discovery,place,
        routines,familiarity,recent,proposals,achievements,relationship});
      this.storage().setItem(memoryKey,raw);
      this.raw=raw;
      this.pending=[];
      this.persistent=true;
    }catch{this.persistent=false}
    return change;
  }
  forget(){
    this.reset();
    this.erased=true;
    try{
      this.storage().removeItem(memoryKey);
      this.persistent=true;
      return true;
    }catch{this.readOnly=true;this.persistent=false;return false}
  }
}
