import {normalizeCycles} from '../../web/dist/motion-reference.js';
import {capture,sub} from './kinematics.mjs';
import {protocolSHA256} from './bvh.mjs';

export const round=x=>Number(x.toFixed(5));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const turn=x=>Math.abs(Math.atan2(Math.sin(x),Math.cos(x)));

function metrics(samples,{start,duration,phase},dt){
  const first=Math.round(start/dt),last=Math.round((start+duration)/dt);
  const a=samples[first],b=samples[last],d=sub(b.center,a.center);
  const length=Math.hypot(d[0],d[1]);
  const heading=Math.atan2(d[1],d[0]);
  let travel=0,flight=0,longest=0,offset=0;
  for(let i=first;i<=last;i++){
    offset+=turn(samples[i].angles.shoulderYaw-heading);
    if(i===last)break;
    travel+=distance(samples[i].center,samples[i+1].center);
    flight=samples[i].flight?flight+1:0;
    longest=Math.max(longest,flight);
  }
  const speedMS=length/duration;
  let variation=null,headingChangeDeg=null;
  if(phase!=null&&speedMS>0){
    const c=samples[Math.round((start+duration*phase)/dt)];
    const v1=distance(c.center,a.center)/(duration*phase);
    const v2=distance(b.center,c.center)/(duration*(1-phase));
    variation=Math.abs(v1-v2)/speedMS;
    const u=sub(c.center,a.center),v=sub(b.center,c.center);
    headingChangeDeg=turn(Math.atan2(v[1],v[0])-Math.atan2(u[1],u[0]))*180/Math.PI;
  }
  return {speedMS,straightness:travel?length/travel:0,variation,headingChangeDeg,flightS:longest*dt,
    change:Math.abs(b.angles.shoulderYaw-a.angles.shoulderYaw),offset:offset/(last-first+1)};
}

function reject({duration,phase},gait,m,extension){
  if(phase==null)return 'opposite';
  if(duration<(gait==='walk'?.65:.45)||duration>3.5)return 'duration';
  if(phase<.3||phase>.7)return 'phase';
  if(m.speedMS<.2||m.speedMS>5)return 'speed';
  if(m.change>.55||m.offset>.6)return 'turn';
  if(extension){
    const {speedMS:[min,max],minFlightS,minStraightness,maxHeadingChangeDeg,maxSpeedVariation}=extension;
    if(m.speedMS<min||m.speedMS>max)return 'incompatible';
    if(m.straightness<minStraightness)return 'path';
    if(m.headingChangeDeg>maxHeadingChangeDeg)return 'heading';
    if(m.variation>maxSpeedVariation)return 'pace';
    if(m.flightS<minFlightS)return 'flight';
  }
  return null;
}

export function convert(bvh,{id,subject,gait,split},target,extension=null){
  const {samples,contacts,feet,clipped}=capture(bvh,target);
  const curves=normalizeCycles({samples,contacts},Object.keys(samples[0].angles));
  const signals=[...target.axes,'shoulderYaw','pelvisYaw'];
  const cycles=[],details=[],audit=[];
  for(const foot of ['right','left'])for(const c of curves[foot]){
    const {start,duration,phase}=c;
    const m=metrics(samples,c,bvh.dt),reason=reject(c,gait,m,extension);
    audit.push({foot,start,duration,phase,...m,reason});
    if(reason)continue;
    const angles=Object.fromEntries(signals.map(k=>[k,c.angles[k].map(round)]));
    const record={id:'cmu-'+id,subject,gait,split,foot,start,duration,phase,speedMS:m.speedMS,angles};
    cycles.push(record);
    details.push({...record,angles:c.angles});
  }
  const summary={id,cycles:cycles.length,landings:contacts.length,clipped};
  return {cycles,summary,details,audit,flat:feet.map(f=>f.flat)};
}

export function bank({skeleton,axes},split,cycles){
  return {protocolSHA256,split,skeleton,axes,cycles};
}
