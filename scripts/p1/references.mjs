import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {validBank} from '../../web/dist/gait-analysis.js';
import {cmuProfile} from '../../web/dist/cmu-profile.js';
import {moduleText} from '../coordination/profile.mjs';
import {separate,evidence} from '../coordination/bvh.mjs';
import {humanoid} from '../coordination/kinematics.mjs';
import {independent} from '../coordination/convert.mjs';
import {assign,newLabel,labels} from '../coordination/labels.mjs';
import {sha,read,plan,protocol,directory} from './plan.mjs';
import {unique,numbers,hashPattern,integer,checkSources,count,groups,sum} from './read.mjs';

const canonical=record=>[record.id,record.foot,record.start].join('/');
const {cmu}=protocol;
const checked=(path,hash)=>{
  const raw=readFileSync(path);
  assert.equal(sha(raw),hash,path);
  return raw;
};
function source({split,duplicateOf,summary,flat,audit,...r}){
  assert.equal(Number(r.id.split('_')[0]),r.subject);
  const path='data/'+String(r.subject).padStart(3,'0')+'/'+r.id+'.bvh';
  assert.equal(r.path,path);
  assert.equal(r.gait,/run|jog|trot/i.test(r.description)?'run':'walk');
  for(const key of ['sha256','motionSHA256','skeletonSHA256'])assert.match(r[key],hashPattern);
  integer(r.frames,1);
  assert(r.dt>0);
  return r;
}

export function checkGroups(primary,candidates){
  assert.equal(primary.length,cmu.candidates);
  assert.equal(unique([...primary,...candidates].map(r=>r.id)).length,primary.length+candidates.length);
  const filter=new RegExp(cmu.description,'i'),additional=new RegExp(plan.coordination.additionalCMU,'i');
  assert(primary.every(r=>filter.test(r.description)));
  assert(candidates.every(r=>!filter.test(r.description)&&additional.test(r.description)));
  assert.deepEqual(separate(primary.map(source),cmu.validationSubjects),primary);
  const extra=candidates.map(({summary,flat,audit,...row})=>row);
  assert.deepEqual(independent(primary,extra.map(source)),extra);
  const trained=primary.filter(r=>r.split==='development');
  const held=[...primary,...candidates].filter(r=>r.split==='validation');
  for(const field of ['subject','motionSHA256','skeletonSHA256']){
    const used=new Set(trained.map(r=>r[field]));
    assert(held.every(r=>!used.has(r[field])),'Recoupement avec le développement · '+field);
  }
  assert.equal(unique(held.map(r=>r.motionSHA256)).length,held.length);
}

function decode(file,report,split,axes){
  const decoded=gunzipSync(checked(file,report.bankSHA256));
  assert.equal(sha(decoded),report.decodedSHA256);
  const b=JSON.parse(decoded);
  assert.equal(b.protocolSHA256,plan.protocol);
  assert.equal(b.split,split);
  assert(b.cycles.every(c=>c.split===split));
  // Vérifier également la forme numérique du groupe de développement,
  // sans le transmettre au calcul de similarité.
  const shape=split==='validation'?b:{...b,split:'validation',cycles:b.cycles.map(c=>({...c,split:'validation'}))};
  assert(validBank(shape,axes),file);
  assert.equal(b.cycles.length,report.cycles);
  assert.equal(unique(b.cycles.map(canonical)).length,b.cycles.length);
  return b;
}

function checkSummary(items,summary,bank){
  const entries=new Map(items.map(row=>['cmu-'+row.id,row]));
  assert.deepEqual(items.map(x=>x.id),summary.map(x=>x.id));
  const counts=groups(bank.cycles,c=>c.id,a=>a.length);
  for(const cycle of bank.cycles){
    const row=entries.get(cycle.id);
    assert(row&&row.subject===cycle.subject&&row.split===cycle.split&&row.gait===cycle.gait,cycle.id);
    assert(cycle.start+cycle.duration<=row.dt*row.frames+1e-10);
  }
  for(const [i,x] of summary.entries()){
    assert.equal(x.cycles,counts['cmu-'+x.id]??0,x.id);
    integer(x.landings,0,2*items[i].frames);
    assert.deepEqual(Object.keys(x.clipped),bank.axes);
    for(const n of Object.values(x.clipped))integer(n,0,items[i].frames);
  }
  return {frames:sum(items.map(r=>r.frames)),landings:sum(summary.map(r=>r.landings)),
    clipped:Object.fromEntries(bank.axes.map(axis=>[axis,sum(summary.map(r=>r.clipped[axis]))]))};
}

function reason(c){
  if(c.phase==null)return 'opposite';
  if(c.duration<.45||c.duration>3.5)return 'duration';
  if(c.phase<.3||c.phase>.7)return 'phase';
  if(c.speedMS<.2||c.speedMS>5)return 'speed';
  if(c.change>.55||c.offset>.6)return 'turn';
  const p=plan.coordination.extension;
  if(c.speedMS<p.speedMS[0]||c.speedMS>p.speedMS[1])return 'incompatible';
  if(c.straightness<p.minStraightness)return 'path';
  if(c.headingChangeDeg>p.maxHeadingChangeDeg)return 'heading';
  if(c.variation>p.maxSpeedVariation)return 'pace';
  if(c.flightS<p.minFlightS)return 'flight';
  return null;
}

