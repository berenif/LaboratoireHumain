import {PullDrive} from './pull-gait.js';
import {origin} from './recovery.js';
import {limbPoint,measureLimb,takeLimb} from './presence-limbs.js';
import {contactPose} from './contact-feedback.js';
import {armCues} from './presence-field.js';
import {headTarget,keyStroke,locateTouch,moveTouch,pullsFace,startTouch,tapVariant,touchMode,trackBand} from './presence-touch.js';
import {StrokeField} from './companion-brush.js';
import {toyDrag} from './presence-toy.js';
import {followLight} from './presence-curiosity.js';

// Conserver le repère du geste même si la caméra suit ensuite plusieurs
// mètres de marche. Seule la consigne de déplacement est bornée. PullDrive
// transporte le ressort et AdaptiveBalance choisit la réponse à chaque pas.
export function pullHand(p,body,right,destination){
  const point=origin(p,body);
  p.beginGrab(body,point);
  const drive=new PullDrive(p,point);
  const still=[0,0],start=p.data.time;
  let height=0,lifting=false,lowering=false;
  return {
    move(dx,dz){
      if(destination){
        // Une cible dans l'axe du regard peut imposer un glissement
        // presque vertical à l'écran. Sa longueur règle alors la marche.
        dx=Math.hypot(dx,dz);
        dz=0;
      }
      // 22 cm correspondent à une allure d'environ 0,66 m/s, sans course.
      const vertical=Math.abs(dz)>Math.abs(dx);
      lifting=vertical&&dz>.035;
      lowering=vertical&&dz<-.035;
      const distance=Math.min(vertical?.075:.22,Math.abs(dx)*.68)*Math.sign(dx);
      height=Math.abs(distance)>=.08?clamp(dz,.022):Math.max(-.17,Math.min(.39,dz));
      // Si la paume était déjà tendue, accompagner son retour à hauteur
      // de repos avant de demander une flexion des jambes. La traction
      // reste limitée à chaque pas, quelle que soit la pose de départ.
      if(lowering)height-=Math.max(0,point[2]-.107-.603*(p.morphology?.spine??1))*Math.min(1,(-dz-.035)/.085);
      drive.point=[point[0]+right[0]*distance,point[1]+right[1]*distance,drive.point[2]];
    },
    step(){
      if(destination){
        const com=p.data.subtree_com;
        const x=destination[0]-com[3],y=destination[1]-com[4];
        const radius=Math.hypot(x,y);
        const reach=Math.hypot(drive.point[0]-point[0],drive.point[1]-point[1]);
        if(reach>=.08){
          const gain=radius<.135?0:Math.min(reach,.082+radius*.12)/radius;
          drive.point=[point[0]+x*gain,point[1]+y*gain,drive.point[2]];
        }
      }
      // Sur un petit geste, laisser HandIntent lire la direction de la
      // force et allonger le bras. Puis demander la station avant que
      // le recul du ressort puisse guider les pas dans le sens opposé.
      drive.point[2]+=clamp(point[2]+height-drive.point[2],1.2*p.dt);
      if(p.grab.pace===still)delete p.grab.pace;
      drive.step(p);
      if(lowering&&!p.grab.pace){
        const q=origin(p,body);
        p.moveGrab([q[0],q[1],q[2]+clamp(p.grab.target[2]-q[2],.155)]);
        delete p.grab.lift;
      }else if(lifting&&!p.grab.pace){
        // En montée, le coude amène naturellement la paume vers nous.
        // Laisser coulisser l'attache en profondeur et borner l'allongement
        // vertical du ressort, y compris si le pointeur saute d'une image.
        const q=origin(p,body),t=p.grab.target;
        const side=clamp((t[0]-q[0])*right[0]+(t[1]-q[1])*right[1],.085);
        p.grab.lift=t[2];
        p.moveGrab([q[0]+side*right[0],q[1]+side*right[1],q[2]+clamp(t[2]-q[2],.105)]);
      }else delete p.grab.lift;
      if(p.data.time-start>.25)p.grab.pace??=still;
    }
  };
}

// La silhouette visible s'étend de la paume au bout des doigts. La prise
// physique, elle, est toujours le centre de la sphère MuJoCo correspondante.
function nearest(hands,x,y,touch){
  let best;
  for(const hand of hands){
    const {tip,scale}=hand;
    const dx=tip.x-hand.x,dy=tip.y-hand.y;
    const u=((x-hand.x)*dx+(y-hand.y)*dy)/(dx*dx+dy*dy||1);
    const k=Math.max(0,Math.min(1,u));
    const distance=Math.hypot(x-hand.x-k*dx,y-hand.y-k*dy);
    // The compact digits curl over the pad. Their full radius belongs
    // around the pad's centre and tapers towards the tips. Keep a miss
    // just outside the pad as an invitation to look, never a spring.
    const center=Math.hypot(x-hand.x,y-hand.y);
    const hit=hand.reach>.06?
      center<=Math.max(touch?12:9,hand.reach*scale+1)||distance<=Math.max(touch?8:7,.046*scale):
      distance<=Math.max(touch?17:9,.052*scale+(touch?5:2));
    if(distance<=Math.max(touch?50:34,.165*scale)&&
      (!best||distance<best.distance||distance===best.distance&&hand.depth<best.depth)){
      best={...hand,distance,hit};
    }
  }
  return best;
}

