// Le calendrier appartient à l'interface. La commande physique ne reçoit
// que la force courante, exactement comme lors d'une poussée au disque.
const hz=800,settle=2*hz;
const padFormat='laboratoire-humain/disque-v1';
const timedFormat='laboratoire-humain/disque-v2';
const validStart=tick=>Number.isSafeInteger(tick)&&tick>=0&&tick<=30*hz;

export function walkId({degrees,yaw=0,newtons,seconds}){
 return [degrees,yaw,newtons,Math.round(seconds*hz)].join('/');
}

export function parseWalkId(text){
 const parts=text.trim().replace(',','.').split('/');
 if(parts.length!==4||!/^\d{1,3}(?:\.\d{1,4})?$/.test(parts[0])||
    !parts.slice(1).every(part=>/^\d{1,5}$/.test(part)))return null;
 const [degrees,yaw,newtons,ticks]=parts.map(Number);
 if(degrees>=360||![0,37,90,180].includes(yaw)||![35,40,45].includes(newtons)||
    ticks<1||ticks>30*hz)return null;
 return {degrees,yaw,newtons,seconds:ticks/hz};
}

// Même condition initiale que le banc, uniquement après mj_resetData et
// avant de construire le contrôleur. Aucune rotation en cours de marche.
export function orientStart(p,yaw){
 if(p.data.time!==0||p.push||p.grab||![0,37,90,180].includes(yaw))throw Error('Départ invalide');
 if(!yaw)return;
 const half=yaw*Math.PI/360;
 p.data.qpos.set([Math.cos(half),0,0,Math.sin(half)],3);
 p.forward();
}

export class WalkTrial {
 constructor(p,{degrees,newtons,seconds,yaw=0}){
  const angle=(degrees+yaw)*Math.PI/180;
  this.axis=[Math.cos(angle),Math.sin(angle),0];
  this.force=this.axis.map(x=>x*newtons);
  this.start=p.steps;
  this.cut=settle+Math.round(seconds*hz);
  this.settings={degrees,newtons,yaw};
  this.title='Marche · '+String(degrees).replace('.',',')+'° · '+newtons+' N';
 }
 get id(){return walkId({...this.settings,seconds:(this.cut-settle)/hz})}
 get onset(){return settle/hz}
 get end(){return this.cut+4*hz}
 get schedule(){
  const {yaw}=this.settings;
  return [[0,'Mise en charge',yaw?'Orientation initiale de '+yaw+'°':'Départ de face, sans effort'],[2,'Poussée',this.title],
   [this.cut/hz,'Lâcher','Mesure du freinage pendant 4 s'],[this.end/hz,'Bilan','Fin de l’observation']];
 }
 prepare(p){
  const n=p.steps-this.start;
  if(n===settle)p.push={body:1,held:true,remaining:Infinity,force:this.force};
  if(n===this.cut)p.push=null;
  return n+1===this.end;
 }
 release(p){
  if(!p.push)return;
  p.push=null;
  this.cut=p.steps-this.start;
 }
}

