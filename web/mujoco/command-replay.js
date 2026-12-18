// Les deux mondes A/B partent du même reset, orientation et terrain.
// Le journal conserve les entrées avant assistance et avant le ressort.
// Ni forces de contact, ni poses intégrées, ni commandes moteur à relire.
import {Physics} from './engine.js';
import {Balance} from './balance.js';
import {GuidedBalance} from './guided-balance.js';
import {PullDrive} from './pull-gait.js';
import {PadDrive,pushVector} from './push-pad.js';
import {BalanceMeter,balanceCriteria} from './balance-meter.js';
import {orientStart} from './walk-trial.js';
import {Recorder} from './recorder.js';
import {GaitObserver,CycleErrors,pairedCycles} from './gait-analysis.js';
import {observeTerrain} from './terrain.js';

const hz=800;
const equal=(a,b)=>a===b||!!a&&!!b&&a.every((x,i)=>x===b[i]);

// Le canal assisté a réussi les 280 gestes historiques et les 96 virages
// réservés. L’audit compare cette décision au bilan de qualification.
// Une demande libre ou une information manquante conserve Balance.
export const assistedGuidance=true;
export const padFallback=assisted=>assisted?(assistedGuidance?null:'assisted-pad'):'direct-pad';
export function selectPadMode(controller,pad){
 if(!controller.coordination)return null;
 const fallback=pad.active?padFallback(pad.assist):null;
 controller.options.assistedPad=pad.active&&!fallback;
 return fallback;
}

export class CommandTape {
 changes=[];
 ticks=0;
 constructor(yaw=0){this.yaw=yaw}
 record(p,pad,drag,adaptive){
  const tick=this.ticks++,source=pad.request??p.grab??p.push??null;
  const kind=pad.active?'pad':p.grab?drag?'drag':'grab':p.push?'push':'idle';
  const vector=pad.active?pad.target:p.grab?drag?.point??p.grab.target:p.push?.force??null;
  const start=this.source!==source;
  this.source=source;
  if(source){
   if(start)this.onset=tick;
   this.release=tick+1;
  }
  const last=this.changes.at(-1);
  if(!start&&last&&last.adaptive===adaptive&&last.kind===kind&&equal(last.vector,vector))return;
  const entry={tick,kind,start,adaptive,vector:vector?.slice()??null};
  if(kind==='pad')entry.assist=pad.assist;
  if(kind==='push')Object.assign(entry,{body:p.push.body,held:!!p.push.held});
  if(p.grab&&start)Object.assign(entry,{body:p.grab.body,local:p.grab.local.slice(),origin:p.grab.previous.slice()});
  this.changes.push(entry);
 }
 finish(){
  if(!this.release)return null;
  // Le réglage du rattrapage peut encore changer après le lâcher. Garder
  // ses changements effectivement observés pendant les quatre secondes
  // de freinage. Si la relecture précède le lâcher, le compléter ici.
  const end=this.release+4*hz,changes=this.changes.filter(c=>c.tick<end);
  if(changes.at(-1).tick<this.release)
   changes.push({tick:this.release,kind:'idle',start:true,adaptive:changes.at(-1).adaptive,vector:null});
  return {hz,yaw:this.yaw,onset:this.onset,end,changes};
 }
}

// Trois consignes de pointeur suffisent pour reproduire une marche suivie
// d'une accélération et d'un retour à la marche, avant le lâcher.
export function exampleTape(adaptive){
 const v=(tick,distance)=>({tick,adaptive,kind:'drag',start:false,vector:[distance,0,0]});
 return {hz,yaw:0,onset:1600,end:14400,relative:true,changes:[
  {tick:0,kind:'idle',adaptive,vector:null},
  {...v(1600,.315),start:true,body:16,local:[0,0,0]},
  v(7200,.50),v(9600,.18),
  {tick:11200,kind:'idle',start:true,adaptive,vector:null}
 ]};
}

// Virage du disque libre. La première commande guidée dépassait la
// limite de dérive. La version distribuée réserve le témoin dès la prise.
export function lateTurnTape(){
 const onset=2*hz,turn=onset+5.61875*hz,release=turn+3*hz;
 const radius=.13+.69*31/45;
 const intent=angle=>pushVector(radius*Math.cos(angle),radius*Math.sin(angle),0);
 const direct={kind:'pad',assist:false,adaptive:true};
 return {hz,yaw:0,onset,end:release+4*hz,changes:[
  {tick:0,kind:'idle',adaptive:true,vector:null},
  {...direct,tick:onset,start:true,vector:intent(0)},
  {...direct,tick:turn,start:false,vector:intent(Math.PI/2)},
  {tick:release,kind:'idle',start:true,adaptive:true,vector:null}
 ]};
}

