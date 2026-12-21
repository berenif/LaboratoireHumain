// Visual cues only. The timing follows the recording, including when paused
// or seeking backwards. The opening glance is aimed at the viewer at draw time.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

export function sampleExpression(frame,previous){
  const {t,xmat:r,xpos,velocity,forceVector,grab,left,right}=frame;
  const last=previous?.expression,dt=last?t-previous.t:0;
  const follow=(from=0,to,tau)=>from+(to-from)*-Math.expm1(-dt/tau);
  // Fade the accents before floor contact and while the head is held.
  const upright=smooth(.76,1.19,xpos[5])*smooth(.62,.95,r[17]);
  const free=follow(last?.free??1,grab?.body===2?0:1,.105);
  const available=upright*free;

  // The head is welded to the torso in MuJoCo. Look ahead in its local
  // horizontal plane. The applied force leads the first step, then the
  // filtered velocity carries the gaze through weight shifts and braking.
  const [fx,fy]=forceVector;
  const force=Math.hypot(fx,fy),lead=Math.min(.008,.26/(force||1));
  // Hold eye contact through the initial landing. Once someone interacts,
  // keep following the action even if the first push is very short.
  const interrupted=grab||forceVector.some(v=>v!==0)||frame.fallen;
  const lookAway=Math.min(last?.lookAway??2.05,interrupted?t:Infinity);
  const eyeContact=available*(1-smooth(lookAway,lookAway+.65,t));
  const dx=follow(last?.dx,velocity[0]+lead*fx,.13);
  const dy=follow(last?.dy,velocity[1]+lead*fy,.13);
  const forward=r[9]*dx+r[12]*dy,side=r[9]*dy-r[12]*dx;
  const moving=frame.fallen?0:smooth(.045,.17,Math.hypot(dx,dy));
  const pace=follow(last?.pace,moving,.075);
  let heading=Math.atan2(side,forward);
  // Backpedalling: keep looking over the same shoulder across ±pi.
  const prior=last?.turn??0;
  if(Math.abs(side)<-.45*forward){
    const shoulder=Math.abs(prior)>.10?prior:Math.abs(side)>-.16*forward?side:-1;
    heading=Math.sign(shoulder)*Math.PI;
  }
  // Aim at the recorded grip in the head frame. Keep the eyes forward
  // once running and ease out of the glance after release.
  const id=grab?.body,leg=id>=5&&id<=10;
  const sign=id>=14||id>=8&&id<=10?1:id>=5?-1:0;
  let yaw=.60*sign,pitch=leg ? .61 : sign ? .15 : 0;
  if(sign&&grab.point){
    const [x,y,z]=grab.point.map((v,k)=>v-xpos[6+k]);
    const local=k=>r[18+k]*x+r[21+k]*y+r[24+k]*z;
    const ahead=local(0),across=local(1);
    yaw=clamp(Math.atan2(across,Math.max(.16,ahead)),-.98,.98);
    pitch=clamp(-Math.atan2(local(2),Math.hypot(ahead,across))*.46,-.39,.65);
  }
  const attention=sign ? 1-smooth(.20,.75,Math.hypot(...velocity)) : 0;
  const focus=follow(last?.focus,attention,.09);
  const glance=follow(last?.glance,yaw*attention,.09);
  const downward=follow(last?.downward,pitch*attention,.12);
  // Eyes move first. Limit neck rotation and angular speed separately so a
  // sudden reversal of the disk cannot whip the head from side to side.
  const aim=clamp(heading,-1.16,1.16)*moving*(1-focus)+glance;
  const target=available*clamp(aim,-1.16,1.16);
  const turn=clamp(follow(prior,target,.115),prior-5*dt,prior+5*dt);

  // Let the shoulders rise with the free foot. The helmet catches up a
  // fraction later. Airborne feet at reset are not a pair of walking steps.
  const load=(left??0)+(right??0);
  const lift=load>30?smooth(.001,.026,Math.max(frame.leftClear,frame.rightClear)):0;
  const step=follow(last?.step,lift,.038);
  const bob=follow(last?.bob,step,.045);
  const weight=follow(last?.weight,load>30?(left-right)/load:0,.085);
  const effort=follow(last?.effort,moving,.65);
  const sigh=Math.max(0,effort-pace);
  const bracing=Math.max(smooth(.6,1.6,-velocity[2]),.8*smooth(55,120,force));
  const flinch=follow(last?.flinch,bracing,bracing>.5 ? .035 : .14);
  // Let the measured torso motion carry the shoulders during a grab.
  // Fade out decorative breathing and walking offsets as the grip engages.
  const held=frame.mode==='omni'&&sign!==0;
  const engaged=follow(last?.engaged,held?1:0,held ? .065 : .33);
  const idle=1-engaged;
  const breath=idle*Math.sin(2.15*t+.35*Math.sin(1.7*t))*(1-.65*pace);

  const beat=t%8.6;
  const blink=smooth(0,.098,Math.min(Math.abs(beat-1.32),Math.abs(beat-4.87),Math.abs(beat-5.16)));
  // Heavy eyelids for a breath after a sustained walk, then look back up.
  const lids=1-.5*smooth(.14,.55,sigh);
  const eyes=clamp((target-turn)*1.6+.5*target+.12*breath,-1,1);
  return {
    dx,dy,pace,engaged,focus,glance,downward,step,bob,weight,effort,flinch,free,turn,lookAway,eyeContact,
    nod:available*(.14-.09*pace+downward+.20*sigh+.23*flinch-.095*bob-.032*breath),
    tilt:available*(.095*(1-pace)+.04*Math.sin(t*1.35)-.09*weight-.075*turn),
    chest:available*(idle*(.010*step-.005*sigh-.006*flinch)+.0035*breath),
    rise:available*idle*(.011*bob-.003-.004*sigh-.005*flinch),
    sway:available*idle*.006*weight,
    gaze:follow(last?.gaze,eyes*available,.032),
    open:blink*lids*(1-.88*flinch)*(.26+.74*upright),
    worry:clamp(.3+.45*pace+.55*sigh+.4*Math.abs(glance)+flinch,0,1)
  };
}
