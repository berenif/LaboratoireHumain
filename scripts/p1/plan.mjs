import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cases} from '../balance-cases.mjs';
import {gestureJobs, fingerprint} from '../movement-report.mjs';

export const sha=data=>createHash('sha256').update(data).digest('hex');
export const read=file=>JSON.parse(readFileSync(file,'utf8'));
export const directory='docs/evidence/p1';
export const plan=read(directory+'/plan.json');
const primary='docs/evidence/coordination/protocol.json';
export const protocol=read(primary);
export const steering=read('docs/evidence/coordination/steering-protocol.json');
assert.equal(sha(readFileSync(primary)),plan.protocol);
assert.equal(steering.primaryProtocolSHA256,plan.protocol);
assert.equal(plan.hz,protocol.hz);

function checked(input,{n,sha256}){
  assert.equal(input.length,n);
  assert.equal(fingerprint(input),sha256);
  return input;
}

export function fixedJobs(){
  return ['grid','reserve','long'].flatMap(series=>
    checked(cases(series),protocol.physics[series]).map((job,i)=>({id:series+'/'+i,job})));
}

export function padJobs(){
  const fresh=[],f=steering.fresh;
  for(const force of f.forceN)for(const to of f.to)for(const ticks of f.delayTicks){
    const delay=ticks/plan.hz;
    fresh.push({start:f.startS,yaw:f.yaw,delay,turn:0,duration:delay+f.afterTurnS,to,from:f.from,force});
  }
  assert.equal(fresh.length,f.n);
  return [
    ...checked(gestureJobs('validation'),protocol.physics.validation).map(t=>({...t,assist:false})),
    ...checked(gestureJobs('all'),steering.assistedHistory).map(t=>({...t,assist:true})),
    ...f.modes.flatMap(mode=>fresh.map((job,i)=>({id:'fresh-'+mode+'/'+i,job,assist:mode==='assisted'})))
  ];
}
