// Analyse de sensibilité sur trajectoires déjà exécutées. Le lecteur ne voit
// ni rôle déclaré du pied, ni côté de main, ni phase, ni amplitude de la cible.
// Le registre et le résultat original sont consultés après la classification.
import fs from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {reviewPhysical,detectResponse} from './r28-verdict.mjs';
const [base='../preuves',out=join(base,'aveugle.json')]=process.argv.slice(2);
const series=['H','V','GL','GR','F','B','C','D','E','X'];
const plan={
 hypothesis:'Le choix du pied par les seules charges ne change pas le classement des triplets à 40 N.',
 rule:'Pied de normale moyenne la plus forte pendant les 50 dernières ms de la fenêtre physique de 500 ms. Sans réponse, fenêtre depuis la prise. Égalité à droite. Lâcher après la dernière force non nulle.',
 budget:'283 trajectoires existantes, 0 intégration, 0 prédiction',
 criteria:'Comparer sans réglage les verdicts et les gestes. Signaler toutes les divergences et les éventuels changements sur les comparaisons principales.',
 reserved:'Aucune ouverture de nouvelles perturbations. Analyse rétrospective distincte du protocole initial.',
 source:createHash('sha256').update(fs.readFileSync(new URL(import.meta.url))).digest('hex'),
 physical:0,predictions:0,results:[],changedVerdict:[],changedKind:[]};
const plain=f=>JSON.parse(fs.readFileSync(f));
const trace=(path,n)=>JSON.parse(gunzipSync(fs.readFileSync(join(path,'trace-'+n+'.json.gz'))));
const strip=r=>{
 const {i,c,v,foot,free,fv,yaw,tilt,omega,clear,L,F,force,t,unassisted,external,nextROM,q,dq,ctrl,torque,points,check}=r;
 return {i,c,v,foot,free,fv,yaw,tilt,omega,clear,L,F,force,t,unassisted,external,nextROM,q,dq,ctrl,torque,points,check};
};
const initial=[];
for(let n=800;n<=8000;n+=800)initial.push(...trace(join(base,'prefix'),n).map(strip));
const prefix={7:initial,10:initial.map(r=>({...r,L:r.F,F:r.L,foot:r.free,free:r.foot}))};
function blinded(rows,end){
 const start=Math.max(0,detectResponse(rows)),releaseAt=1+rows.findLastIndex(r=>r.force.some(v=>v!==0));
 assert(start+400<=rows.length&&releaseAt>0&&releaseAt<rows.length);
 const load=(r,b)=>r.points.reduce((n,p)=>p.body===b?n+p.load:n,0);
 const score=rows.slice(start+360,start+400).reduce((n,r)=>n+load(r,7)-load(r,10),0)/40;
 const support=score>=0?7:10;
 const side=r=>{
   const a=r.side[support],b=r.side[17-support];
   return {foot:a.pos,free:b.pos,fv:a.vel.slice(0,2),yaw:a.yaw,clear:b.clear};
 };
 const trial=rows.map(r=>({...strip(r),...side(r),L:load(r,support),F:load(r,17-support)}));
 const terminal={...strip(end),...side(end)};
 const result=reviewPhysical(prefix[support].concat(trial),{support,releaseAt,terminal});
 return {support,score,releaseAt,verdict:result.verdict,kind:result.kind,violations:result.violations,reasons:result.reasons};
}
for(const group of series){
 const folder=join(base,group);
 for(const id of fs.readdirSync(folder)){
   const dir=join(folder,id),file=join(dir,'result.json');
   if(!fs.existsSync(file))continue;
   const rows=[];
   for(let n=800;n<=4800;n+=800)rows.push(...trace(dir,n));
   const observed=blinded(rows,plain(join(dir,'terminal.json')));
   const {report}=plain(file),name=group+'/'+id;
   plan.results.push({name,...observed,original:report.verdict,originalKind:report.kind,originalSupport:report.support});
   if(report.verdict!==observed.verdict)plan.changedVerdict.push(name);
   if(report.kind!==observed.kind)plan.changedKind.push(name);
 }
 console.log(group,plan.results.length,plan.changedVerdict,plan.changedKind);
}
assert.equal(plan.results.length,283);
fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