class ReplayWorld {
 pad=new PadDrive();
 index=0;
 elapsedMs=0;
 constructor({mj,xml,terrain,assets,bank},tape,Controller){
  this.tape=tape;this.bank=bank;
  const p=this.p=new Physics(mj,xml);
  if(terrain)p.terrain=terrain;
  p.setMode('balance');
  if(tape.yaw)orientStart(p,tape.yaw);
  this.controller=new Controller(p,{assets,adaptiveRecovery:tape.changes[0].adaptive});
  // Enregistrer jusqu'à 50 poses/s, à cadence identique dans les deux vues.
  this.interval=Math.max(16,Math.ceil((tape.end-tape.onset)/1800));
  this.rec=new Recorder(1900);
 }
 change(entry){
  const {p,pad}=this;
  const {start,kind,vector,body,adaptive}=entry;
  this.controller.options.adaptiveRecovery=adaptive;
  if(start){
   pad.set(null);
   p.push=null;
   if(p.grab)p.release();
   this.drag=null;
  }
  if(kind==='pad')pad.set(vector,entry.assist);
  if(kind==='push'){
   if(start)p.push={body,held:entry.held,remaining:Infinity};
   p.push.force=vector;
  }
  if(kind==='drag'||kind==='grab'){
   if(start){
    const origin=entry.origin??p.worldPoint(body,entry.local);
    p.beginGrab(body,origin);
    p.grab.local=entry.local.slice();
    if(kind==='drag')this.drag=new PullDrive(p,origin);
   }
   if(this.drag)this.drag.point=this.tape.relative?vector.map((v,k)=>v+this.drag.origin[k]):vector;
   else p.moveGrab(vector);
  }
 }
 step(i){
  const {p,pad,controller:c,tape,rec}=this;
  const entry=tape.changes[this.index];
  if(entry?.tick===i){this.change(entry);this.index++}
  this.drag?.step(p);
  const push=pad.step(p);
  if(pad.active)p.push=push;
  const fallback=selectPadMode(c,pad);
  if(i===tape.onset){
   this.adaptiveAtStart=c.options.adaptiveRecovery;
   this.observer=observeTerrain(p,new GaitObserver(p,{bank:this.bank,controller:c,keepCycles:true}));
   if(fallback)this.observer.fallback=fallback;
   rec.capture(p,'omni',c);
  }
  const observer=this.observer;
  const capture=observer&&((i+1-tape.onset)%this.interval===0||i+1===tape.end);
  const start=performance.now();
  observer?.before(p,c,pad.active?pad.target:p.push?.force);
  // Mesurer le dernier geste au premier effort réellement transmis,
  // comme dans le direct. L'assistance peut retarder la mise en charge.
  const input=pad.source??p.grab??p.push;
  if(observer&&input&&!this.meter)
   this.meter=observeTerrain(p,new BalanceMeter(p,null,pad.active?pad.assist:null));
  this.meter?.before(p,!!input);
  c.step(observer?()=>{
   this.meter?.inspect(p);
   observer.inspect(p);
   if(capture)rec.inspect(p);
  }:null);
  this.meter?.after(p,c);
  observer?.after(p,c);
  this.elapsedMs+=performance.now()-start;
  if(capture){
   const frame=rec.capture(p,'omni',c);
   const {phase,weight}=observer.snapshot(false).coordination;
   frame.guidance=weight;
   frame.stridePhase=phase;
  }
 }
 finish(){
  const report=this.observer.snapshot();
  const measurement=this.meter?.snapshot();
  const stop=measurement?.complete?{passed:measurement.stop,driftM:measurement.drift,
   postDriftM:measurement.postDrift,checks:balanceCriteria(measurement).stop}:null;
  return {rec:this.rec,report:{...report,stop,adaptiveRecovery:this.adaptiveAtStart,
   stepMs:this.elapsedMs/this.tape.end}};
 }
 dispose(){this.controller.dispose();this.p.dispose()}
}

export class ReplayPair {
 tick=0;
 worlds=[];
 constructor(lab,tape){
  this.tape=tape;
  try{
   for(const Controller of [Balance,GuidedBalance])this.worlds.push(new ReplayWorld(lab,tape,Controller));
  }catch(error){this.dispose();throw error}
 }
 advance(){
  if(this.tick>=this.tape.end)return false;
  for(const world of this.worlds)world.step(this.tick);
  this.tick++;
  return this.tick<this.tape.end;
 }
 results(){
  if(this.tick!==this.tape.end)throw Error('Comparaison incomplète');
  const pair=this.worlds.map(w=>w.finish());
  const [a,b]=this.worlds.map(w=>w.observer);
  this.matches=[];
  for(const gait of ['walk','run']){
   const errors=pair.map(()=>new CycleErrors(a.axes));
   const matches=pairedCycles(a.bank,a.cycles,b.cycles,gait);
   for(const {x,y,humans} of matches){
    errors[0].add(x,humans);
    errors[1].add(y,humans);
   }
   pair.forEach((v,i)=>{v.report.human[gait]=errors[i].snapshot()});
   if(pair[0].report.human[gait].sufficient)this.matches.push(...matches);
  }
  this.matches.sort((a,b)=>a.x.start-b.x.start);
  return pair;
 }
 dispose(){for(const w of this.worlds)w.dispose();this.worlds=[]}
}
