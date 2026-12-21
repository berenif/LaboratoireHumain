import assert from 'node:assert/strict';
import {cases} from '../balance-cases.mjs';
import {sole,vec} from '../../web/dist/recovery.js';
import {plan,sha} from './plan.mjs';
import {world,hz,axis,feet,force} from './world.mjs';
import {Steps} from './steps.mjs';
import {variant} from './variant.mjs';

export const files=['scripts/p1/world.mjs','scripts/p1/steps.mjs','scripts/p1/variant.mjs'];
const spec=plan.symmetry;
export function jobs(){
  const rows=cases(spec.series,spec.round),pairs=[];
  for(let i=0;i<rows.length;i+=2){
    const original=rows[i],opposite=rows[i+1];
    const {degrees,...rest}=original,{degrees:other,...paired}=opposite;
    assert.equal(degrees+other,360);
    assert.deepEqual(rest,paired);
    pairs.push({id:'long/'+i+'-'+(i+1),original,opposite});
  }
  return pairs;
}

// Retourner seulement la préférence par défaut, sans changer l'alternance
// après une réception ni le choix du pied déjà allégé.
const tie='light??(a.last===10 ? 7 : 10)';
const {Balance:MirrorTie}=await import(variant('balance',[[tie,'light??(a.last===7 ? 10 : 7)']]));

export function reflect(v,yaw){
  const a=yaw*Math.PI/90,c=Math.cos(a),s=Math.sin(a);
  return [c*v[0]+s*v[1],s*v[0]-c*v[1],...v.slice(2)];
}
export function quaternion([w,x,y,z],yaw){
  const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [c*w+s*z,-c*x-s*y,c*y-s*x,s*w-c*z];
}

const mirrorBody=id=>id<5?id:id<8?id+3:id<11?id-3:id<14?id+3:id-3;
const opposite=name=>name.replace(/^(left|right)_/,(_,side)=>side==='left'?'right_':'left_');
function mapping(p){
  return p.joints.map(j=>{
    const twin=p.joints.find(k=>k.name===opposite(j.name));
    const sign=/^(abdomen_[xz]|(left|right)_(ankle_x|shoulder[12]))$/.test(j.name)?-1:1;
    return {j,twin,sign};
  });
}
function initial(p,c){
  const d=p.data;
  return {q:[...d.qpos],v:[...d.qvel],warm:[...d.qacc_warmstart],ctrl:[...d.ctrl],
    loads:feet.map(f=>p.reactions.normalLoads[f]),frame:c.memory.frame.slice(),body:{...c.memory.body}};
}

