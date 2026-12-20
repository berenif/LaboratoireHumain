import assert from 'node:assert/strict';
import {simulate} from '../check-balance.mjs';
import {plan,read,directory} from './plan.mjs';
import {world,hz,axis,feet,force,calm} from './world.mjs';
import {Steps} from './steps.mjs';

const extraFile=directory+'/restart-supplement.json';
export const extra=read(extraFile);
export const files=[extraFile,'scripts/p1/world.mjs','scripts/p1/steps.mjs'];
const spec=plan.restart;
export function jobs(){
  return spec.angles.flatMap(angle=>[[94,angle],[angle,(angle+135)%360]]
    .map(([fall,walk])=>({id:'restart/'+fall+'-'+walk,fall,walk})));
}

function start(lab,{fall}){
  const w=world(lab);
  for(let i=0;i<2*hz;i++)w.step();
  assert(feet.every(f=>w.p.reactions.normalLoads[f]>30));
  w.p.push={body:1,remaining:(spec.fallTicks-.5)/hz,force:force(fall,spec.fallN),held:false};
  return w;
}

function state(w,tick){
  const {p,c}=w;
  const loads=feet.map(f=>p.reactions.normalLoads[f]??0),total=loads[0]+loads[1];
  return {tick,loads,rightShare:total>0?loads[0]/total:null,phase:c.memory.phase,
    transfer:c.memory.returning!=null||c.memory.swing?.phase==='Rapprochement'};
}

// Dater les événements sur une réalisation sans deuxième effort. Une commande
// de transfert peut aussi déclencher le rapprochement dans le même intervalle.
// Préférer cette commande au changement de charge si elle précède le calme.
export function starts(ref){
  return spec.conditions.map(condition=>{
    if(condition==='quiet'||condition==='handoff')return ref[condition]?.tick??null;
    const [,delay]=condition.split('+');
    const t=ref.transfer?.tick;
    return t==null||t+Number(delay??0)>spec.limitTicks?null:t+Number(delay??0);
  });
}

function reference(lab,job){
  const w=start(lab,job),{p,c}=w,hashes=new Map();
  let handoff=null,command=null,share=null,quiet=null,stable=0;
  const early={};
  try{
    for(let i=0;i<spec.limitTicks;i++){
      assert.equal(!!p.push,i<spec.fallTicks);
      w.step();
      const tick=i+1;
      if(!c.rises)continue;
      hashes.set(tick,w.signature());
      const now=state(w,tick);
      handoff??=now;
      if(now.transfer&&!quiet)command??=now;
      if(now.rightShare!=null&&handoff.rightShare!=null&&Math.abs(now.rightShare-handoff.rightShare)>=.05)share??=now;
      stable=!c.getup&&p.data.xpos[8]>1.4&&calm(p)?stable+1:0;
      if(tick>=spec.fallTicks+spec.restTicks){
        for(const n of extra.calmTicks)if(stable>=n)early['calm'+n]??={...now,stable};
        if(stable>=hz)quiet??=now;
      }
      const t=command??share;
      if(quiet&&t&&tick>=t.tick+400)break;
    }
    const ref={handoff,command,share,quiet,transfer:command??share};
    const schedule=starts(ref).map((tick,i)=>({condition:spec.conditions[i],tick,
      prefix:tick==null?null:hashes.get(tick)}));
    const additional=extra.conditions.map(condition=>{
      const state=condition==='share'?share:early[condition]??null;
      const tick=state?.tick??null;
      return {condition,tick,state,prefix:tick==null?null:hashes.get(tick)};
    });
    return {ref:{...ref,schedule},additional};
  }finally{w.dispose()}
}

// GetUp peut renoncer à une tentative et en faire une autre sans nouvelle
// chute. Garder les événements aux deux niveaux. Le temps zéro correspond
// au début de la poussée qui provoque la chute.
class Events{
  falls=[];
  handoffs=[];
  attempts=[];
  frame=null;
  current=0;
  after(c,i){
    if(c.falls>this.falls.length)this.falls.push(i);
    if(c.rises>this.handoffs.length)this.handoffs.push(i+1);
    const frame=c.getup?.frame??null;
    if(frame!=null&&this.frame==null){
      this.current++;
      this.attempts.push({start:i,frame,mirror:c.getup.mirror,end:null,outcome:'open'});
    }
    if(c.getup)assert.equal(this.current,c.getup.attempts,'Compteur des tentatives GetUp');
    else this.current=0;
    if(this.frame!=null&&frame==null){
      const a=this.attempts.at(-1);
      a.end=i+1;
      a.outcome=c.getup?'aborted':'handoff';
    }
    this.frame=frame;
    assert.equal(this.falls.length,c.falls);
    assert.equal(this.handoffs.length,c.rises);
  }
  result(){
    return {falls:this.falls,handoffs:this.handoffs,attempts:this.attempts};
  }
}

function trial(lab,job,{condition,tick,prefix}){
  const w=start(lab,job),{p,c}=w,events=new Events();
  try{
    for(let i=0;i<(tick??spec.limitTicks);i++){
      assert.equal(!!p.push,i<spec.fallTicks);
      w.step();
      events.after(c,i);
    }
    if(tick==null)return {condition,at:null,...events.result(),trajectory:w.signature(),walk:null,stop:null};
    const at={...state(w,tick),prefix:w.signature(),falls:c.falls,rises:c.rises,attempts:events.attempts.length};
    assert.equal(at.prefix,prefix,'Histoire différente avant le départ');
    const meter=new Steps(p,axis(job.walk)),applied=force(job.walk,spec.walkN);
    p.push={body:1,remaining:(spec.walkTicks-.5)/hz,force:applied,held:true};
    for(let i=0;i<spec.walkTicks+spec.restTicks;i++){
      assert.equal(!!p.push,i<spec.walkTicks);
      meter.before(p);
      w.step(()=>meter.inspect(p));
      meter.after(p,c);
      events.after(c,tick+i);
    }
    return {condition,at,applied,...events.result(),...meter.result(),trajectory:w.signature()};
  }finally{w.dispose()}
}

export function measure(lab,job){
  const {ref,additional}=reference(lab,job);
  const trials=ref.schedule.map(entry=>trial(lab,job,entry));
  // Vérifier le point de départ contre la reproduction publiée, avec son
  // propre observateur de pas et ses compteurs de chute et de relevage.
  const [a,b]=simulate(lab,[
    {degrees:job.fall,newtons:spec.fallN,seconds:spec.fallTicks/hz},
    {degrees:job.walk,newtons:spec.walkN,seconds:spec.walkTicks/hz}
  ]);
  const quiet=trials.find(x=>x.condition==='quiet');
  const control={fall:a.fall,steady:a.steady,tick:Math.round(a.elapsed*hz),
    falls:b.falls,rises:b.rises,walk:b.walking.continuous,stop:b.stop.ok};
  if(a.steady){
    assert.equal(quiet.at.tick,control.tick);
    assert.equal(quiet.falls.length,b.falls);
    assert.equal(quiet.handoffs.length,b.rises);
    assert.equal(quiet.walk,control.walk);
    assert.equal(quiet.stop,control.stop);
  }
  const supplement=additional.map(entry=>trial(lab,job,entry));
  return {control,ref,trials,additional,supplement};
}
