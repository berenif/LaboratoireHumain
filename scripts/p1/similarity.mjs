import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ReplayPair,exampleTape} from '../../web/dist/command-replay.js';
import {GuidedBalance} from '../../web/dist/guided-balance.js';
import {readContacts} from '../../web/dist/plantar-motion.js';
import {matching} from '../../web/dist/gait-analysis.js';
import {plan,protocol,sha} from './plan.mjs';
import {trace} from './measure.mjs';

export const files=['command-replay','gait-analysis','walk-trial','recorder'].map(x=>'web/dist/'+x+'.js');
const {hz,transitions,similarity:spec,adaptiveRecovery:adaptive}=protocol;
for(const [key,value] of Object.entries(matching))assert.equal(value,spec[key],key);
const ticks=seconds=>Math.round(seconds*hz);
function tape({body,startS,pull,forceN}){
  let tick=ticks(startS);
  const onset=tick,changes=[];
  const idle=tick=>changes.push({tick,kind:'idle',start:true,adaptive,vector:null});
  if(tick>0)idle(0);
  if(pull){
    for(const [distance,duration,yaw=0] of pull){
      const start=tick===onset;
      const vector=[distance*Math.cos(yaw),distance*Math.sin(yaw),0];
      changes.push({tick,kind:'drag',start,adaptive,vector,...start?{body,local:[0,0,0]}:{}});
      tick+=ticks(duration);
    }
  }else{
    changes.push({tick,kind:'push',start:true,held:true,body,adaptive,vector:[forceN,0,0]});
    tick+=ticks(spec.durationS);
  }
  idle(tick);
  return {hz,yaw:0,onset,end:tick+ticks(spec.afterReleaseS),relative:true,changes};
}
export function jobs(){
  const rows=[];
  for(const body of spec.bodies)for(const speedMS of spec.pullMS){
    const distance=.08+.42*(speedMS-.14)/(protocol.maxPullMS-.14);
    rows.push({id:'pull/'+body+'/'+speedMS,body,speedMS,
      tape:tape({body,startS:spec.startS,pull:[[distance,spec.durationS]]})});
  }
  for(const forceN of spec.pushN)rows.push({id:'push/'+forceN,body:1,forceN,
    tape:tape({body:1,startS:spec.startS,forceN})});
  for(const [i,t] of transitions.entries())rows.push({id:'transition/'+i,body:t.body,tape:tape(t)});
  if(plan.coordination.example)rows.push({id:'example',body:16,tape:exampleTape(adaptive)});
  for(const {tape:{changes}} of rows){
    assert.equal(changes[0].tick,0);
    for(let i=1;i<changes.length;i++)assert(changes[i].tick>changes[i-1].tick);
  }
  return rows;
}

// Demi-intervalles [début, fin[ en ticks depuis le début de la bande,
// sans compter deux fois deux points de contact des mêmes segments.
function mark(series,key,tick){
  const events=series[key]??=[],last=events.at(-1);
  if(last?.[1]===tick+1)return;
  if(last?.[1]===tick)last[1]++;
  else events.push([tick,tick+1]);
}
function record(world){
  const hash=createHash('sha256'),contacts={},saturation={};
  const {p,controller}=world,step=controller.step.bind(controller);
  let tick=0;
  controller.step=inspect=>{
    step(inspect?()=>{
      inspect();
      if(world.observer.bodyOther)readContacts(p,[],(a,b)=>{
        if(a&&b)mark(contacts,Math.min(a,b)+'-'+Math.max(a,b),tick);
      });
    }:null);
    if(world.observer)for(const j of world.observer.joints){
      if(Math.abs(p.data.ctrl[j.a])>=1-1e-8)mark(saturation,j.name,tick);
    }
    trace(hash,p.data);
    tick++;
  };
  return ()=>{
    const {report:{physical,behaviour,quality,coordination,stop,complete,controller,profile}}=world.finish();
    const cycles=world.observer.cycles;
    return {trajectory:hash.digest('hex'),ticks:tick,controller,profile,complete,physical,behaviour,quality,
      coordination,stop,contacts,saturation,cycles,cyclesSHA256:sha(JSON.stringify(cycles))};
  };
}

class Disabled extends GuidedBalance {
  constructor(p,options){super(p,{...options,guided:false})}
}
export function measure(lab,{tape}){
  const pair=new ReplayPair(lab,tape);
  try{
    // L'atelier conserve ReplayWorld privé. Chaque monde a sa propre physique.
    const ReplayWorld=pair.worlds[0].constructor;
    pair.worlds.push(new ReplayWorld(lab,tape,Disabled));
    const logs=pair.worlds.map(record);
    while(pair.advance()){ /* Une seule horloge pour les trois mondes. */ }
    for(const world of pair.worlds)assert.equal(world.index,tape.changes.length);
    const result=logs.map(finish=>finish());
    // Ne stocker qu'une fois les courbes identiques. Conserver toute divergence.
    if(result[2].cyclesSHA256===result[0].cyclesSHA256)delete result[2].cycles;
    return result;
  }finally{pair.dispose()}
}
