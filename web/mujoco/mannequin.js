// Display transforms are absolute, in metres, reconstructed from one sample.
// Nothing here changes the simulated bodies, their contacts or their mass.
import {companionPose} from './companion-pose.js';
import {heightAt} from './terrain.js';
import {Euler,MathUtils,Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';

const V=(...xyz)=>new Vector3(...xyz);

export function bodyMatrix(matrix,frame,id){
  const {xmat:r,xpos:p}=frame,k=9*id,t=3*id;
  return matrix.set(r[k],r[k+1],r[k+2],p[t],r[k+3],r[k+4],r[k+5],p[t+1],
    r[k+6],r[k+7],r[k+8],p[t+2],0,0,0,1);
}

// Share the opening glance between the eyes and the neck. Fade it before
// the camera reaches the back of the head, where the yaw wraps around.
function meetEyes(head,e,eye,companion){
  if(!eye||!e.eyeContact)return e;
  const {x,y,z}=new Vector3(...eye).applyMatrix4(head.clone().invert());
  const yaw=Math.atan2(y,x),pitch=-Math.atan2(z,Math.hypot(x,y));
  const amount=e.eyeContact*(1-MathUtils.smoothstep(Math.abs(yaw),1.08,1.8))
    *(1-MathUtils.smoothstep(Math.abs(pitch),.46,1.35));
  const blend=(from,to)=>MathUtils.lerp(from,to,amount);
  const turn=MathUtils.clamp(.78*yaw,-.85,.85);
  const attention=Math.max(e.anticipation,e.surprise);
  const up=companion?MathUtils.smoothstep(-pitch,.12,.44):0;
  return {...e,turn:blend(e.turn,turn),nod:blend(e.nod,MathUtils.clamp(pitch,-.35,.35)-.09*up),
    liftEyes:e.liftEyes+.35*up*amount,
    tilt:blend(e.tilt,.026),gaze:blend(e.gaze,MathUtils.clamp((yaw-turn)/.32+e.gaze*attention,-1,1)),
    worry:blend(e.worry,.15)};
}

// Selection envelopes follow the slimmer limbs and wider face. The palm,
// sole and joint centres are still the measured ones.
const widths=[0,1,1.42,1.16,1,.8,.75,1,.8,.75,1,.84,1,1,.84,1,1];

export function mannequin(frame,{expressive=true,eye}={}){
  const matrices=[],maps=[];
  for(let id=1;id<=16;id++)matrices[id]=bodyMatrix(new Matrix4(),frame,id);
  const restMatrix=matrices[1];
  const origin=id=>V().fromArray(frame.xpos,3*id);
  const place=(id,m)=>{
    if(m.equals(matrices[id]))return;
    // Both shoulders still need the original torso transform below.
    maps[id]=matrices[id].clone().invert().premultiply(m);
    matrices[id]=m;
  };
  let e=expressive&&frame.expression;
  const motion=e?.available??0,held=frame.grab?.body;
  if(motion){
    // Use the recorded springs, without changing the bind lengths. The
    // held part or chain stays exactly on its MuJoCo grab coordinates.
    const spine=frame.morphology?.spine??1;
    const rest=matrices[1],lean=motion*e.lean,roll=motion*e.roll;
    const offset=V(.135*lean,e.sway,e.chest).multiplyScalar(spine);
    const chestPose=k=>rest.clone()
      .multiply(new Matrix4().makeTranslation(offset.x*k,offset.y*k,offset.z*k))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(roll*k,lean*k,motion*e.twist*k,'ZYX')));
    const torso=chestPose(1);
    if(held!==1)place(1,e.chestFree<1?chestPose(e.chestFree):torso);
    const k=e.waistFree;
    if(held!==3)place(3,matrices[3].clone()
      .multiply(new Matrix4().makeTranslation(.4*offset.x*k,.4*offset.y*k,.44*offset.z*k))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(.45*roll*k,.5*lean*k,motion*e.hips*k,'ZYX'))));
    if(held!==4)place(4,matrices[4].clone().multiply(new Matrix4().makeRotationZ(motion*e.hips*e.hipFree)));

    if(held!==2){
      const neck=V().setFromMatrixPosition(torso).sub(origin(1)).multiplyScalar(e.free);
      const head=matrices[2].clone().setPosition(origin(2).add(neck))
        .multiply(new Matrix4().makeTranslation(.10*lean*e.free,-.10*roll*e.free,e.rise));
      e=meetEyes(head,e,eye,frame.morphology?.id==='compact');
      const pivot=.063*spine;
      place(2,head.multiply(new Matrix4().makeTranslation(0,0,-pivot))
        .multiply(new Matrix4().makeRotationFromEuler(new Euler(e.tilt,e.nod,e.turn,'ZYX')))
        .multiply(new Matrix4().makeTranslation(0,0,pivot)));
    }

    const sockets=torso.equals(rest)?null:torso.clone().multiply(rest.clone().invert());
    const basis=new Quaternion().setFromRotationMatrix(rest),inverse=basis.clone().invert();
    const floor=p=>heightAt(frame.terrain,p.x,p.y);
    for(const upper of [11,14]){
      if(held>=upper&&held<=upper+2)continue;
      const side=upper===11?-1:1,root=origin(upper),bend=origin(upper+1),tip=origin(upper+2);
      const clearance=Math.min(bend.z-.035-floor(bend),tip.z-.04-floor(tip));
      const freedom=(side<0?e.rightFree:e.leftFree)*MathUtils.smoothstep(clearance,.18,.32);
      const gain=motion*freedom;
      if(!gain)continue;
      const shoulder=root.clone();
      if(sockets)shoulder.lerp(root.clone().applyMatrix4(sockets),freedom);
      shoulder.z+=gain*(.017*e.brace+.006*side*e.weight);
      const out=gain*(side*e.spread-.036*e.sideAccel);
      const rotate=angle=>basis.clone().multiply(new Quaternion().setFromEuler(
        new Euler(out,-gain*angle,0,'YXZ'))).multiply(inverse);
      const a=e.drag-side*e.swing,b=e.drag-side*e.trail+.09*e.run+.16*e.brace;
      if(!a&&!b&&!out&&shoulder.equals(root))continue;
      const swing=rotate(a),trail=rotate(b);
      const elbow=bend.clone().sub(root).applyQuaternion(swing).add(shoulder);
      const palm=tip.clone().sub(bend).applyQuaternion(trail).add(elbow);
      const move=(id,q,p)=>place(id,new Matrix4().makeRotationFromQuaternion(q).multiply(matrices[id]).setPosition(p));
      move(upper,swing,shoulder);
      move(upper+1,trail,elbow);
      move(upper+2,trail,palm);
    }
  }
  if(frame.morphology?.id==='compact')
    return companionPose(frame,{matrices,com:frame.com,terrain:frame.terrain,expression:e},restMatrix);
  const point=(id,p)=>maps[id]?V(...p).applyMatrix4(maps[id]).toArray():p;
  const geometries=frame.geometries.map(g=>({
    ...g,a:point(g.body,g.a),b:point(g.body,g.b),radius:g.radius*widths[g.body]
  }));
  return {matrices,geometries,point,com:frame.com,terrain:frame.terrain,expression:e};
}
