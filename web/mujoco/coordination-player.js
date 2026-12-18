// Lecteur commun à l'atelier et au bilan autonome. Une seule horloge.
// Le changement de caméra ne relance jamais une intégration physique.
import {Stage} from './stage.js';

const element=id=>document.getElementById('ab-'+id);
const number=x=>x.toFixed(2).replace('.',',');
const pct=x=>Math.round(x*100)+' %';

export class CoordinationPlayer {
 cursor=element('scrub');
 camera=element('view');
 play=element('play');
 constructor(){
  this.camera.onchange=()=>this.paint(true);
  this.play.onclick=()=>{
   if(this.playing)return this.stop();
   if(!this.read)return;
   if(this.cursor.valueAsNumber>=+this.cursor.max-1e-6)this.cursor.value=this.cursor.min;
   this.t=this.cursor.valueAsNumber;
   this.playing=true;
   this.previous=performance.now();
   this.play.textContent='Pause';
   this.raf=requestAnimationFrame(this.frame);
  };
  this.cursor.oninput=()=>this.seek(this.cursor.valueAsNumber);
  window.addEventListener('resize',()=>this.paint(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()});
 }
 stop(){
  this.playing=false;
  cancelAnimationFrame(this.raf);
  this.play.textContent='Lire';
 }
 clear(){
  this.stop();
  this.read=this.last=null;
 }
 load(start,end,at,read){
  this.read=read;
  this.cursor.min=start;
  this.cursor.max=end;
  this.seek(at);
 }
 seek(time){
  this.stop();
  this.cursor.valueAsNumber=time;
  this.paint(true);
 }
 frame=now=>{
  if(!this.playing)return;
  // Garder le temps en double précision, même avec le curseur à 1/800 s.
  const cursor=this.cursor;
  const dt=Math.max(0,now-this.previous)*.001*Number(element('speed').value);
  this.previous=now;
  this.t=Math.min(+cursor.max,this.t+dt);
  cursor.valueAsNumber=this.t;
  this.paint();
  if(this.t>=+cursor.max)this.stop();
  else this.raf=requestAnimationFrame(this.frame);
 };
 paint(force=false){
  if(!this.read)return;
  const t=this.cursor.valueAsNumber;
  if(!this.playing)this.t=t;
  element('time').textContent=number(t)+' s';
  const frames=this.read(t);
  if(!force&&this.last&&frames[0]===this.last[0]&&frames[1]===this.last[1])return;
  this.show(frames);
 }
 show(frames){
  this.stages??=[new Stage(element('before')),new Stage(element('after'))];
  if(this.view!==this.camera.value){
   this.view=this.camera.value;
   for(const stage of this.stages){
    stage.reset(this.view);
    if(this.view!=='feet')stage.magnify(1.08);
   }
  }
  this.last=frames;
  frames.forEach((f,i)=>{
   if(!f)return;
   this.stages[i].render(f,{grid:true,expressive:false});
   const label=document.createElement('b'),sum=f.left+f.right;
   const phase=f.stridePhase==null?'':' · Foulée '+pct(f.stridePhase);
   label.textContent=f.phase+' · '+number(Math.hypot(f.velocity[0],f.velocity[1]))+' m/s'+phase;
   const support=sum>1?'G '+pct(f.left/sum)+' · D '+pct(f.right/sum):'Sans appui';
   element(i?'after-readout':'before-readout').replaceChildren(label,support+(i?' · Guidage CMU '+pct(f.guidance??0):''));
  });
 }
}