// Conserver les changements de consigne aux intervalles physiques où le
// disque les lit. Ni les images de la caméra ni la force filtrée ne peuvent
// restituer le geste d'origine pendant une interruption de la poussée.
export class PadGesture {
 changes=[];
 ticks=0;
 waiting=0;
 impulse=0;
 requested=0;
 runs={};
 constructor(startTick=settle){
  if(!validStart(startTick))throw Error('Départ du geste invalide');
  this.startTick=startTick;
 }
 // Modifier le départ crée un nouvel essai. Ne jamais comparer deux
 // mesures prises après des temps de mise en charge différents.
 withStart(startTick){
  if(startTick===this.startTick)return this;
  const copy=new PadGesture(startTick);
  copy.changes=this.changes.slice();
  copy.ticks=this.ticks;
  return copy;
 }
 sample(force,applied=force){
  const prev=this.changes.at(-1)?.force;
  if(!prev||prev[0]!==force[0]||prev[1]!==force[1])
   this.changes.push({tick:this.ticks,force:force.slice()});
  this.requested+=Math.hypot(...force)/hz;
  if(applied)this.impulse+=Math.hypot(...applied)/hz;
  else this.waiting++;
  this.ticks++;
 }
 matches(other){
  return this.startTick===other.startTick&&this.ticks===other.ticks&&this.changes.length===other.changes.length&&
   this.changes.every(({tick,force},i)=>{
    const next=other.changes[i];
    return tick===next.tick&&force[0]===next.force[0]&&force[1]===next.force[1];
   });
 }
 // Le fichier ne contient que la demande de l’utilisateur, en newtons
 // dans le plan du sol. La posture, les moteurs et les bilans sont recalculés.
 serialize(){
  const commands=this.changes.map(({tick,force})=>[tick,force[0],force[1]]);
  // Conserver les fichiers à 2 s octet pour octet. Une ancienne version
  // de l'atelier doit refuser un autre départ au lieu d'ignorer le délai.
  const format=this.startTick===settle?padFormat:timedFormat;
  const startTick=format===timedFormat?this.startTick:undefined;
  return JSON.stringify({format,hz,startTick,ticks:this.ticks,commands})+'\n';
 }
 static parse(text){
  let data;
  try{data=JSON.parse(text)}catch{return null}
  if(data?.hz!==hz)return null;
  const timed=data.format===timedFormat;
  if(!timed&&(data.format!==padFormat||'startTick' in data))return null;
  const startTick=timed?data.startTick:settle;
  if(!validStart(startTick))return null;
  const {ticks,commands}=data;
  if(!Number.isSafeInteger(ticks)||ticks<=0||!Number.isSafeInteger(ticks+startTick+4*hz)||
   !Array.isArray(commands)||!commands.length||commands.length>ticks)return null;
  const gesture=new PadGesture(startTick);
  let last=-1;
  for(const item of commands){
   if(!Array.isArray(item)||item.length!==3)return null;
   const [tick,x,y]=item;
   if(!Number.isSafeInteger(tick)||tick<=last||tick>=ticks||last<0&&tick!==0||
    !Number.isFinite(x)||!Number.isFinite(y))return null;
   const force=Math.hypot(x,y);
   if(!force||force>45+1e-10)return null;
   gesture.changes.push({tick,force:[x,y,0]});
   last=tick;
  }
  gesture.ticks=ticks;
  return gesture;
 }
}

// Refaire le geste après le délai choisi. Les deux réglages passent par le
// disque ordinaire et le même contrôleur, dans une simulation neuve.
export class GestureTrial {
 constructor(p,gesture,assist){
  if(!gesture.ticks)throw Error('Geste vide');
  this.start=p.steps;
  this.gesture=gesture;
  this.assist=assist;
  this.next=0;
  this.cut=gesture.startTick+gesture.ticks;
  this.title=assist?'Disque · avec assistance':'Disque · sans assistance';
 }
 get onset(){return this.gesture.startTick/hz}
 get end(){return this.cut+4*hz}
 get schedule(){
  const rest=this.onset?[[0,'Mise en charge','Départ de face, sans effort']]:[];
  return [...rest,[this.onset,'Geste du disque',this.title],
   [this.cut/hz,'Lâcher','Mesure du freinage pendant 4 s'],[this.end/hz,'Bilan','Fin de l’observation']];
 }
 prepare(p,drive){
  const n=p.steps-this.start;
  const command=this.gesture.changes[this.next];
  if(n===this.cut)this.release(p,drive);
  else if(n<this.cut&&command?.tick===n-this.gesture.startTick){
   drive.set(command.force,this.assist);
   this.next++;
  }
  return n+1===this.end;
 }
 release(p,drive){
  if(!drive.active)return;
  drive.set(null);
  p.push=null;
  this.cut=p.steps-this.start;
 }
 // Un lâcher anticipé crée un geste plus court avec son propre bilan.
 finish(recording,m,movement=null){
  if(!m.complete||m.assist!==this.assist)return;
  // Ne faire varier qu’une option par colonne. Conserver au plus les
  // quatre bilans du même départ et de la même séquence de consignes.
  // Les paires assistance et rattrapage gardent la même commande de
  // locomotion. La comparaison entre contrôleurs a son propre lecteur.
  const locomotion=movement?.controller??'Balance',profile=movement?.profile??null;
  const same=locomotion===(this.gesture.locomotion??'Balance')&&profile===(this.gesture.profile??null);
  const prior=same&&recording.matches(this.gesture)?this.gesture.controllers:{};
  recording.locomotion=locomotion;
  recording.profile=profile;
  const controller=movement?.adaptiveRecovery?'adaptive':'original';
  const mode=this.assist?'assisted':'direct';
  const run={impulse:recording.impulse,waiting:recording.waiting/hz,measurement:m,movement};
  recording.runs={...prior?.[controller],[mode]:run};
  recording.controllers={...prior,[controller]:recording.runs};
  recording.controller=controller;
 }
}
