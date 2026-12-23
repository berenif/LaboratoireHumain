// Display only. A frame owns both the displacement and the velocity of each
// spring. Drawing a frame (including a seek or a second camera) advances none.
import {heightAt} from './terrain.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

// Exact underdamped response to a constant target over one sample. The
// recorder can deliver anything from one physics tick to a long display frame.
// An impulse changes the initial velocity, in units per simulated second.
function spring(last,state,dt,key,target,hz,damping,impulse=0){
  const w=2*Math.PI*hz,a=damping*w,b=Math.sqrt(w*w-a*a);
  const x=(last?.[key]??0)-target,v=(last?.[key+'Rate']??0)+impulse;
  const decay=Math.exp(-a*dt),c=decay*Math.cos(b*dt),s=decay*Math.sin(b*dt)/b;
  state[key+'Rate']=v*c-(a*v+w*w*x)*s;
  return state[key]=target+x*c+(v+a*x)*s;
}

export function sampleExpression(frame,previous){
  const {t,xmat:r,xpos,velocity,forceVector,grab,left,right}=frame;
  const last=previous?.expression,dt=last?t-previous.t:0;
  const follow=(from=0,to,tau)=>from+(to-from)*-Math.expm1(-dt/tau);
  const state={};
  const move=(...args)=>spring(last,state,dt,...args);

  // Release the display rig before a fall, and let it come back gradually
  // after GetUp. A flight phase between running steps is still expressive.
  const height=xpos[5]-heightAt(frame.terrain,xpos[3],xpos[4]);
  // The recorder marks loads of at least 3 N outside the feet as “Autre appui”.
  // Keep the unscaled sole and ankle offset when comparing chest height.
  const compact=frame.morphology?.id==='compact';
  const stance=compact?.107+(height-.107)/frame.morphology.spine:height;
  const upright=frame.fallen||frame.support==='Autre appui'?0:smooth(.76,1.19,stance)*smooth(.62,.95,r[17]);
  const available=Math.min(upright,follow(last?.available??upright,upright,.18));
  const id=grab?.body,leg=id>=5&&id<=10;
  const sign=id>=14||id>=8&&id<=10?1:id>=5?-1:0;
  // Only the held chain is locked. Ease each shell back in independently
  // so even a direct transfer from one grip to another stays continuous.
  const unlock=(held,prior=1,tau=.11)=>held?0:follow(prior,1,tau);
  const chestFree=unlock(id===1,last?.chestFree);
  const free=unlock(id===2,last?.free,.16),neck=available*free;
  const waistFree=unlock(id===3,last?.waistFree);
  const hipFree=unlock(id===4,last?.hipFree);
  const rightFree=unlock(id>=11&&id<=13,last?.rightFree);
  const leftFree=unlock(id>=14&&id<=16,last?.leftFree);

  const [vx,vy,vz]=velocity,[fx,fy,fz]=forceVector;
  const force=Math.hypot(fx,fy,fz),horizontal=Math.hypot(fx,fy);
  const speed=follow(last?.speed,Math.hypot(vx,vy),.065);
  const accel=k=>dt>0?(velocity[k]-previous.velocity[k])/dt:0;
  // Project measured changes into the torso frame, including after a turn.
  const ax=accel(0),ay=accel(1);
  const forwardAccel=follow(last?.forwardAccel,clamp(r[9]*ax+r[12]*ay,-5,5),.075);
  const sideAccel=follow(last?.sideAccel,clamp(r[9]*ay-r[12]*ax,-5,5),.075);
  const forwardSpeed=r[9]*vx+r[12]*vy;
  const run=smooth(.52,1.18,speed);
  const pace=follow(last?.pace,smooth(.035,.17,speed),.075);
  const effort=follow(last?.effort,pace,.65);
  const sigh=Math.max(0,effort-pace);
  const pushing=grab?0:smooth(12,85,force)*(1-.86*pace*(1-smooth(45,85,force)));
  const pulling=grab?(.54+.46*smooth(.5,16,force))*(1-.65*pace):0;
  const pull=move('pull',pulling,3,.62);
  const brace=move('brace',pushing,4,.65);
  const flinch=follow(last?.flinch,smooth(.6,1.6,-vz),vz<-.6 ? .035 : .14);

  // Latch the start so the pauses between assisted pushes, a short flight
  // and a changing pull force cannot trigger a fresh anticipation each step.
  const inMotion=speed>((last?.drive??0)>.5 ? .075 : .14);
  const driving=inMotion||(!grab&&horizontal>9);
  const drive=driving?1:follow(last?.drive,0,.14);
  const start=driving&&(last?.drive??0)<.1;
  const released=!!previous?.grab&&!grab;
  const stopped=(last?.drive??0)>.5&&drive<=.5;
  const end=released||stopped?1:0;
  const anticipation=start?1:follow(last?.anticipation,0,.135);
  // Give the pupils about 40 ms to move before the preparatory dip.
  const dip=last?.anticipation>.74&&anticipation<=.74;
  const surprise=Math.max(follow(last?.surprise,0,.23),pushing,grab&&!previous?.grab ? .64 : 0);
  const exhale=Math.max(follow(last?.exhale,0,.36),end,.85*sigh);
  const relief=follow(last?.relief,exhale,.055);
  const idle=(1-pace)*(1-Math.max(pulling,pushing));
  const breath=Math.sin(2.15*t+.35*Math.sin(1.7*t))*(.25+.75*idle);
  const balance=idle*Math.sin(1.12*t+.4*Math.sin(.93*t));

  // Gait comes from the two feet, never an animation clock. Foot separation
  // gives the sign even in double support. Catch a landing once per lifted
  // foot, not once per spike in the measured ground reaction.
  const load=(left??0)+(right??0);
  const weight=follow(last?.weight,load>30?(left-right)/load:0,.07);
  const lift=load>30?smooth(.001,.025,Math.max(frame.leftClear,frame.rightClear)):0;
  const step=follow(last?.step,lift,.038);
  const air=(n,gap,prior=0)=>n>30?0:Math.max(prior,smooth(.002,.018,gap));
  const leftAir=air(left,frame.leftClear,last?.leftAir);
  const rightAir=air(right,frame.rightClear,last?.rightAir);
  const landing=pace*Math.max(left>30?last?.leftAir??0:0,right>30?last?.rightAir??0:0);
  const separation=r[9]*(xpos[30]-xpos[21])+r[12]*(xpos[31]-xpos[22]);
  const stride=pace*clamp(separation/(.068+.185*speed),-1,1);
  // Feet crossing in a walk lift the chest. In a run the body is highest
  // in flight, so use vertical velocity to lead that rebound instead.
  const walkLift=.027*lift-.003;
  const flight=.014*clamp(vz/.35,-1,1)+.005*(1-smooth(30,380,load));
  const targetHeight=pace*(walkLift+(flight-walkLift)*run)+.005*breath
    +.019*pull-.022*brace-.005*sigh-.006*flinch;
  const kick=-.72*dip-.48*end-(.31+.19*run)*landing;
  const bounce=move('bounce',targetHeight,4.4,.53,kick);
  const bob=move('bob',bounce,2.65,.66);
  const lean=move('lean',.115*clamp(forwardSpeed,-1,1)+.035*forwardAccel+.045*brace-.044*pull,2.75,.63);
  const roll=move('roll',.035*balance+.048*weight-.026*sideAccel+.026*breath-.048*sign*pull,3,.67);
  move('twist',(.116+.028*run)*stride+.023*balance-.055*sign*pull,3.8,.72);
  move('hips',-.058*stride-.013*balance,4.8,.76);
  const swing=move('swing',(.163+.087*run)*stride,2.65,.64);
  // The upper arm moved during this interval. Aiming at its end pose for
  // the entire interval would erase the elbow delay on a slow display.
  move('trail',.5*((last?.swing??0)+swing),3.6,.72);
  move('spread',.43*brace+.32*pull+.026*pace,2.8,.57);
  move('drag',-.048*forwardAccel-.14*pull+.052*breath,2.2,.62);

  // Look at the viewer on arrival. A quick glance at rest is a timed
  // excursion, so scrubbing or pausing never rolls a new random direction.
  const interrupted=grab||force||frame.fallen;
  const lookAway=Math.min(last?.lookAway??2.05,interrupted?t:Infinity);
  // Leave the wrist before lowering the arm. Release the glance smoothly on input.
  const wrist=frame.waiting&&!interrupted?1-smooth(.22,.58,t):
    last?.wrist ? follow(last.wrist,0,.065) : 0;
  const eyeContact=(1-wrist)*neck*(1-smooth(lookAway,lookAway+.65,t));
  const beat=t%8.6;
  const peek=(at,duration)=>smooth(0,.15,beat-at)*(1-smooth(duration,duration+.23,beat-at));
  const resting=idle*smooth(30,180,load)*(1-smooth(.03,.25,effort));
  const curious=resting*(.42*peek(3.21,.68)-.32*peek(6.56,.51));
  const lead=Math.min(.008,.26/(horizontal||1));
  const dx=follow(last?.dx,vx+lead*fx,.13);
  const dy=follow(last?.dy,vy+lead*fy,.13);
  const forward=r[9]*dx+r[12]*dy,side=r[9]*dy-r[12]*dx;
  const moving=smooth(.045,.17,Math.hypot(dx,dy));
  let heading=Math.atan2(side,forward);
  // Backpedalling: keep looking over the same shoulder across ±pi.
  const prior=last?.yaw??0;
  if(Math.abs(side)<-.45*forward){
    const shoulder=Math.abs(prior)>.10?prior:Math.abs(side)>-.16*forward?side:-1;
    heading=Math.sign(shoulder)*Math.PI;
  }
  let gripYaw=.60*sign,pitch=leg ? .61 : sign ? .15 : 0;
  if(sign&&grab.point){
    const [x,y,z]=grab.point.map((v,k)=>v-xpos[6+k]);
    const local=k=>r[18+k]*x+r[21+k]*y+r[24+k]*z;
    const ahead=local(0),across=local(1);
    gripYaw=clamp(Math.atan2(across,Math.max(.16,ahead)),-.98,.98);
    pitch=clamp(-Math.atan2(local(2),Math.hypot(ahead,across))*.46,-.39,.65);
  }
  const attention=sign?1-.78*smooth(.20,.85,speed):0;
  const focus=follow(last?.focus,attention,.09);
  const glance=follow(last?.glance,gripYaw*attention,.07);
  const downward=follow(last?.downward,pitch*attention,.12);
  const aim=clamp(heading,-1.16,1.16)*moving*(1-focus)+glance+curious;
  const target=neck*clamp(aim,-1.16,1.16);
  const yaw=clamp(follow(prior,target,.115),prior-5*dt,prior+5*dt);
  const turn=neck*(yaw-.12*wrist);
  const cue=anticipation*(r[9]*fy-r[12]*fx)/Math.max(12,horizontal);
  const eyes=clamp((target-turn)*1.6+.5*target+cue+.10*breath,-1,1);
  const nod=move('pitch',.14-.09*pace+downward+.19*relief+.23*flinch-.08*surprise
    -.032*breath-.64*lean-2.2*bounce,2.9,.64);
  const tilt=move('bank',.095*idle+.051*Math.sin(t*1.35)-.092*weight-.13*turn-.35*roll,2.4,.68);

  const blink=smooth(0,.098,Math.min(Math.abs(beat-1.32),Math.abs(beat-4.87),Math.abs(beat-5.16)));
  const alert=smooth(.3,.74,Math.max(surprise,anticipation));
  const lids=1-.75*relief-.26*anticipation*(1-surprise)+.48*surprise;
  return {
    ...state,available,free,chestFree,waistFree,hipFree,rightFree,leftFree,
    forwardAccel,sideAccel,speed,pace,run,drive,effort,
    step,weight,leftAir,rightAir,dx,dy,focus,glance,downward,flinch,yaw,turn,lookAway,
    eyeContact:compact?Math.max(eyeContact,neck*resting*smooth(1.2,2,t)*(1-2*Math.abs(curious))):eyeContact,
    ...(wrist>.001?{wrist}:{}),
    // The compact chin sits lower. Share the opening glance with the
    // pupils so the mouth remains visible over the raised wrist.
    nod:neck*(nod+(compact?.29:.55)*wrist),tilt:neck*tilt,
    ...(compact?{interest:Math.max(.58*eyeContact,Math.abs(curious)*2)}:{}),
    chest:neck*clamp(bounce,-.038,.036),
    rise:neck*clamp(.005+bob-bounce,-.009,.024),
    sway:available*(.013*balance+.011*weight-.009*sign*pull),
    gaze:follow(last?.gaze,eyes*available,.024),
    liftEyes:follow(last?.liftEyes,available*(anticipation-.9*pitch*attention-.45*relief),.024),
    open:Math.max(blink,alert)*clamp(lids,.18,1.45)*(1-.88*flinch)*(.26+.74*upright),
    worry:clamp(.3+.45*pace+.35*relief+.4*Math.abs(glance)+flinch,0,1),
    anticipation,surprise,exhale,relief
  };
}
