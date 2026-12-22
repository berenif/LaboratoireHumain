import {PullDrive} from './pull-gait.js';
import {origin} from './recovery.js';

// Conserver le repère du geste même si la caméra suit ensuite plusieurs
// mètres de marche. Seule la consigne de déplacement est bornée. PullDrive
// transporte le ressort et AdaptiveBalance choisit la réponse à chaque pas.
export function pullHand(p,body,right){
  const point=origin(p,body);
  p.beginGrab(body,point);
  const drive=new PullDrive(p,point);
  const still=[0,0],start=p.data.time;
  let height=0,lifting=false,lowering=false;
  return {
    move(dx,dz){
      // 22 cm correspondent à une allure d'environ 0,66 m/s, sans course.
      const vertical=Math.abs(dz)>Math.abs(dx);
      lifting=vertical&&dz>.035;
      lowering=vertical&&dz<-.035;
      const distance=Math.min(vertical?.075:.22,Math.abs(dx)*.68)*Math.sign(dx);
      height=Math.abs(distance)>=.08?clamp(dz,.022):Math.max(-.17,Math.min(.39,dz));
      // Si la paume était déjà tendue, accompagner son retour à hauteur
      // de repos avant de demander une flexion des jambes. La traction
      // reste limitée à chaque pas, quelle que soit la pose de départ.
      if(lowering)height-=Math.max(0,point[2]-.71)*Math.min(1,(-dz-.035)/.085);
      drive.point=[point[0]+right[0]*distance,point[1]+right[1]*distance,drive.point[2]];
    },
    step(){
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
    const hit=distance<=Math.max(touch?17:9,.047*scale+(touch?5:2));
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
    const {ball}=this.controller,{kind,body}=g;
    let load=g.load.force;
    if(kind==='ball'){
      if(!ball.target)return null;
      load=ball.userForce;
    }else if(kind==='hand'){
      if(g.pull&&this.p.grab?.body!==body)return null;
      const f=this.p.data.xfrc_applied;
      load=g.pull&&(g.moved||g.dx||g.dz)&&this.p.lastForce?
        [0,1,2].map(i=>f[6*body+i]-(ball.onGrab?.[i]??0)):null;
    }
    return {kind,body,load:load??[0,0,0]};
  }
  begin(kind,body,{u,back}){
    this.end(true);
    const {p,controller:c}=this;
    this.finishWalk();
    const start=kind==='ball'?[...c.ball.point]:origin(p,body);
    this.current={kind,body,u,back,start,begin:p.data.time,steps:c.stepsTaken,height:p.data.subtree_com[5],
      dx:0,dz:0,impulse:0,peak:0,lift:0,load:{body,force:[0,0,0]}};
    if(kind==='hand')this.current.initialArm=armAngles(p,body);
    if(kind==='ball')c.ball.hold();
  }
  move(dx,dz){
    const g=this.current;
    if(!g||g.ended||!Number.isFinite(dx)||!Number.isFinite(dz))return;
    g.dx=dx;g.dz=dz;
    if(Math.hypot(dx,dz)>.028)g.moved=true;
    if(g.kind==='ball'){
      g.travel=Math.max(g.travel??0,Math.abs(dx));
      const gain=Math.min(1,.92/Math.hypot(dx,dz));
      this.controller.ball.target=g.start.map((x,k)=>x+gain*(k===2?dz:g.u[k]*dx));
    }else if(g.kind==='hand'){
      g.pull??=pullHand(this.p,g.body,g.u);
      g.pull.move(dx,dz);
    }
  }
  // Même un tap entre deux images dure plusieurs pas du solveur. Une
  // annulation, en revanche, coupe immédiatement tout effort en attente.
  end(cancel=false){
    const g=this.current;
    if(!g)return;
    const {p,controller:c}=this;
    if(g.pull)p.release();
    else if(g.kind==='ball')c.ball.release();
    else if(!cancel&&p.data.time-g.begin<.12){
      g.ended=true;
      return;
    }
    this.current=null;
    if(cancel||p.fallen)return;
    const {body,peak,impulse,arm}=g;
    if(g.kind==='ball'){
      if(g.travel>.055&&g.excursion>.055){
        c.ball.lastTouch=p.data.time;
        c.experience('swing');
      }
    }else if(g.kind==='hand'){
      if(g.guided)this.walk={body,start:g.steps,released:p.data.time};
      else if(impulse>.04&&g.lift>.075&&arm)c.experience('lift',{body,arm,tempo:g.tempo});
      else if(impulse>.04&&g.bent)c.experience('bend',{body});
      else if(g.replied)c.experience('handshake',{body});
      else if(impulse>.04)c.experience(peak>38?'startle':'palm',{body});
    }else if(impulse>.04){
      if(g.kind==='head')c.experience('stroke');
      else c.experience(peak>56||impulse>6?'startle':'push');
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
    const age=p.data.time-g.begin;
    if(g.until&&p.data.time>=g.until){this.end();return}
    if(g.ended&&age>=.12){this.end();return}
    if(kind==='ball')return;
    if(p.fallen){this.end(true);return}
    if(kind==='hand'){
      if(!g.ended&&!g.pull&&age>=.24)this.move(0,0);
      if(g.pull){g.pull.step();return}
    }

    // Ressort tangentiel mesuré par rapport au corps, et pression normale.
    // La main glisse sur le crâne. Sur le torse, elle perd le contact au
    // bout d'une poussée, même si le pointeur reste enfoncé.
    const head=kind==='head',palm=kind==='hand';
    if(head&&Math.hypot(dx,dz)>.21||!head&&!palm&&(age>.38||g.impulse>=10)){
      this.end();return;
    }
    const pos=p.data.xpos,k=3*g.body;
    const along=(pos[k]-g.start[0])*u[0]+(pos[k+1]-g.start[1])*u[1];
    const rate=(along-(g.previous??along))/p.dt;
    g.previous=along;
    const tangent=palm?0:head?clamp(34*(dx-along)-1.4*rate,2.4):
      clamp(380*(dx-along)-9*rate,92);
    const vertical=head?clamp(24*dz,2.4)-3.4:palm?1:clamp(190*dz,25);
    const normal=head?1.1:palm?2+6*Math.max(0,clamp((.15-age)/.03,1)):17;
    const ramp=Math.min(1,(age+p.dt)/.027);
    for(let i=0;i<3;i++)load.force[i]=ramp*(tangent*u[i]-normal*back[i]+(i===2?vertical:0));
    load.remaining=p.dt;
    p.push=load;
  }
  after(){
    // Compter aussi la fin du pas engagé et le freinage après le lâcher.
    const {controller:c,p}=this;
    if(this.walk){
      if(p.fallen)this.walk=null;
      else if(!c.memory.gait&&!c.memory.swing&&!c.intent.recovering||p.data.time-this.walk.released>4)
        this.finishWalk();
    }
    const g=this.current;
    if(!g)return;
    if(g.kind==='ball'){
      const d=Math.hypot(c.ball.point[0]-g.start[0],c.ball.point[1]-g.start[1]);
      g.excursion=Math.max(g.excursion??0,d);
      return;
    }
    const f=p.data.xfrc_applied,k=6*g.body;
    const force=Math.hypot(f[k],f[k+1],f[k+2]);
    g.impulse+=force*p.dt;
    g.peak=Math.max(g.peak,force);
    // Sa paume doit avoir soulevé la nôtre contre la tension du ressort.
    // L'intention seule ne suffit pas pour inscrire une poignée de main.
    if(g.pull&&!g.moved&&g.offered!==undefined&&f[k+2]<-1.6&&
      p.data.xpos[3*g.body+2]-g.offered>.024)g.replied=true;
    if(g.pull&&c.memory.gait?.demand>.08&&c.intent.action==='follow')g.guided=true;
    if(c.intent.action==='crouch'&&g.height-p.data.subtree_com[5]>.035)g.bent=true;
    if(!g.pull||c.memory.gait||g.dz<.075)return;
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

export function hitTest(scene,x,y,touch){
  const hand=nearest(scene.hands,x,y,touch);
  const ball=scene.ball;
  const onBall=ball&&Math.hypot(x-ball.x,y-ball.y)<=Math.max(touch?22:12,ball.radius+3);
  if(onBall&&(!hand?.hit||ball.depth<hand.depth))return {...ball,kind:'ball',body:0};
  if(hand?.hit)return {...hand,kind:'hand'};
  for(const area of scene.contacts){
    const dx=area.tip.x-area.x,dy=area.tip.y-area.y;
    const u=((x-area.x)*dx+(y-area.y)*dy)/(dx*dx+dy*dy||1);
    const k=Math.max(0,Math.min(1,u));
    if(Math.hypot(x-area.x-k*dx,y-area.y-k*dy)<=area.radius+(touch?6:1))return {...area,k};
  }
  return hand;
}

export function presenceInteraction(canvas,scene,{enabled,world,approach,release,flush}){
  let near,active,key,shortcut,hover,discoverUntil;
  function paint(){
    // Seules les commandes encore tenues peuvent fermer le contour. Relire
    // la cible à chaque image, même si le pointeur n'a pas bougé.
    const ready=enabled();
    const live=ready&&(active||key||shortcut)&&world().contact.feedback;
    if(discoverUntil===undefined)discoverUntil=matchMedia('(pointer: coarse)').matches?scene.time+1.65:0;
    const hint=ready&&!live&&hover&&hitTest(scene,hover.x,hover.y,false);
    const cursor=active&&live?'grabbing':hint?.kind?['ball','hand'].includes(hint.kind)?'grab':'pointer':'';
    if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor;
    scene.drawFeedback(live,active,hint,ready&&scene.time<discoverUntil);
  }
  function clear(cancel=true){
    const gesture=active;
    const keyboard=key;
    near=active=key=shortcut=hover=null;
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
    hover=e.type==='pointermove'&&!e.buttons&&e.pointerType!=='touch'?{x,y}:null;
    const hand=hit?.body===13||hit?.body===16?hit.body:null;
    if(hand&&near!==hand)approach(hand);
    near=hand;
    return hit;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||e.button!==0)return;
    world().keyboard=false;
    if(!e.isPrimary||active){clear();return}
    if(key)clear();
    const hit=locate(e);
    discoverUntil=!hit?.kind&&e.pointerType==='touch'?scene.time+1.25:0;
    if(!hit?.kind){paint();return}
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    active={id:e.pointerId,x:e.clientX,y:e.clientY,scale:hit.scale,geom:hit.geom,k:hit.k,
      touch:e.pointerType==='touch',pointer:{x:e.clientX,y:e.clientY}};
    world().contact.begin(hit.kind,hit.body,scene);
    shortcut=null;
    paint();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!enabled()||!e.isPrimary)return;
    if(!active){locate(e);return}
    if(e.pointerId!==active.id)return;
    if(!(e.buttons&1)){clear();return}
    const dx=e.clientX-active.x,dy=e.clientY-active.y;
    if(!active.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?5:2))return;
    active.moved=true;
    active.pointer={x:e.clientX,y:e.clientY};
    world().contact.move(dx/active.scale,-dy/active.scale);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>{
      if(!active||active.id!==e.pointerId)return;
      if(event==='pointerup'&&active.moved)flush();
      clear(event!=='pointerup');
    });
  }
  canvas.addEventListener('pointerleave',()=>{if(!active)near=hover=null});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',()=>clear());
  window.addEventListener('pagehide',()=>clear());
  window.addEventListener('keyup',e=>{
    if(key&&key===e.key)clear(false);
    // Les raccourcis ponctuels terminent leur geste à durée fixe, même
    // après le relâchement de la touche. Seul le repère s'arrête ici.
    if(shortcut===e.key.toLowerCase()){shortcut=null;paint()}
  });
  // Les raccourcis empruntent les mêmes ressorts que le toucher.
  function press(e){
    if(!enabled()||active||key)return;
    const c=world(),to=c.contact;
    // Garder les mêmes côtés après un apprentissage. Sa préférence
    // influence les initiatives, jamais le sens d'un raccourci.
    const side=e.shiftKey?16:13;
    const letter=e.key.toLowerCase();
    if(['c','p','b','m'].includes(letter)){
      c.keyboard=true;
      if(letter==='m'){
        to.begin('hand',side,scene);
        to.current.until=c.time+1.68;
      }else if(letter==='b'){
        if(c.canRecall){c.recall();e.preventDefault();return}
        if(!scene.ball||c.ball.carriage)return;
        to.begin('ball',0,scene);
        to.move(.34,.09);
        to.current.until=c.time+.36;
      }else{
        const head=letter==='c';
        to.begin(head?'head':'torso',head?2:1,scene);
        to.move(head?.045:.24,0);
        to.current.until=c.time+(head?.7:.15);
      }
    }else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      c.keyboard=true;
      const direction=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
      const body=direction<0?13:direction>0?16:side;
      key=e.key;
      approach(body);
      to.begin('hand',body,scene);
      to.move(.32*direction,direction?0:e.key==='ArrowUp'?.31:-.16);
    }else return;
    hover=null;
    discoverUntil=0;
    shortcut=key?null:letter;
    paint();
    e.preventDefault();
  }
  return {clear,press,paint};
}
