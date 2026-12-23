import {mannequin} from './mannequin.js';
import {heightAt} from './terrain.js';
import {drawContact,contactGeometry,protectFace} from './contact-feedback.js';
import {gloveFrame,drawSleeve,drawGlove} from './glove.js';
import {bodies} from './pointer.js';

const blue='#2356de',green='#008775',amber='#da570c',purple='#8246bc',slate='#566981';
const forceScale=.007;
export const layers=[
 ['com','Centre de masse',amber,'circle',true],
 ['hull','Polygone de sustentation',green,'square',true],
 ['force','Forces extérieures',blue,'line',true],
 ['cop','Centre de pression','#9d2972','circle'],
 ['reaction','Réactions du sol',green,'line'],
 ['dcm','DCM estimée',purple,'dash'],
 ['velocity','Vitesse du centre de masse','#1c779b','line'],
 ['trace','Trajectoire du centre de masse',amber,'line'],
 ['points','Contacts plantaires','#1d6476','circle'],
 ['grid','Grille et graduations',slate,'square',true],
 ['expressive','Expressions du mannequin',blue,'circle',true],
 ['raw','Géométries physiques',slate,'dash'],
 ['axes','Axes du monde',slate,'line',true],
];
function context(canvas,maxRatio=2){
 const dpr=Math.min(devicePixelRatio,maxRatio),w=canvas.clientWidth,h=canvas.clientHeight;
 const width=Math.round(w*dpr),height=Math.round(h*dpr);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 const ctx=canvas.getContext('2d');
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 ctx.lineCap=ctx.lineJoin='round';ctx.font='550 12px Inter, Arial';ctx.textBaseline='middle';
 return ctx;
}
function line(ctx,a,b,color,width=1,dash=[]){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
 ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
}
function dot(ctx,p,r,color,border='white',size=1.5){
 ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 ctx.lineWidth=size;ctx.strokeStyle=border;ctx.stroke();
}
// Déporter uniquement le libellé, jamais la mesure ni sa pointe. Sur
// écran court le passage libre peut être en diagonale entre deux outils.
export function labelPosition(p,width,w,h,obstacles,head){
 const dx=width/2+5;
 const boxes=obstacles.map(b=>({left:b.left-dx,right:b.right+dx,top:b.top-17,bottom:b.bottom+17}));
 if(head)boxes.push({left:head.x-head.radius-dx,right:head.x+head.radius+dx,
  top:head.y-head.radius-17,bottom:head.y+head.radius+17});
 const blocked=(x,y)=>boxes.some(b=>x>b.left&&x<b.right&&y>b.top&&y<b.bottom);
 if(!blocked(p.x,p.y))return p;
 const xs=[p.x],ys=[p.y];
 for(const b of boxes){xs.push(b.left,b.right);ys.push(b.top,b.bottom)}
 let best=p,distance=Infinity;
 for(const x of xs)for(const y of ys){
  if(x<width/2+2||x>w-width/2-2||y<14||y>h-14||blocked(x,y))continue;
  const d=(x-p.x)**2+(y-p.y)**2;
  if(d<distance){best={x,y};distance=d}
 }
 return best;
}
function tag(ctx,p,text,color,head,mark,direction){
 const extra=Number.isFinite(direction)?22:0;
 const width=ctx.measureText(text).width+18+extra;
 if(mark)p=labelPosition(p,width,ctx.canvas.clientWidth,ctx.canvas.clientHeight,mark.boxes,head);
 // Une deuxième réaction au sol ne doit pas recouvrir les chiffres de
 // la première, même quand les deux appuis se superposent à l'écran.
 mark?.boxes.push({left:p.x-width/2,right:p.x+width/2,top:p.y-12,bottom:p.y+12});
 ctx.beginPath();ctx.roundRect(p.x-width/2,p.y-12,width,24,7);
 ctx.fillStyle='#fffffff5';ctx.fill();ctx.strokeStyle='#1f34571c';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(text,p.x-extra/2,p.y+.5);
 if(extra){
  // Sur une scène miniature, reprendre le sens à côté des newtons.
  // Le vecteur dans la scène garde sa longueur mesurée.
  ctx.save();
  ctx.translate(p.x+width/2-15,p.y);ctx.rotate(direction);
  ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);
  ctx.moveTo(2,-5);ctx.lineTo(7,0);ctx.lineTo(2,5);
  ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.stroke();
  ctx.restore();
 }
}
function vector(ctx,proj,p,v,k,color,unit,head,mark,name=''){
 const a=proj(p),b=proj(p.map((n,i)=>n+k*v[i]));
 const d=Math.hypot(a.x-b.x,a.y-b.y),theta=Math.atan2(b.y-a.y,b.x-a.x);
 if(name&&mark.recorded&&d>2&&d<14){
  // Quand le trait et les deux branches feraient moins de trois
  // pixels chacun, tracer une pointe pleine de la base jusqu'à b.
  ctx.save();
  ctx.translate(b.x,b.y);ctx.rotate(theta);
  const half=Math.min(4.5,d*.65);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-d,half);ctx.lineTo(-d,-half);ctx.closePath();
  ctx.lineWidth=2.5;ctx.strokeStyle='#fff';ctx.stroke();
  ctx.fillStyle=color;ctx.fill();ctx.restore();
 }else if(d>2){
  ctx.save();
  if(color===blue&&mark?.face)protectFace(ctx,mark.face);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  for(const s of [-.49,.49]){
   ctx.moveTo(b.x,b.y);
   ctx.lineTo(b.x-Math.cos(theta+s)*Math.min(d/2,10),b.y-Math.sin(theta+s)*Math.min(d/2,10));
  }
  // Le liseré sépare la mesure bleue du bras bleu, y compris en relecture.
  if(color===blue){ctx.strokeStyle='#fff';ctx.lineWidth=4.5;ctx.stroke()}
  ctx.strokeStyle=color;ctx.lineWidth=2.7;ctx.stroke();
  ctx.restore();
 }
 const n=Math.hypot(...v);
 if(n>=.05&&Math.max(a.y,b.y)>=0&&Math.min(a.y,b.y)<ctx.canvas.clientHeight){
  if(color===blue&&d<75)mark.boxes.push({left:Math.min(a.x,b.x)-5,right:Math.max(a.x,b.x)+5,
   top:Math.min(a.y,b.y)-5,bottom:Math.max(a.y,b.y)+5});
  const text=(name?name+' · ':'')+n.toFixed(unit==='N'?0:2).replace('.',',')+' '+unit;
  const tiny=name&&d<20&&d>.1*n*a.scale*k;
  const edge=Math.max(37,ctx.measureText(text).width/2+12+(tiny?11:0));
  tag(ctx,{x:Math.min(ctx.canvas.clientWidth-edge,Math.max(edge,b.x)),y:Math.max(18,Math.min(ctx.canvas.clientHeight-18,b.y-19))},text,color,head,mark,tiny?theta:undefined);
 }
}
function plantar(c,proj,f,l){
 if(l.hull&&f.hull.length>=2){
  c.beginPath();for(const p of f.hull){const {x,y}=proj(p);c.lineTo(x,y)}
  c.closePath();c.fillStyle='#00877520';c.fill();c.strokeStyle=green;c.lineWidth=1.8;c.stroke();
 }
 if(l.points)for(const p of f.points)dot(c,proj(p),3,'#125f72');
 if(l.cop&&f.cop)dot(c,proj(f.cop),4,'#9d2972');
 if(l.dcm&&f.dcm){
  c.setLineDash([3,3]);dot(c,proj(f.dcm),8,'#8246bc20',purple,2);c.setLineDash([]);
 }
}
// Réserver la place de l'anneau et de sa flèche dans le plan de la caméra.
function markBounds(cue,w,h){
 const {radius,length,angle,behind,pressure,offset,rim}=contactGeometry(cue,w,h);
 const r=radius+(pressure?10+pressure*11:5);
 const extent=rim+(behind?-length:length);
 const dx=extent*Math.cos(angle)-offset*Math.sin(angle),dy=extent*Math.sin(angle)+offset*Math.cos(angle);
 return {left:cue.x+Math.min(-r,dx-8),right:cue.x+Math.max(r,dx+8),
  top:cue.y+Math.min(-r,dy-8),bottom:cue.y+Math.max(r,dy+8)};
}
// La sélection reste carrée et ouverte, sans dépendre de la couleur du
// membre. Les pointillés entourent le point armé avant toute force.
function selection(c,g,project,armed,face){
 const a=project(g.a),b=project(g.b),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
 const r=Math.max(armed?20:11,g.radius*a.scale+5),corner=Math.min(8,r*.45);
 c.save();
 if(face&&g.body!==2)protectFace(c,face);
 c.translate(armed?.x??x,armed?.y??y);
 c.beginPath();
 if(armed){
  const step=Math.PI*r/8;
  c.setLineDash([step,step]);
  c.arc(0,0,r,0,Math.PI*2);
 }else for(const side of [-1,1]){
  for(const end of [-1,1]){
   c.moveTo(side*(r-corner),end*r);
   c.lineTo(side*r,end*r);
   c.lineTo(side*r,end*(r-corner));
  }
 }
 c.lineWidth=armed?5:4;c.strokeStyle='#123753';c.stroke();
 c.lineWidth=armed?2.5:2;c.strokeStyle='#b4faff';c.stroke();
 c.restore();
}
export function paintOverlay(canvas,stage,f,l,frames,drag,showHandles,reference,contact,selected,reserved=[]){
 // Une trace de comparaison est une projection, sans profondeur ni interpolation.
 if(reference&&reference.t>f.t+1e-8)reference=null;
 const c=context(canvas,stage.maxRatio),proj=p=>stage.project(p),w=canvas.clientWidth,h=canvas.clientHeight;
 const {pose}=stage,com=pose?.com??f.com;
 const anchor=({body,point})=>pose?pose.point(body,point):point;
 if(reference){
  c.save();c.lineWidth=1.5;c.strokeStyle='#b72965';c.setLineDash([4,3]);
  const other=pose?mannequin(reference,{expressive:l.expressive,eye:stage.eye}):reference;
  for(const g of other.geometries){
   const a=proj(g.a),b=proj(g.b),r=g.radius*(a.scale+b.scale)*.5;
   const theta=Math.atan2(b.y-a.y,b.x-a.x);
   c.beginPath();c.arc(a.x,a.y,r,theta+Math.PI/2,theta+Math.PI*1.5);
   c.arc(b.x,b.y,r,theta-Math.PI/2,theta+Math.PI/2);c.closePath();c.stroke();
  }
  c.restore();
 }
 if(l.axes&&h>320){
  // Sur téléphone et en relecture, laisser le bord gauche aux outils.
  const compact=w<560||h<550,radius=compact?18:26;
  const origin={x:w<600||h<550?100:61,y:h-(compact?84:56)};
  c.textAlign='center';c.font='620 10px Inter,Arial';
  for(let i=0;i<3;i++){
   const k=[stage.right[i],-stage.up[i]],color=['#b94b44','#08775f','#2257c2'][i];
   if(Math.hypot(...k)<.3)continue;
   const p={x:origin.x+radius*k[0],y:origin.y+radius*k[1]};
   line(c,origin,p,color,1.8);dot(c,p,2.3,color,color,1);
   c.fillStyle=color;c.fillText('XYZ'[i],p.x+11*k[0],p.y+11*k[1]+(i<2?(i===0?3:-3):0));
  }
  dot(c,origin,3,'#526780');
  c.font='550 12px Inter,Arial';
 }
 if(l.trace){
  c.beginPath();
  for(const a of frames)if(a.t<=f.t&&a.t>=f.t-4){const p=proj(a.com);c.lineTo(p.x,p.y)}
  c.strokeStyle=amber;c.lineWidth=2;c.stroke();
 }
 plantar(c,proj,f,l);
 if(stage.feet&&l.hull)for(const r of f.reactions){
  if((r.body===7?f.right:f.left)<=30)continue;
  const p=proj(r.point),color=r.body===7?green:blue;
  dot(c,p,6,'#fff',color,2);
  dot(c,p,2.5,color,color,.5);
 }
 if(l.com){
  const a=proj(com),b=proj([com[0],com[1],heightAt(f.terrain,com[0],com[1])]);
  line(c,a,b,'#ffffffaa',3,[4,5]);line(c,a,b,amber,1.5,[4,5]);
  dot(c,b,5,'#fff8',amber);dot(c,a,6,amber,'white',2);dot(c,a,1.5,'white','white',.5);
  if(!stage.feet&&w>650&&h>430&&f.t===0&&!drag){
   const elbow={x:a.x-38,y:a.y+26},end={x:elbow.x-40,y:elbow.y};
   line(c,{x:a.x-7,y:a.y+4},elbow,amber);line(c,elbow,end,amber);
   tag(c,{x:end.x-65,y:end.y},'Centre de masse','#913906');
  }
 }
 const parts=pose?.geometries??f.geometries;
 const skull=parts.find(g=>g.body===2);
 const head=skull&&proj(skull.a);
 if(head)head.radius=head.scale*Math.max(.17,skull.radius);
 const face=head&&{x:head.x,y:head.y,radius:skull.radius*head.scale};
 let cue=null;
 if(contact){
  const {body,active=false,force:v}=contact;
  const start=anchor(contact),a=proj(start);
  const force=active&&v?Math.hypot(...v):0;
  // La force du dernier pas résolu inclut l'amortissement. La cible du
  // ressort peut donc se trouver de l'autre côté de la main.
  const b=force?proj(start.map((n,i)=>n+forceScale*v[i])):a;
  const kind=body===1?'torso':body===2?'head':body===13||body===16?'hand':'limb';
  const radius=parts.find(g=>g.body===body).radius*a.scale;
  const dx=b.x-a.x,dy=b.y-a.y;
  const vector=Math.hypot(dx,dy)>.1*force*a.scale*forceScale;
  cue={body,kind,active,armed:!!contact.armed,force,x:a.x,y:a.y,radius,dx,dy,vector,finger:contact.finger};
  if(active&&pose?.coat&&contact.pose)Object.assign(cue,{pose:contact.pose,scale:a.scale});
 }
 const glove=gloveFrame(stage,cue,contact?.origin,performance.now(),reserved);
 if(glove)drawSleeve(c,glove);
 const mark={face:cue?.active?face:null,recorded:!!drag&&!cue?.active,boxes:[...reserved]};
 if(cue?.active)mark.boxes.push(glove?.bounds??markBounds({...cue,face,reserved},w,h));
 if(cue?.finger){
  const {x,y}=cue.finger;
  mark.boxes.push({left:x-20,right:x+20,top:y-20,bottom:y+20});
 }
 if(drag){
  const start=anchor(drag);
  const a=proj(start),b=proj(pose?start.map((x,i)=>x+(drag.target[i]-drag.point[i])):drag.target);
  line(c,a,b,'#223b64',1.5,[3,4]);dot(c,b,5,'#ffffff8a','#223b64',1.6);
  const compact=h<265&&l.force&&f.external.some(r=>r.body===drag.body);
  dot(c,a,compact?1.5:4,blue);
  mark.boxes.push({left:Math.min(a.x,b.x)-10,right:Math.max(a.x,b.x)+10,
   top:Math.min(a.y,b.y)-10,bottom:Math.max(a.y,b.y)+10});
 }else if(showHandles&&!stage.feet){
  for(const g of parts)if(g.body===13||g.body===16){
   const a=proj(g.a);
   drawContact(c,{kind:'hand',x:a.x,y:a.y,radius:g.radius*a.scale,active:false,face});
   if(g.body===16&&f.t===0&&w>690&&h>440){
    const elbow={x:a.x+42,y:a.y+30},end={x:elbow.x+33,y:elbow.y};
    line(c,{x:a.x+5,y:a.y+3},elbow,slate);line(c,elbow,end,slate);
    tag(c,{x:end.x+50,y:end.y},'Main gauche','#23375a');
   }
  }
 }
 if((cue?.active||drag)&&h<265&&!stage.feet){
  // En paysage, placer la mesure à côté de la silhouette, jamais sur
  // l'appui ou la pointe de la flèche enregistrée.
  const {x}=proj(com);
  mark.boxes.push({left:x-45,right:x+45,top:0,bottom:h});
 }
 // Une main libre peut passer entre la pointe et sa valeur en newtons.
 if((cue?.active||drag)&&!stage.feet)for(const g of parts){
  if(g.body!==13&&g.body!==16||g.body===cue?.body||g.body===drag?.body)continue;
  const a=proj(g.a),tip=stage.fingers?.[g.body],b=tip?proj(tip):a,r=g.radius*a.scale;
  mark.boxes.push({left:Math.min(a.x,b.x)-r,right:Math.max(a.x,b.x)+r,
   top:Math.min(a.y,b.y)-r,bottom:Math.max(a.y,b.y)+r});
 }
 if(l.velocity)vector(c,proj,com,f.velocity,.22,'#1c779b','m/s',head,mark);
 if(l.reaction)for(const r of f.reactions)vector(c,proj,r.point,r.force,.0016,green,'N',head,mark);
 if(selected&&!cue?.active)selection(c,parts.find(g=>g.body===selected),proj,cue?.armed?cue:null,face);
 if(glove){
  Object.assign(cue,{x:glove.x,y:glove.y});
  drawGlove(c,glove);
 }
 else if(cue&&(cue.active||cue.body!==selected))drawContact(c,{...cue,face,reserved});
 // La pointe bleue reste à sa longueur scientifique, même à faible effort.
 // En paysage, deux pieds peuvent tenir dans le même anneau. Réutiliser
 // le libellé de mesure et montrer le point exact même sans cette couche.
 const small=cue?.active&&cue.radius<10&&['limb','hand'].includes(cue.kind);
 if(l.force)for(const r of f.external){
  const name=h<265&&(small&&r.body===cue.body||drag?.body===r.body)?bodies[r.body]:'';
  vector(c,proj,anchor(r),r.force,forceScale,blue,'N',head,mark,name);
 }
 if(small&&!glove){
  c.save();
  if(face)protectFace(c,face);
  dot(c,cue,3.3,'#fff475','#102e46',1.8);
  c.restore();
 }
 return cue;
}
export function paintMap(canvas,f){
 const c=context(canvas),w=canvas.clientWidth,h=canvas.clientHeight;
 const cx=(f.xpos[21]+f.xpos[30])/2,cy=(f.xpos[22]+f.xpos[31])/2;
 const extent=[...f.points,f.com,f.dcm,f.cop].filter(Boolean);
 const k=Math.min(410,...extent.flatMap(p=>[(w/2-22)/Math.abs(p[0]-cx),(h/2-21)/Math.abs(p[1]-cy)]));
 const proj=p=>({x:w/2+(p[0]-cx)*k,y:h/2-(p[1]-cy)*k});
 line(c,{x:0,y:h/2},{x:w,y:h/2},'#c5ceda',1,[3,3]);
 line(c,{x:w/2,y:0},{x:w/2,y:h},'#c5ceda',1,[3,3]);
 c.fillStyle=slate;c.font='500 10px Inter,Arial';c.fillText('+X',w-19,h/2-10);c.fillText('+Y',w/2+6,10);
 line(c,{x:12,y:h-12},{x:12+k*.1,y:h-12},slate,2);c.fillText('10 cm',12,h-24);
 plantar(c,proj,f,{points:true,hull:true,cop:true,dcm:true});
 dot(c,proj(f.com),4,amber);
}
