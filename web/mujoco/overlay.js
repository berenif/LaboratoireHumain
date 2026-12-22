import {mannequin} from './mannequin.js';
import {heightAt} from './terrain.js';

const blue='#2356de',green='#008775',amber='#da570c',purple='#8246bc',slate='#566981';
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
function tag(ctx,p,text,color,head){
 const width=ctx.measureText(text).width+18;
 // Les valeurs restent lisibles à côté du visage, y compris sur un
 // téléphone en paysage. La flèche reste ancrée au point d'application.
 if(head){
  const {clientWidth:w,clientHeight:h}=ctx.canvas;
  const r=head.radius+5,dx=r+width/2,dy=r+12;
  if(Math.abs(p.x-head.x)<dx&&Math.abs(p.y-head.y)<dy){
   const right=head.x+dx,left=head.x-dx;
   const fitsRight=right+width/2<=w-4,fitsLeft=left-width/2>=4;
   if(fitsRight&&(!fitsLeft||p.x>=head.x-r*.35))p.x=right;
   else if(fitsLeft)p.x=left;
   else p.y=head.y>h/2?Math.max(16,head.y-dy):Math.min(h-16,head.y+dy);
  }
 }
 ctx.beginPath();ctx.roundRect(p.x-width/2,p.y-12,width,24,7);
 ctx.fillStyle='#fffffff5';ctx.fill();ctx.strokeStyle='#1f34571c';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(text,p.x,p.y+.5);
}
function vector(ctx,proj,p,v,k,color,unit,head){
 const a=proj(p),b=proj(p.map((n,i)=>n+k*v[i]));
 const d=Math.hypot(a.x-b.x,a.y-b.y),theta=Math.atan2(b.y-a.y,b.x-a.x);
 if(d>2){
  line(ctx,a,b,color,2.7);
  for(const s of [-.49,.49])line(ctx,b,{x:b.x-Math.cos(theta+s)*Math.min(d/2,10),y:b.y-Math.sin(theta+s)*Math.min(d/2,10)},color,2.7);
 }
 const n=Math.hypot(...v);
 if(n>=.05&&Math.max(a.y,b.y)>=0&&Math.min(a.y,b.y)<ctx.canvas.clientHeight)
  tag(ctx,{x:Math.min(ctx.canvas.clientWidth-37,Math.max(37,b.x)),y:Math.max(18,Math.min(ctx.canvas.clientHeight-18,b.y-19))},n.toFixed(unit==='N'?0:2).replace('.',',')+' '+unit,color,head);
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
export function paintOverlay(canvas,stage,f,l,frames,drag,showHandles,reference){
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
  // En hauteur réduite, les outils occupent déjà le bord gauche.
  const compact=w<560||h<550,radius=compact?18:26;
  const origin={x:h<550?100:compact?38:61,y:h-(compact?84:56)};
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
 const skull=(pose?.geometries??f.geometries).find(g=>g.body===2);
 const head=skull&&proj(skull.a);
 if(head)head.radius=head.scale*Math.max(.17,skull.radius);
 if(l.velocity)vector(c,proj,com,f.velocity,.22,'#1c779b','m/s',head);
 if(l.reaction)for(const r of f.reactions)vector(c,proj,r.point,r.force,.0016,green,'N',head);
 if(l.force)for(const r of f.external)vector(c,proj,anchor(r),r.force,.007,blue,'N',head);
 if(drag){
  const start=anchor(drag);
  const a=proj(start),b=proj(pose?start.map((x,i)=>x+(drag.target[i]-drag.point[i])):drag.target);
  line(c,a,b,'#223b64',1.5,[3,4]);dot(c,b,5,'#ffffff8a','#223b64',1.6);dot(c,a,4,blue);
 }else if(showHandles&&!stage.feet){
  for(const g of pose?.geometries??f.geometries)if(g.body===13||g.body===16){
   const a=proj(g.a);dot(c,a,g.radius*a.scale+3,'#ffffff10','#ffffffdb',1.4);
   dot(c,a,4,'#fff',blue,1.5);
   if(g.body===16&&f.t===0&&w>690&&h>440){
    const elbow={x:a.x+42,y:a.y+30},end={x:elbow.x+33,y:elbow.y};
    line(c,{x:a.x+5,y:a.y+3},elbow,slate);line(c,elbow,end,slate);
    tag(c,{x:end.x+50,y:end.y},'Main gauche','#23375a');
   }
  }
 }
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
