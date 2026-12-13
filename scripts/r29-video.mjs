// Render existing measured states only. No controller, integration or interpolation.
// FFMPEG_PATH: binary with libx264. CHROMIUM_PATH or Playwright's own Chromium.
import {chromium} from 'playwright';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join,dirname,basename} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import load from '../web/dist/vendor/mujoco.js';

const [dest,left,right,title,labelA,labelB]=process.argv.slice(2);
assert(dest?.endsWith('.mp4')&&left&&right&&title&&labelA&&labelB,
  'node scripts/r29-video.mjs NEW.mp4 DIR_A DIR_B TITLE LABEL_A LABEL_B');
fs.mkdirSync(dirname(dest),{recursive:true});
for(const f of [dest,dest+'.json',dest+'.partial.mp4'])assert(!fs.existsSync(f),'Existing file '+f);
const sha=b=>createHash('sha256').update(b).digest('hex');
const hz=800,stride=16,fps=25,count=4800/stride,width=1280,height=720;
const xml=fs.readFileSync('web/dist/humanoid.xml'),mj=await load();
const model=mj.MjModel.from_xml_string(xml.toString()),data=new mj.MjData(model);
const provenance={title,hz,stride,fps,count,width,height,first:0,last:4800-stride,
  integrations:0,source:'q, dq, COM, point, force, contacts et gardes au début de chaque intervalle',
  engine:mj.mj_versionString(),xmlSHA:sha(xml),scriptSHA:sha(fs.readFileSync(new URL(import.meta.url))),videos:[]};
function readRun(dir,label){
  const files={};
  function read(name){
    const b=fs.readFileSync(join(dir,name));
    files[name]=sha(b);
    return name.endsWith('.gz')?JSON.parse(gunzipSync(b)):JSON.parse(b);
  }
  const result=read('result.json'),initial=read('initial.json');
  assert(result.complete&&result.physical===4800&&result.initialSHA===sha(initial.native));
  assert.deepEqual(result.spec,initial.spec);
  const rows=Array.from({length:6},(_,i)=>read('trace-'+800*(i+1)+'.json.gz')).flat();
  assert(rows.length===4800&&rows.every((r,i)=>r.i===i&&r.q.length===28&&r.dq.length===27&&
    Math.abs(r.t-10-i/hz)<1e-8&&r.unassisted===true));
  const b=Buffer.from(initial.native,'base64');
  assert([...rows[0].q,...rows[0].dq].every((v,k)=>v===b.readDoubleLE(8*(k+1))));
  const spec=result.spec;
  const frames=[];
  for(let i=0;i<rows.length;i+=stride){
    const r=rows[i];
    // This disposable MjData is only the input to forward kinematics.
    data.qpos.set(r.q);data.qvel.set(r.dq);
    mj.mj_fwdPosition(model,data);
    assert(r.c.every((v,k)=>Math.abs(v-data.subtree_com[3+k])<1e-12));
    const parts=[];
    for(let k=0;k<model.ngeom;k++){
      const body=model.geom_bodyid[k];
      if(!body)continue;
      const p=Array.from(data.geom_xpos.slice(3*k,3*k+3));
      const radius=model.geom_size[3*k],half=model.geom_type[k]===3?model.geom_size[3*k+1]:0;
      const at=s=>p.map((x,j)=>x+s*half*data.geom_xmat[9*k+3*j+2]);
      parts.push({body,a:at(-1),b:at(1),radius});
    }
    const soles={};
    for(const id of [10,7]){
      const normal=r.points.reduce((v,p)=>p.body===id?v+p.forceWorld[2]:v,0);
      assert(Math.abs(normal-(r.loads[id]??0))<1e-8);
      soles[id]={normal,height:r.side[id].clear*1000};
    }
    frames.push({i,t:r.t,point:r.point,force:r.force,c:r.c,parts,soles});
  }
  provenance.videos.push({id:basename(dir),label,spec,files,initialSHA:result.initialSHA,finalSHA:result.finalSHA});
  return {frames,label,release:spec.release??3.8,verdict:result.report.verdict,
    displacement:result.report.step?.dxMM??null,stable:result.report.final.stableMs};
}
const runs=[readRun(left,labelA),readRun(right,labelB)];
data.delete();model.delete();
assert.equal(provenance.videos[0].initialSHA,provenance.videos[1].initialSHA,'Unpaired initial conditions');
assert.equal(runs[0].release,runs[1].release,'Distinct release clocks');

