// Le calendrier appartient à l'interface. La commande physique ne reçoit
// que la force courante, exactement comme lors d'une poussée au disque.
const hz=800,settle=2*hz;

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
