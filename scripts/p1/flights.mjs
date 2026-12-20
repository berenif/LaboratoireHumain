// Diagnostic postérieur au second pas. Rejouer la politique limitée sans
// lecture des normales prévues et relever les séparations, même refusées.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {origin,sole} from '../../web/dist/recovery.js';
import {balanceLab} from '../check-balance.mjs';
import {provenance,fingerprint,writeReport} from '../movement-report.mjs';
import {plan,sha} from './plan.mjs';
import {world,hz,axis,feet,force,horizontal} from './world.mjs';
import {Steps} from './steps.mjs';
import {load} from './read.mjs';
import {variant} from './variant.mjs';

export const primary='71416db2acf1d69520cc67e0d7b5322acd56547c0aada4b7b60b3dd43787cf48';
export const sources=['scripts/p1/flights.mjs','scripts/p1/plan.mjs','scripts/p1/measure.mjs',
  'scripts/p1/world.mjs','scripts/p1/steps.mjs','scripts/p1/variant.mjs','docs/evidence/p1/plan.json'];
export const jobs=records=>records.map(({id,degrees,newtons,ticks,result:{only}})=>
  ({id,degrees,newtons,ticks,expected:only.trajectory}));

// Ce capteur mémorise uniquement la position de départ, la dernière position
// sans sol et les durées maximales consécutives. Il ne consulte pas le
// compteur de pas pour décider du début ou de la fin de la séparation.
export class Flights {
  events=[];
  current=null;
  constructor(foot){this.foot=foot}
  sample(i,position,z,load,opposite){
    let a=this.current;
    if(z>0&&load<1){
      if(!a||a.touch!=null){
        a=this.current={foot:this.foot,lift:i,touch:null,reloaded:null,
          from:position,to:position,maxZ:z,otherMin:opposite,high:0,reload:0};
        this.high=this.reload=0;
        this.events.push(a);
      }
      a.to=position;
      a.maxZ=Math.max(a.maxZ,z);
      a.otherMin=Math.min(a.otherMin,opposite);
      this.high=z>=.008?this.high+1:0;
      a.high=Math.max(a.high,this.high);
    }else if(a&&!a.reloaded){
      a.touch??=i;
      this.reload=load>30?this.reload+1:0;
      a.reload=Math.max(a.reload,this.reload);
      if(this.reload===40)a.reloaded=i+1;
    }
  }
}

function replay(lab,Controller,job){
  const {degrees,ticks,newtons,expected}=job;
  const w=world(lab,{Controller}),{p,c}=w;
  try{
    for(let i=0;i<2*hz;i++)w.step();
    const meter=new Steps(p,axis(degrees)),sensors=feet.map(id=>new Flights(id));
    p.push={body:1,remaining:(ticks-.5)*p.dt,force:force(degrees,newtons),held:false};
    let interrupted=null,gate=null,command=null;
    for(let i=0;i<ticks+plan.second.restTicks;i++){
      const before=feet.map(id=>[origin(p,id),sole(p,id)]),prior=c.memory.swing;
      meter.before(p);
      w.step(()=>meter.inspect(p));
      meter.after(p,c);
      const swing=c.memory.swing;
      if(gate!=null&&!command&&swing&&swing!==prior){
        command={tick:i,foot:swing.id,phase:c.memory.phase};
        c.hold=true;
      }
      if(meter.placements.length)gate??=i+1;
      if(meter.fall||meter.other)interrupted??=i;
      if(interrupted!=null)continue;
      const loads=p.reactions.normalLoads;
      for(const [j,id] of feet.entries())sensors[j].sample(i,...before[j],loads[id]??0,loads[17-id]??0);
    }
    const trajectory=w.signature();
    assert.equal(trajectory,expected,job.id);
    return {trajectory,gate,command,interrupted,events:sensors.flatMap(s=>s.events)};
  }finally{w.dispose()}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dir=process.argv[2];
  assert(dir&&process.argv.length===3,'node scripts/p1/flights.mjs DOSSIER_DES_JOURNAUX');
  mkdirSync(dir,{recursive:true});
  const prefix=join(dir,'flights');
  for(const ext of ['.json','.jsonl.gz'])assert(!existsSync(prefix+ext),'Journal déjà présent');
  const records=await load('second',dir);
  assert.equal(fingerprint(records),primary);
  const lab=await balanceLab(),inputs=jobs(records);
  const info={name:'flights',plan:plan.id,primary,complete:true,...provenance(lab,inputs,sources)};
  const catchIf='if(!walking&&!a.gait&&!a.swing&&!a.returning&&d.time>.79&&due&&weight>80){';
  const {Balance:Controller}=await import(variant('balance',[
    ['if(!walking){\n      followThrough(p,a,ref);','if(!walking&&!this.hold){\n      followThrough(p,a,ref);'],
    [catchIf,catchIf.replace('if(','if(!this.hold&&')]
  ]));
  const rows=[];
  for(const [i,input] of inputs.entries()){
    const result=replay(lab,Controller,input),prior=records[i].result.only;
    assert.equal(result.gate,prior.gate.tick);
    assert.deepEqual(result.command,prior.launches[prior.gate.launches]??null);
    const valid=result.events.filter(a=>a.high>=40&&a.otherMin>1&&horizontal(a.to,a.from)>=.03&&a.reloaded!=null);
    const keys=valid.sort((a,b)=>a.reloaded-b.reloaded).map(a=>[a.foot,a.lift,a.touch,a.reloaded]);
    assert.deepEqual(keys,prior.placements.map(p=>[p.foot,p.lift,p.touch,p.loaded]),input.id);
    rows.push({...input,result});
    if(!(rows.length%8))console.error(rows.length+'/'+inputs.length,new Date().toISOString());
  }
  for(const [file,hash] of Object.entries(info.sources))assert.equal(sha(readFileSync(file)),hash,file);
  writeReport(prefix,info,rows);
}
