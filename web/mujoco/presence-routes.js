import {Activity,stable} from './presence-activity.js';
import {checkBalance,balancing} from './presence-body-games.js';

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const center=c=>[c.p.data.subtree_com[3],c.p.data.subtree_com[4]];
const yaw=c=>Math.atan2(c.p.data.xmat[12],c.p.data.xmat[9]);
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export const tileRadius=.21;

// Mesurer des forces réellement résolues au sol, à l'intérieur du disque.
// Une jambe qui survole une dalle ou la frôle en passant ne l'allume pas.
export function tileLoads(p,point){
  const {mj,model:m,data:d}=p;
  const loads=[0,0],contacts=d.contact;
  try{
    for(let i=0;i<d.ncon;i++){
      const contact=contacts.get(i);
      try{
        const a=m.geom_bodyid[contact.geom1],b=m.geom_bodyid[contact.geom2];
        if(a*b!==0||![7,10].includes(a+b)||distance(point,contact.pos)>tileRadius)continue;
        mj.mj_contactForce(m,d,i,p.contactBuffer);
        loads[a+b===7?0:1]+=Math.max(0,p.contactBuffer.GetView()[0]);
      }finally{contact.delete()}
    }
  }finally{contacts.delete()}
  return loads;
}

export class RouteGame extends Activity {
  get guidance(){return this.stage==='guide'?this.markers[this.index]:null}
  start(){
    const {id}=this;
    this.markers=[];
    this.index=0;
    this.min=id==='obstacle'?3:id==='path'?2:1;
    this.max=id==='obstacle'?3:['path','tiles'].includes(id)?4:1;
    this.tiles=id==='obstacle'||id==='tiles';
    if(this.tiles)this.inspect=()=>this.measureTile();
    if(id==='home'&&distance(center(this.c),[0,0])>.21){
      this.markers.push([0,0]);
      return this.depart();
    }
    this.placing();
  }
  suggested(){
    const {c,markers}=this;
    const pos=center(c),[a,b]=c.memory.frame??[1,0];
    const n=markers.length;
    const [f,s]=[[.08,.64],[-.50,.42],[-.60,-.18],[.02,-.58]][n%4];
    // Laisser une foulée complète avant le signal d'arrêt ou le virage.
    const stride=['stopGo','turn'].includes(this.id)?1:Math.sqrt(c.scale);
    return [pos[0]+(a*f-b*s)*stride,pos[1]+(b*f+a*s)*stride];
  }
  placing(){
    const {id,markers}=this;
    let hint=this.tiles?'Placez les dalles sur le sol.':id==='home'?'Choisissez un point de départ hors du centre.':
      id==='path'?'Placez deux à quatre repères au sol.':'Touchez le sol pour choisir une destination.';
    if(id==='stopGo'||id==='turn')hint='Choisissez un point assez loin pour avoir le temps de réagir.';
    this.set('response','place',hint+' Flèches et Entrée au clavier.',60);
    this.progress={done:0,total:this.max,placed:markers.length};
    this.target={markers,tiles:this.tiles,placing:true,cursor:this.suggested()};
    this.command('place',this.tiles?'Poser la dalle':'Placer ici');
    if(markers.length)this.command('undo','Retirer','Backspace');
    if(markers.length>=this.min)this.command('go','Partir','v');
  }
  moveCursor(dx,dy){
    if(!this.target?.placing)return;
    const p=this.target.cursor;
    const pos=center(this.c);
    const x=p[0]+dx-pos[0],y=p[1]+dy-pos[1];
    const k=Math.min(1,2.25/Math.hypot(x,y));
    this.target.cursor=[pos[0]+x*k,pos[1]+y*k];
  }
  place(point){
    if(!this.target?.placing||!point||point.length!==2||!point.every(Number.isFinite))return;
    const {markers,id,c}=this;
    const pos=center(c),last=markers.at(-1)??pos;
    if(distance(point,pos)>2.35||distance(point,last)<(this.tiles?.36:.27)||
        distance(point,pos)<(['stopGo','turn'].includes(id)&&!markers.length?.58:.19)){
      this.hint='Choisissez un point distinct, à quelques pas de lui.';
      return;
    }
    if(this.stage==='redirect'){
      const from=Math.atan2(last[1]-pos[1],last[0]-pos[0]);
      const to=Math.atan2(point[1]-pos[1],point[0]-pos[0]);
      if(angle(from,to)<.48||c.stepsTaken<=this.departureSteps){
        this.hint='Après son premier pas, choisissez un point sur le côté.';
        return;
      }
      this.turnFrom=yaw(c);
      this.turnSteps=c.stepsTaken;
      markers[0]=point.slice();
      return this.walk();
    }
    if(markers.length>=this.max)return;
    markers.push(point.slice());
    if(markers.length===this.max)this.depart();
    else this.placing();
  }
  depart(){
    if(this.id==='home'&&distance(this.markers.at(-1),[0,0])>.21)this.markers.push([0,0]);
    this.progress={done:0,total:this.markers.length+Number(this.id==='obstacle')};
    if(this.tiles)this.progress.activations=[];
    this.leg();
  }
  leg(){
    this.departureSteps=this.c.stepsTaken;
    this.from=center(this.c);
    this.loaded=0;
    this.loads=this.tiles?[0,0]:undefined;
    this.lit=false;
    if(this.tiles)this.progress.activations.length=this.index;
    this.navigation=null;
    if(this.index===0&&['guide','obstacle','cooperative'].includes(this.id)){
      this.set('response','guide','Tirez une main vers le repère (← ou →). Lâchez après un pas.',40);
      this.target=this.goal();
    }else this.walk();
  }
  goal(){
    const point=this.markers[this.index];
    return {point,markers:this.markers,tiles:this.tiles,index:this.index,lit:this.lit,loads:this.loads,hands:this.stage==='guide'};
  }
  walk(){
    const {c,id}=this;
    const turn=id==='turn'&&this.turnFrom==null;
    const stop=id==='stopGo'&&!this.stopped;
    this.set('demonstration',turn?'redirect':'walking',turn?'Après un pas, indiquez une nouvelle direction.':
      stop?'Après un pas, donnez le signal d’arrêt.':'Il marche vers le repère.',18+distance(center(c),this.markers[this.index])*4);
    this.target=this.goal();
    this.navigation={point:this.target.point,braking:false};
    if(turn){
      this.target.placing=true;
      this.target.cursor=this.suggested();
      this.command('place','Tourner ici');
    }else if(stop)this.command('stop','Stop');
  }
  signal(action){
    if(action==='place')return this.place(this.target.cursor);
    if(action==='undo'&&this.stage==='place'){
      this.markers.pop();
      return this.placing();
    }
    if(action==='go'){
      if(this.stage==='place'&&this.markers.length>=this.min)return this.depart();
      if(this.stage==='stopped'){
        this.stopped=true;
        this.departureSteps=this.c.stepsTaken;
        this.from=center(this.c);
        return this.walk();
      }
    }
    if(action==='stop'&&this.navigation&&!this.stopped){
      const {c}=this;
      if(c.stepsTaken<=this.departureSteps||!c.memory.gait||this.navigation.braking){
        this.hint='Attendez un premier pas avant de l’arrêter.';
        return;
      }
      this.navigation.braking=true;
      this.set('evaluation','stopping','Il freine. Attendez ses deux appuis.',6);
      this.target=this.goal();
    }
  }
  begin(g){
    if(this.stage==='guide'&&g.kind==='hand')g.guideFrom=center(this.c);
    if(this.navigation||this.stage==='stopped'){
      this.navigation=null;
      this.interrupt('Il a suspendu sa marche pour vous.',()=>this.leg());
    }
  }
  guided(g){
    if(!g?.guideFrom||!g.guided||g.impulse<=.04||this.c.stepsTaken<=g.steps)return false;
    const goal=this.markers[this.index];
    return distance(g.guideFrom,goal)-distance(center(this.c),goal)>.025;
  }
  contact(g){
    if(this.stage==='foot')return checkBalance(this,g);
    if(this.stage==='guide'){
      if(!this.guided(g)){
        return this.miss('Aucun pas guidé complet. Gardez sa main un peu plus longtemps.',()=>this.leg());
      }
      g.guidedSteps=this.c.stepsTaken-g.steps;
      this.progress.guidedSteps=g.guidedSteps;
      this.walk();
    }
  }
  retryFoot=()=>{
    this.set('response','foot','Sur la dalle, levez un pied puis lâchez-le (L).');
    this.target={...this.goal(),body:7};
  };
  arrived(){
    const {id}=this;
    this.progress.done++;
    this.navigation=null;
    if(this.index+1<this.markers.length){
      this.index++;
      return this.leg();
    }
    if(id==='obstacle')return this.retryFoot();
    this.finish(id==='home'?'Il s’est arrêté au centre du cercle.':
      this.tiles?'Toutes les dalles ont pris le poids de ses pas.':'Il a rejoint la destination sur ses deux appuis.',
      {score:this.markers.length});
  }
  // Lire les contacts et les forces du même pas résolu, avant que
  // Recovery.refresh ne reconstruise les contacts de la pose suivante.
  measureTile(){
    const {target,c}=this;
    if(!target?.point)return;
    const loads=distance(center(c),target.point)<.45?tileLoads(c.p,target.point):[0,0];
    this.loaded=Math.max(...loads)>30?this.loaded+c.p.dt:0;
    if(!this.lit&&this.loaded>=.06){
      this.lit=true;
      // La dalle reste allumée quand le pied repart. Conserver la charge
      // d'activation à côté de la mesure instantanée, qui peut retomber à 0.
      this.progress.activations.push({at:c.time,loads:loads.slice(),duration:this.loaded});
    }
    this.loads=loads;
    Object.assign(target,{lit:this.lit,loads});
  }
  tick(){
    const {c,stage,id,navigation:n,target}=this;
    if(stage==='place'||stage==='stopped')return;
    if(stage==='balance'){
      if(!(target.loads?.[this.support===7?0:1]>30))return this.miss('Le porteur a quitté la dalle.',this.retryFoot);
      if(balancing(this))this.set('evaluation','landing','Il retrouve deux appuis.',5);
      return;
    }
    if(stage==='landing'){
      if(this.sustain(stable(c),.2))this.finish('Trois dalles et un équilibre à deux !',{score:3});
      return;
    }
    if(stage==='foot'&&c.contact.current?.raised)this.hint='Lâchez maintenant.';
    if(stage==='guide'){
      const hand=c.contact.current;
      if(this.guided(hand))this.hint='Lâchez sa main. Il finira le trajet seul.';
      else if(hand?.away)this.hint='Tirez sa main vers le repère au sol.';
      else if(hand?.guideFrom)this.hint='Gardez sa main le temps d’un premier pas.';
    }
    if(!n)return;
    const dist=distance(center(c),n.point);
    this.progress.distance=dist;
    this.progress.steps=c.stepsTaken-this.departureSteps;
    if(this.turnFrom!=null)this.progress.turn=Math.max(this.progress.turn??0,angle(yaw(c),this.turnFrom));
    if(!n.braking)return;
    if(stage==='stopping'){
      if(this.sustain(stable(c),.24)){
        if(dist<.22)return this.miss('Il a freiné trop près de la cible. Essayez de l’arrêter plus tôt.');
        this.navigation=null;
        this.set('response','stopped','Il est arrêté. Donnez le signal pour repartir.');
        this.target=this.goal();
        this.command('go','Repartir');
      }
      return;
    }
    if(stage!=='brake'){
      this.set('evaluation','brake','Il freine avant de reprendre appui.',6);
      this.target=this.goal();
    }
    if(!this.sustain(stable(c),.23))return;
    if(id==='stopGo'&&!this.stopped||id==='turn'&&this.turnFrom==null)
      return this.miss('Il est arrivé avant votre signal. Essayez à nouveau.');
    if(id==='turn'&&(this.progress.turn<.28||c.stepsTaken<=this.turnSteps))
      return this.miss('Il n’a pas fini son virage.');
    if(c.stepsTaken<=this.departureSteps||distance(this.from,center(c))<.09)
      return this.miss('Le pas n’est pas terminé.');
    if(dist>.16||distance(c.snapshot().feet,n.point)>.18||this.tiles&&(!this.lit||this.loaded<.06)){
      return this.miss('Il s’est arrêté à côté du repère.',()=>this.leg());
    }
    this.arrived();
  }
}
