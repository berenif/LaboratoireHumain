// Observateur de test uniquement, indépendant des décisions du contrôleur.
// Le point matériel chargé se déplace avec le solide. Une simple différence
// entre deux centres de pression compterait le déroulé du pied comme une glisse.
import assert from 'node:assert/strict';

const feet=[7,10],hz=800,windowTicks=400;
const pose=(d,b)=>({x:d.xpos.slice(3*b,3*b+3),r:d.xmat.slice(9*b,9*b+9)});

function delta(from,to,point){
  const u=point[0]-from.x[0],v=point[1]-from.x[1],w=point[2]-from.x[2];
  const a=from.r,b=to.r;
  const x=a[0]*u+a[3]*v+a[6]*w;
  const y=a[1]*u+a[4]*v+a[7]*w;
  const z=a[2]*u+a[5]*v+a[8]*w;
  const dx=to.x[0]+b[0]*x+b[1]*y+b[2]*z-point[0];
  const dy=to.x[1]+b[3]*x+b[4]*y+b[5]*z-point[1];
  return {x,dx,dy};
}

export function soleMotion(from,to,contacts,expected,previous){
  let load=0,mm=0,dx=0,dy=0,cop=0,approach=0;
  for(const {point,force} of contacts){
    assert(force>0);
    load+=force;
    const d=delta(from,to,point);
    mm+=force*Math.hypot(d.dx,d.dy);
    dx+=force*d.dx;
    dy+=force*d.dy;
    cop+=force*d.x;
    // Vitesse d’arrivée sur l’intervalle précédant le contact, rotation comprise.
    if(previous){
      const pre=delta(from,previous,point);
      approach+=force*Math.hypot(pre.dx,pre.dy)*hz;
    }
  }
  assert(Math.abs(load-expected)<1e-8,'Charge de contact incohérente');
  const scale=load>0?1000/load:0;
  return {load,mm:mm*scale,dx:dx*scale,dy:dy*scale,cop:cop*scale,
    approach:previous?approach*scale:null};
}

class Foot {
  ring=new Float64Array(windowTicks);
  sum=0;
  score=-1;
  total=0;
  x=0;
  y=0;
  ticks=0;
  impulse=0;
  allImpulse=0;
  peak=0;
  releaseMM=0;
  stances=[];
  add(i,{load,mm,dx,dy,cop,approach},offset){
    const loaded=load>30,slot=i%windowTicks;
    this.sum-=this.ring[slot];
    this.ring[slot]=loaded?mm:0;
    this.sum+=this.ring[slot];
    if(i+1>=windowTicks&&this.sum>this.score){
      this.score=this.sum;
      this.start=i+1-windowTicks;
    }
    this.allImpulse+=load/hz;
    if(load===0){
      this.touch=null;
      return;
    }
    // Une décharge partielle ne redémarre ni la fenêtre ni la réception.
    this.touch??={contact:i,approachMMs:approach};
    if(!loaded)return;
    const s=this.touch;
    if(s.loaded===undefined){
      Object.assign(s,{loaded:i,earlyMM:0,laterMM:0,postMM:0,firstX:cop,minX:cop,maxX:cop});
      this.stances.push(s);
    }
    s.end=i+1;
    s.lastX=cop;
    s.minX=Math.min(s.minX,cop);
    s.maxX=Math.max(s.maxX,cop);
    // Le premier appui est déjà au sol au début de la poussée.
    if(s.contact>0&&i-s.loaded<80)s.earlyMM+=mm;
    else s.laterMM+=mm;
    if(offset>=0)s.postMM+=mm;
    if(offset>=-200&&offset<600)this.releaseMM+=mm;
    this.impulse+=load/hz;
    this.ticks++;
    this.total+=mm;
    this.x+=dx;
    this.y+=dy;
    this.peak=Math.max(this.peak,mm*hz);
  }
  result(){
    return {start:this.start,score:this.score,mm:this.total,net:[this.x,this.y],
      loadedTicks:this.ticks,impulseNs:this.impulse,allImpulseNs:this.allImpulse,
      meanMMs:this.ticks?this.total*hz/this.ticks:0,peakMMs:this.peak,
      releaseMM:this.releaseMM,stances:this.stances};
  }
}

export class SlipMeter {
  feet={7:new Foot(),10:new Foot()};
  ticks=0;
  unavailable=0;
  retries=0;
  saturated=0;
  constructor(releaseTicks){
    assert(Number.isSafeInteger(releaseTicks)&&releaseTicks>0);
    this.release=releaseTicks;
  }
  get complete(){return this.ticks===this.release+4*hz}
  before(p){
    this.p=p;
    this.contacts={7:[],10:[]};
    for(const id of feet)this.feet[id].from=pose(p.data,id);
  }
  // Appelé par Recovery.step après la résolution, avant le rafraîchissement.
  inspect=()=>{
    const {mj,model:m,data:d,contactBuffer}=this.p;
    const cs=d.contact;
    try{
      for(let j=0;j<d.ncon;j++){
        const c=cs.get(j);
        try{
          const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2],id=a+b;
          if(a*b!==0||!feet.includes(id))continue;
          mj.mj_contactForce(m,d,j,contactBuffer);
          const force=contactBuffer.GetView()[0];
          if(force>0)this.contacts[id].push({point:c.pos.slice(),force});
        }finally{c.delete()}
      }
    }finally{cs.delete()}
  };
  after(p,c){
    const loads=p.reactions.normalLoads;
    const sample={};
    for(const id of feet){
      const f=this.feet[id];
      sample[id]=soleMotion(f.from,pose(p.data,id),this.contacts[id],loads[id]??0,f.previous);
      f.previous=f.from;
    }
    if(c.state.phase==='Appui indisponible')this.unavailable++;
    if(p.balance?.retried)this.retries++;
    if(p.balance?.saturated?.length)this.saturated++;
    this.add(sample);
  }
  add(sample){
    assert(!this.complete);
    for(const id of feet)this.feet[id].add(this.ticks,sample[id],this.ticks-this.release);
    this.ticks++;
  }
  result(){
    assert(this.complete,'Trace de glissement incomplète');
    const feet={7:this.feet[7].result(),10:this.feet[10].result()};
    const foot=feet[7].score>=feet[10].score?7:10;
    const {start,score}=feet[foot];
    assert(Number.isFinite(score)&&score>=0);
    return {ticks:this.ticks,foot,start,score,feet,
      solver:{unavailable:this.unavailable,retries:this.retries,saturated:this.saturated}};
  }
}