const clamp=(v,max)=>Math.max(-max,Math.min(max,v));
function armAngles(p,body){
  const i=body===13?15:18;
  return [0,1,2].map(j=>p.data.qpos[p.joints[i+j].q]);
}

// Une prise et un toucher sont deux contraintes différentes. Le premier
// utilise PullDrive. Le second exerce une pression bornée sur le segment,
// sans pouvoir tirer la tête ou accrocher le tronc pendant la marche.
export class PresenceContact {
  constructor(controller){
    this.controller=controller;
    this.p=controller.p;
  }
  // Ne pas confondre l'effort du visiteur avec une frappe, un salut du
  // mannequin ou la fin d'un appui que le solveur intègre encore.
  get feedback(){
    const g=this.current;
    if(!g||g.ended)return null;
    const toy=this.controller.toy??this.controller.ball,{kind,body}=g;
    let load=g.load.force;
    if(kind==='ball'||kind==='toy'){
      if(!toy.target)return null;
      load=toy.userForce;
    }else if(kind==='hand'||g.limb){
      if(g.pull&&this.p.grab?.body!==body)return null;
      const f=this.p.data.xfrc_applied;
      load=g.pull&&(g.moved||g.dx||g.dz)&&this.p.lastForce?
        [0,1,2].map(i=>f[6*body+i]-(toy.onGrab?.[i]??0)):null;
    }
    const feedback={kind,body,load:load??[0,0,0]};
    if(kind==='toy')feedback.part=g.part;
    if(body&&this.p.morphology?.id==='compact'){
      feedback.pose=g.touch?.region==='antenna'?'touch':contactPose(g,this.p.data.time-g.begin);
      feedback.motion={dx:g.dx,dz:g.dz};
      if(g.touch?.localized)feedback.location=g.touch;
      if(g.limb||kind==='shoulder')feedback.fraction=g.fraction;
    }
    return feedback;
  }
  begin(kind,body,{u,back},fraction=.55,location){
    if(kind==='ball'&&this.controller.freeToy||kind==='toy'&&(!this.controller.freeToy||this.controller.activities.suspendsToy))return;
    const previous=this.current;
    // Deux tapes très rapprochées ne se chevauchent pas. Finaliser la
    // première avec l'impulsion déjà mesurée, même avant les 120 ms.
    if(previous)this.end(!previous.ended&&!previous.until,true);
    const {p,controller:c}=this;
    this.finishWalk();
    const action=c.gesture;
    if(kind!=='head')c.activities?.dropRest?.();
    else if(action?.body===13||action?.body===16)
      c.activities.restPaw(action.body,armAngles(p,action.body));
    c.interruptLeisure?.();
    const start=kind==='toy'?c.toy.hold(location):kind==='ball'?[...c.ball.point]:
      body>=5?limbPoint(p,body,fraction):origin(p,body);
    const g=this.current={kind,body,fraction,u,back,start,scale:c.scale??1,begin:p.data.time,steps:c.stepsTaken,height:p.data.subtree_com[5],
      dx:0,dz:0,impulse:0,peak:0,lift:0,load:{body,force:[0,0,0]}};
    this.recent=null;
    if(kind==='toy'){
      g.toy=c.toy;
      g.part=location?.part;
      g.center=[...(c.toy.pivot??c.toy.point)];
      c.activities.breakSequence();
      c.strike=null;
      c.gesture=null;
      if(c.activities.current)c.activities.clear();
      return;
    }
    if(body)g.touch=startTouch(g,location);
    if(kind==='hand'){
      g.initialArm=armAngles(p,body);
      g.five=c.activities?.highFive(body);
    }else if(kind==='ball')c.ball.hold();
    else if(body>=5){
      g.other=armAngles(p,body<14?16:13);
      if(kind!=='shoulder')takeLimb(c,g);
    }
    c.activities?.begin(g);
  }
  move(dx,dz,location,previous){
    const g=this.current;
    if(!g||g.ended||!Number.isFinite(dx)||!Number.isFinite(dz))return;
    if(g.touch){
      const t=g.touch;
      location??={region:t.region,side:t.side,point:[0,dx,dz]};
      if(moveTouch(t,location,this.p.data.time,previous)&&t.localized)
        (this.field??=new StrokeField()).stroke(t);
    }
    g.dx=dx;g.dz=dz;
    if(Math.hypot(dx,dz)>.028)g.moved=true;
    if(g.kind==='toy'){
      toyDrag(g);
      return;
    }
    // Seul le mouvement peut inverser le pli du poignet. Conserver ce
    // choix à l'entrée, puis lire la durée dans feedback pour la pose.
    if(this.p.morphology?.id==='compact')g.pose=contactPose(g,this.p.data.time-g.begin);
    if(g.kind==='ball'){
      g.travel=Math.max(g.travel??0,Math.abs(dx));
      const gain=Math.min(1,.92/Math.hypot(dx,dz));
      this.controller.ball.target=g.start.map((x,k)=>x+gain*(k===2?dz:g.u[k]*dx));
    }else if(g.kind==='hand'){
      g.pull??=pullHand(this.p,g.body,g.u,this.controller.activities?.guidance);
      // Une traction dans le sens opposé au repère n'ordonne pas un
      // départ automatique. L'effort reprend si la main change de sens.
      g.away=g.towards&&dx*g.towards[0]+dz*g.towards[1]<-.45*Math.hypot(dx,dz);
      if(g.away)g.pull.move(0,0);
      else g.pull.move(dx,dz);
    }else if(g.limb||g.kind==='shoulder'&&g.moved){
      if(!g.limb)takeLimb(this.controller,g);
      g.pull.point=g.start.map((v,k)=>v+(k===2?dz:g.u[k]*dx));
    }
  }
  // Même un tap entre deux images dure plusieurs pas du solveur. Une
  // annulation, en revanche, coupe immédiatement tout effort en attente.
  end(cancel=false,immediate=false){
    const g=this.current;
    if(!g)return;
    const {p,controller:c}=this;
    if(g.kind==='toy'){
      this.current=null;
      g.toy.release();
      // Une prise peut durer plus longtemps que le délai de repos prévu.
      // Laisser passer la trajectoire de retour avant un salut spontané.
      c.lastInput=p.data.time;
      c.next=Math.max(c.next,c.lastInput+5.4);
      if(!cancel&&!p.fallen){
        if(!g.moved&&!g.keys&&p.data.time-g.begin<=.29)g.toy.tap(g.u);
        g.toy.lastTouch=c.lastInput;
      }
      return;
    }
    if(g.touch){
      g.touch.released=true;
      g.touch.cancelled=cancel||!!p.fallen;
    }
    if(g.pull)p.release();
    else if(g.kind==='ball')c.ball.release();
    else if(!cancel&&!immediate&&p.data.time-g.begin<.12){
      g.ended=true;
      return;
    }
    this.current=null;
    if(cancel||p.fallen){c.activities?.breakSequence?.();return}
    g.duration=p.data.time-g.begin;
    if(g.touch)g.touch.duration=g.duration;
    if(g.raised&&g.pull)g.pull.balance=true;
    // Un événement par contact physique, avant regroupement dans le carnet.
    c.activities?.contact(g);
    const {body,peak,impulse,arm}=g;
    if(g.kind==='head'&&impulse>.04){
      const touch=g.touch,mode=touchMode(touch,p.data.time);
      if(mode==='tap'&&!g.excess)this.variation=tapVariant(c,this.variation);
      this.recent={...touch,mode,end:p.data.time,excess:!!g.excess,variation:this.variation};
    }
    if(g.limb||g.kind==='shoulder'){
      if(peak>45)c.experience('startle');
      return;
    }
    if(g.kind==='ball'){
      if(g.travel>.055&&g.excursion>.055){
        c.ball.lastTouch=p.data.time;
        c.experience('swing');
      }
    }else if(g.kind==='hand'){
      // Seuls les pas terminés main dans la main appartiennent à cette
      // prise. Les pas suivants vers un repère sont autonomes.
      if(g.guideFrom){
        if(g.guidedSteps)c.experience('walk',{body,steps:g.guidedSteps});
      }else if(g.guided)this.walk={body,start:g.steps,released:p.data.time};
      else if(impulse>.04&&g.lift>.075*g.scale&&arm)c.experience('lift',{body,arm,tempo:g.tempo});
      else if(impulse>.04&&g.bent)c.experience('bend',{body});
      else if(g.replied)c.experience('handshake',{body,soothing:g.soothing});
      else if(impulse>.04)c.experience(peak>38?'startle':'palm',{body,soothing:g.soothing});
    }else if(impulse>.04){
      if(g.kind==='head')c.experience(g.excess?'startle':'stroke',{soothing:g.soothing});
      else if(!g.soft)c.experience(peak>56||impulse>6?'startle':'push');
    }
  }
  finishWalk(){
    if(!this.walk)return;
    const {body,start}=this.walk,c=this.controller;
    this.walk=null;
    const steps=c.stepsTaken-start;
    if(steps>0)c.experience('walk',{body,steps});
    else c.experience('palm',{body});
  }
  before(){
    const g=this.current;
    if(!g)return;
    const {p}=this,{kind,u,back,dx,dz,load}=g;
    const now=p.data.time,age=now-g.begin;
    if(g.brush){
      const target=keyStroke(g,now);
      if(target&&moveTouch(g.touch,target,now))
        (this.field??=new StrokeField()).stroke(g.touch);
    }
    if(g.until&&now>=g.until){this.end();return}
    if(g.ended&&age>=.12){this.end();return}
    if(kind==='ball')return;
    if(p.fallen){this.end(true);return}
    if(kind==='toy'){
      const keys=g.keys;
      if(keys){
        const x=+keys.has('ArrowRight')-keys.has('ArrowLeft'),z=+keys.has('ArrowUp')-keys.has('ArrowDown');
        if(x||z)this.move(clamp(dx+1.6*x*p.dt,2),clamp(dz+1.1*z*p.dt,1.42));
      }
      return;
    }
    if(g.limb){g.pull.step(p);return}
    if(kind==='hand'){
      if(!g.ended&&!g.pull&&age>=.24)this.move(0,0);
      if(g.pull){g.pull.step();return}
    }

    // Ressort tangentiel mesuré par rapport au corps, et pression normale.
    // La main glisse sur le crâne. Sur le torse, elle perd le contact au
    // bout d'une poussée, même si le pointeur reste enfoncé.
    const head=kind==='head',palm=kind==='hand',shoulder=kind==='shoulder';
    const soft=g.soft=kind==='torso'&&this.controller.activities?.gentlePressure&&Math.abs(dx)<.185;
    if(head&&!g.touch.localized&&Math.hypot(dx,dz)>.21||!head&&!palm&&(soft?age>1.1:age>.38||g.impulse>=10)){
      this.end();return;
    }
    const pos=p.data.xpos,k=3*g.body,dt=p.dt;
    const along=(pos[k]-g.start[0])*u[0]+(pos[k+1]-g.start[1])*u[1];
    const rate=(along-(g.previous??along))/dt;
    g.previous=along;
    const tangent=palm?0:head?clamp(34*(dx-along)-1.4*rate,2.4):
      soft?clamp(170*(dx-along)-7*rate,16):clamp(380*(dx-along)-9*rate,92);
    const vertical=head?clamp(24*dz,2.4)-3.4:palm?1:clamp(190*dz,25);
    const normal=head?1.1:shoulder?6:soft?2:palm?2+(g.five?12:6)*Math.max(0,clamp((.15-age)/.03,1)):17;
    const ramp=Math.min(1,(age+dt)/.027);
    for(let i=0;i<3;i++)load.force[i]=ramp*(tangent*u[i]-normal*back[i]+(i===2?vertical:0));
    load.remaining=dt;
    p.push=load;
  }
  after(){
    // Compter aussi la fin du pas engagé et le freinage après le lâcher.
    const {controller:c,p}=this;
    if(this.recent&&p.data.time-this.recent.end>1.5)this.recent=null;
    if(this.walk){
      if(p.fallen)this.walk=null;
      else if(!c.memory.gait&&!c.memory.swing&&!c.intent.recovering||p.data.time-this.walk.released>4)
        this.finishWalk();
    }
    const g=this.current;
    if(!g)return;
    if(g.kind==='toy')return;
    if(g.kind==='ball'){
      const d=Math.hypot(c.ball.point[0]-g.start[0],c.ball.point[1]-g.start[1]);
      g.excursion=Math.max(g.excursion??0,d);
      return;
    }
    // La pression mesurée exclut toute réaction d'objet sur ce segment.
    const f=g.load.force;
    const force=g.pull?p.lastForce:Math.hypot(f[0],f[1],f[2]);
    if(g.touch){
      g.touch.duration=p.data.time-g.begin;
      g.touch.force=force;
    }
    const dt=p.dt;
    g.impulse+=force*dt;
    g.peak=Math.max(g.peak,force);
    if(g.limb){measureLimb(c,g);return}
    if(g.kind==='torso'){
      const [x,y]=c.memory.frame??[1,0];
      g.lateral=(g.lateral??0)+(x*g.load.force[1]-y*g.load.force[0])*dt;
    }
    // Sa paume doit avoir soulevé la nôtre contre la tension du ressort.
    // L'intention seule ne suffit pas pour inscrire une poignée de main.
    if(g.pull&&!g.moved&&g.offered!==undefined&&p.data.xfrc_applied[6*g.body+2]-(c.toy.onGrab?.[2]??0)<-1.6&&
      p.data.xpos[3*g.body+2]-g.offered>.024)g.replied=true;
    if(g.pull&&c.memory.gait?.demand>.08&&c.intent.action==='follow')g.guided=true;
    if(c.intent.action==='crouch'&&g.height-p.data.subtree_com[5]>.035*g.scale)g.bent=true;
    if(!g.pull||c.memory.gait||g.dz<.075*g.scale)return;
    // Apprendre les angles effectivement atteints, jamais la trajectoire
    // du pointeur. Le solveur tentera de retrouver cette pose plus tard.
    const lift=p.data.xpos[3*g.body+2]-g.start[2];
    if(lift<=g.lift)return;
    // Estimer le rythme sur la partie montante, en ignorant le temps
    // passé à tenir la main immobile au sommet.
    g.rising??=p.data.time;
    if(!g.mark||lift>g.mark+.015){
      g.mark=lift;
      g.tempo=p.data.time-g.rising;
    }
    g.lift=lift;
    g.arm=armAngles(p,g.body);
  }
}

