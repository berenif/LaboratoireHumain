import assert from 'node:assert/strict';
import {readReport,fingerprint} from '../movement-report.mjs';
import {plan,directory} from './plan.mjs';
import {checkRows,checkProvenance,integer,count,groups,unique} from './read.mjs';
import {jobs,sources,primary} from './flights.mjs';
import {horizontal,feet} from './world.mjs';

export function refusals(a){
  const flags=[];
  if(a.high<40)flags.push('clearance');
  if(a.otherMin<=1)flags.push('support');
  if(horizontal(a.from,a.to)<.03)flags.push('travel');
  if(a.reloaded==null)flags.push('reload');
  return flags;
}

function episodes(row,reference){
  const {result:{only,hold}}=reference;
  const {command,interrupted,gate,trajectory,events}=row.result;
  assert.equal(trajectory,row.expected);
  assert.equal(gate,only.gate.tick);
  assert.deepEqual(command,only.launches[only.gate.launches]??null);
  assert.equal(interrupted!=null,only.other||only.fall);
  if(interrupted!=null)integer(interrupted,gate,only.ticks-1);
  const end=interrupted??only.ticks,last={7:0,10:0},verified=[];
  const table=events.map(a=>{
    const {foot,lift,touch,from,to,high,otherMin,maxZ,reload,reloaded}=a;
    assert(feet.includes(foot));
    integer(lift,last[foot],end-1);
    if(touch!=null)integer(touch,lift+1,end-1);
    last[foot]=reloaded??(touch==null?end:touch+1);
    for(const v of [from,to])assert(v.length===3&&v.every(Number.isFinite));
    integer(high,0,(touch??end)-lift);
    assert(maxZ>0&&Number.isFinite(maxZ)&&(maxZ>=.008)===(high>0));
    assert(Number.isFinite(otherMin)&&otherMin>=0);
    integer(reload,0,Math.min(40,end-(touch??end)));
    assert.equal(reloaded!=null,reload===40);
    if(reloaded!=null)integer(reloaded,touch+40,end);
    const reasons=refusals(a),accepted=!reasons.length;
    const travel=horizontal(from,to);
    if(accepted)verified.push({foot,lift,touch,loaded:reloaded,travel});
    return {id:row.id,foot,lift,touch,high,maxHeightMm:1000*maxZ,otherMinN:otherMin,
      travelMm:1000*travel,reload,reloaded,accepted,missed:reasons.join('+'),
      gate,command:command?.tick??null,commandFoot:command?.foot??null,
      spansGate:lift<gate&&(touch??end)>gate,
      commandFootAfterLaunch:command!=null&&foot===command.foot&&(touch??end)>command.tick,
      gain:only.stop&&!hold.stop,placements:only.placements.length};
  });
  assert.deepEqual(verified.sort((a,b)=>a.loaded-b.loaded||a.foot-b.foot),
    only.placements.map(({advance,...p})=>p));
  return table;
}

export async function flightResults(reference,dir=directory){
  const {report,rows}=readReport(dir+'/flights');
  assert.equal(report.name,'flights');
  assert.equal(report.records.file,'flights.jsonl.gz');
  assert.equal(report.records.sha256,fingerprint(rows));
  assert.equal(report.plan,plan.id);
  assert.equal(report.complete,true);
  assert.equal(report.primary,primary);
  assert.equal(fingerprint(reference),primary);
  const inputs=jobs(reference);
  checkRows(rows,inputs);
  await checkProvenance(report,inputs,sources);
  const table=rows.flatMap((row,i)=>episodes(row,reference[i]));
  const gains=reference.filter(r=>r.result.only.stop&&!r.result.hold.stop);
  const partial=gains.filter(r=>r.result.only.placements.length===1).map(r=>r.id);
  const paths=table.filter(e=>partial.includes(e.id)&&e.commandFootAfterLaunch);
  const denied=paths.filter(t=>t.missed==='reload');
  const confirmed=table.filter(t=>t.accepted&&t.reloaded>t.gate&&t.gain);
  const overview={n:rows.length,events:table.length,accepted:count(table,t=>t.accepted),
    gains:gains.length,confirmed:confirmed.length,confirmedEarly:count(confirmed,t=>t.lift<t.gate),
    partial,observed:unique(paths.map(t=>t.id)).length,deniedEarly:count(denied,t=>t.lift<t.gate),
    reasons:groups(paths,t=>t.missed,g=>g.length),details:paths};
  return {overview,table};
}
