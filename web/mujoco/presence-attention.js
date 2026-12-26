// Une intention de regard ne commande aucun moteur. Les durées sont celles
// du monde MuJoCo, y compris au ralenti, après une pause ou à faible cadence.
import {invitationLook} from './presence-curiosity.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const ease=u=>clamp(u,0,1)**2*(3-2*clamp(u,0,1));
const follow=(a,b,dt,tau)=>a+(b-a)*-Math.expm1(-dt/tau);

function showTarget({state,age,ritual,motion}){
  if(state!=='invitation')return !ritual||age%3.8<1.1;
  // Regarder la patte qui se lève, puis y revenir une seule fois
  // après une hésitation. La suite de l'attente appartient au visiteur.
  const again=3.65+1.6*motion.rise;
  return age<motion.rise+.26||age>again&&age<again+.65;
}

// Une réponse au dernier contact, sans humeur ni mémoire supplémentaires.
// Les petits mouvements viennent de la direction instantanée du doigt,
// jamais de la distance à son point de départ.
export function touchResponse(touch,now,c){
  if(!touch||touch.cancelled||!touch.force)return;
  const {energy,trust,joy,alarm,play}=c.life.traits;
  const {confidence}=c.life.relationship;
  const {region,side,travel,direction,since,entered,at,end,variation}=touch;
  const nervous=clamp(alarm+.7*(.46-trust),0,1);
  const tired=1-energy;
  const delay=.035+.17*nervous+.085*tired;
  const age=now-since;
  const elapsed=now-(end??now);
  const gentle=ease((age-elapsed-delay)/(.45+.28*tired));
  const pressure=ease(touch.force/2.5);
  const enthusiasm=(.51+.24*energy+.16*joy+.22*play)*(1-.38*nervous);
  const release=1-ease(elapsed/.84);
  const cheek=region==='cheek',antenna=region==='antenna';
  const tapping=touch.mode==='tap';
  const moving=ease(travel/.055)*(1-ease((now-at-.04)/.28));
  const speed=moving*ease(touch.speed/1.26);
  const count=c.activities?.pats?.length??0;
  const uneasy=touch.excess?1:count>2&&now-c.activities.patReaction.at<3.2?
    Math.min(.69,.24*(count-2))*(tapping?1:1-gentle):0;
  const easeIn=gentle*release*pressure*(.85+.15*confidence)*(1-.37*nervous)*(1-.38*tired);
  const rub=easeIn*(1-uneasy)*(1-.48*speed);
  const warmth=antenna||tapping?0:rub*(cheek?.76:region==='crown'?.68:.96);
  const blink=tapping&&!antenna&&variation!==2?ease(elapsed/.064)*(1-ease((elapsed-.066)/.16)):0;
  const curious=antenna?ease((now-entered)/.085)*(1-ease((now-entered-.19)/.49)):0;
  const twitch=antenna?Math.sin(27*(now-entered))*Math.exp(-5.4*(now-entered))*enthusiasm:0;
  const pop=tapping&&!antenna?Math.sin(10*elapsed)*Math.exp(-4.6*elapsed)*enthusiasm*(1-uneasy):0;
  const defend=uneasy*ease(age/.14)*(1-ease(elapsed/1.25));
  const lean=warmth*(.46+.33*trust+.35*confidence);
  const tilt=cheek?-side*(.28*lean+.096*ease((now-entered)/.21)*release*(1-uneasy)):0;
  const sweep=antenna?0:moving*release*enthusiasm;
  return {warmth,lean,defend,blink,curious,twitch,side,
    tilt:tilt-.085*sweep*direction[1]-.078*pop*(variation===1?-1:1),
    turn:(cheek?.13*side*lean:0)+.07*sweep*direction[1]-(side||1)*.49*defend,
    nod:-.074*lean-.077*sweep*direction[2]+.16*defend+pop*(variation===3?-.19:.14),
    gaze:side*curious+pop*(variation===2?-.74:.28)-(side||1)*.72*defend,
    perk:pop*(variation===3?.9:.34),enthusiasm};
}