function onHoop(hoop,x,y){
  if(!hoop?.handle)return false;
  return Math.hypot(x-hoop.handle.x,y-hoop.handle.y)<=22||
    Math.hypot(x-hoop.x,y-hoop.y)<hoop.radius+12;
}

function toyHit(scene,x,y,touch,hand){
  let best,score=Infinity;
  for(const area of scene.toy.parts){
    const r=area.radius;
    const distance=Math.hypot(x-area.x,y-area.y);
    if(distance>Math.max(touch?22:12,r+3))continue;
    const depth=area.depth-Math.sqrt(Math.max(0,r*r-distance*distance))/area.scale;
    if(hand?.hit&&hand.distance<=hand.reach*hand.scale&&
       (distance>r||hand.depth-hand.reach<depth))continue;
    const priority=depth+Math.max(0,distance-r);
    if(priority<score){
      score=priority;
      best=area;
    }
  }
  return best&&{...best,kind:'toy',body:0};
}

// Repérer le point saisi sur la surface physique sous le pointeur. Le
// décalage graphique ne change jamais le bras de levier du culbuto.
function grip(scene,toy,hit,x,y){
  const {part,radius:r}=hit;
  const offset=clamp((x-hit.x)/r,1);
  if(toy.kind==='balloon')return {part,offset};
  const sphere=toy.spheres[part];
  const up=clamp((hit.y-y)/r,Math.sqrt(Math.max(0,1-offset*offset)));
  const front=Math.sqrt(Math.max(0,1-up*up-offset*offset));
  const point=sphere.point.map((v,k)=>v+sphere.radius*(offset*scene.u[k]+up*scene.v[k]+front*scene.back[k]));
  // En plongée le ventre recouvre le centre du socle à l'écran. Faire
  // glisser celui-ci sans changer le vrai point d'application de la force.
  const foot=scene.toy.parts[0];
  const base=part===0||part===1&&(point[2]<toy.radius+.07||
    Math.hypot(x-foot.x,y-foot.y)<.82*foot.radius);
  return {point,part:base?0:part,offset,base};
}

