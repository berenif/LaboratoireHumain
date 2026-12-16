// Une page autonome pour explorer les 582 paires, sans serveur ni réseau.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {readReport,gestureJobs} from './movement-report.mjs';
import {compareCampaigns} from './compare-movement.mjs';
import {evidenceDir} from './verify-movement-evidence.mjs';
import {PadGesture} from '../web/dist/walk-trial.js';

// Le lecteur du disque retrouvera le même départ à deux secondes et les
// mêmes vecteurs bruts, sans les arrondir en passant par des degrés.
export function replay(row){
 const {tick,previousN,requestedN}=row.movement.turns[0];
 const commands=[[0,...previousN.slice(0,2)],[tick,...requestedN.slice(0,2)]];
 const data={format:'laboratoire-humain/disque-v1',hz:800,ticks:row.movement.behaviour.force.requestedTicks,commands};
 const gesture=PadGesture.parse(JSON.stringify(data));
 if(!gesture||row.job.start!==gesture.startTick/800||row.movement.turnCount!==1||row.job.turn||row.assist)
  throw Error('Geste de validation incompatible · '+row.id);
 return JSON.parse(gesture.serialize());
}

export function sample(row){
 const {physical:p,behaviour:b,quality:q,turns:[turn]}=row.movement;
 return {ok:row.ok,fall:row.measurement.fall,slip:p.peakSlipMm,total:p.loadedSlipMm.left+p.loadedSlipMm.right,
  saturation:p.saturationFraction*100,margin:p.minMarginRad*180/Math.PI,coordination:q.armLegCorrelation,
  jerk:q.rmsJerkRadS3,contact:turn.measuredLandingS,stable:turn.stableSupportS,
  first:turn.placements[0],second:turn.placements[1],quiet:b.quietAfterS,force:b.force};
}

export function actions(row){
 const {turns:[turn],decisions=[]}=row.movement;
 return decisions.map(d=>({
  time:(d.tick-turn.tick)/800,active:d.active,step:d.steps,foot:d.swingFoot,
  pending:d.pending,lateral:d.lateral,relay:d.relay,next:d.next,
  error:d.residualM?Math.hypot(...d.residualM):null,
  shift:d.redirectM?Math.hypot(...d.redirectM):null,
 }));
}

export function render(report,rows){
 const data=JSON.stringify({report,rows}).replaceAll('<','\\u003c');
 return read(new URL('./movement-explorer.html',import.meta.url),'utf8').replace('<!--data-->',()=>data);
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const [output,dir=evidenceDir]=process.argv.slice(2);
 if(!output)throw Error('Indiquer un fichier .html de sortie');
 const before=readReport(join(dir,'validation-avant')),after=readReport(join(dir,'validation-apres'));
 const {physics,inputsSHA256,direct,unseen}=compareCampaigns(before,after);
 const known=new Set(gestureJobs('all').map(t=>JSON.stringify(t.job)));
 const rows=before.rows.map((a,i)=>{
  const {force,delay,to}=a.job;
  const {support,swingFoot,phase,estimatedLandingS,loadsN,captureErrorM,velocityMS}=a.movement.turns[0];
  return {id:a.id,force,delay,to,support,swingFoot,phase,estimatedLandingS,known:known.has(JSON.stringify(a.job)),
   loadsN,captureErrorM,velocityMS,actions:actions(after.rows[i]),
   before:sample(a),after:sample(after.rows[i]),replay:replay(a)};
 });
 const totals=r=>({a:r.before,b:r.after,lost:r.lost.length,gained:r.gained.length});
 const report={revision:after.report.revision,physics,inputsSHA256,all:totals(direct),unseen:totals(unseen)};
 write(output,render(report,rows),{flag:'wx'});
 console.log(output);
}