// Dans le repère de la tête avant animation, +X regarde devant, +Y à gauche.
function direction({xpos:p,xmat:r},point){
  const x=point[0]-p[6],y=point[1]-p[7],z=point[2]-p[8];
  const local=k=>r[18+k]*x+r[21+k]*y+r[24+k]*z;
  const front=local(0),side=local(1);
  return [clamp(Math.atan2(side,Math.max(.14,front)),-1.12,1.12),
    clamp(-Math.atan2(local(2),Math.hypot(front,side)),-.5,.98)];
}

export class PresenceAttention {
  constructor(random=Math.random){
    this.random=random;
    this.time=0;
    this.cooldown=0;
    this.focus={kind:'wrist',body:13,since:0,until:.52,tilt:-.09};
    this.recent=[];
    this.nextLook=Infinity;
    this.nextBlink=this.range(1.65,3.8);
  }
  range(min,max){return min+this.random()*(max-min)}
  look(kind,duration,options={}){
    this.focus={kind,since:this.time,until:this.time+duration,tilt:this.range(-.13,.14),...options};
  }
  rest(){
    this.look('idle',Infinity,{yaw:this.range(-.28,.08),pitch:this.range(-.04,.18)});
    this.fixation={until:this.time+this.range(1.1,3.8),yaw:0,pitch:0};
    if(!Number.isFinite(this.nextLook))this.nextLook=this.time+this.range(4,12);
  }
  glance(){
    // Changer à la fois de sujet, de direction et de temps de fixation.
    const subjects=['light','room','floor','visitor',13,16].filter(s=>!this.recent.includes(s));
    const subject=subjects[Math.floor(this.random()*subjects.length)];
    // Éviter les allers-retours entre deux mêmes points de la pièce.
    this.recent=[subject,this.recent[0]];
    const target=typeof subject==='number'?{body:subject}:subject==='visitor'?{}:
      subject==='light'?{yaw:this.range(-1,-.62),pitch:this.range(-.42,-.19)}:
      subject==='floor'?{yaw:this.range(-.58,.48),pitch:this.range(.45,.7)}:
      {yaw:this.range(.41,.78),pitch:this.range(-.18,.24)};
    if(target.yaw!==undefined){
      // Parfois, parcourir du regard un peu du mur ou du sol.
      target.scan=this.random()<.58?this.range(-.24,.24):0;
    }
    this.look('glance',this.range(.94,2.7),{...target,subject,interest:this.range(.2,1)});
    this.nextLook=this.time+this.range(4,12);
  }
  approach(body,controller){
    if(this.time<this.cooldown||this.released||this.busy)return;
    // Un survol en allant chercher le jouet ne doit pas remplacer la
    // frappe par une offre de patte. Une vraie prise reste prioritaire.
    if(controller?.freeToy&&controller.attending)return;
    // Une tentative ignorée consomme elle aussi le délai de tranquillité.
    this.cooldown=this.time+this.range(2.6,4.2);
    const life=controller?.life;
    const familiarity=life?.traits.preference*(body===13?1:-1)||0;
    const hesitation=(life?.traits.alarm??0)-.16*(life?.relationship?.confidence??0);
    const noticed=this.random()>=clamp(.25-.2*familiarity+.43*hesitation,.06,.85);
    this.lastApproach={body,time:this.time,noticed};
    if(noticed){
      this.look('notice',this.range(1.1,1.9),{body,interest:.9});
      controller?.notice(body);
      this.nextLook=this.time+this.range(4,12);
    }
    return noticed;
  }
  welcome(controller){
    if(controller.wary)this.look('away',1.45,{yaw:.42,pitch:.16});
    else this.look('visitor',2.55,{interest:1,tilt:-.065});
    this.nextLook=this.time+this.range(4,9);
  }
  release(body){
    this.released=body;
    this.look('recover',Infinity);
  }
  update(frame,controller,eye){
    const {t,grab,fallen,left,right,velocity,tilt,support}=frame;
    const unstable=fallen||support==='Autre appui'||tilt>.32||controller.intent.action==='recover';
    const moving=controller.memory.gait||controller.memory.swing;
    this.busy=!!(grab||unstable||moving||this.released);
    if(grab)this.released=null;
    if(unstable||moving||this.released){
      // Attendre le freinage et le retour des deux appuis avant d'examiner
      // la main. Le relevage garde la priorité même s'il dure plusieurs secondes.
      if(this.released&&!unstable&&!moving&&left>30&&right>30&&Math.hypot(...velocity)<.06){
        this.look('release',1.64,{body:this.released,interest:.65});
        this.released=null;
        this.cooldown=t+2;
        this.nextLook=t+this.range(4,12);
      }else if(this.focus.kind!=='recover')this.look('recover',Infinity);
      return;
    }
    const {kind,until}=this.focus;
    if(grab){
      // Le ressort agit aussi lorsque la sollicitation n'a pas été remarquée.
      if(kind!=='held'&&(kind!=='notice'||t>=until))this.look('held',Infinity,{yaw:-.1,pitch:.1});
      return;
    }
    if(controller.contact?.current?.kind==='head'&&!controller.activities?.occupied){
      // Une caresse interrompt le coup d'œil ambiant. Ne pas repartir
      // aussitôt vers la paume voisine entre deux passages sur la joue.
      if(kind!=='idle')this.rest();
      this.nextLook=Math.max(this.nextLook,t+1.6);
      return;
    }
    if(kind==='notice'&&controller.freeToy&&controller.attending){
      this.rest();
      return;
    }
    if(kind==='recover'||kind==='held'){
      this.rest();
      this.nextLook=t+this.range(4,12);
    }else if(t>=until){
      if(kind==='wrist')this.look('visitor',1.58,{tilt:.04});
      // À hauteur d'yeux, une brève hésitation avant de regarder à
      // nouveau le visiteur. En plongée, garder le regard levé.
      else if(kind==='visitor'&&(frame.morphology?.id!=='compact'||eye[2]-frame.xpos[8]<1)){
        this.look('away',1.65,{yaw:.54,pitch:-.12,tilt:-.085});
        this.nextLook=t+this.range(4,12);
      }else this.rest();
    }else if(t>=this.nextLook)this.glance();
  }
  blink(sleepy=0){
    const since=(this.time-this.nextBlink)/(1+sleepy*1.12);
    if(since<0)return 1;
    if(since<.18)return ease(since<.07?1-since/.07:(since-.07)/.11);
    const again=sleepy<.42&&!this.double&&this.random()<.14;
    this.double=again;
    this.nextBlink=this.time+(again?.13:this.range(2,5.9));
    return 1;
  }
  sample(frame,controller,eye){
    const {t,expression:e,xpos}=frame;
    const dt=t-this.time;
    this.time=t;
    this.update(frame,controller,eye);
    const f=this.focus,age=t-f.since;
    const activity=controller.activities?.occupied?controller.activities.current:null;
    const recovering=f.kind==='recover'&&!controller.route&&!activity?.navigation;
    // Entre deux gestes, le compagnon retrouve le regard du visiteur.
    const companion=frame.morphology?.id==='compact';
    let visitor=f.kind==='visitor'||f.subject==='visitor'||(companion&&f.kind==='idle'),hand=f.body;
    let {yaw,pitch}=f;
    const action=controller.gesture,contact=controller.contact?.current;
    const busy=recovering||frame.grab||contact?.kind!=='toy'&&(f.kind==='release'||f.kind==='notice');
    // Une intention peut détourner le regard en cours. Les appuis et les
    // mains en train de reprendre l'équilibre gardent la priorité.
    const invitation=this.invitation=!activity&&!busy?invitationLook(controller):null;
    const inviting=!invitation&&!activity&&!busy&&['invite','rally','return'].includes(controller.reaction?.kind)&&
      t-controller.reaction.at>.58&&t-controller.reaction.at<2.8&&!contact;
    const ball=!busy&&!inviting&&!invitation&&(activity?!!activity.target?.hand:controller.attending);
    if(inviting){visitor=true;hand=null}
    if(contact?.replied&&!contact.moved&&!recovering){
      visitor=true;
      hand=null;
    }
    if(!busy&&!ball&&!inviting&&controller.life){
      if(controller.resting||action?.kind==='guard'){
        visitor=false;hand=null;
        yaw=action?.kind==='guard'?.36:-.18;
        pitch=action?.kind==='guard'?.26:.48;
      }else if(action?.kind==='wake'||action?.kind==='company'&&t-action.since<1.6){
        visitor=true;hand=null;
      }else if(action?.body||contact?.kind==='hand'){
        const study=action?.kind==='echo'||action?.kind==='offer'&&t-action.since<.95;
        hand=study?action.body:contact?.body;
        visitor=!hand;
      }else if(contact||action?.kind==='bow'||t-controller.reaction?.at<1.6){
        visitor=true;hand=null;
      }
    }
    // Au début d'une invitation, désigner la cible du regard puis
    // chercher les yeux du visiteur. La main reste libre de répondre.
    let subject;
    if(invitation){
      subject=invitation.point;
      hand=invitation.body;
      visitor=invitation.subject==='visitor';
    }
    if(activity&&!recovering&&!frame.grab&&!ball){
      const {target,look,age}=activity;
      hand=null;
      visitor=true;
      if(look&&t<look.until)hand=look.body;
      else if(activity.navigation)subject=[...activity.navigation.point,0];
      else if(target?.placing)subject=[...target.cursor,0];
      else if(showTarget(activity)){
        if(target?.body===0&&!controller.freeToy)subject=controller.ball.point;
        else if(target?.body>2&&(activity.stage!=='five'||age<1.2))hand=target.body;
      }
      if(subject||hand)visitor=false;
    }
    if(recovering){
      yaw=clamp(e.yaw-e.glance,-.68,.68);
      pitch=e.pitch;
    }else if(subject){
      [yaw,pitch]=direction(frame,subject);
      pitch=Math.min(.65,pitch);
    }else if(ball){
      visitor=false;hand=null;
      [yaw,pitch]=direction(frame,(controller.toy??controller.ball).point);
    }else if(visitor||hand){
      [yaw,pitch]=direction(frame,visitor?eye:xpos.subarray(3*hand,3*hand+3));
      // Près de la verticale, un faible écart latéral de la main ferait
      // pivoter toute la tête. Garder les pupilles visibles de trois quarts
      // en partageant le regard vers le bas entre les yeux et la nuque.
      if(hand&&pitch>.45){
        const facing=clamp(direction(frame,eye)[0],-.55,.55);
        yaw+=.56*ease((pitch-.45)/.48)*(facing-yaw);
        pitch=Math.min(.68,pitch);
      }
    }else if(f.scan){
      const arc=f.scan*ease((age-.37)/(f.until-f.since-.37));
      yaw+=arc;
      pitch+=arc*(f.subject==='light'?.39:-.23);
    }

    // Les yeux saccadent d'abord. La tête rattrape le regard, ce qui
    // recentre naturellement les pupilles sans un deuxième geste programmé.
    // Quand il suivait un jouet du regard, ne pas ramener brutalement
    // le front face au visiteur sous sa main immobile. Les yeux réagissent
    // d'abord, puis la nuque cède un peu. La caresse reste libre de l'incliner.
    const held=companion&&!busy&&!activity&&contact?.kind==='head';
    if(!held)this.underHand=null;
    else if(this.underHand?.since!==contact.begin){
      this.underHand={since:contact.begin,turn:this.turn,nod:this.nod};
    }
    const delay=recovering?0:.115;
    const neckDt=clamp((held?Math.min(age,t-contact.begin):age)-delay,0,dt);
    const easing=!busy&&t-controller.contact?.recent?.end<.42;
    const tau=held?.29:easing?.22:visitor?.11:.165;
    const head=(key,target)=>{
      const start=this.underHand?.[key];
      if(start!=null)target=start+clamp(target-start,-.22,.22);
      return this[key]=follow(this[key]??target,target,neckDt,tau);
    };
    const eyes=(key,target)=>this[key]=follow(this[key]??target,clamp(target,-1,1),dt,.028);
    // Partager le suivi des jouets bas ou éloignés entre les pupilles
    // et la nuque. Même de trois quarts, les deux yeux restent lisibles.
    const tracking=ball&&controller.freeToy||invitation?.subject==='firefly'||invitation?.subject==='toy';
    let heading=yaw*(visitor?.86:hand?.68:.75);
    // Garder les paupières visibles derrière la patte tendue. Pendant
    // une proposition, les pupilles parcourent l'essentiel du trajet.
    const glance=hand&&companion&&activity?.state==='invitation';
    if(glance)heading+=.68*(.86*direction(frame,eye)[0]-heading);
    if(tracking){
      const facing=direction(frame,eye)[0];
      heading=facing+clamp(heading-facing,-.92,.92);
    }
    const turn=head('turn',heading);
    // La tête souple amortit la rotation du cou. Partager le supplément
    // de hauteur entre le menton et les pupilles quand le téléphone est haut.
    const up=companion&&visitor&&!ball&&!recovering?ease((-pitch-.12)/.32):0;
    const nod=head('nod',tracking?Math.min(.57,.84*pitch):pitch*(glance?.45:hand?.76:.92)-.085*up);
    const tilt=head('tilt',recovering?e.tilt:(invitation||tracking?0:f.tilt)-.1*turn);
    // Petites reprises de fixation, sans entraîner la tête à chaque fois.
    // Tirer une destination, jamais du bruit à la fréquence de l'écran.
    if(f.kind==='idle'&&!invitation&&!tracking){
      if(t>=this.fixation.until)this.fixation={
        until:t+this.range(1.2,3.7),yaw:this.range(-.09,.09),pitch:this.range(-.046,.046)
      };
      yaw+=this.fixation.yaw;
      pitch+=this.fixation.pitch;
    }
    const gaze=eyes('gaze',(yaw-turn)/.32);
    const liftEyes=eyes('liftEyes',(nod-pitch)/.26+.65*up);
    const curious=invitation||activity?.ritual||activity?.state==='invitation'||action?.kind==='echo';
    const interest=this.interest=follow(this.interest??0,ball?.96:curious?.85:f.interest??0,dt,.21);
    const free=e.available;
    const idle=!recovering&&!frame.grab;
    const sleepy=controller.resting?1:clamp((.36-(controller.life?.traits.energy??1))/.29,0,1);
    const expression={
      ...e,interest,eyeContact:0,turn:turn*free,nod:free*(nod+(idle?.28*(e.pitch-.14):0)),
      tilt:free*(tilt-.45*e.roll-.08*e.weight),gaze:gaze*free,liftEyes:liftEyes*free,
      open:this.blink(sleepy)*clamp(1+.1*interest-.55*e.relief+.33*e.surprise,.24,1.15)*(.26+.74*free),
      worry:idle?.16+.32*interest+.14*Math.abs(tilt):e.worry,
      twist:e.twist+(idle?.085*turn:0),
      lean:e.lean+(idle?.035*nod*interest:0),
    };
    if(controller.life)this.feeling(expression,controller,dt,idle);
    // Torsion légère de la paume libre. Pas de geste si la main est
    // tenue, près du sol, ou susceptible de servir de point d'appui.
    let wrist=null;
    const showing=controller.activities?.lowering??activity?.motion;
    if(invitation?.subject==='firefly'){
      const body=action.body,age=t-action.since;
      const open=ease((age-2.44)/1.44)*ease((9.35-age)/1.65)*ease((xpos[3*body+2]-.72)/.18);
      wrist={body,angle:(body===13?.36:-.36)*open,open};
    }else if(showing?.high&&idle){
      const body=showing.body;
      const z=xpos[body*3+2];
      const open=ease(frame.morphology?.id==='compact'?(z-.85)/.236:(z-1.08)/.31);
      // Présenter la paume au visiteur même si le dernier échange de
      // balle a déplacé le point de vue de l'autre côté du mannequin.
      const [a,b]=controller.memory.frame??[1,0];
      const x=eye[0]-xpos[3],y=eye[1]-xpos[4];
      const facing=Math.atan2(a*y-b*x,a*x+b*y);
      wrist={body,angle:clamp(facing+(body===13?.36:-.36),-1,1)*open,open};
    }else if((hand===13||hand===16)&&hand===f.body&&idle&&xpos[hand*3+2]>.23){
      const duration=f.until-f.since;
      const amount=f.kind==='wrist'?.17:f.kind==='release'?.43:.22*interest;
      const angle=amount*ease((age-.15)/.48)*ease((duration-age)/.57);
      wrist={body:hand,angle:hand===13?angle:-angle};
    }
    return {...frame,expression,wrist};
  }
  feeling(e,c,dt,idle){
    const t=c.life.traits,g=c.contact.current;
    const changed=c.reaction&&this.time-c.reaction.at<.55;
    const touch=idle&&(g?.kind==='head'?g.touch:!g&&c.contact.recent);
    const response=touchResponse(touch,this.time,c);
    const handshake=g?.replied&&!g.moved;
    const gentle=g?.kind==='hand'&&!g.moved&&!c.wary&&g.impulse>.03&&this.time-g.begin>.35;
    const alert=changed&&['startle','fall','impact'].includes(c.reaction.kind)||g?.peak>48;
    const move=(key,target,tau)=>this[key]=follow(this[key]??target,target,dt,tau);
    const safe=e.available;
    const comfort=response?.warmth??(gentle?.34:0);
    const easeIn=move('comfort',comfort,comfort?.083:.26)*safe;
    const heavy=move('tired',c.resting?1:clamp((.36-t.energy)*1.5,0,.49),.43)*safe;
    const alarm=move('alarm',alert?1:Math.max(t.alarm,.56-t.trust),.075);
    const pat=c.activities?.patReaction;
    const playful=pat?.kind==='playful'&&this.time-pat.at<.85&&(c.activities.pats?.length??0)<3;
    const shared=changed&&['success','bounce','rocked','steady'].includes(c.reaction.kind);
    const confidence=c.life.relationship.confidence;
    const joy=move('joy',clamp(1.7*(t.joy-.36)+.14*confidence+.74*easeIn-.95*alarm+
      (handshake||shared?.64:playful?.31:0)-.86*(response?.defend??0),-1,1),.2);
    e.joy=joy;
    e.tired=heavy;
    e.alarm=alarm;
    e.comfort=easeIn;
    e.surprise=Math.max(e.surprise*(g?.kind==='hand'?.55:1),alert?.96:.32*alarm);
    e.worry=clamp(e.worry+.75*alarm-.41*Math.max(0,joy),0,1);
    e.open*=clamp(1-1.24*easeIn-.93*heavy+.2*alarm-.15*Math.max(0,joy),.025,1.14);
    if(idle){
      const bend=(name,tau=.092)=>move('touch'+name,response?.[name]??0,tau)*safe;
      const defend=bend('defend');
      e.open*=1-.88*(response?.blink??0)-.11*defend;
      e.worry=clamp(e.worry+.62*defend,0,1);
      e.tilt=e.tilt*(1-.82*easeIn)+bend('tilt')-.08*heavy;
      e.turn+=bend('turn');
      e.nod+=bend('nod',.06);
      const curiosity=bend('curious',.035);
      e.gaze=clamp(e.gaze*(1-.88*curiosity)+bend('gaze',.032),-1,1);
      e.liftEyes=clamp(e.liftEyes+.82*curiosity,-1,1);
      e.nuzzle=bend('lean')-.85*defend;
      e.anticipation=clamp((e.anticipation??0)+bend('perk',.058),0,1);
      if(response?.twitch){
        e.feelerSide=response.side;
        e.twitch=response.twitch*safe;
      }
      const ask=this.invitation;
      if(ask){
        const k=safe*ask.amount;
        if(ask.side){
          e.tilt-=ask.side*.216*k;
          e.turn-=ask.side*.186*k;
          e.nuzzle+=.45*k;
          e.comfort+=.23*k;
          e.open*=1-.24*k;
          e.joy+=.18*k;
        }else if(ask.perch){
          e.open*=1-.16*k*ask.perch;
          e.joy+=.23*k*ask.perch;
          e.tilt+=(ask.body===13?.08:-.08)*k*ask.perch;
        }
        e.anticipation=clamp(e.anticipation+.24*k,0,1);
      }
      e.nod+=-.15*easeIn+.21*heavy+.085*alarm+.035*(1-confidence);
      e.chest*=1+.5*alarm-.36*heavy;
    }
    // Les deux paumes visibles sont aussi les points de contact de la
    // balle. Leur position vient toujours du modèle, même à bras libres.
    e.rightFree=e.leftFree=0;
  }
}
