// The display rig is rebuilt from one sample, never from the previous render.
// All positions here are in metres. The soles stay in MuJoCo coordinates.
import {Euler,MathUtils,Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';
import {heightAt} from './terrain.js';

const V=(...xyz)=>new Vector3(...xyz);
const legScale=.64,spineScale=.72,armScale=.68,helmetScale=1.28;
const shoulderOffset=.193,shoulderHeight=.044;
// The hip is 40 mm below the pelvis. Keep the ankle hinge and sole full size.
const ankleHeight=.054,soleRadius=.027,unscaledHeight=.04+ankleHeight+soleRadius;

export function bodyMatrix(matrix,frame,id){
  const {xmat:r,xpos:p}=frame,k=9*id,t=3*id;
  return matrix.set(r[k],r[k+1],r[k+2],p[t],r[k+3],r[k+4],r[k+5],p[t+1],
    r[k+6],r[k+7],r[k+8],p[t+2],0,0,0,1);
}

// In flight preserve the clearance below the lowest part of the body.
// During a rise the hands or knees can touch before either foot.
export function displayCom(frame){
  const [x,y,z]=frame.com;
  // La silhouette suit la hauteur absolue des semelles. La garde mesurée
  // sur une marche est une distance au solide et peut être horizontale.
  let low=Infinity;
  for(const g of frame.geometries)low=Math.min(low,Math.min(g.a[2],g.b[2])-g.radius);
  const legs=Math.max(0,frame.xpos[3*4+2]-unscaledHeight-Math.max(frame.terrain?.base??0,low));
  return [x,y,z-(1-legScale)*legs];
}

// Ease a joint onto the floor as its physical counterpart reaches contact.
// Use clearance rather than centre height because the two radii differ.
function groundJoint(joint,clearance,radius,scale,floor){
  clearance-=floor;
  const free=MathUtils.smoothstep(clearance,0,.18);
  joint.z=MathUtils.lerp(floor+radius+scale*Math.max(0,clearance),Math.max(floor+radius,joint.z),free);
}

// Scale along a limb axis, independently of its girth. In particular the
// forearm runs diagonally through all three local axes.
function stretch({x,y,z},length,width=1){
  const k=length-width;
  return new Matrix4().set(width+k*x*x,k*x*y,k*x*z,0,
    k*y*x,width+k*y*y,k*y*z,0,
    k*z*x,k*z*y,width+k*z*z,0,0,0,0,1);
}

// Aim the visor along local +X. When orbiting behind him, ease back to the
// recorded pose before the yaw wraps, keeping the neck in a natural range.
function meetEyes(head,e,eye){
  if(!eye||!e.eyeContact)return e;
  const {x,y,z}=V(...eye).applyMatrix4(head.clone().invert());
  const yaw=Math.atan2(y,x),pitch=-Math.atan2(z,Math.hypot(x,y));
  const amount=e.eyeContact*(1-MathUtils.smoothstep(Math.abs(yaw),1.08,1.8))
    *(1-MathUtils.smoothstep(Math.abs(pitch),.46,1.35));
  const blend=(from,to)=>MathUtils.lerp(from,to,amount);
  return {...e,turn:blend(e.turn,MathUtils.clamp(yaw,-1.16,1.16)),
    nod:blend(e.nod,MathUtils.clamp(pitch,-.46,.46)),tilt:blend(e.tilt,.16),
    gaze:blend(e.gaze,e.gaze*Math.max(e.anticipation,e.surprise)),worry:blend(e.worry,.95)};
}

export function mannequin(frame,{expressive=true,eye,com=displayCom(frame)}={}){
  const matrices=[],maps=[],radii=[];
  const {spine=1,legs=1,arms=1}=frame.morphology??{};
  const origin=id=>V().fromArray(frame.xpos,3*id);
  const floor=p=>heightAt(frame.terrain,p.x,p.y);
  const body=id=>bodyMatrix(new Matrix4(),frame,id);
  function place(id,matrix,radius){
    matrices[id]=matrix;
    radii[id]=radius;
    maps[id]=matrix.clone().multiply(body(id).invert());
  }
  // When the body lies down, shorten the legs in the plane of the floor
  // too. Stay centred over the measured supports throughout upright gait.
  const pelvis=origin(4),feet=origin(7).lerp(origin(10),.5);
  const base=floor(pelvis);
  const shift=feet.sub(pelvis).multiplyScalar((1-legScale)*(1-MathUtils.smoothstep(pelvis.z-base,.15,.65)));
  shift.z=Math.max(com[2]-frame.com[2],base+.068-Math.min(origin(5).z,origin(8).z));
  const waist=pelvis.clone().lerp(origin(3),spineScale).add(shift);
  const chest=pelvis.clone().lerp(origin(1),spineScale).add(shift);
  const neck=origin(2).sub(origin(1));
  const shoulderZ=shoulderHeight*frame.xmat[17]-shoulderOffset*Math.abs(frame.xmat[16]);
  chest.z=Math.max(chest.z,floor(chest)+.066-shoulderZ,floor(chest.clone().add(neck))+.12-neck.z);
  const rest=body(1).setPosition(chest);
  const abdomen=body(3).setPosition(waist),hips=body(4).setPosition(pelvis.add(shift));
  let torso=rest,ribcage=rest;
  let e=expressive&&frame.expression;
  const motion=e?.available??0,held=frame.grab?.body;
  const lean=motion?motion*e.lean:0,roll=motion?motion*e.roll:0;
  // Slide the sockets within the overlapping waist and neck bands. Rotations
  // precede the fixed shell proportions so they never shear the hard parts.
  if(motion){
    const offset=V(.135*lean,e.sway,e.chest).multiplyScalar(spine);
    const chestPose=k=>rest.clone()
      .multiply(new Matrix4().makeTranslation(offset.x*k,offset.y*k,offset.z*k))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(roll*k,lean*k,motion*e.twist*k,'ZYX')));
    // Keep the shoulder sockets active even during a direct chest grab.
    torso=chestPose(1);
    ribcage=held===1?rest:e.chestFree<1?chestPose(e.chestFree):torso;
    const k=e.waistFree;
    if(held!==3)abdomen.multiply(new Matrix4().makeTranslation(.4*offset.x*k,.4*offset.y*k,.44*offset.z*k))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(.45*roll*k,.5*lean*k,motion*e.hips*k,'ZYX')));
    if(held!==4)hips.multiply(new Matrix4().makeRotationZ(motion*e.hips*e.hipFree));
  }
  place(4,hips.scale(V(1.13,1.10,.88)),1.08);
  place(3,abdomen.scale(V(1.2,1.16,spineScale)),1.22);
  place(1,ribcage.clone().scale(V(1.20,1.13,spineScale)),1.22);

  // Turn the whole helmet (including its visor) about the neck socket.
  const neckBase=V().setFromMatrixPosition(held===2?rest:torso);
  if(motion&&e.free<1)neckBase.lerp(chest,1-e.free);
  const head=body(2).setPosition(neckBase.add(neck));
  if(motion&&held!==2){
    head.multiply(new Matrix4().makeTranslation(.10*lean*e.free,-.10*roll*e.free,e.rise));
    e=meetEyes(head,e,eye);
    head.multiply(new Matrix4().makeTranslation(0,0,-.065))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(e.tilt,e.nod,e.turn,'ZYX')))
      .multiply(new Matrix4().makeTranslation(0,0,.065));
  }
  place(2,head.scale(V(helmetScale,helmetScale,helmetScale)),helmetScale);

  // Align each sleeve with its two displayed pivots. The mesh already has
  // the new proportions. The pick and force coordinates start at full size.
  function link(id,from,to,start,end,ratio,radius){
    const u=to.clone().sub(from),v=end.clone().sub(start);
    const scale=v.length()/u.length();
    const rotation=new Quaternion().setFromUnitVectors(u.normalize(),v.normalize());
    const m=new Matrix4().makeRotationFromQuaternion(rotation).setPosition(start);
    matrices[id]=m.clone().multiply(stretch(u,scale/ratio)).multiply(body(id).setPosition(0,0,0));
    maps[id]=m.multiply(stretch(u,scale,radius)).multiply(new Matrix4().makeTranslation(-from.x,-from.y,-from.z));
    radii[id]=radius;
  }
  for(const thigh of [5,8]){
    const shin=thigh+1,foot=thigh+2;
    const hip=origin(thigh),knee=V(0,0,.02*legs).applyMatrix4(body(shin));
    const ankle=V(0,0,ankleHeight).applyMatrix4(body(foot));
    const top=hip.clone().add(shift);
    // Share the reach from hip to planted ankle between thigh and shin.
    const middle=ankle.clone().lerp(knee,legScale)
      .addScaledVector(top.clone().sub(ankle.clone().lerp(hip,legScale)),.48);
    groundJoint(middle,knee.z-.05,.06,legScale,floor(knee));
    link(thigh,hip,knee,top,middle,legScale,1.23);
    link(shin,knee,ankle,middle,ankle,legScale,1.26);
    matrices[foot]=body(foot);
  }

  const basis=new Quaternion().setFromRotationMatrix(rest),inverse=basis.clone().invert();
  for(const upper of [11,14]){
    const side=upper===11?-1:1;
    const socket=V(0,side*shoulderOffset,shoulderHeight).multiplyScalar(spine);
    const shoulder=socket.clone().applyMatrix4(rest);
    const root=origin(upper),bend=origin(upper+1),tip=origin(upper+2);
    const elbow=bend.clone().sub(root).multiplyScalar(armScale);
    const hand=tip.clone().sub(bend).multiplyScalar(armScale);
    const wrist=body(upper+2);
    // Keep the entire held chain on its unanimated compact pivots. On the
    // free side, rotate the two measured bones separately in torso axes.
    const clearance=Math.min(bend.z-.035-floor(bend),tip.z-.04-floor(tip));
    const freedom=motion?(side<0?e.rightFree:e.leftFree)*MathUtils.smoothstep(clearance,.18,.32):0;
    if(motion&&freedom&&!(held>=upper&&held<=upper+2)){
      const gain=motion*freedom;
      shoulder.lerp(socket.applyMatrix4(torso),freedom);
      shoulder.z+=gain*(.017*e.brace+.006*side*e.weight);
      const out=gain*(side*e.spread-.036*e.sideAccel);
      const rotate=angle=>basis.clone().multiply(new Quaternion().setFromEuler(
        new Euler(out,-gain*angle,0,'YXZ'))).multiply(inverse);
      const relaxed=1-e.pace;
      elbow.applyQuaternion(rotate(e.drag-side*e.swing-.052*relaxed));
      const bendRotation=rotate(e.drag-side*e.trail+.108*relaxed+.09*e.run+.16*e.brace);
      hand.applyQuaternion(bendRotation);
      wrist.premultiply(new Matrix4().makeRotationFromQuaternion(bendRotation));
    }
    elbow.add(shoulder);
    hand.add(elbow);
    const z=hand.z;
    groundJoint(hand,tip.z-.04,.056,armScale,floor(tip));
    elbow.z+=(hand.z-z)*.5;
    groundJoint(elbow,bend.z-.035,.05,armScale,floor(bend));
    link(upper,root,bend,shoulder,elbow,armScale,1.43);
    link(upper+1,bend,tip,elbow,hand,armScale,1.55);
    place(upper+2,wrist.setPosition(hand).scale(V(1.38,1.38,1.38)),1.38);
  }
  // Les coques sont dessinées aux cotes d'origine. Leurs articulations
  // et les volumes de sélection suivent déjà les nouveaux repères physiques.
  if(frame.morphology){
    for(let id=1;id<=16;id++){
      if(id===7||id===10)continue;
      const factor=id<5?spine:id<11?legs:arms;
      matrices[id].scale(V(factor,factor,factor));
    }
  }
  const point=(id,p)=>maps[id]?V(...p).applyMatrix4(maps[id]).toArray():p;
  const geometries=frame.geometries.map(g=>maps[g.body]?{
    ...g,a:point(g.body,g.a),b:point(g.body,g.b),radius:g.radius*radii[g.body]
  }:g);
  return {matrices,geometries,point,com,expression:e};
}
