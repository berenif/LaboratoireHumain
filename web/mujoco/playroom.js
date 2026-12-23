// Blend into a handheld, downward-looking view on phones in either orientation.
export function phoneCamera(w,h){
  const amount=Math.min(1,Math.max(0,(600-Math.min(w,h))/160));
  return {lift:.18*amount,scale:1-(h>w?.24:.14)*amount};
}

// The illustration is scenery only. Keep the floor, shadows, contact targets
// and markings in the same world coordinates in both display modes.
export function paintRoom(ctx,image,w,h,base){
  const {naturalWidth:width,naturalHeight:height}=image;
  const seam=height*.675,ground=Math.round(base*h);
  // Preserve the proportions of the shelf and plant on narrow screens.
  // Put extra wall height above the furniture, keeping the skirting aligned.
  const wall=Math.min(ground,Math.round(.69*w));
  const edge=Math.round(.23*width);
  const side=Math.round(Math.min(w*.30,edge*wall/seam));
  const trim=Math.max(0,edge-side*seam/wall);
  const x=[trim,edge,width-edge,width-trim],to=[0,side,w-side,w];
  const lintel=Math.round(.085*seam),top=ground-wall+Math.round(lintel*wall/seam);
  for(let i=0;i<3;i++){
    const source=x[i+1]-x[i],dest=to[i+1]-to[i];
    ctx.drawImage(image,x[i],0,source,lintel,to[i],0,dest,top);
    ctx.drawImage(image,x[i],lintel,source,seam-lintel,to[i],top,dest,ground-top);
    ctx.drawImage(image,x[i],seam,source,height-seam,to[i],ground,dest,h-ground);
  }
  // Dress the extra headroom on tall phones. Fade out before the flags
  // would overlap the framed sun or the companion's antennae.
  if(ground-wall>.18*w)garland(ctx,w,ground-wall);
  const light=ctx.createLinearGradient(0,0,w,h);
  light.addColorStop(0,'#fff6c728');
  light.addColorStop(.52,'#fff9ed10');
  light.addColorStop(1,'#79422e29');
  ctx.fillStyle=light;
  ctx.fillRect(0,0,w,h);
}

function garland(ctx,w,space){
  ctx.save();
  ctx.globalAlpha=Math.min(.85,(space/w-.18)*5);
  ctx.scale(w,w);
  const y=Math.min(.16,space/w*.36);
  ctx.strokeStyle='#a57b55';
  ctx.lineWidth=.003;
  ctx.shadowColor='#77422248';
  ctx.shadowOffsetY=.011*w;
  ctx.shadowBlur=.014*w;
  ctx.beginPath();
  ctx.moveTo(0,y);
  ctx.quadraticCurveTo(.5,y+.21,1,y);
  ctx.stroke();
  const colors=['#d5845f','#ecb64e','#77998a','#f7edd1','#df936d','#8fa99b','#efba59'];
  colors.forEach((color,i)=>{
    const x=.11+.13*i;
    ctx.save();
    ctx.translate(x,y+.42*x*(1-x));
    ctx.rotate(Math.atan(.42*(1-2*x)));
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.moveTo(-.044,0);
    ctx.lineTo(.044,0);
    ctx.lineTo(.004,.102);
    ctx.quadraticCurveTo(0,.11,-.004,.102);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor='transparent';
    ctx.strokeStyle='#fff7dca8';
    ctx.lineWidth=.002;
    ctx.setLineDash([.006,.005]);
    ctx.scale(.8,.81);
    ctx.translate(0,.008);
    ctx.beginPath();
    ctx.moveTo(-.044,0);
    ctx.lineTo(0,.102);
    ctx.lineTo(.044,0);
    ctx.stroke();
    ctx.restore();
  });
  ctx.restore();
}

// Stitched floor marker. The inner edge stays on the measured circle.
export function mat(ctx,trace,scale){
  ctx.save();
  trace(1);
  ctx.strokeStyle='#a4704670';
  ctx.lineWidth=scale*.018;
  ctx.stroke();
  const bounds=ctx.canvas.height/ctx.getTransform().d;
  const wool=ctx.createLinearGradient(0,.64*bounds,0,bounds);
  wool.addColorStop(0,'#fff3d4');
  wool.addColorStop(1,'#eac99e');
  ctx.fillStyle=wool;
  ctx.fill();
  ctx.strokeStyle='#ffefd2';
  ctx.lineWidth=scale*.011;
  ctx.stroke();
  trace(.96);
  ctx.strokeStyle='#ca8758';
  ctx.lineWidth=scale*.004;
  ctx.setLineDash([.012*scale,.012*scale]);
  ctx.stroke();
  ctx.restore();
}
