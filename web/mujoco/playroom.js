// The illustration is scenery only. Keep the floor, shadows, contact targets
// and markings in the same world coordinates in both display modes.
export function paintRoom(ctx,image,w,h,base){
  const {naturalWidth:width,naturalHeight:height}=image;
  const seam=height*.675,ground=Math.round(base*h);
  // Keep the window and bookcase in view. Stretch only the empty centre on
  // wide screens. On a phone crop the sides and leave room for the hands.
  const side=Math.round(Math.min(w*.24,h*.32));
  const edge=Math.round(.23*width);
  const trim=Math.max(0,edge-side*seam/ground);
  const x=[trim,edge,width-edge,width-trim],to=[0,side,w-side,w];
  for(let i=0;i<3;i++){
    const source=x[i+1]-x[i],dest=to[i+1]-to[i];
    ctx.drawImage(image,x[i],0,source,seam,to[i],0,dest,ground);
    ctx.drawImage(image,x[i],seam,source,height-seam,to[i],ground,dest,h-ground);
  }
  ctx.fillStyle='#fff9ed26';
  ctx.fillRect(0,0,w,h);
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
