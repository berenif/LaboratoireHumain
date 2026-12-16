// Lecture seule à 800 Hz, indépendante de BalanceMeter et de la commande.
// before : pose et demande connues. inspect : contacts résolus. after : pose
// intégrée et force réellement appliquée. Les temps sont relatifs à la demande.
import {origin,tilt,vec} from './recovery.js';
import {LoadedFoot,readContacts} from './plantar-motion.js';
import {capturePoint,abruptAngle,footName,landingGuard,supportOf,turnAngle} from './movement-state.js';
import {Coordination,MotionReference,compareMotion} from './motion-reference.js';

const hz=800,zero=[0,0,0];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mean=(sum,n)=>n?sum/n:null;
const asymmetry=(a,b)=>a!=null&&b!=null&&a+b>1e-8?2*Math.abs(a-b)/(a+b):null;

function errorAt(p,c){
 const d=p.data,com=vec(d.subtree_com,3),v=vec(d.subtree_linvel,3);
 const {xi}=capturePoint(p,com,v);
 const axis=c?.memory?.frame??[d.xmat[9],d.xmat[12]];
 const feet=[origin(p,7),origin(p,10)];
 const error=xi.map((x,k)=>x-(feet[0][k]+feet[1][k])/2-.006*axis[k]);
 return {velocityMS:v,capturePointM:xi,captureErrorM:error};
}

// Même pied, même point matériel pour la glisse. Pour dater les placements,
// exiger un dégagement réel puis 10 ms au-dessus de 30 N. La date retenue
// est le début de la recharge, pas celui de sa confirmation.
class Foot extends LoadedFoot {
 high=0;
 reload=0;
 strides=0;
 duration=0;
 length=0;
 observe(load,tick,released){
  if(load>30)this.grounded=true;
  this.high=this.grounded&&load<1&&this.z>=.008?this.high+1:0;
  if(this.high===8){
   this.free=true;
   this.touch=null;
  }
  if(!this.free)return;
  if(load>1)this.touch??=tick;
  if(!(load>30)){this.reload=0;return}
  if(!this.reload)this.landing={foot:footName(this.id),time:tick/hz,touchS:this.touch/hz,positionM:this.from.slice()};
  if(++this.reload<8)return;
  this.reload=0;
  this.free=false;
  const placement=this.landing;
  if(this.last&&(released==null||placement.time<released/hz)){
   this.strides++;
   this.duration+=placement.time-this.last.time;
   this.length+=distance(placement.positionM,this.last.positionM);
  }
  this.last=placement;
  return placement;
 }
 stride(){
  return {count:this.strides,durationS:mean(this.duration,this.strides),lengthM:mean(this.length,this.strides)};
 }
}

