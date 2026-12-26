// Display space only. The coat is authored around the middle of the ball
// of fur, in metres above/below a point 70 cm above the floor at rest.
import {Euler,Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';
import {heightAt} from './terrain.js';
import {smooth} from './human-rig.js';
import {feelerTip} from './companion-face.js';

const v=(...p)=>new Vector3(...p);
const origin=m=>v().setFromMatrixPosition(m);
const rotation=m=>new Quaternion().setFromRotationMatrix(m);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const compose=(p,q,x=1,y=x,z=x)=>new Matrix4().compose(p,q,v(x,y,z));
const local=(m,...xyz)=>v(...xyz).applyMatrix4(m);

// Reporter l'écart mesuré jusque sur le contour du coussinet. De trois
// quarts, une patte qui passe derrière la tête de l'oiseau semblerait le
// pousser. Conserver la profondeur et dégager la silhouette selon le rayon
// de vue. Près de l'axe optique, ne pas inventer de direction latérale.
function pawSurface(part,eye,tip,gap){
  const surface=v(...part.point);
  const normal=tip.clone().sub(v(...part.source)).normalize();
  const view=v(...eye).sub(surface).normalize();
  const space=Math.max(0,gap);
  // Rayon de la paume nue, puis marge des doigts et de leurs poils
  // lorsque les deux surfaces se séparent.
  const distance=part.radius+.104+space;
  surface.addScaledVector(normal,distance);
  normal.addScaledVector(view,-normal.dot(view));
  const side=normal.length();
  const pad=distance*(1-side)+.026*smooth(space/.017);
  return surface.addScaledVector(normal,Math.min(.117,pad)*smooth((side-.11)/.34)/(side||1));
}

function fitPaw(paw,tip,{parts,eye},radius){
  let first,second,near=Infinity,next=Infinity;
  for(const part of parts){
    const [x,y,z]=part.source;
    const gap=Math.hypot(tip.x-x,tip.y-y,tip.z-z)-part.radius-radius;
    if(gap<near){second=first;next=near;first=part;near=gap}
    else if(gap<next){second=part;next=gap}
  }
  if(near>=.175)return;
  const surface=pawSurface(first,eye,tip,near);
  // Lisser la jonction de deux sphères sans choisir un côté au hasard.
  if(next-near<.024)surface.lerp(pawSurface(second,eye,tip,next),.5*smooth(1-(next-near)/.024));
  paw.lerp(surface,smooth((.175-near)/.157));
}

// Bind the leg between two moving centres. Its axis runs from
// z=0 to z=.2. A submerged cap closes each end even in a deep fold.
function leg(a,b){
  const axis=b.clone().sub(a);
  const length=Math.max(.001,axis.length());
  const q=new Quaternion().setFromUnitVectors(v(0,0,1),axis.normalize());
  return compose(a,q,1,1,length/.2);
}

// Carry the cross-section around the elbow without twisting it. Each
// arm segment spans 24 cm of the 40 cm sleeve in the bind pose, leaving
// an overlap for the blend. The end rings stay on the shoulder and paw.
function arm(bones,hand,socket,bend,paw){
  const a=bend.clone().sub(socket),b=paw.clone().sub(bend);
  const x=a.length()/.24,y=b.length()/.24;
  const root=paw.clone().addScaledVector(b,-.4/.24);
  const upper=new Quaternion().setFromUnitVectors(v(0,0,1),a.normalize());
  const lower=new Quaternion().setFromUnitVectors(a,b.normalize()).multiply(upper);
  bones[hand-2]=compose(socket,upper,1,1,x);
  bones[hand-1]=compose(root,lower,1,1,y);
}

// A prone skeleton can be as little as 6 cm above the floor. Estimate
// where the wider pelt lands using the support of each elliptical section
// along the world vertical. Compress its underside during the roll, with
// the measured supports, impulses and playback transforms left untouched.
const sections=[[4,-.676,0,0],[4,-.58,.36,.41],[4,-.50,.412,.48],
  [3,-.36,.445,.529],[1,-.15,.42,.49],[2,.06,.432,.49],[2,.24,.355,.39],[2,.38,.16,.19]];
function land(bones,floor){
  let low=Infinity;
  for(const [id,z,x,y] of sections){
    const m=bones[id].elements;
    low=Math.min(low,m[14]+z*m[10]-Math.hypot(x*m[2],y*m[6]));
  }
  const depth=floor-low-.011;
  if(depth>0){
    const squash=1-.31*smooth(depth/.42);
    for(const id of [1,2,3,4]){
      const m=bones[id].elements;
      m[2]*=squash;m[6]*=squash;m[10]*=squash;
      m[14]=floor-.011+(m[14]-low)*squash;
    }
  }
  // Deflect each feeler along the ground normal expressed in head space.
  const m=bones[2].elements;
  const normal=v(m[2],m[6],m[10]);
  const lift=[];
  for(const s of [-1,1]){
    const bulb=s<0?v(.078,-.268,.62):v(-.085,.268,.55);
    const gap=floor+(s<0?.089:.068)-bulb.applyMatrix4(bones[2]).z;
    lift.push(normal.clone().multiplyScalar(1000*Math.max(0,gap)/normal.lengthSq()).toArray());
  }
  return lift;
}

export function companionPose(frame,pose,rest){
  const {matrices:m}=pose,e=pose.expression||{};
  const bones=[],fingers={},points=[],joints=[];
  const base=origin(m[4]),chest=origin(m[1]);
  // Hips rotate first during a backwards fall. The chest can still be
  // vertical when the hem should already be rolling over the shins.
  const hipsUp=frame.xmat[44],upright=Math.min(frame.xmat[17],hipsUp);
  const vertical=smooth((upright-.5)/.4);
  const floor=p=>heightAt(frame.terrain,p.x,p.y);
  // Use only measured positions for the reach limit and foot padding.
  // Turning off expressions must leave every point of a held arm fixed.
  const center=base.lerp(origin(rest),.087);
  const height=center.z-floor(center);
  const rolling=smooth((.86-hipsUp)/.62)*smooth((.73-height)/.2);
  const seated=Math.max(rolling,smooth((.52-height)/.34));
  const q=rotation(m[4]).slerp(rotation(m[1]),.46+.16*seated);
  const up=v(0,0,1).applyQuaternion(q);
  const crouch=vertical*smooth((.69-height)/.23);
  const joy=Math.max(0,e.joy??0),resting=Math.max(e.comfort??0,e.tired??0);
  const alive=e.available??0;
  const delight=joy*smooth((resting-.15)/.74);
  const tilt=.072+.032*(e.interest??0)+.018*joy+.8*(e.tilt??0);
  // Reconstruct the squash from a recorded pose. No integration at paint
  // time, including on seeks, resolution changes and context restoration.
  const spring=clamp(1.9*(e.chest??0)+1.4*(e.rise??0)-.006,-.092,.096);
  const flight=Math.min(e.leftAir??0,e.rightAir??0);
  const stretch=alive*(spring+.07*flight+.043*(e.surprise??0)+.026*(e.interest??0)
    -.096*resting-.025*joy-.18*delight)-.15*crouch;
  const wide=1-.38*stretch+.052*crouch;
  const lower=clamp(1+vertical*(height/.70-1)*(1-seated),.69,1.08);
  const head=rotation(m[2]);
  const tracking=smooth((Math.abs(e.turn??0)-.44)/.5);
  head.slerp(rotation(rest),.25*tracking*alive);
  const nod=alive*(-.09-(.27+.25*tracking)*(e.nod??0)-.035*joy);
  const bank=alive*(tilt-(e.tilt??0));
  head.multiply(new Quaternion().setFromEuler(new Euler(bank,nod,0,'YXZ')));
  // A seated or rolling companion folds like one pillow. Constrain the
  // differential turn and pitch so the bib cannot fold across the face.
  const limit=1.02-.81*seated;
  const angle=head.angleTo(q);
  if(angle>limit)head.slerp(q,1-limit/angle);
  // Let the face turn about its own centre. Successive bands of the
  // continuous surface take up the turn gradually, right into the bib.
  const pulse=center.clone().addScaledVector(up,.047+stretch*.40);
  if(e.nuzzle)pulse.add(v(.048*e.nuzzle,0,.011*e.nuzzle).applyQuaternion(head));
  pulse.addScaledVector(chest.clone().sub(origin(rest)),.54);
  for(const [id,t] of [[4,0],[3,.29],[1,.65],[2,1]]){
    const orient=q.clone().slerp(head,t);
    const z=lower+(1+stretch*.61-lower)*t;
    const c=center.clone().lerp(pulse,t).add(v(0,0,-.047*t*z).applyQuaternion(orient));
    bones[id]=compose(c,orient,1-.23*stretch,wide,z);
  }
  const feelerLift=land(bones,floor(center));
  const expression={...e,feelerLift};
  if(frame.fallen&&pose.expression){
    expression.open=(e.open??1)*smooth((height-.20)/.38);
    expression.worry=Math.max(e.worry??0,.85);
  }
  points[2]=local(bones[2],.302,0,.145);
  points[1]=local(bones[1],.221,0,-.165);
  points[3]=local(bones[3],.186,0,-.35);
  points[4]=local(bones[4],0,0,-.46);

  // Extra pick envelopes around the far cheeks and sides of the belly.
  // Never insert these into the recorded collision list or change its order.
  const patches=[];
  for(const s of [-1,1]){
    for(const [body,x,y,z,r] of [[2,.103,.341,.055,.207],[1,.09,.306,-.182,.166],[3,.08,.28,-.402,.218]]){
      const a=local(bones[body],x,y*s,z).toArray();
      patches.push({a,b:a,body,radius:r,id:'coat'+patches.length});
    }
  }
  // Fill the profile of the far side, the crest and the hem. These
  // regions are considered only after the normal palm and limb tests.
  // The hem moves with the hips but a tap there still presses the waist.
  function outer(body,radius,from,to=from,bone=body,antenna){
    const m=bones[bone],a=local(m,...from).toArray(),b=to===from?a:local(m,...to).toArray();
    const z=m.elements;
    radius*=Math.min(1,Math.hypot(z[2],z[6],z[10]));
    patches.push({a,b,body,radius,outer:true,antenna,id:'coat'+patches.length});
  }
  outer(2,.207,[-.212,0,.056],[-.118,0,.167]);
  outer(2,.156,[0,-.168,.238],[0,.168,.238]);
  // The lifted tuft reaches 523 mm, above the 413 mm skull profile.
  outer(2,.088,[-.046,-.074,.447],[.153,.028,.389]);
  outer(1,.207,[-.216,0,-.05],[-.216,0,-.25]);
  outer(3,.218,[-.223,0,-.337],[-.187,0,-.408]);
  outer(3,.121,[-.204,0,-.546],[.21,0,-.546],4);
  for(const s of [-1,1]){
    outer(2,.085,[-.08,s*.527,.09],[0,s*.532,-.014]);
    const bulb=feelerTip(expression,s);
    outer(2,.042,[-.012,s*.13,.387],bulb,2,s);
    outer(2,s<0?.085:.057,bulb,bulb,2,s);
    outer(3,.099,[0,s*.286,-.54],[0,s*.209,-.553],4);
  }
  const inverse=rest.clone().invert();
  for(const s of [-1,1]){
    const foot=s<0?7:10,hand=s<0?13:16;
    const ankle=origin(m[foot]),knee=origin(m[foot-1]),hip=origin(m[foot-2]);
    // Toes fan out under the hem, rolling with the measured foot. The
    // endpoints for the two scientific sole capsules stay on the frame.
    const footQ=rotation(m[foot]);
    const padding=v(.059,s*.14,0).multiplyScalar(1-.48*seated).applyQuaternion(footQ);
    padding.z*=1-vertical;
    const heel=ankle.add(padding);
    bones[foot]=compose(heel,footQ,1-.16*seated,1,1);
    points[foot]=local(bones[foot],.134,0,.014);
    knee.addScaledVector(padding,.62);
    bones[foot-1]=leg(knee,heel);
    bones[foot-2]=leg(hip,knee);
    joints[foot-2]=[hip,knee];
    joints[foot-1]=[knee,heel];

    // Transfer the measured travel of each hand to the outside of the
    // pelt. Use the unanimated chest as basis so a held chain is stable.
    const tip=origin(m[hand]),a=tip.clone().applyMatrix4(inverse);
    const elbow=origin(m[hand-1]).applyMatrix4(inverse);
    const reach=smooth((a.z+.30)/.44);
    const held=frame.grab?.body;
    const free=held>=hand-2&&held<=hand?0:alive;
    const wave=free*(.036*joy+.048*(e.surprise??0)+.019*(e.step??0));
    const x=.319+.59*(a.x-.075);
    const y=.43+.54*(s*a.y-.206)+.114*reach+wave+.073*delight*free;
    const z=-.476+.91*(a.z+.395)-.18*reach+wave+s*free*tilt*.265-.17*delight*free;
    const paw=local(rest,x,s*y,z);
    const reachVector=paw.clone().sub(center);
    if(reachVector.length()>.724)paw.copy(center).add(reachVector.setLength(.724));
    if(frame.prop){
      // Both the furry hand and the pendulum have a display offset.
      // Ease their surfaces together at measured contact, never changing
      // the ball's velocity, contact normal, impulse or real position.
      const separation=tip.clone().sub(v(...frame.ball.point));
      const d=separation.length();
      const contact=smooth((.31-d)/.196);
      paw.lerp(v(...frame.prop.point).addScaledVector(separation.normalize(),.145),contact);
    }else if(frame.display){
      const sphere=frame.geometries.find(g=>g.body===hand);
      fitPaw(paw,tip,frame.display,sphere.radius);
    }
    // Fold the pads down to the actual hands when they support a fall.
    const air=smooth((tip.z-floor(tip)-.046)/.23);
    const clearance=air*(.34+.66*vertical);
    paw.lerp(tip,1-clearance);
    // Give a raised paw space beside the cheek. The socket stays buried
    // in the coat while its upper curve clears the outer edge of the eye.
    const lift=smooth((z+.36)/.39);
    const socket=local(rest,.088,s*(.268+.088*lift),-.334);
    const bend=local(rest,.147+.70*(elbow.x+.028),
      s*(.327+.66*(s*elbow.y-.192)+.056*lift),-.458+.82*(elbow.z+.18)+free*s*.21*tilt);
    socket.lerp(origin(m[hand-2]),1-clearance);
    bend.lerp(origin(m[hand-1]),1-clearance);
    const extended=bend.distanceTo(paw);
    if(extended>.254)bend.lerp(paw,.64*(1-.254/extended));
    const wrist=frame.wrist?.body===hand?frame.wrist:null;
    const open=wrist?.open??0;
    const roll=.14+1.07*open+.32*reach+free*(.28*joy+tilt*s);
    const orient=rotation(rest).multiply(new Quaternion().setFromEuler(
      new Euler(s*roll,-.18*reach,.37*s+.5*(wrist?.angle??0),'ZYX')));
    const radius=.73+.27*clearance;
    paw.z=Math.max(paw.z,floor(paw)+.075*radius);
    bones[hand]=compose(paw,orient,radius);
    arm(bones,hand,socket,bend,paw);
    joints[hand-2]=[socket,bend];
    joints[hand-1]=[bend,paw];
    points[hand]=local(bones[hand],.028,s*.022,.003);
    fingers[hand]=local(bones[hand],.059,s*.068,.017).toArray();
  }
  const sizes=[0,.18,.28,.18,.15,.076,.065,.076,.076,.065,.076,.084,.08,.096,.084,.08,.096];
  const geometries=frame.geometries.map(g=>{
    const id=g.body;
    let [a,b]=joints[id]??[points[id],points[id]];
    if(joints[id])[a,b]=[b,a];
    return {...g,a:a.toArray(),b:b.toArray(),radius:sizes[id]};
  });
  // An input on a padded paw still attaches the spring to the centre of
  // the measured sphere. Map the measured point back for the indicator.
  const point=(id,p)=>{
    if(points[id])return points[id].toArray();
    const [a,b]=joints[id];
    const start=v().fromArray(frame.xpos,3*id);
    const axis=v().fromArray(frame.xpos,3*id+3).sub(start);
    const k=clamp(v(...p).sub(start).dot(axis)/(axis.lengthSq()||1),0,1);
    return a.clone().lerp(b,k).toArray();
  };
  // Conservative support points of the moving coat for camera fit and
  // off-screen buffers. Sampling rings keeps the underside close to the
  // floor even in a short landscape viewport or a three-quarter view.
  const bounds=[];
  const add=(p,r)=>bounds.push({a:p.toArray(),radius:r});
  for(const [id,z,depth,width] of [[4,-.638,.30,.32],[4,-.5,.435,.484],
    [3,-.318,.46,.54],[1,-.146,.44,.495],[2,.06,.44,.49],[2,.24,.37,.407],[2,.35,.27,.29]]){
    for(let i=0;i<12;i++){
      const angle=Math.PI*i/6;
      add(local(bones[id],depth*Math.cos(angle),width*Math.sin(angle),z),.073);
    }
  }
  add(local(bones[2],.04,-.09,.425),.167);
  for(const s of [-1,1]){
    add(local(bones[2],-.04,s*.545,.111),.186);
    add(local(bones[2],.074,s*.51,-.015),.177);
    const y=.267+.12*resting-.03*(e.interest??0);
    add(local(bones[2],0,s*y,(s<0?.61:.56)-.084*resting),s<0?.168:.147);
    const hand=s<0?13:16,foot=s<0?7:10;
    add(points[hand],.163);
    add(joints[hand-1][0],.14);
    add(local(bones[foot],.17,0,.025),.113);
    add(local(bones[foot],-.03,0,.03),.119);
  }
  // Keep the glove on the forehead as the companion nods or turns in profile.
  const crown=local(bones[2],.13,0,.375).toArray();
  return {...pose,expression,geometries,point,coat:{bones,fingers,joints,patches,center,wide,bounds,crown,brush:frame.brush}};
}
