// Les vignettes et la scène partagent les mêmes faces. Le fond est mis
// en cache par Stage tant que le terrain et la caméra restent fixes.
import {makeTerrain} from './terrain.js';

const colors={
  flat:['#dce6f4','#8ba1bc','#7087a5'],
  slope:['#99c9cc','#508994','#386878'],
  stairs:['#c0d0e7','#7895b9','#58779f'],
  beam:['#e8c591','#ac7745','#845932'],
  stones:['#afbde4','#6c80b6','#526697'],
  hurdles:['#ffc186','#dd793d','#ac4c29']
};

export function drawTerrain(ctx,terrain,project,eye,grid){
  if(!terrain?.blocks.length)return;
  const {id,base}=terrain;
  const [lid,side,end]=colors[id];
  ctx.save();
  ctx.lineJoin='round';
  const polygon=(points,fill,edge)=>{
    ctx.beginPath();
    for(const {x,y} of points)ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.85;ctx.stroke()}
  };
  // Les éléments sont disjoints et rangés le long de X.
  const blocks=terrain.blocks.slice().sort((a,b)=>Math.abs(b.x-eye[0])-Math.abs(a.x-eye[0]));
  for(const b of blocks){
    const c=Math.cos(b.angle),s=Math.sin(b.angle),u=b.length/2,v=b.width/2;
    const top=(x,y)=>project([b.x+x*c,b.y+y,b.z+x*s]);
    // Couper les côtés inclinés à la rencontre du plancher.
    const bottom=(x,y)=>project([b.x+x*c+(b.z+x*s-base)*s/c,b.y+y,base]);
    const dx=eye[0]-b.x,dy=eye[1]-b.y,dz=eye[2]-b.z;
    const points=[top(-u,-v),top(u,-v),top(u,v),top(-u,v)];
    if(points.every(p=>p.depth<.05))continue;
    const floor=[bottom(-u,-v),bottom(u,-v),bottom(u,v),bottom(-u,v)];
    polygon(floor.map(({x,y,scale})=>({x:x+.025*scale,y:y+.016*scale})),'#1c35521a');
    const face=(i,j,color)=>polygon([floor[i],floor[j],points[j],points[i]],color,'#172a472e');
    if(dy < -v)face(0,1,side);
    if(dy > v)face(2,3,end);
    if(dx*c+dz*s < -u)face(3,0,end);
    if(dx*c+dz*s > u)face(1,2,end);
    if(dz*c-dx*s<=0)continue;
    const stripe=(x1,y1,x2,y2,color)=>polygon([top(x1,y1),top(x2,y1),top(x2,y2),top(x1,y2)],color);
    polygon(points,lid,'#304b7177');
    if(grid){
      for(let x=Math.ceil(-u*4)/4;x<u;x+=.25)stripe(x,-v,x+.003,v,'#253f692b');
      for(let y=Math.ceil(-v*4)/4;y<v;y+=.25)stripe(-u,y,u,y+.003,'#253f692b');
    }
    if(id==='stairs')stripe(-u,-v,-u+.025,v,'#ffb449');
    if(id==='hurdles')for(let y=-v+.05;y<v-.07;y+=.16)stripe(-u,y,u,y+.07,'#fff6de');
    if(id==='stones')stripe(-u+.02,-v+.02,-u+.04,v-.02,'#ffffffcd');
    if(id==='slope'||id==='beam'){
      for(const sign of [-1,1])stripe(-u,sign*(v-.018),u,sign*(v-.035),'#ffffffdf');
      if(grid)for(let i=-Math.floor(u*10)+1;i<u*10;i++){
        stripe(i/10,-v+.035,i/10+.005,-v+(i%5===0 ? .077 : .056),'#243a5999');
      }
    }
    if(b.angle){
      const direction=Math.sign(b.angle);
      for(const x of [-1.2,-.6,0,.6,1.2])for(const y of [-.47,.47]){
        polygon([[-.06,-.1],[.025,0],[-.06,.1],[-.01,.1],[.075,0],[-.01,-.1]]
          .map(([a,b])=>top(x+a*direction,y+b)),'#f2ffffe0');
      }
    }
  }
  ctx.restore();
}

export function drawPreview(canvas,id){
  const terrain=makeTerrain(id,{slope:11,stairs:12,hurdles:22}[id]);
  // Donner une épaisseur au plan infini pour la vignette uniquement.
  if(id==='flat'){
    terrain.base=-.1;
    terrain.blocks.push({x:0,y:0,z:0,length:2,width:1.35,angle:0});
  }
  const ctx=canvas.getContext('2d'),blocks=terrain.blocks;
  const x0=(blocks[0].x+blocks.at(-1).x)/2;
  const z0=(terrain.base+blocks.at(-1).z)/2;
  const scale={flat:71,slope:48,stairs:77,beam:46,stones:42,hurdles:63}[id];
  const project=([x,y,z])=>({x:100+scale*(.86*(x-x0)+.5*y),
    y:51+scale*(.22*(x-x0)-.38*y-.9*(z-z0)),scale});
  drawTerrain(ctx,terrain,project,[6,-10,6],true);
}