export function hitTest(scene,x,y,touch){
  for(const cue of armCues(scene)){
    if(Math.hypot(x-cue.x,y-cue.y)<=Math.max(touch?22:0,cue.radius+3)){
      return {...cue.part,k:cue.k,fraction:cue.fraction};
    }
  }
  const hand=nearest(scene.hands,x,y,touch);
  if(scene.toy){
    const toy=toyHit(scene,x,y,touch,hand);
    if(toy)return toy;
  }
  const ball=scene.ball;
  const gap=ball?Math.hypot(x-ball.x,y-ball.y)-ball.radius:Infinity;
  if(ball&&gap<=Math.max((touch?22:12)-ball.radius,3)){
    // En paysage court la marge tactile de la balle atteint parfois la
    // paume. Donner priorité à la surface visible sous le doigt. En cas
    // de superposition réelle, choisir celle au premier plan.
    const ballMargin=Math.max(0,gap-1);
    const handMargin=hand?.hit?Math.max(0,hand.distance-(hand.reach??.052)*hand.scale-1):Infinity;
    if(ballMargin<handMargin||ballMargin===handMargin&&ball.depth<hand.depth)
      return {...ball,kind:'ball',body:0};
  }
  // A short forearm, elbow and paw can project to one fingertip on
  // a narrow screen. Honour the highlighted exercise within its ring.
  const goal=scene.activity?.target?.body;
  const elbow=scene.activity?.id==='elbow';
  let selected,outer,face,priority=false,score=Infinity;
  for(const area of [...scene.contacts,...(scene.limbs??[])]){
    const dx=area.tip.x-area.x,dy=area.tip.y-area.y;
    const u=((x-area.x)*dx+(y-area.y)*dy)/(dx*dx+dy*dy||1);
    const k=Math.max(0,Math.min(1,u));
    const distance=Math.hypot(x-area.x-k*dx,y-area.y-k*dy);
    // Let a near miss invite a glance. Only fill untouched areas of
    // the outer contour after checking the hand, the cue and each limb.
    if(area.outer){
      if(!hand&&distance<=area.radius+(touch?4:1)&&(!outer||distance<outer.distance)){
        outer={...area,k,distance};
      }
      continue;
    }
    const radius=Math.max(touch?14:7,area.radius+(touch?6:1));
    if(distance>radius)continue;
    // Vue de haut après une marche, la cuisse peut se projeter derrière
    // les yeux ou la joue. Tester la surface réelle, sans sa marge tactile.
    if(area.kind==='head'&&distance<=area.radius&&(!face||area.depth<face.depth))
      face=area;
    const target=area.body===goal&&area.kind!==(elbow?'shoulder':'upper');
    const merit=distance/radius+.12*(area.depth-5)-(target?2:0);
    if(merit<score){
      selected={...area,k,fraction:area.from==null?undefined:area.from+(area.to-area.from)*k};
      score=merit;
      priority=target;
    }
  }
  if(hand?.hit&&!priority)return {...hand,kind:'hand'};
  if(!priority&&face&&selected?.kind==='thigh'&&face.depth<selected.depth)return {...face,k:0};
  if(!selected&&touch&&!scene.activity&&scene.recentHands?.length){
    for(const entry of scene.recentHands){
      const recent=nearest(entry.hands,x,y,true);
      if(!recent?.hit)continue;
      const now=scene.hands.find(h=>h.body===recent.body);
      if(now&&Math.hypot(now.x-x,now.y-y)<Math.min(56,.18*now.scale))
        return {...now,kind:'hand'};
    }
  }
  return selected??hand??outer;
}

