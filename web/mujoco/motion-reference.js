// Angles déjà exprimés dans les axes du MJCF. Ce lecteur ne transforme ni
// le squelette ni les conventions de signe d’une capture humaine.
export const skeleton='getup-humanoid';
const sides=['right','left'],bins=100;
const comparable=['right_shoulder2','left_shoulder2','right_hip_y','left_hip_y'];
const finite=Number.isFinite;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;

// Contraste entre les épaules (axes opposés dans le MJCF) et les hanches.
// Les deux signaux sont positifs quand le bras droit et la jambe gauche avancent.
export class Coordination {
 n=0; x=0; y=0; xx=0; yy=0; xy=0;
 add(rightArm,leftArm,rightHip,leftHip){
  const x=rightArm+leftArm,y=rightHip-leftHip;
  const dx=x-this.x,dy=y-this.y;
  this.n++;
  this.x+=dx/this.n;this.y+=dy/this.n;
  this.xx+=dx*(x-this.x);this.yy+=dy*(y-this.y);this.xy+=dx*(y-this.y);
 }
 value(){
  if(this.n<3||this.xx<=1e-12||this.yy<=1e-12)return null;
  return Math.max(-1,Math.min(1,this.xy/Math.sqrt(this.xx*this.yy)));
 }
}

function validate(data){
 const {metadata:m,samples,contacts}=data??{};
 if(!m||typeof m.id!=='string'||!m.id.trim()||typeof m.skeleton!=='string'||!m.skeleton||
    !['human','simulation'].includes(m.source)||!['rad','deg'].includes(m.angleUnit)||m.timeUnit!=='s')
  throw Error('Métadonnées de référence invalides');
 if(!Array.isArray(samples)||samples.length<2||!Array.isArray(contacts))
  throw Error('Échantillons ou contacts absents');
 let last=-Infinity;
 const names=Object.keys(samples[0]?.angles??{});
 if(!names.length)throw Error('Angles absents');
 for(const s of samples){
  if(!finite(s?.time)||s.time<=last||!s.angles||Array.isArray(s.angles)||
     Object.keys(s.angles).length!==names.length||!names.every(k=>Object.hasOwn(s.angles,k)&&finite(s.angles[k])))
   throw Error('Angles invalides ou temps non croissants');
  last=s.time;
 }
 const previous={};
 last=-Infinity;
 for(const c of contacts){
  if(!finite(c?.time)||!sides.includes(c.foot)||c.time<last||c.time===previous[c.foot]||
     c.time<samples[0].time||c.time>samples.at(-1).time)
   throw Error('Contact hors séquence ou sans pose');
  last=previous[c.foot]=c.time;
 }
 return names;
}

export class MotionReference {
 constructor(data){
  this.names=validate(data);
  this.metadata={...data.metadata};
  this.contacts=data.contacts.map(({foot,time})=>({foot,time}));
  const k=this.metadata.angleUnit==='deg'?Math.PI/180:1;
  this.samples=data.samples.map(({time,angles})=>({time,
   angles:Object.fromEntries(this.names.map(name=>[name,k*angles[name]]))}));
 }
}

// Temps en secondes. Les contacts marquent les reprises d’appui. Aucune
// extrapolation, aucun miroir et aucun décalage temporel optimisé après coup.
export function normalizeCycles({samples,contacts},names){
 const cycles={right:[],left:[]},last={};
 const cursor={right:0,left:0};
 if(samples.length<2)return cycles;
 for(let i=0;i<contacts.length;i++){
  const {foot,time:end}=contacts[i],prev=last[foot];
  last[foot]=i;
  if(prev==null)continue;
  const start=contacts[prev].time,duration=end-start;
  if(!(duration>0)||start<samples[0].time||end>samples.at(-1).time)continue;
  const opposite=contacts.slice(prev+1,i).filter(c=>c.time>start&&c.time<end);
  const phase=opposite.length===1?(opposite[0].time-start)/duration:null;
  const angles=Object.fromEntries(names.map(name=>[name,[]]));
  const coordination=comparable.every(k=>names.includes(k))?new Coordination():null;
  let j=cursor[foot];
  for(let bin=0;bin<=bins;bin++){
   const t=bin===bins?end:start+duration*bin/bins;
   while(j+2<samples.length&&samples[j+1].time<t)j++;
   const a=samples[j],b=samples[j+1],fraction=(t-a.time)/(b.time-a.time);
   for(const name of names){
    const from=a.angles[name];
    angles[name].push(from+fraction*(b.angles[name]-from));
   }
   if(coordination)coordination.add(...comparable.map(k=>angles[k][bin]));
  }
  cursor[foot]=j;
  cycles[foot].push({start,duration,phase,angles,coordination:coordination?.value()??null});
 }
 return cycles;
}

export function compareMotion(recording,reference){
 const metadata=reference?.metadata??null;
 const unavailable=reason=>({available:false,humanAvailable:false,reason,metadata});
 if(!reference)return unavailable('no-reference');
 if(metadata.skeleton!==skeleton)return unavailable('incompatible-skeleton');
 if(!recording.samples.length)return unavailable('no-motion');
 const names=reference.names.filter(name=>Object.hasOwn(recording.samples[0].angles,name));
 if(!names.length)return unavailable('no-common-joints');
 const a=normalizeCycles(recording,names),b=normalizeCycles(reference,names);
 const sums=Object.fromEntries(names.map(name=>[name,0]));
 const pairs=[],counts={};
 for(const foot of sides){
  const used=Math.min(a[foot].length,b[foot].length);
  counts[foot]={observed:a[foot].length,reference:b[foot].length,paired:used};
  for(let i=0;i<used;i++){
   const x=a[foot][i],y=b[foot][i];
   for(const name of names)for(let k=0;k<=bins;k++)
    sums[name]+=(x.angles[name][k]-y.angles[name][k])**2;
   pairs.push({foot,startS:x.start,referenceStartS:y.start,durationDeltaS:x.duration-y.duration,
    oppositePhaseDelta:x.phase!=null&&y.phase!=null?x.phase-y.phase:null,
    oppositeTimeDeltaS:x.phase!=null&&y.phase!=null?x.phase*x.duration-y.phase*y.duration:null,
    coordination:x.coordination,referenceCoordination:y.coordination,
    coordinationDelta:x.coordination!=null&&y.coordination!=null?x.coordination-y.coordination:null});
  }
 }
 if(!pairs.length)return {...unavailable('no-matching-cycle'),counts};
 const n=pairs.length*(bins+1);
 const absolute=key=>mean(pairs.map(p=>p[key]).filter(finite).map(Math.abs));
 return {available:true,humanAvailable:metadata.source==='human',metadata,counts,pairs,
  jointRmseRad:Object.fromEntries(names.map(name=>[name,Math.sqrt(sums[name]/n)])),
  rmseRad:Math.sqrt(mean(Object.values(sums))/n),meanAbsDurationDeltaS:absolute('durationDeltaS'),
  meanAbsOppositeTimeDeltaS:absolute('oppositeTimeDeltaS'),meanAbsOppositePhaseDelta:absolute('oppositePhaseDelta'),
  meanAbsCoordinationDelta:absolute('coordinationDelta')};
}
