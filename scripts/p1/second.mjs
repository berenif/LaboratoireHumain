import assert from 'node:assert/strict';
import {origin} from '../../web/dist/recovery.js';
import {readContacts} from '../../web/dist/plantar-motion.js';
import {plan,read,directory} from './plan.mjs';
import {world,hz,axis,feet,force,horizontal} from './world.mjs';
import {Steps} from './steps.mjs';
import {variant} from './variant.mjs';

const extraFile=directory+'/second-supplement.json';
export const extra=read(extraFile);
assert.equal(extra.maxNewCommands,1);
export const files=[extraFile,'scripts/p1/world.mjs','scripts/p1/steps.mjs','scripts/p1/variant.mjs'];
const spec=plan.second;
assert.equal(spec.contactTicks,40);
assert.equal(spec.contactN,30);
export function jobs(){
  return spec.pulses.flatMap(([newtons,ticks])=>spec.angles.map(degrees=>({
    id:'second/'+[degrees,newtons,ticks].join('-'),degrees,newtons,ticks
  })));
}

// Lire la composante verticale du torseur prévu pour chaque pied dans le
// dernier problème résolu. Un pied hors de la liste d'appui reçoit zéro.
// Une résolution absente (notamment GetUp) ne produit pas de mesure.
const ok='    if(!result.ok)return false;';
const dynamics=variant('balance-dynamics',[[ok,ok+`
    this.ctl.forecast={7:0,10:0};
    for(const [index,id] of stance.entries())this.ctl.forecast[id]=result.x[N+6*index+2];`]]);
const catchIf='if(!walking&&!a.gait&&!a.swing&&!a.returning&&d.time>.79&&due&&weight>80){';
const {Balance:Instrumented}=await import(variant('balance',[
  ["from './balance-dynamics.js'","from '"+dynamics+"'"],
  ['if(!walking){\n      followThrough(p,a,ref);','if(!walking&&!this.hold){\n      followThrough(p,a,ref);'],
  [catchIf,catchIf.replace('if(','if(!this.hold&&')]
]));

function window(){
  return {ticks:0,solved:0,selfTicks:0,selfPeakN:0,otherTicks:0,otherPeakN:0,
    feet:feet.map(id=>({id,loaded:0,travelMm:0,slipMm:0,absErrorNs:0,peakErrorN:0}))};
}
function observe(stats,p,c,meter,prev,self,other){
  stats.ticks++;
  if(self>0)stats.selfTicks++;
  if(other>0)stats.otherTicks++;
  stats.selfPeakN=Math.max(stats.selfPeakN,self);
  stats.otherPeakN=Math.max(stats.otherPeakN,other);
  if(c.forecast)stats.solved++;
  for(const [i,f] of stats.feet.entries()){
    const load=p.reactions.normalLoads[f.id]??0,foot=meter.feet[i];
    if(load>spec.contactN){
      f.loaded++;
      f.travelMm+=1000*horizontal(foot.from,origin(p,f.id));
      f.slipMm+=foot.total-prev[i];
    }
    if(c.forecast){
      const err=Math.abs(c.forecast[f.id]-load);
      f.absErrorNs+=err/hz;
      f.peakErrorN=Math.max(f.peakErrorN,err);
    }
  }
}

function trial(lab,{degrees,newtons,ticks},condition,marks={}){
  const control=condition==='control';
  const w=world(lab,{Controller:control?lab.Controller:Instrumented}),{p,c}=w;
  try{
    for(let i=0;i<2*hz;i++)w.step();
    const meter=new Steps(p,axis(degrees)),applied=force(degrees,newtons);
    p.push={body:1,remaining:(ticks-.5)*p.dt,force:applied,held:false};
    const launches=[],falls=[],rises=[],all=window();
    let gate=null,post=null,upright=null;
    for(let i=0;i<ticks+spec.restTicks;i++){
      assert.equal(!!p.push,i<ticks);
      if(p.push)assert.deepEqual(p.push.force,applied);
      const prev=meter.feet.map(f=>f.total),prior=c.memory.swing;
      let self=0,other=0;
      meter.before(p);
      c.forecast=null;
      w.step(()=>readContacts(p,meter.feet,(a,b,weight)=>{
        if(a&&b)self=Math.max(self,weight);
        else other=Math.max(other,weight);
      }));
      meter.after(p,c);
      const swing=c.memory.swing;
      if(swing&&swing!==prior)launches.push({tick:i,foot:swing.id,phase:c.memory.phase});
      if(gate&&launches.length===gate.launches+extra.maxNewCommands){
        marks.launch??={tick:i,prefix:w.signature()};
        if(!swing)marks.end??={tick:i+1,prefix:w.signature()};
        // La trajectoire du pas en cours reste commandée jusqu’au bout.
        if(condition===extra.extra)c.hold=true;
      }
      if(c.falls>falls.length)falls.push(i);
      if(c.rises>rises.length)rises.push(i);
      observe(all,p,c,meter,prev,self,other);
      if(gate){
        observe(post,p,c,meter,prev,self,other);
        if(!meter.fall&&!meter.other)observe(upright,p,c,meter,prev,self,other);
      }
      // Première réception indépendante, confirmée par 40 échantillons
      // consécutifs de charge. La première action modifiable est la suivante.
      if(!gate&&meter.placements.length){
        gate={tick:i+1,prefix:w.signature(),placement:meter.placements[0],ongoing:swing?.id??null,
          loads:feet.map(f=>p.reactions.normalLoads[f]??0),launches:launches.length};
        post=window();
        upright=window();
        if(condition==='hold')c.hold=true;
      }
    }
    assert.equal(falls.length,c.falls);
    assert.equal(rises.length,c.rises);
    if(c.hold)assert.equal(launches.length,gate.launches+(condition===extra.extra?extra.maxNewCommands:0),'Nouveau pas commandé malgré le maintien');
    return {condition,applied,gate,launches,falls,rises,all,post,upright,...meter.result(),trajectory:w.signature()};
  }finally{w.dispose()}
}

export function measure(lab,job){
  const marks={},onlyMarks={};
  const [free,hold]=spec.variants.map(name=>trial(lab,job,name,name==='unmodified'?marks:{}));
  const control=trial(lab,job,'control');
  assert.equal(free.trajectory,control.trajectory,'La lecture des réactions a modifié la commande');
  assert.deepEqual(free.gate,control.gate);
  assert.deepEqual(free.gate,hold.gate);
  assert.deepEqual(free.applied,hold.applied);
  if(!free.gate)assert.equal(free.trajectory,hold.trajectory);
  const only=trial(lab,job,extra.extra,onlyMarks);
  assert.deepEqual(free.gate,only.gate);
  assert.deepEqual(free.applied,only.applied);
  assert.deepEqual(marks,onlyMarks,'Divergence avant la fin de la deuxième commande');
  if(!marks.launch)assert.equal(free.trajectory,only.trajectory);
  return {free,hold,control:control.trajectory,only,marks,onlyMarks};
}