function renderer({title,runs,width,height}){
  const cv=document.createElement('canvas');
  cv.width=width;cv.height=height;
  const c=cv.getContext('2d',{alpha:false});
  const ink='#102a36',muted='#506976',gold='#ffd46b',red='#cb4e21',cream='#f2f6f7';
  const foot={10:'#007768',7:'#3e5fb1'};
  const fmt=(n,d=1)=>Number(n.toFixed(d)).toFixed(d).replace('.',',').replace('-','−');
  const box=(x,y,w,h,fill,r=0)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  };
  function text(s,x,y,size,color=ink,weight=500,align='left',max=620){
    c.fillStyle=color;c.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif';
    c.textAlign=align;c.fillText(s,x,y,max);
  }
  function line(a,b,color,w=1){
    c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  function dot(a,r,color){
    c.beginPath();c.arc(a[0],a[1],r,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function capsule(a,b,r,colors){
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
    if(l<1){
      const g=c.createRadialGradient(a[0]-.28*r,a[1]-.42*r,.08*r,a[0],a[1],r);
      g.addColorStop(0,colors[0]);g.addColorStop(.64,colors[1]);g.addColorStop(1,colors[2]);
      dot(a,r+.6,colors[2]);dot(a,r,g);
    }else{
      const k=dx<0?-1:1,rx=k*r*dy/l,ry=-k*r*dx/l;
      const g=c.createLinearGradient(a[0]+rx,a[1]+ry,a[0]-rx,a[1]-ry);
      g.addColorStop(0,colors[1]);g.addColorStop(.28,colors[0]);g.addColorStop(.61,colors[1]);g.addColorStop(1,colors[2]);
      c.lineCap='round';line(a,b,colors[2],2*r+1.4);line(a,b,g,2*r);
    }
  }
  const palette={7:['#b8d4ff','#638edc','#213f8a'],10:['#7aebcf','#1aaf91','#005b57'],
    body:['#e4edf7','#91a9bc','#304d64'],head:['#fff0c8','#deb180','#786044']};
  function figure(frame,x){
    const scale=232,base=553;
    function project([u,v,w]){
      const d=.6*u-.8*v;
      return [x+132+scale*(.8*u+.6*v),base-scale*(.982*w-.189*d)];
    }
    const depth=([x,y,z])=>.982*(.6*x-.8*y)+.189*z;
    c.save();c.beginPath();c.rect(x+10,156,285,440);c.clip();
    for(let k=-8;k<=8;k++){
      line(project([k*.2,-1,0]),project([k*.2,1,0]),'#d5e0e2');
      line(project([-1,k*.2,0]),project([1,k*.2,0]),'#d5e0e2');
    }
    const ordered=frame.parts.toSorted((a,b)=>depth(a.a)+depth(a.b)-depth(b.a)-depth(b.b));
    for(const g of ordered)if(g.body===7||g.body===10)
      line(project([g.a[0],g.a[1],0]),project([g.b[0],g.b[1],0]),'#425b642e',g.radius*scale*2);
    for(const g of ordered)capsule(project(g.a),project(g.b),g.radius*scale,
      palette[g.body]??(g.body===2?palette.head:palette.body));
    const a=project(frame.c),b=project([frame.c[0],frame.c[1],0]);
    c.setLineDash([4,5]);line(a,b,'#314251',1.8);c.setLineDash([]);
    for(const q of [a,b]){dot(q,6.6,ink);dot(q,4.4,'#ffd34d')}
    const start=project(frame.point),end=project(frame.point.map((v,k)=>v+.008*frame.force[k]));
    const dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy);
    if(len>1){
      line(start,end,red,4);dot(start,5,red);
      const yaw=Math.atan2(dy,dx);
      for(const s of [-.58,.58])line(end,[end[0]-Math.min(len/2,10)*Math.cos(yaw+s),end[1]-Math.min(len/2,10)*Math.sin(yaw+s)],red,3);
    }
    c.restore();
  }
  function profile(run,frame,id,x,y){
    const s=frame.soles[id],base=y+79,w=265,k=665;
    const project=([u,,z])=>[x+93+k*u,base-k*z];
    const label=id===10?'Pied gauche':'Pied droit';
    text(label,x,y,18,foot[id],650);
    text(fmt(s.normal,0)+' N',x+w,y,20,ink,700,'right');
    box(x,y+9,w,5,'#dae5e7',2);
    box(x,y+9,w*Math.min(1,s.normal/450),5,foot[id],2);
    c.save();c.beginPath();c.rect(x,y+16,w,69);c.clip();
    for(const g of run.frames[0].parts.filter(g=>g.body===id)){
      c.lineCap='round';line(project(g.a),project(g.b),'#c9d6db',2*k*g.radius+2);
    }
    for(const g of frame.parts.filter(g=>g.body===id))capsule(project(g.a),project(g.b),k*g.radius,palette[id]);
    c.restore();
    line([x,base],[x+w,base],'#526a76',1.4);
    for(let t=0;t<6;t++)line([x+29+33.25*t,base],[x+29+33.25*t,base+4],'#607986',1.2);
    text('Garde',x,y+105,16,muted);
    text(fmt(s.height)+' mm',x+w,y+105,17,foot[id],650,'right');
  }
  function panel(run,i,x){
    const frame=run.frames[i],f=Math.hypot(...frame.force);
    box(x,103,600,495,cream,16);
    text(run.label,x+22,142,24,ink,700,'left',390);
    text(fmt(f)+' N',x+575,142,24,red,700,'right');
    line([x+22,159],[x+578,159],'#cfdddf');
    figure(frame,x);
    const sx=x+308;
    text('SEMELLES  /  PROFIL AGRANDI',sx,190,14,muted,650);
    profile(run,frame,10,sx,224);
    profile(run,frame,7,sx,372);
    line([sx,498],[sx+265,498],'#cfdddf');
    if(i<runs[0].frames.length-65){
      text('Profil dans le plan XZ',sx,530,16,ink,650);
      text('Position initiale en gris',sx,553,16,muted);
      text('Un trait tous les 5 cm',sx,576,16,muted);
    }else{
      const verdict={PASS:'Critères satisfaits',FAIL:'Critères non atteints'}[run.verdict]??'Essai non concluant';
      text(verdict,sx,529,17,run.verdict==='PASS'?foot[10]:red,700);
      text('Calme final',sx,554,16,muted);
      text(fmt(run.stable/1000,2)+' s',sx+265,554,17,ink,650,'right');
      text('Avance en vol',sx,578,16,muted);
      text(run.displacement===null?'—':fmt(run.displacement,2)+' mm',sx+265,578,17,ink,650,'right');
    }
  }
  window.frame=i=>{
    c.lineCap='round';
    box(0,0,width,height,ink);
    text(title,30,44,31,'#f3f8f6',700,'left',955);
    text('MuJoCo 3.17.0    /    800 Hz',31,78,17,'#b2c8ce',600);
    dot([287,72],5.5,gold);text('Centre de masse',301,78,17,'#d7e5e8');
    line([476,72],[500,72],'#fe8c63',3);line([494,67],[500,72],'#fe8c63',3);line([494,77],[500,72],'#fe8c63',3);
    text('Force à la main',511,78,17,'#d7e5e8');
    text('Garde négative en compression',697,78,17,'#b2c8ce');
    text('RALENTI   × 0,5',1245,75,15,'#bfd6db',650,'right');
    const t=runs[0].frames[i].i/800;
    text(fmt(t,2)+' s',1246,45,33,gold,700,'right');
    panel(runs[0],i,30);panel(runs[1],i,650);
    const tx=t=>43+t*199;
    const release=runs[0].release;
    text('Prise',tx(0),634,16,'#ebf3f5',650);
    if(release>0&&release<6){
      text('Lâcher',tx(release),634,16,'#ebf3f5',650,'center');
      line([tx(release),641],[tx(release),668],'#b4cbd0',1.6);
    }
    line([tx(0),656],[tx(6),656],'#45636f',5);
    line([tx(0),656],[tx(t),656],gold,5);
    for(let j=0;j<=6;j++){
      line([tx(j),663],[tx(j),668],'#aac3cb',1.4);
      text(j+' s',tx(j),693,16,'#c6d9df',500,'center');
    }
    dot([tx(t),656],8,gold);
    return cv.toDataURL('image/png').split(',')[1];
  };
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
let enc;
try{
  provenance.chromium=browser.version();
  const page=await browser.newPage({viewport:{width,height}});
  await page.evaluate(renderer,{title,runs,width,height});
  const args=['-nostdin','-hide_banner','-loglevel','error','-n','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0',
    '-an','-vcodec','libx264','-preset','veryfast','-threads','3','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',dest+'.partial.mp4'];
  enc=spawn(process.env.FFMPEG_PATH||'ffmpeg',args,{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const done=once(enc,'exit');
  for(let i=0;i<count;i++){
    const png=Buffer.from(await page.evaluate(i=>window.frame(i),i),'base64');
    if(!enc.stdin.write(png))await once(enc.stdin,'drain');
  }
  enc.stdin.end();
  const [status]=await done;
  assert.equal(status,0,'FFmpeg encoding error');
  fs.renameSync(dest+'.partial.mp4',dest);
  provenance.outputSHA=sha(fs.readFileSync(dest));
  fs.writeFileSync(dest+'.json',JSON.stringify(provenance,null,2)+'\n',{flag:'wx'});
  console.log(dest,provenance.outputSHA);
}finally{
  if(enc&&enc.exitCode===null)enc.kill();
  await browser.close();
}