export class MovementObserver {
 ticks=0;
 falls=0;
 released=null;
 calm=0;
 excursion=0;
 saturated=0;
 violations=0;
 nonFoot=0;
 selfContact=0;
 otherPairs=new Map();
 force={requestedTicks:0,appliedTicks:0,missingTicks:0,mismatchTicks:0,unexpectedTicks:0,
  maxErrorN:0,requestedNs:0,deliveredNs:0};
 steps=0;
 stepTime=0;
 double=0;
 doubleTicks=0;
 doubleEpisodes=0;
 doubleTime=0;
 motionTicks=0;
 jerk2=0;
 yaw=0;
 minYaw=0;
 maxYaw=0;
 coordination=new Coordination();
 turns=[];
 constructor(p,{reference=null}={}){
  if(p.dt!==1/hz)throw Error('Observation prévue à 800 Hz');
  this.start=p.data.time;
  this.feet=[new Foot(p,7),new Foot(p,10)];
  this.joints=p.joints.map(({j,a,q,v,name})=>({q,v,a,name,lo:p.model.jnt_range[2*j],hi:p.model.jnt_range[2*j+1],
   min:Infinity,saturated:0}));
  this.indices=Object.fromEntries(this.joints.map(j=>[j.name,j.q]));
  this.reference=reference&&!(reference instanceof MotionReference)?new MotionReference(reference):reference;
  if(reference)this.recording={samples:[],contacts:[]};
 }
 get complete(){return this.released!=null&&this.ticks-this.released>=4*hz}
 before(p,c,request=p.push?.force??null){
  this.held=!!(request||p.grab);
  this.body=p.push?.body??p.grab?.body??1;
  this.spring=!!p.grab;
  if(!this.held&&this.released==null){
   this.released=this.ticks;
   this.atRelease=vec(p.data.subtree_com,3);
  }
  this.groundOther=this.bodyOther=false;
  for(const foot of this.feet)foot.before(p);
  const angle=turnAngle(this.request,request);
  this.change=null;
  if(Math.abs(angle)>=abruptAngle){
   const loads=p.reactions.normalLoads,support=supportOf(loads);
   const s=c?.memory?.swing;
   const elapsed=s?p.data.time-s.begin:null;
   const remaining=s?Math.max(0,s.duration-elapsed):null;
   const inFlight=this.feet.filter(f=>f.z>0&&(loads[f.id]??0)<1).map(f=>footName(f.id));
   const swingFoot=s?footName(s.id):inFlight.length===1?inFlight[0]:null;
   const event={
    tick:this.ticks,angleDeg:angle*180/Math.PI,support,swingFoot,inFlight,
    loadsN:{right:loads[7]??0,left:loads[10]??0},
    phase:s?(remaining>landingGuard?'early':'late'):support==='double'?'double':'unplanned',
    swingProgress:s?Math.min(1,Math.max(0,elapsed/s.duration)):null,estimatedLandingS:remaining,
    measuredLandingS:null,landingErrorS:null,...errorAt(p,c),
    previousN:this.request,requestedN:Array.from(request),deliveredN:null,
    placements:[null,null],stableSupportS:null,
   };
   this.turns.push(event);
   this.change=event;
   this.pending=event;
   this.landingFoot=s?.id??(inFlight.length===1?(swingFoot==='right'?7:10):null);
   this.swingStart=s?.begin;
   this.airborne=this.landingFoot!=null&&(loads[this.landingFoot]??0)<1;
   this.stable=0;
  }
  this.request=request?Array.from(request):null;
  if(this.recording&&this.held&&!this.falls){
   const angles={};
   for(const j of this.joints)angles[j.name]=p.data.qpos[j.q];
   this.recording.samples.push({time:this.ticks/hz,angles});
  }
 }
 inspect(p){
  readContacts(p,this.feet,(a,b,weight)=>{
   if(a&&b)this.bodyOther=true;
   else this.groundOther=true;
   const key=a<b?a+'-'+b:b+'-'+a;
   this.otherPairs.set(key,Math.max(weight,this.otherPairs.get(key)??0));
  });
 }
 effort(p){
  const delivered=vec(p.data.xfrc_applied,this.body*6),request=this.request??zero;
  if(this.change)this.change.deliveredN=delivered;
  // La pince est un ressort. Sa position cible ne prescrit pas une force.
  if(this.spring)return;
  const f=this.force,n=Math.hypot(...delivered);
  if(this.request)f.requestedTicks++;
  if(n>0)f.appliedTicks++;
  if(this.request&&!n)f.missingTicks++;
  if(!this.request&&n)f.unexpectedTicks++;
  const gap=Math.hypot(...delivered.map((x,i)=>x-request[i]));
  if(gap>1e-10)f.mismatchTicks++;
  f.maxErrorN=Math.max(f.maxErrorN,gap);
  f.requestedNs+=Math.hypot(...request)/hz;
  f.deliveredNs+=n/hz;
 }
 jointMotion(d,active){
  let limit=false,saturated=false;
  const q=d.qpos,qd=d.qvel,ctrl=d.ctrl;
  for(const j of this.joints){
   const pos=q[j.q],margin=Math.min(pos-j.lo,j.hi-pos);
   j.min=Math.min(j.min,margin);
   if(margin<0)limit=true;
   if(Math.abs(ctrl[j.a])>=1-1e-8){saturated=true;j.saturated++}
   if(active){
    const vel=qd[j.v];
    if(this.motionTicks>=2)this.jerk2+=((vel-2*j.previous+j.older)*hz*hz)**2;
    j.older=j.previous;j.previous=vel;
   }
  }
  if(limit)this.violations++;
  if(saturated)this.saturated++;
  if(!active)return;
  this.motionTicks++;
  const i=this.indices;
  this.coordination.add(q[i.right_shoulder2],q[i.left_shoulder2],q[i.right_hip_y],q[i.left_hip_y]);
  const yaw=Math.atan2(d.xmat[12],d.xmat[9]),delta=yaw-(this.previousYaw??yaw);
  this.previousYaw=yaw;
  this.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta));
  this.minYaw=Math.min(this.minYaw,this.yaw);
  this.maxYaw=Math.max(this.maxYaw,this.yaw);
 }
 placed(placement){
  if(this.last&&this.last.foot!==placement.foot&&(this.released==null||placement.time<this.released/hz)){
   this.steps++;
   this.stepTime+=placement.time-this.last.time;
  }
  this.last=placement;
  if(this.recording&&placement.time<=(this.recording.samples.at(-1)?.time??-1))
   this.recording.contacts.push(placement);
  const event=this.pending;
  if(!event||placement.time<event.tick/hz)return;
  const i=event.placements.indexOf(null);
  if(i>=0)event.placements[i]=placement;
 }
 recovery(p,c,ds){
  const e=this.pending;
  if(!e)return;
  if(this.falls){this.pending=null;return}
  // Le contact physique peut précéder une pose confirmée. Ne jamais
  // attribuer le contact du pas suivant à un pas interrompu ou sans envol.
  if(this.landingFoot!=null){
   const load=p.reactions.normalLoads[this.landingFoot]??0;
   this.airborne||=load<1;
   if(this.airborne&&load>1){
    e.measuredLandingS=(this.ticks-e.tick)/hz;
    if(e.estimatedLandingS!=null)e.landingErrorS=e.measuredLandingS-e.estimatedLandingS;
    this.landingFoot=null;
   }
   if(this.swingStart!=null&&c?.memory?.swing?.begin!==this.swingStart)this.landingFoot=null;
  }
  // En marche le CdM peut encore avancer. Exiger une reprise chargée avec
  // point de capture entre les pieds et une marge longitudinale de 6 cm.
  let supported=false;
  const reloading=this.feet.some(f=>f.reload>0&&f.landing.time>=e.tick/hz);
  if(ds&&!this.groundOther&&tilt(p)<.2&&p.data.xpos[8]>1.4&&
     (e.placements[0]||reloading||!e.swingFoot&&this.ticks-e.tick>=.2*hz)){
   const {captureErrorM:[x,y]}=errorAt(p,c);
   const [u,v]=c?.memory?.frame??[1,0];
   const r=origin(p,7),l=origin(p,10),dx=l[0]-r[0],dy=l[1]-r[1];
   const across=u*y-v*x,width=Math.max(.10,u*dy-v*dx);
   const stagger=dx*u+dy*v;
   supported=Math.abs(across)<width*.5+.022&&Math.abs(u*x+v*y-stagger*across/width)<.06;
  }
  this.stable=supported?this.stable+1:0;
  if(this.stable===40&&e.stableSupportS==null)e.stableSupportS=(this.ticks+1-40-e.tick)/hz;
  if(e.stableSupportS!=null&&e.placements[1])this.pending=null;
 }
 after(p,c){
  const d=p.data,loads=p.reactions.normalLoads;
  this.effort(p);
  this.nonFoot+=Number(this.groundOther);
  this.selfContact+=Number(this.bodyOther);
  const fallen=!!(p.fallen||c?.getup||d.xpos[8]<.9&&(this.groundOther||d.xmat[17]<.5));
  if(fallen&&!this.down){this.falls++;this.firstFall??=this.ticks/hz}
  this.down=fallen;
  const active=this.held&&!this.falls;
  this.jointMotion(d,active);
  const ds=loads[7]>30&&loads[10]>30;
  if(active){
   if(ds){this.double++;this.doubleTicks++}
   else{
    if(this.double&&this.moved){this.doubleTime+=this.double;this.doubleEpisodes++}
    this.moved=true;
    this.double=0;
   }
  }
  for(const foot of this.feet){
   const {load}=foot.updateSlip(p,this);
   if(!this.falls){
    const placement=foot.observe(load,this.ticks,this.released);
    if(placement)this.placed(placement);
   }
  }
  this.recovery(p,c,ds);
  if(this.released!=null){
   this.excursion=Math.max(this.excursion,distance(this.atRelease,vec(d.subtree_com,3)));
   const calm=ds&&!fallen&&!this.groundOther&&d.xpos[8]>1.4&&tilt(p)<.2&&Math.hypot(...vec(d.subtree_linvel,3))<.03;
   this.calm=calm?this.calm+1:0;
  }
  this.ticks++;
 }
 snapshot(detail=true){
  const {ticks,complete,falls}=this,feet=this.feet.map(f=>f.stride());
  const min=this.joints.reduce((a,b)=>a.min<=b.min?a:b);
  const jerk=this.motionTicks>2?Math.sqrt(this.jerk2/((this.motionTicks-2)*this.joints.length)):null;
  const f=this.force,quiet=this.calm>=hz;
  const physical={
   loadedSlipMm:{right:this.feet[0].total,left:this.feet[1].total},
   peakSlipMm:ticks>=hz/2?Math.max(...this.feet.map(f=>f.peak)):null,
   minMarginRad:ticks?min.min:null,limitingJoint:ticks?min.name:null,limitTicks:this.violations,
   saturationTicks:this.saturated,saturationFraction:mean(this.saturated,ticks),
   nonFootTicks:this.nonFoot,selfContactTicks:this.selfContact,
  };
  if(detail){
   physical.peakContactN=Object.fromEntries(this.otherPairs);
   physical.joints=Object.fromEntries(this.joints.map(j=>[j.name,{minMarginRad:ticks?j.min:null,saturationTicks:j.saturated}]));
  }
  const behaviour={falls,firstFallS:this.firstFall??null,releaseS:this.released==null?null:this.released/hz,
   calmS:this.calm/hz,quietAfterS:quiet?(ticks-this.released-this.calm)/hz:null,
   stableStop:complete?quiet&&!falls&&!this.nonFoot:null,excursionM:this.released==null?null:this.excursion,
   force:{...f,continuous:f.requestedTicks?f.mismatchTicks===0:null}};
  const quality={uprightActiveTicks:this.motionTicks,stepIntervals:this.steps,meanStepS:mean(this.stepTime,this.steps),
   strides:{right:feet[0],left:feet[1]},strideTimeAsymmetry:asymmetry(feet[0].durationS,feet[1].durationS),
   strideLengthAsymmetry:asymmetry(feet[0].lengthM,feet[1].lengthM),
   doubleSupportS:this.doubleTicks/hz,meanDoubleSupportS:mean(this.doubleTime/hz,this.doubleEpisodes),
   torsoYawRangeRad:this.motionTicks?this.maxYaw-this.minYaw:null,armLegCorrelation:this.coordination.value(),rmsJerkRadS3:jerk};
  if(complete&&!this.comparison){
   this.comparison=compareMotion(this.recording,this.reference);
   this.recording=null;
  }
  const reference=this.comparison??(this.reference&&!detail?{available:false,humanAvailable:false,reason:'in-progress'}:
   compareMotion(this.recording,this.reference));
  const turns=detail?this.turns:this.turns.slice(-1);
  return {hz,startS:this.start,ticks,complete,physical,behaviour,quality,reference,turnCount:this.turns.length,
   turns:turns.map(e=>({...e,placements:e.placements.slice()}))};
 }
}
