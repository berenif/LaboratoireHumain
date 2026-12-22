import {Activity,asSign,freeSign,clamp,five,keyFor,lift,mirror,palm,same,stable} from './presence-activity.js';
import {signName} from './presence-catalog.js';

const secret=[lift(13),palm(16),five(13)];
const learned=({arm,body,tempo})=>({kind:'lift',arm,body,tempo});

function request(sign){
  if(sign.kind==='stroke')return 'Caressez doucement sa tête (C).';
  const side=sign.body===13?'droite':'gauche';
  return (sign.kind==='lift'?'Levez puis lâchez sa main ':'Tapotez sa paume ')+side+' ('+keyFor(sign)+').';
}

// Chaque preuve d'imitation vient d'un contact terminé ou d'une pose
// effectivement atteinte. Le duel n'entre jamais dans les six routines.
export class SequenceGame extends Activity {
  start(routine){
    const {id,c:{life}}=this;
    const known=routine??life.routines[0];
    const hand=life.favorite;
    this.signs=[];
    this.times=[];
    this.index=0;
    this.min=this.max=2;
    switch(id){
      case 'double':case 'duel':break;
      case 'mirror':this.min=this.max=1;break;
      case 'rhythm':this.min=3;this.max=6;break;
      case 'teach':this.max=4;break;
      case 'leader':{
        const a=life.recall({random:this.c.random});
        this.signs=[a?learned(a):lift(hand),palm(29-(a?.body??hand))];
        return this.lead();
      }
      case 'reverse':case 'finish':
        if(known){
          this.signs=known.signs;
          return this.replay();
        }
        break;
      case 'practice':{
        this.signs=known?.signs??(life.lesson?[learned(life.lesson)]:[palm(hand),lift(29-hand)]);
        this.progress.total=this.signs.length;
        return this.play(this.signs,()=>this.finish('Il a retrouvé le mouvement tout seul.',{score:this.signs.length}));
      }
      case 'greeting':{
        const favorite=routine?.key?routine:this.automatic?null:life.ritual;
        this.ritual=favorite;
        const learnedGreeting=favorite??life.routines.find(r=>r.successes>=2);
        this.signs=learnedGreeting?.signs??(life.lesson?[learned(life.lesson),palm(life.lesson.body)]:[palm(hand)]);
        this.progress.total=this.signs.length;
        return this.play(favorite?this.signs.slice(0,-1):this.signs,()=>{
          this.index=this.signs.length-1;
          this.answer();
        });
      }
      case 'secret':
        this.min=this.max=3;
        break;
    }
    this.collect();
  }
  collect(){
    const {id,signs}=this;
    const n=signs.length;
    this.progress={done:n,total:this.max};
    this.mode='collect';
    this.expected=id==='secret'?secret[n]:null;
    if(this.expected?.kind==='five')return this.requestFive(this.expected.body);
    let hint='Levez une main (↑) ou tapotez sa paume (M). Maj pour la gauche.';
    if(this.expected)hint=request(this.expected);
    if(id==='mirror')hint='Levez une main (↑ ou Maj + ↑), maintenez puis lâchez.';
    if(id==='double'||id==='rhythm')hint=n?'Encore une tape. Changez de main ou gardez le rythme.':
      'Tapotez ses paumes (M à droite, Maj + M à gauche).';
    if(n>=this.min)hint='Continuez ou terminez pour le voir essayer.';
    if(id==='duel'&&n===0)hint='À vous d’inventer deux signes. Levez une main ou touchez sa paume.';
    this.set('response','record',hint,id==='double'&&n?3.5:32);
    this.target=this.expected?{body:this.expected.body}:{hands:true};
    if(id==='teach')this.command('five','Tape m’en cinq','h');
    if(n>=this.min)this.command('finish','Terminer','v');
  }
  signal(action){
    if(this.stage!=='record')return;
    if(action==='finish'&&this.signs.length>=this.min)this.replay();
    if(action==='five'&&this.id==='teach'){
      this.expected=five(13);
      this.requestFive(13);
    }
  }
  replay(){
    const {id,signs}=this;
    this.expected=null;
    this.progress={done:0,total:signs.length};
    if(id==='duel')return this.addMove();
    if(id==='finish')return this.play(signs.slice(0,-1),()=>{
      this.index=signs.length-1;
      this.answer();
    });
    let sequence=signs;
    if(id==='mirror'){
      const [s]=signs;
      sequence=[{...s,body:29-s.body,arm:mirror(s.arm)}];
    }
    if(id==='reverse')sequence=signs.slice().reverse();
    if(id==='rhythm'&&!signs.some(s=>s.body!==signs[0].body)){
      this.signs=[];
      this.times=[];
      return this.miss('Une seule main. Essayez un rythme avec les deux paumes.',()=>this.collect());
    }
    // Le plus petit intervalle garde la durée d'aller-retour du bras.
    // Les autres sont dilatés dans le même rapport, dans la limite de 3 s.
    const gaps=this.times.slice(1).map((t,i)=>t-this.times[i]);
    const shortest=Math.max(.12,Math.min(...gaps));
    const intervals=gaps.map(gap=>clamp(gap*Math.max(1,1.22/shortest),1.2,3));
    if(id==='rhythm')this.progress.intervals=intervals;
    this.play(sequence,()=>{
      const save=id==='teach'||id==='secret';
      const text=save?'Il a retenu votre suite. Retrouvez-la dans Souvenirs.':
        id==='mirror'?'Il a réussi avec l’autre bras.':id==='reverse'?'La suite à l’envers !':'Il a repris vos signes.';
      this.finish(text,{signs:save?signs:undefined,score:signs.length});
    },id==='rhythm'||id==='double'?intervals:undefined);
  }
  lead(){
    this.progress={done:0,total:this.signs.length};
    this.index=0;
    this.play(this.signs,()=>this.answer());
  }
  addMove(){
    const choices=[palm(13),palm(16),lift(13),lift(16)].filter(s=>!same(s,this.signs.at(-1)));
    this.signs.push(choices[Math.floor(this.c.random()*choices.length)%choices.length]);
    this.lead();
  }
  answer(){
    this.mode='answer';
    this.progress.done=this.index;
    this.expected=this.signs[this.index];
    if(this.expected.kind==='five')return this.requestFive(this.expected.body);
    const duel=this.id==='duel';
    this.set('response','copy',duel?'À vous de refaire les '+this.signs.length+' gestes dans l’ordre.':
      (this.ritual?'Notre salut ! ':this.id==='finish'?'Le dernier signe ! ':'')+request(this.expected),
      this.automatic?12:32);
    this.target=duel?{hands:true}:{body:this.expected.body};
  }
  wrong(){
    if(this.id==='duel'&&this.mode!=='collect'){
      const text=this.expected?'Il attendait « '+signName(this.expected)+' ».':'Le nouveau signe lui a échappé.';
      return this.miss(text+' Revoyez cette manche.',()=>this.lead());
    }
    const resume=()=>this.expected?.kind==='five'?this.requestFive(this.expected.body):
      this.mode==='answer'?this.answer():this.collect();
    const text=this.expected?'Il attend « '+signName(this.expected)+' ».':'Il a perdu le fil de votre geste.';
    this.miss(text,resume);
  }
  contact(g){
    if(this.stage==='settle')return this.interrupt();
    if(this.player){
      const {signs,next,intervals}=this.player;
      return this.interrupt('Il vous laisse la main. Reprenez la démonstration.',()=>this.play(signs,next,intervals));
    }
    const sign=this.ritual?freeSign(g):asSign(g);
    if(!sign||this.state!=='response'||this.expected&&!same(sign,this.expected))return this.wrong();
    const {id,signs}=this;
    if(this.mode==='add'){
      signs.push(sign);
      if(signs.length===6)return this.play(signs,()=>this.winDuel());
      return this.addMove();
    }
    if(this.mode==='answer'){
      if(++this.index<signs.length)return this.answer();
      if(id==='duel'){
        if(signs.length>=6)return this.winDuel();
        this.mode='add';
        this.expected=null;
        this.set('response','add','Inventez un signe de plus. Levez une main ou touchez sa paume.');
        this.progress={done:signs.length,total:signs.length+1};
        this.target={hands:true};
        return;
      }
      const shared=id==='greeting'&&this.c.life.routines.some(r=>r.signs===signs);
      const finish=()=>this.finish(id==='greeting'?'Vous vous êtes reconnus.':'Vous avez terminé la suite ensemble.',
        {score:signs.length,signs:shared?signs:undefined});
      if(sign.kind!=='five')return finish();
      this.set('evaluation','settle','Il a senti votre tape. Il baisse doucement la main.',5);
      this.recoil(g);
      this.conclude=finish;
      return;
    }
    if((id==='double'||id==='rhythm')&&sign.kind!=='tap'||id==='mirror'&&sign.kind!=='lift')return this.wrong();
    signs.push(sign);
    this.times.push(this.time);
    if(signs.length===this.max)this.replay();
    else this.collect();
    if(sign.kind==='five')this.recoil(g);
  }
  winDuel(){
    this.finish('Six gestes, tous les deux !',{score:6});
  }
  timeout(){
    if(this.player)return super.timeout();
    if(this.id==='rhythm'&&this.signs.length>=this.min)return this.replay();
    if(this.id==='double')return this.miss('Les deux tapes étaient trop espacées.');
    this.wrong();
  }
  tick(){
    super.tick();
    if(this.stage==='settle'&&this.sustain(stable(this.c),.6))return this.conclude();
    if(this.id==='rhythm'&&this.stage==='record'&&!this.c.contact.current&&this.age>2.6&&this.signs.length>=3)this.replay();
  }
}
