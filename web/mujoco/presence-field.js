import {tileRadius} from './presence-routes.js';
import {contactGeometry} from './contact-feedback.js';
import {touchTargets} from './presence-touch.js';

const tau=2*Math.PI;
function circle(scene,center,radius,point,start=0,end=tau){
  const c=scene.ctx;
  c.beginPath();
  for(let i=0;i<=64;i++){
    const angle=start+(end-start)*i/64;
    const world=point(radius*Math.cos(angle),radius*Math.sin(angle));
    const {x,y}=scene.project(world.map((v,k)=>v+center[k]));
    c.lineTo(x,y);
  }
}

// Les cibles font partie de la pièce, sous le même éclairage et dans le
// même repère que le cercle du départ. Le décor ne crée aucun contact.
export function drawField(scene,activity){
  const target=activity?.target;
  scene.hoop=scene.cursor=null;
  scene.badges=[];
  if(!target)return;
  const {ctx:c}=scene;
  c.save();
  c.lineJoin=c.lineCap='round';
  if(target.markers){
    const floor=(x,y)=>[x,y,0];
    const index=target.index??0;
    const markers=target.markers.map(point=>[...point,0]);
    if(markers.length>1){
      c.setLineDash([2,7]);
      c.beginPath();
      for(const point of markers){
        const {x,y}=scene.project(point);
        c.lineTo(x,y);
      }
      c.lineWidth=2;
      c.strokeStyle='#5e493a78';
      c.stroke();
      c.setLineDash([]);
    }
    function marker(point,i,cursor=false){
      const p=scene.project(point);
      if(p.depth<.5)return;
      const active=i===index&&!target.placing;
      const lit=!cursor&&(i<index||active&&target.lit);
      const color=lit?'#116954':cursor?'#204e8e':'#8c4b14';
      const size=target.tiles?tileRadius:.155;
      circle(scene,point,size,floor);
      c.fillStyle=lit?'#8aebc4c9':cursor?'#d8ebff85':active?'#ffcd6dce':'#fff4ce99';
      c.fill();
      if(target.tiles&&lit){
        c.shadowBlur=18;c.shadowColor='#65ffcd';
      }
      c.lineWidth=active?2.5:1.75;
      if(cursor)c.setLineDash([4,4]);
      c.strokeStyle=color;
      c.stroke();
      c.setLineDash([]);
      c.shadowBlur=0;
      const y=p.y-Math.max(13,size*p.scale*.4);
      scene.badges.push({x:p.x,y,color,cursor,text:cursor?'+':lit?'✓':String(i+1)});
    }
    markers.forEach((point,i)=>marker(point,i));
    if(target.placing)marker([...target.cursor,0],markers.length,true);
  }
  if(target.hoop){
    const {center,normal,radius}=target.hoop;
    const plane=(u,v)=>[-normal[1]*u,normal[0]*u,v];
    const p=scene.project(center);
    scene.hoop={...p,radius:p.scale*radius};
    c.save();
    circle(scene,center,radius,plane);
    c.closePath();
    c.shadowBlur=8;c.shadowColor='#88502155';c.shadowOffsetY=3;
    c.lineWidth=Math.max(4,p.scale*.02);
    c.strokeStyle='#125665';c.stroke();
    c.shadowBlur=c.shadowOffsetY=0;
    c.strokeStyle='#66dcce';c.lineWidth*=.56;c.stroke();
    c.strokeStyle='#fff9d6';c.setLineDash([3,16]);c.lineWidth*=.55;c.stroke();
    c.restore();
    // Garder le centre de la cible intact. Décaler la poignée vers le
    // haut du cerceau pour laisser le lancer accessible juste à côté.
    if(target.movable){
      const x=Math.max(15,Math.min(scene.w-15,p.x));
      const y=Math.max(15,p.y-scene.hoop.radius);
      scene.hoop.handle={x,y};
      c.save();
      c.fillStyle='#175b52';c.strokeStyle='#fffbea';c.lineWidth=1.8;
      c.beginPath();c.arc(x,y,13,0,tau);c.fill();c.stroke();
      c.translate(x,y);
      c.lineCap=c.lineJoin='round';
      for(let i=0;i<4;i++){
        c.rotate(Math.PI/2);
        c.beginPath();c.moveTo(0,0);c.lineTo(0,-7);c.moveTo(-2.6,-4.5);
        c.lineTo(0,-7);c.lineTo(2.6,-4.5);c.stroke();
      }
      c.restore();
    }
  }
  c.restore();
}

