// Défi de jeu, distinct des verdicts des campagnes de laboratoire.
// Les durées sont des nombres entiers d'intervalles, quel que soit le FPS.
import {sole,tilt} from './recovery.js';

export const HZ=800, PREPARE=1600, LIMIT=3600, OBSERVE=2400;
// Déplacements de la cible (cm), durées de montée (intervalles).
export const ramps={15:1120,27:800,33:400};
const qualifies=40;
const footName=b=>b===10?'gauche':'droit';

export class Challenge {
 constructor(side,start,assisted=false,reach=33){
  if(![15,27,33].includes(reach))throw Error("Distance de jeu inconnue");
  this.side=side;
  this.spring={body:side==='left'?16:13,axis:[1,0,0],distance:reach/100,ramp:ramps[reach],start,delay:PREPARE,release:LIMIT};
  this.assisted=assisted;
  this.lift=this.land=this.release=this.distributed=this.outcome=null;
  this.auto=this.done=this.fell=this.settled=false;
  this.foot=this.travel=this.touch=null;
  this.leftUp=this.rightUp=this.both=this.shared=this.quiet=this.tick=0;
 }
 get canRelease(){return this.tick>PREPARE&&this.release===null&&this.tick<PREPARE+LIMIT}
 get stop(){return PREPARE+this.spring.release+OBSERVE}
 drop(){
  if(!this.canRelease)return false;
  this.spring.release=this.tick-PREPARE;
  this.release=this.tick/HZ;
  return true;
 }
 // La garde de la pose avant mj_step et les charges résolues concernent le même intervalle.
 prepare(p){
  if(this.tick<PREPARE||this.touch)return;
  const x=p.data.xpos;
  this.beforeLeft=sole(p,10);this.beforeRight=sole(p,7);
  // Conserver l’origine du pied au premier intervalle de la séparation continue.
  if(!this.lift){
   if(!this.leftUp){this.lx=x[30];this.ly=x[31]}
   if(!this.rightUp){this.rx=x[21];this.ry=x[22]}
  }else if(this.foot===10)this.delta=Math.hypot(x[30]-this.lx,x[31]-this.ly);
  else this.delta=Math.hypot(x[21]-this.rx,x[22]-this.ry);
 }
 observe(p){
  const r=p.reactions,loads=r.normalLoads;
  this.advance(loads[10]??0,loads[7]??0,this.beforeLeft,this.beforeRight,
    p.fallen||r.supportedBodies.some(b=>b!==7&&b!==10),p.data.subtree_linvel,tilt(p));
 }
 advance(left,right,cl,cr,fallen,velocity,inclination){
  if(this.done)return;
  const n=++this.tick,t=n/HZ;
  if(n<=PREPARE)return;
  this.fell ||= fallen;
  if(this.release===null&&n===PREPARE+LIMIT){
   this.release=t;this.auto=true;
  }
  if(!this.lift){
   this.leftUp=left<1&&cl>0&&right>=30?this.leftUp+1:0;
   this.rightUp=right<1&&cr>0&&left>=30?this.rightUp+1:0;
   if(this.leftUp>=qualifies||this.rightUp>=qualifies){
    this.foot=this.leftUp>=qualifies?10:7;this.lift=t;
   }
  }
  if(this.lift&&!this.touch&&(this.foot===10?(left>=1||cl<=0):(right>=1||cr<=0))){
   this.touch=(n-1)/HZ;this.travel=this.delta;
  }
  const both=left>=30&&right>=30;
  this.both=both&&this.lift?this.both+1:0;
  if(this.both>=qualifies&&!this.land)this.land=t;
  this.shared=this.land&&both&&4*Math.min(left,right)>=left+right?this.shared+1:0;
  if(this.shared>=qualifies&&!this.distributed)this.distributed=t;
  if(n<=PREPARE+this.spring.release)return;
  this.quiet=both&&!fallen&&inclination<Math.PI/15&&Math.hypot(velocity[3],velocity[4],velocity[5])<.12?this.quiet+1:0;
  if(n===this.stop){
   this.done=true;this.settled=this.quiet>=320;
   this.outcome=this.auto?'timeout':this.fell?'fall':!this.land||this.release<this.land?'early':
     this.travel<.03?'short':this.settled?'win':'unsteady';
  }
 }
 snapshot(){
  const {side,lift,land,release,done,assisted,auto,outcome,settled,distributed,foot,fell,quiet}=this;
  return {side,lift,land,release,done,assisted,auto,outcome,settled,distributed,foot,fell,quiet,travel:this.travel,touch:this.touch,cm:Math.round(100*this.spring.distance),ramp:this.spring.ramp/HZ};
 }
}

export function gameCue(game,t){
 if(t<PREPARE/HZ)return ['Prise d’appui','La traction commence à 2 s'];
 if(game.release!==null&&Math.abs(t-game.release)<1e-8)return ['Lâcher','Dernier intervalle en traction'];
 if(game.release!==null&&t>game.release)return [game.auto?'Lâcher automatique':'Main lâchée','Observez la récupération'];
 if(game.distributed&&t>=game.distributed)return ['Poids réparti','À vous de lâcher'];
 if(game.land&&t>=game.land)return ['Pied reposé','Laissez le poids revenir'];
 if(game.lift&&t>=game.lift)return ['Pied '+footName(game.foot)+' levé','Attendez la réception'];
 return ['Traction de la main '+(game.side==='left'?'gauche':'droite'),'Observez les pieds'];
}