function checkSupplement(rows,bank,report){
  const eligible=rows.filter(x=>x.split==='validation');
  assert.equal(eligible.length,report.independent);
  assert.equal(rows.length,report.candidates);
  assert.deepEqual(numbers(bank.cycles.map(c=>c.subject)),report.subjects);
  const accepted=[],candidates=eligible.flatMap(x=>x.audit);
  for(const r of rows){
    if(r.split!=='validation'){
      assert(!r.summary&&!r.audit);
      continue;
    }
    for(const cycle of r.audit){
      assert.equal(cycle.reason,reason(cycle));
      if(cycle.reason!=null)continue;
      const {foot,start,duration,phase,speedMS}=cycle;
      accepted.push({id:'cmu-'+r.id,subject:r.subject,gait:'run',split:'validation',foot,start,duration,phase,speedMS});
    }
  }
  assert.deepEqual(accepted,bank.cycles.map(({angles,...c})=>c));
  const stats=checkSummary(eligible,eligible.map(r=>r.summary),bank);
  return {...report,recordings:groups(rows,r=>r.split,g=>g.length),...stats,screened:candidates.length,
    reasons:groups(candidates,r=>r.reason??'accepted',g=>g.length),accepted};
}

export function checkLabels(screen,target){
  const {rows,bank}=screen;
  assert.equal(screen.id,labels.id);
  assert.equal(screen.protocolSHA256,plan.protocol);
  assert.equal(screen.revision,cmu.revision);
  checkSources(screen.sources);
  assert.deepEqual(screen.criteria,plan.coordination.extension);
  assert.deepEqual(rows.map(t=>t.id),labels.additional);
  assert(rows.every(t=>newLabel(t.description)&&t.gait==='run'));
  const entries=rows.map(({audit,summary,flat,...r})=>r);
  assert.deepEqual(assign(rows.map(source)),entries);
  assert.deepEqual(bank.axes,target.axes);
  assert.equal(bank.skeleton,target.skeleton);
  assert.equal(bank.protocolSHA256,plan.protocol);
  assert.equal(bank.split,'validation');
  if(bank.cycles.length)assert(validBank(bank,target.axes));
  const speeds=rows.flatMap(r=>r.audit?.map(c=>c.speedMS)??[]);
  return checkSupplement(rows,bank,{candidates:rows.length,independent:count(rows,r=>r.split==='validation'),
    cycles:bank.cycles.length,subjects:numbers(bank.cycles.map(c=>c.subject)),
    minSpeedMS:speeds.length?Math.min(...speeds):null,maxSpeedMS:speeds.length?Math.max(...speeds):null});
}

export async function references(dir=directory){
  const report=read(dir+'/references.json');
  const independentRuntime=read(directory+'/references-node22.json');
  const products=({node,zlib,...files})=>{
    assert(node&&zlib);
    return files;
  };
  assert.deepEqual(products(report),products(independentRuntime),'Conversion divergente entre versions de Node');
  checkSources(report.sources);
  const primary=JSON.parse(checked(evidence+'/cmu-manifest.json',report.manifestSHA256));
  const audit=JSON.parse(checked(dir+'/run-candidates.json',report.extension.auditSHA256));
  for(const item of [report,primary,audit,cmuProfile]){
    assert.equal(item.protocolSHA256,plan.protocol);
    assert.equal(item.revision,cmu.revision);
  }
  assert.deepEqual(audit.criteria,plan.coordination.extension);
  checkGroups(primary.rows,audit.rows);
  const duplicates=primary.rows.filter(r=>r.split==='duplicate').map(r=>[r.id,r.duplicateOf]);
  assert.equal(duplicates.length,report.duplicates);
  assert.equal(report.candidates,primary.rows.length);
  const {id,...body}=cmuProfile;
  assert.equal(id,'cmu-v1-'+sha(JSON.stringify(body)).slice(0,12));
  assert.equal(id,report.profile);
  const target=await humanoid();
  assert.deepEqual(cmuProfile.target,target);
  assert.equal(sha(moduleText(cmuProfile)),report.profileSHA256);
  for(const root of ['web/mujoco/','web/dist/']){
    checked(root+'cmu-profile.js',report.profileSHA256);
    checked(root+'cmu-validation.json.gz',report.validation.bankSHA256);
  }
  const banks={},stats={manifestSHA256:report.manifestSHA256,candidates:report.candidates,duplicates,profile:id,
    profileSHA256:report.profileSHA256};
  for(const split of ['development','validation']){
    const part=report[split],rows=primary.rows.filter(x=>x.split===split);
    const src=JSON.parse(checked(evidence+'/'+split+'.json',part.summarySHA256));
    assert.equal(src.split,split);
    assert.equal(src.bankSHA256,part.bankSHA256);
    assert.equal(src.cycles,part.cycles);
    if(split==='development')assert.equal(src.profile,id);
    assert.deepEqual(numbers(rows.map(c=>c.subject)),part.subjects);
    assert.equal(rows.length,part.recordings);
    const path=(split==='validation'?'web/dist':dir)+'/cmu-'+split+'.json.gz';
    const b=decode(path,part,split,target.axes);
    for(const gait of ['walk','run'])assert.equal(count(b.cycles,c=>c.gait===gait),part[gait]);
    const measures=checkSummary(rows,src.summary,b);
    stats[split]={...part,...measures};
    banks[split]=b;
  }
  banks.extension=decode(dir+'/cmu-extension.json.gz',report.extension,'validation',target.axes);
  stats.extension=checkSupplement(audit.rows,banks.extension,report.extension);
  const screen=read(directory+'/running-screen.json');
  stats.labels=checkLabels(screen,target);
  banks.labels=screen.bank;
  return {stats,...banks};
}
