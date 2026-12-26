import {RouteGame} from './presence-routes.js';
import {clamp,side,stable} from './presence-activity.js';
import {sideName} from './presence-catalog.js';

const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const speedRange=[.25,1.10];
// Décalage de l'axe du cerceau par rapport au crochet au repos. La
// trajectoire moyenne passe légèrement derrière le crochet, côté épaule.
const restingOffset=-.065;
const anchorTolerance=.032;

// Segment mesuré pendant un pas de 1,25 ms, dans le repère du cerceau.
// Interpoler aussi le centre mobile à l'instant de passage. La balle
// entière doit tenir dans le disque et traverser vers l'extérieur.
export function crossesHoop(from,to,before,after,ballRadius){
  const first=from.map((x,i)=>x-before.center[i]),last=to.map((x,i)=>x-after.center[i]);
  const d0=dot(first,before.normal),d1=dot(last,after.normal);
  if(!(d0<0&&d1>=0&&dot(to.map((x,i)=>x-from[i]),after.normal)>0))return false;
  const u=-d0/(d1-d0);
  return Math.hypot(...first.map((x,i)=>x+u*(last[i]-x)))+ballRadius<=after.radius;
}

export class BallGame extends RouteGame {
  start(){
    // Une proposition non acceptée ne sort pas la balle du coffre.
    if(this.c.freeToy)this.c.selectToy('ball');
    this.ballHand=this.id==='leftBall'?16:13;
    this.offset=[0,0];
    this.returns=0;
    this.rounds=this.id==='rally'?2:this.id==='cooperative'?3:1;
    this.aiming=['target','moving','cooperative'].includes(this.id);
    if(this.id==='cooperative'){
      this.set('response','aim','Déplacez le cerceau ou gardez sa place. Puis choisissez où jouer.',60);
      this.positionHoop();
      this.target={hoop:this.hoopAt(this.time),hand:this.ballHand,movable:true};
      this.command('choose','Choisir la cible');
    }else this.prepare();
  }
  signal(action){
    if(action==='choose'&&this.stage==='aim'||action==='reposition'&&this.id==='cooperative'&&this.state==='retry'){
      this.travel=true;
      this.resume=null;
      super.start();
    }else if(this.travel)super.signal(action);
  }
  arrived(){
    this.travel=false;
    this.navigation=null;
    this.prepare();
  }
  get guidance(){return this.travel?super.guidance:null}
  positionHoop(){
    const [a,b]=this.c.memory.frame??[1,0];
    const s=this.ballHand===13?1:-1;
    this.axis=[a,b,0];
    this.normal=[s*b,-s*a,0];
    this.base=this.c.hookFor(this.ballHand);
    this.moving=this.id==='moving'||this.id==='cooperative'&&this.returns===2;
  }
  hoopAt(time){
    const shift=this.offset[0]+(this.moving?.058*Math.sin(time*1.08):0);
    const center=[0,1].map(i=>this.base[i]+this.normal[i]*.166*this.c.scale+this.axis[i]*(shift+restingOffset*this.c.scale));
    center.push(this.c.ball.height+.020+this.offset[1]);
    return {center,normal:this.normal,radius:.218-.025*this.returns,moving:this.moving};
  }
  adjust(dx,dz){
    if(!this.target?.movable)return;
    const sign=this.ballHand===13?1:-1;
    this.offset=[clamp(this.offset[0]+dx*sign,-.22,.22),clamp(this.offset[1]+dz,-.14,.28)];
    this.target.hoop=this.hoopAt(this.time);
  }
  prepare(){
    const {c}=this;
    this.set('demonstration','reel','Il place la balle du côté de sa main '+sideName(this.ballHand)+'.',20);
    this.progress={done:this.returns,total:this.rounds};
    this.strike=null;
    this.positionHoop();
    this.target={body:0,hand:this.ballHand};
    if(this.id==='gentle')this.target.speedRange=speedRange;
    if(!c.ball.carriage&&!c.ball.target&&Math.hypot(...this.base.map((v,i)=>c.ball.anchor[i]-v))>anchorTolerance)
      c.ball.recall(this.base);
  }
  ready(){
    const hint=this.returns?'À l’autre main ! ':this.aiming?'Ajustez le cerceau. ':'';
    this.set('response','launch',hint+'Tirez la balle vers lui et lâchez (B).',50);
    this.target={body:0,hand:this.ballHand,movable:this.aiming};
    if(this.aiming)this.target.hoop=this.hoopAt(this.time);
    if(this.id==='gentle'){
      this.target.speedRange=speedRange;
      this.hint='Lancez doucement (B). Visez entre 0,25 et 1,10 m/s au renvoi.';
    }
  }
  launchAxis(){
    // Pour le lancer B, viser un peu plus devant le compagnon que l’axe
    // de la caméra (0,52 rad). Sinon, quand il déporte son poids, la
    // balle touche l’avant-bras avant la paume. Garder la même amplitude.
    const [a,b]=this.c.memory.frame??[1,0];
    const angle=.64;
    const across=Math.sin(angle)*(this.ballHand===13?1:-1),forward=Math.cos(angle);
    return [a*across-b*forward,b*across+a*forward,0];
  }
  begin(g){
    if(this.travel)return super.begin(g);
    if(this.stage==='aim')return;
    if(g.kind!=='ball'||this.stage!=='launch'){
      this.interrupt('Il attend que la balle soit libre.',()=>this.prepare());
    }
  }
  contact(g){
    if(this.travel)return super.contact(g);
    if(g.kind!=='ball'||this.stage!=='launch')return;
    if(!(g.travel>.055&&g.excursion>.055))return this.failedShot('La balle n’a pas pris assez d’élan.');
    this.stage='predict';
    this.since=this.time;
    this.deadline=this.time+4.5;
    this.target.movable=false;
    this.hint='Il suit la trajectoire de la balle.';
  }
  takeSwing(){
    const {c,ballHand:body}=this;
    this.stage='strike';
    this.since=this.time;
    this.deadline=this.time+1.65;
    // Anticiper la position du cerceau au passage estimé de la balle.
    // Ne corriger que les angles du bras. Toute déviation de la balle
    // résulte du choc avec les capsules du modèle.
    const expected=this.aiming?this.hoopAt(this.time+.70):null;
    const lateral=expected?clamp(dot(this.axis,expected.center.map((v,k)=>v-(this.base[k]??0)))-restingOffset*c.scale,-.09,.09):0;
    // Un cerceau hors de portée ne doit pas faire passer l'avant-bras
    // devant la paume. Borner l'ajustement à la taille de la balle.
    const height=expected?clamp(expected.center[2]-c.ball.height-.020,-c.ball.radius,c.ball.radius):0;
    const arm=[-.225-.20*height-.44*lateral,-.695-.18*lateral,-.955+.22*height];
    // La trajectoire reste celle du pendule de 160 g. La paume plus
    // petite doit arriver avant que la balle ne dépasse le crochet.
    const rise=(this.id==='gentle'?.58:.55)-.17*(1-c.scale);
    this.motion={body,arm:side(body,arm),rise,fall:this.time+.96};
    this.target.prediction=expected?.center;
    this.hint='Il tente un renvoi de la main '+sideName(body)+'.';
  }
  // Appelé immédiatement après la résolution du contact, avant que la
  // balle puisse franchir le plan, même entre deux images du navigateur.
  impact(hit){
    const b=this.c.ball;
    if(this.stage!=='strike'||hit.body!==this.ballHand||hit.approach<=.14||b.target)return;
    this.strike={at:this.time,normal:hit.normal,point:[...b.point],hoop:this.target.hoop};
    this.state='evaluation';
    this.stage='flight';
    this.deadline=this.time+1.32;
  }
  flight(){
    const s=this.strike,b=this.c.ball;
    if(b.target||b.carriage)return this.failedShot('La balle a été retenue.');
    if(this.aiming&&!s.crossed){
      const hoop=this.target.hoop;
      s.crossed=crossesHoop(s.point,b.point,s.hoop,hoop,b.radius);
      s.point=[...b.point];
      s.hoop=hoop;
    }
    if(this.time-s.at<.055)return;
    if(!s.departed){
      if(dot(s.normal,b.velocity)<=.16||b.speed<=.24)return this.failedShot('Il a touché la balle sans la renvoyer.');
      s.departed=true;
      this.progress.speed=b.speed;
      this.progress.hand=this.ballHand;
      this.c.life.remember('return',{body:this.ballHand});
      b.lastTouch=-Infinity;
      if(this.id==='gentle'&&(b.speed<speedRange[0]||b.speed>speedRange[1])){
        return this.failedShot('Renvoi à '+b.speed.toFixed(2).replace('.',',')+' m/s, hors de la plage.');
      }
    }
    if(this.aiming&&!s.crossed)return;
    this.returns++;
    this.progress.done=this.returns;
    this.progress.crossed=!!s.crossed;
    if(this.returns===this.rounds){
      const text=this.aiming?'La balle a traversé le cerceau !':this.id==='rally'?'Un renvoi de chaque main !':
        this.id==='gentle'?'Renvoi tout doux à '+b.speed.toFixed(2).replace('.',',')+' m/s.':'Il a renvoyé la balle de la main gauche.';
      this.finish(text,{score:this.returns});
    }else{
      this.ballHand=29-this.ballHand;
      this.prepare();
    }
  }
  failedShot(text){
    const struck=this.stage==='strike'||this.stage==='flight';
    this.miss(text+' On relance ?',()=>this.prepare());
    if(struck){
      this.tryAgain();
      if(this.retryAt)this.hint=text+' Il se prépare à réessayer.';
    }
    if(this.id==='cooperative')this.command('reposition','Se replacer','v');
  }
  timeout(){
    if(this.travel)return super.timeout();
    if(this.stage==='flight')return this.failedShot('Le renvoi a manqué la cible.');
    if(['predict','strike'].includes(this.stage))return this.failedShot('Sa paume a manqué la balle.');
    super.timeout();
  }
  tick(){
    if(this.travel)return super.tick();
    const {c,stage}=this,b=c.ball;
    if(this.target?.hoop)this.target.hoop=this.hoopAt(this.time);
    if(stage==='reel'&&!b.carriage&&!b.target&&stable(c)){
      if(Math.hypot(...this.base.map((v,i)=>b.anchor[i]-v))>anchorTolerance)return this.prepare();
      // Attendre que la translation du chariot cesse d'entraîner la
      // balle. Une vitesse faible seule peut indiquer un point de rebroussement.
      const settled=c.scale<1?.012:.04;
      if(b.speed<3*settled&&Math.hypot(...this.base.map((v,i)=>b.point[i]-v))<settled)this.ready();
    }
    if(stage==='predict'&&this.age>=.08&&stable(c)&&c.reachable(this.ballHand))this.takeSwing();
    if(stage==='flight')this.flight();
  }
}