// Après deux secondes de station, avant toute poussée. La vitesse angulaire
// libre est locale, la translation est dans le monde. Utiliser les adresses
// du MJCF, car les moteurs de cheville ne suivent pas l'ordre des qpos.
export function prepare(w,condition,yaw){
  const {p,c}=w,{data:d}=p;
  for(let i=0;i<2*hz-1;i++)w.step();
  const previousLeft=sole(p,10);
  w.step();
  const a=c.memory;
  assert(feet.every(id=>p.reactions.normalLoads[id]>30));
  assert(!a.motion&&!a.last&&!a.support&&!a.swing&&!a.returning&&!a.adaptive&&!c.getup&&!p.fallen);
  const mirrored=condition==='mirror'||condition==='mirrorTie',translated=condition==='translated';
  const position=v=>mirrored?reflect(v,yaw):translated?[v[0]+spec.translationM[0],v[1]+spec.translationM[1],...v.slice(2)]:v;
  const velocity=v=>mirrored?reflect(v,yaw):v;
  const target=Array.from({length:p.model.nbody-1},(_,i)=>{
    const id=i+1,other=mirrored?mirrorBody(id):id;
    return {id,x:position(vec(d.xpos,3*other)),v:velocity(vec(d.cvel,6*other+3))};
  });
  const before=initial(p,c);
  if(mirrored||translated){
    d.qpos.set(position(before.q.slice(0,3)));
    if(mirrored){
      d.qpos.set(quaternion(before.q.slice(3,7),yaw),3);
      for(const field of [d.qvel,d.qacc_warmstart,d.qacc]){
        field.set(reflect(field.slice(0,3),yaw));
        field[3]*=-1;
        field[5]*=-1;
      }
      const commands=p.command.slice(),acc=d.qacc.slice();
      for(const {j,twin,sign} of mapping(p)){
        d.qpos[j.q]=sign*before.q[twin.q];
        d.qvel[j.v]=sign*before.v[twin.v];
        d.qacc_warmstart[j.v]=sign*before.warm[twin.v];
        d.qacc[j.v]=sign*acc[twin.v];
        d.ctrl[j.a]=sign*before.ctrl[twin.a];
        const cmd=commands[twin.a];
        p.command[j.a]={name:j.name,requested:sign*cmd.requested,applied:sign*cmd.applied};
      }
      a.force=velocity(a.force);
      a.frame=velocity(a.frame);
      a.initialAxis=velocity(a.initialAxis);
      a.lastClear=previousLeft;
      for(const key of ['rest','burden','bias','load','separation'])a.body[key]*=-1;
      const r=p.reactions;
      r.normalLoads=Object.fromEntries(Object.entries(r.normalLoads).map(([id,f])=>[mirrorBody(Number(id)),f]));
      r.supportedBodies=r.supportedBodies.map(mirrorBody);
      p.balance.saturated=p.balance.saturated.map(opposite);
    }
    p.balance.com=position(p.balance.com);
    p.balance.velocity=velocity(p.balance.velocity);
    p.balance.support=position(p.balance.support);
    // Recalcul cinématique seul. La réaction du dernier pas intégré reste
    // celle de la station, avec échange des deux semelles dans le miroir.
    c.refresh(c.state.points.map(position));
  }
  const after=initial(p,c);
  assert.deepEqual(after.loads,mirrored?before.loads.slice().reverse():before.loads);
  let errorM=0,errorMS=0;
  for(const {id,x,v} of target){
    for(let i=0;i<3;i++){
      errorM=Math.max(errorM,Math.abs(d.xpos[3*id+i]-x[i]));
      errorMS=Math.max(errorMS,Math.abs(d.cvel[6*id+3+i]-v[i]));
    }
  }
  assert(errorM<1e-12&&errorMS<1e-12,'Réflexion des corps inexacte');
  return {before:sha(JSON.stringify(before)),after,errorM,errorMS};
}

function sample(lab,pair,condition){
  const job=['original','translated'].includes(condition)?pair.original:pair.opposite;
  const {yaw,degrees,newtons,seconds}=job;
  const w=world(lab,{yaw,Controller:condition==='mirrorTie'?MirrorTie:lab.Controller});
  const {p,c}=w;
  try{
    const start=prepare(w,condition,yaw);
    const duration=Math.round(seconds*hz),direction=axis(degrees+yaw);
    const meter=new Steps(p,direction);
    const applied=force(degrees+yaw,newtons);
    p.push={body:1,remaining:(duration-.5)*p.dt,force:applied,held:true};
    let launch=null;
    for(let i=0;i<duration+4*hz;i++){
      assert.equal(!!p.push,i<duration);
      meter.before(p);
      const body=c.memory.body,load=body.load,ease=body.ease;
      w.step(()=>meter.inspect(p));
      meter.after(p,c);
      if(!launch&&c.memory.swing){
        const [x,y]=c.memory.frame;
        const lateral=x*direction[1]-y*direction[0];
        const rule=Math.abs(lateral)>spec.tieLateral?'lateral':ease>.20&&Math.abs(load)>.06?'light':'tie';
        launch={tick:i,foot:c.memory.swing.id,rule,load,ease,lateral};
      }
    }
    return {condition,start,launch,applied,...meter.result(),trajectory:w.signature()};
  }finally{w.dispose()}
}

export function measure(lab,pair){
  return spec.conditions.map(name=>sample(lab,pair,name));
}