export function presenceInteraction(canvas,scene,{enabled,world,approach,release,flush,signal}){
  let near,active,key,shortcut,hover,discoverUntil;
  function paint(){
    // Seules les commandes encore tenues peuvent fermer le contour. Relire
    // la cible à chaque image, même si le pointeur n'a pas bougé.
    const ready=enabled();
    const live=ready&&(active||key||shortcut)&&world().contact.feedback;
    if(discoverUntil===undefined)discoverUntil=matchMedia('(pointer: coarse)').matches?scene.time+1.65:0;
    const hint=ready&&!live&&hover&&hitTest(scene,hover.x,hover.y,false);
    const movable=ready&&hover&&hint?.kind!=='ball'&&onHoop(scene.hoop,hover.x,hover.y);
    const cursor=active&&live?.pose?'none':active&&(live||active.hoop)?'grabbing':movable?'grab':hint?.kind?
      ['head','torso','shoulder'].includes(hint.kind)?'pointer':'grab':
      ready&&world().activities.current?.target?.placing?'crosshair':'';
    if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor;
    scene.drawFeedback(live,active,hint,ready&&scene.time<discoverUntil);
  }
  function clear(cancel=true){
    const gesture=active;
    const keyboard=key;
    near=active=key=shortcut=hover=scene.armGuide=null;
    canvas.style.cursor='';
    if(scene.pose){
      discoverUntil=0;
      paint();
    }
    const contact=world()?.contact;
    if(!contact)return;
    const g=contact.current;
    if(cancel||gesture||keyboard)contact.end(cancel);
    if(g?.pull)release(g.body);
    if(!gesture)return;
    if(canvas.hasPointerCapture(gesture.id))canvas.releasePointerCapture(gesture.id);
  }
  function locate(e){
    const rect=canvas.getBoundingClientRect();
    const x=e.clientX-rect.left,y=e.clientY-rect.top;
    const hit=hitTest(scene,x,y,e.pointerType!=='mouse');
    if(!hit?.kind&&world().gesture?.light){
      const depth=4.28;
      const point=scene.eye.map((a,i)=>a+depth*((x-scene.cx)/scene.focal*scene.u[i]+
        (scene.cy-y)/scene.focal*scene.v[i]-scene.back[i]));
      followLight(world(),point);
    }
    hover=e.type==='pointermove'&&!e.buttons&&e.pointerType!=='touch'?{x,y}:null;
    const hand=hit?.kind==='toy'||hit?.kind==='head'?null:nearest(scene.hands,x,y,e.pointerType!=='mouse')?.body;
    if(hand&&near!==hand&&!world().gesture?.light)approach(hand);
    near=hand;
    return hit;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||e.button!==0)return;
    world().keyboard=false;
    if(!e.isPrimary||active){clear();return}
    if(key)clear();
    const hit=locate(e);
    scene.armGuide=null;
    const game=world().activities.current,rect=canvas.getBoundingClientRect();
    const x=e.clientX-rect.left,y=e.clientY-rect.top;
    if(game?.target?.placing){
      const point=scene.floorAt(x,y);
      if(point){
        e.preventDefault();
        game.place(point);
        return;
      }
    }
    const hoop=scene.hoop;
    if(game?.target?.movable&&hit?.kind!=='ball'&&onHoop(hoop,x,y)){
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      active={id:e.pointerId,x:e.clientX,y:e.clientY,hoop:game,scale:hoop.scale};
      return;
    }
    discoverUntil=!hit?.kind&&!world().gesture?.light&&e.pointerType==='touch'?scene.time+1.25:0;
    if(!hit?.kind){paint();return}
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    active={id:e.pointerId,x:e.clientX,y:e.clientY,scale:hit.scale,geom:hit.geom,k:hit.k,
      touch:e.pointerType==='touch',pointer:{x:e.clientX,y:e.clientY}};
    const location=hit.kind==='toy'?grip(scene,world().toy,hit,x,y):
      locateTouch(scene,hit.kind,hit.body,x,y,active.touch);
    world().contact.begin(hit.kind,hit.body,scene,hit.fraction,location);
    const hand=world().contact.current;
    if(hand?.guideFrom){
      const goal=scene.project([...world().activities.guidance,0]);
      const distance=Math.hypot(goal.x-x,goal.y-y);
      if(distance>12)hand.towards=[(goal.x-x)/distance,(y-goal.y)/distance];
    }
    shortcut=null;
    paint();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!enabled()||!e.isPrimary)return;
    if(!active){locate(e);return}
    if(e.pointerId!==active.id)return;
    if(!(e.buttons&1)){clear();return}
    const dx=e.clientX-active.x,dy=e.clientY-active.y;
    if(active.hoop){
      active.hoop.adjust(dx/active.scale,-dy/active.scale);
      active.x=e.clientX;
      active.y=e.clientY;
      return;
    }
    if(!active.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?5:2))return;
    const g=world().contact.current;
    if(!g)return;
    let location,previous;
    if(g.touch?.localized){
      const rect=canvas.getBoundingClientRect();
      const x=e.clientX-rect.left,y=e.clientY-rect.top;
      const old=active.pointer;
      location=locateTouch(scene,g.kind,g.body,x,y,active.touch);
      previous=locateTouch(scene,g.kind,g.body,old.x-rect.left,old.y-rect.top,active.touch).point;
      if(g.kind==='head'){
        const dz=-dy/active.scale;
        trackBand(active,g.touch.region,location,dz);
        // Le navigateur peut regrouper la traversée de deux zones dès
        // le premier mouvement. Accepter le passage si le point d'arrivée
        // est encore sur la tête, sans jamais transférer la prise.
        const jump=!active.moved&&Math.hypot(dx,dy)>.21*active.scale;
        const [,side,height]=location.point;
        if(height<-.135||Math.abs(side)>.68||height>.75||
           jump&&(pullsFace(g.touch,dz)||hitTest(scene,x,y,active.touch)?.kind!=='head')){
          world().contact.end();
          paint();
          return;
        }
      }
    }
    active.moved=true;
    active.pointer={x:e.clientX,y:e.clientY};
    active.dx=dx/active.scale;
    world().contact.move(active.dx,-dy/active.scale,location,previous);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>{
      if(!active||active.id!==e.pointerId)return;
      if(event==='pointerup'&&active.moved&&world().contact.current)flush();
      clear(event!=='pointerup');
    });
  }
  canvas.addEventListener('pointerleave',()=>{if(!active)near=hover=null});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',()=>clear());
  window.addEventListener('pagehide',()=>clear());
  window.addEventListener('keyup',e=>{
    if(key==='o'&&e.key.startsWith('Arrow'))world()?.contact.current?.keys?.delete(e.key);
    if(key&&key===e.key.toLowerCase()){flush();clear(false)}
    // Les raccourcis ponctuels terminent leur geste à durée fixe, même
    // après le relâchement de la touche. Seul le repère s'arrête ici.
    if(shortcut===e.key.toLowerCase()){shortcut=null;paint()}
  });
  // Les raccourcis empruntent les mêmes ressorts que le toucher.
  function press(e){
    if(!enabled()||active)return;
    const c=world(),to=c.contact;
    if(key){
      if(key==='o'&&e.key.startsWith('Arrow')&&to.current?.keys){
        const g=to.current;
        g.keys.add(e.key);
        const dx=e.key==='ArrowRight'?.068:e.key==='ArrowLeft'?-.068:0;
        const dz=e.key==='ArrowUp'?.068:e.key==='ArrowDown'?-.068:0;
        to.move(g.dx+dx,g.dz+dz);
        e.preventDefault();
        return;
      }
      if(c.activities.current?.id==='freeze'&&e.key==='Enter'){
        e.preventDefault();
        signal('stop');
      }
      return;
    }
    // Garder les mêmes côtés après un apprentissage. Sa préférence
    // influence les initiatives, jamais le sens d'un raccourci.
    const side=e.shiftKey?16:13;
    const letter=e.key.toLowerCase();
    const game=c.activities.current;
    const cmd=game?.commands.find(item=>item.key.toLowerCase()===letter);
    if(cmd&&!(letter==='enter'&&e.target?.closest?.('button,a'))){
      e.preventDefault();
      c.keyboard=true;
      signal(cmd.action);
      return;
    }
    if(e.key.startsWith('Arrow')&&(game?.target?.placing||game?.target?.movable)){
      const dx=letter==='arrowleft'?-1:letter==='arrowright'?1:0;
      const dz=letter==='arrowup'?1:letter==='arrowdown'?-1:0;
      if(game.target.placing){
        const [u,v]=scene.u;
        game.moveCursor(.11*(dx*u-dz*v),.11*(dx*v+dz*u));
      }else game.adjust(dx*.03,dz*.03);
      e.preventDefault();
      return;
    }
    if(scene.toy&&['o','b','v'].includes(letter)){
      c.keyboard=true;
      if(letter==='v'){
        c.recall();
        e.preventDefault();
        return;
      }
      const {toy}=c,base=letter==='o'&&e.shiftKey&&toy.kind==='wobbler';
      const part=base?0:scene.toy.parts.length-1;
      const offset=e.shiftKey?.62*(toy.pivot?toy.space.side:-1):0;
      to.begin('toy',0,scene,.55,{part,base,point:base?toy.pivot:toy.point,offset});
      if(letter==='b')to.end();
      else{
        key=letter;
        to.current.keys=new Set();
      }
    }else if(['i','k','z','c','t'].includes(letter)){
      c.keyboard=true;
      const region=letter==='i'?'antenna':letter==='k'?'cheek':letter==='z'?'crown':'forehead';
      const stroke=letter==='c'||letter==='k';
      const target=headTarget(region,e.shiftKey?1:-1,stroke?0:.5,scene.pose?.expression);
      to.begin('head',2,scene,undefined,target);
      if(letter==='z')key=letter;
      else if(stroke){
        const g=to.current;
        g.brush=letter==='c'?.66:.84;
        g.until=c.time+g.brush+.04;
        g.pose='caress';
        g.dx=letter==='c'?.045:target.side*.025;
      }else to.current.until=c.time+.14;
    }else if(['e','é','a','d','x','l','n','u','q','s'].includes(letter)){
      c.keyboard=true;
      const left=e.shiftKey,offset=left?3:0;
      const contacts={
        e:['shoulder',11,0,0,.14,.10],é:['shoulder',11,0,0,.14,.10],
        a:['forearm',12,-.06,.105],d:['upper',11,-.10,.08,0,.90],
        x:['forearm',12,-.216,.025],l:['foot',7,0,.17],n:['shin',6,0,.16],u:['thigh',5,0,.17],
        q:['torso',1,-.085,0,game?.id==='weight'?.7:.23],
        s:['torso',1,.085,0,game?.id==='weight'?.7:.23]
      };
      const [kind,body,x,z,duration,fraction]=contacts[letter];
      to.begin(kind,body+(body>=5?offset:0),scene,fraction);
      if(x||z)to.move(left&&body>=5?-x:x,z);
      if(duration)to.current.until=c.time+duration;
      else key=letter;
    }else if(['p','b','m'].includes(letter)){
      c.keyboard=true;
      if(letter==='m'){
        to.begin('hand',side,scene);
        to.current.until=c.time+(c.activities.occupied?.14:1.68);
      }else if(letter==='b'){
        if(c.canRecall){c.recall();e.preventDefault();return}
        if(!scene.ball||c.ball.carriage||game?.ballHand&&game.stage!=='launch')return;
        to.begin('ball',0,game?.ballHand?{u:game.launchAxis(),back:scene.back}:scene);
        to.move(game?.ballHand===16?-.34:.34,.09);
        to.current.until=c.time+.36;
      }else{
        to.begin('torso',1,scene);
        to.move(.24,0);
        to.current.until=c.time+.15;
      }
    }else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      c.keyboard=true;
      const direction=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
      const body=direction<0?13:direction>0?16:side;
      key=letter;
      approach(body);
      to.begin('hand',body,scene);
      to.move(.32*direction,direction?0:e.key==='ArrowUp'?.31:-.16);
    }else return;
    hover=scene.armGuide=null;
    discoverUntil=0;
    shortcut=key?null:letter;
    paint();
    e.preventDefault();
  }
  return {clear,press,paint,get active(){return !!(active||key||world()?.contact.current)}};
}