// Les disques restent au sol, mais leur numéro doit pouvoir se lire
// derrière une jambe. Écarter la pastille le long du disque si nécessaire.
export function drawBadges(scene){
  if(!scene.badges?.length)return;
  const c=scene.overlay;
  const legs=scene.limbs.filter(a=>a.kind==='foot'||a.kind==='shin');
  const used=[];
  c.save();
  c.font='650 12px Inter, sans-serif';
  c.textAlign='center';
  c.textBaseline='middle';
  for(const badge of scene.badges){
    const {y,color,text,cursor}=badge;
    let x=badge.x;
    const free=px=>px>=12&&px<=scene.w-12&&
      used.every(b=>Math.hypot(px-b.x,y-b.y)>22)&&legs.every(a=>{
        const dy=a.tip.y-a.y;
        const t=Math.max(0,Math.min(1,(y-a.y)/(dy||1)));
        return Math.hypot(px-a.x-(a.tip.x-a.x)*t,y-a.y-dy*t)>a.radius+11;
      });
    if(!free(x)){
      const dx=[-12,12,-22,22,-32,32].find(n=>free(x+n));
      if(dx){
        c.beginPath();c.moveTo(x,y+5);c.lineTo(x+dx,y);
        c.strokeStyle=color;c.lineWidth=1.5;c.stroke();
        x+=dx;
      }
    }
    const point={x,y};
    if(cursor)scene.cursor=point;
    used.push(point);
    c.beginPath();c.arc(x,y,10,0,tau);
    c.fillStyle=color;c.fill();
    c.strokeStyle='#fffcf5bd';c.lineWidth=1.25;c.stroke();
    c.fillStyle='#fffcf5';
    c.fillText(text,x,y+.6);
  }
  c.restore();
}

// Les volumes de prise restent distincts des zones de pelage. Chaque
// repère suit le même point à l'écran avec le maillage WebGL ou Canvas.
export function projectTargets(scene,frame){
  const {pose,fingers}=scene;
  const hands=pose.geometries.filter(g=>g.body===13||g.body===16)
    .map(g=>({body:g.body,...scene.project(g.a),tip:scene.project(fingers[g.body]),reach:g.radius}));
  const contacts=pose.geometries.concat(pose.coat?.patches??[]).filter(g=>[1,2,3].includes(g.body)).map(g=>{
    const p=scene.project(g.a);
    const radius=p.scale*(g.body===2||g.outer?g.radius:g.radius+.012);
    return {...p,geom:g.id,body:g.body,kind:g.body===2?'head':'torso',tip:scene.project(g.b),
      outer:g.outer,antenna:g.antenna,radius};
  });
  // De trois quarts, une hanche ou une épaule peut se projeter sous la
  // joue. Conserver une petite prise sur la surface visible, en avant
  // des articulations. Les consignes d'une activité restent prioritaires.
  const face=touchTargets(scene);
  if(face)for(const geom of ['leftCheek','rightCheek','forehead','crown']){
    const p=face[geom];
    contacts.push({...p,geom,body:2,kind:'head',tip:p});
  }
  return {hands,contacts,limbs:projectLimbs(scene,frame),touchTargets:face};
}

// L’épaule peut se projeter sous un œil. Décaler le repère juste au
// bord de la joue, sans déplacer le point de prise sur le squelette.
// Le dessin et le toucher utilisent exactement le même centre.
export function armCue({limbs,contacts,activity},id=activity?.id,body=activity?.target?.body){
  if(id==='resist')id='forearm';
  if(!body||!(id==='shoulder'||id==='elbow'||id==='forearm'))return;
  const kind=id==='elbow'?'upper':id;
  const part=limbs.find(a=>a.body===body&&a.kind===kind);
  if(!part)return;
  const fraction=kind==='upper'?.86:(part.from+part.to)/2;
  const k=(fraction-part.from)/(part.to-part.from);
  const {radius}=contactGeometry(part);
  let {x,y}=part.center;
  const face=contacts.find(g=>g.kind==='head');
  if(face){
    const dx=x-face.x,dy=y-face.y;
    const distance=Math.hypot(dx,dy),clearance=.82*face.radius+radius+2;
    if(distance<clearance){
      x=face.x+clearance*(distance?dx/distance:body<14?-1:1);
      y=face.y+clearance*(distance?dy/distance:0);
    }
  }
  return {x,y,radius,part,k,fraction};
}

// Le jeu libre laisse choisir le côté. Les défis désignent une seule prise.
export function armCues(scene){
  if(scene.armGuide&&!scene.activity){
    const body=scene.armGuide==='forearm'?12:11;
    return [body,body+3].map(id=>armCue(scene,scene.armGuide,id)).filter(Boolean);
  }
  const cue=armCue(scene);
  return cue?[cue]:[];
}

export function projectLimbs(scene,frame){
  const parts=[],compact=frame.morphology?.id==='compact';
  for(const [kind,bodies,from,to,r] of [
    ['shoulder',[11,14],0,.23,compact?.046:.053],['upper',[11,14],.27,.99,.043],
    ['forearm',[12,15],.04,.84,compact?.043:.042],['thigh',[5,8],.05,.89,compact?.055:.059],
    ['shin',[6,9],0,.83,compact?.047:.048],['foot',[7,10],0,1,.053]
  ]){
    for(const body of bodies){
      const coat=scene.pose?.coat;
      const joint=coat?.joints[body];
      const sole=coat&&kind==='foot'?scene.pose.geometries.find(g=>g.body===body).a:null;
      const a=joint?joint[0].toArray():sole??frame.xpos.slice(3*body,3*body+3);
      const b=joint?joint[1].toArray():sole??(kind==='foot'?[a[0]+.10*frame.xmat[9*body],a[1]+.10*frame.xmat[9*body+3],a[2]]:
        frame.xpos.slice(3*body+3,3*body+6));
      const at=k=>scene.project(a.map((x,i)=>x+k*(b[i]-x)));
      const start=at(from),tip=at(to);
      const center=at(kind==='upper'?.86:(from+to)/2);
      parts.push({...start,tip,center,radius:(sole?.078:r)*start.scale,body,kind,geom:kind+body,from,to});
    }
  }
  return parts;
}
