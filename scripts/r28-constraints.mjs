// Lecture de traces, aucune importation du moteur ni du contrôleur.
// node scripts/r28-constraints.mjs ../preuves/B ../preuves/contraintes [D01 ...]
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {join} from 'node:path';

const [input='../preuves/B',output='../preuves/contraintes',...selected]=process.argv.slice(2);
const cases=selected.length?selected:['D01','D02','D03','D05','D07','D08','D09','D10','Q01','Q02','Q05','Q08'];
const xml=readFileSync(new URL('../web/dist/humanoid.xml',import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(xml),'7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765');
const motors=[...xml.matchAll(/<motor name="([^"]+)"\s+gear="(\d+)"\s+joint="([^"]+)"/g)];
const links=[...xml.matchAll(/<joint name="([^"]+)"[^>]*range="(-?\d+) (-?\d+)"/g)];
const joints=motors.map(([,name,gear,joint],a)=>{
  const i=links.findIndex(r=>r[1]===joint);
  assert(i>=0);
  return {a,v:6+i,q:7+i,name,gear:Number(gear),lo:+links[i][2],hi:+links[i][3]};
});
assert.equal(joints.length,21);
const ankle=joints.find(j=>j.name==='right_ankle_y');
const hz=800,deg=180/Math.PI,feet=[7,10];
const sub=(x,y)=>x.map((v,i)=>v-y[i]);
const add=(x,y)=>x.map((v,i)=>v+y[i]);
const mul=(x,k)=>x.map(v=>v*k);
const norm=x=>Math.hypot(...x);
const xy=x=>Math.hypot(x[0],x[1]);
const rot=(R,x)=>[0,1,2].map(i=>R[i*3]*x[0]+R[i*3+1]*x[1]+R[i*3+2]*x[2]);
const inv=(R,x)=>[0,1,2].map(i=>R[i]*x[0]+R[i+3]*x[1]+R[i+6]*x[2]);
const save=(name,data)=>writeFileSync(join(output,name),name.endsWith('.gz')?
  gzipSync(JSON.stringify(data),{level:3}):JSON.stringify(data,null,2)+'\n');

// Distance à l'enveloppe convexe des contacts chargés, y compris si elle se
// réduit à un segment ou un seul point. Distance nulle à l'intérieur.
function outside(points,c){
  if(!c||!points.length)return null;
  const p=points.map(pt=>pt.position).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function half(list){
    const h=[];
    for(const a of list){
      while(h.length>1&&cross(h.at(-2),h.at(-1),a)<=0)h.pop();
      h.push(a);
    }
    return h.slice(0,-1);
  }
  if(p.length===1)return xy(sub(c,p[0]));
  const hull=half(p).concat(half(p.reverse()));
  let distance=Infinity,inside=hull.length>=3;
  for(let i=0;i<hull.length;i++){
    const a=hull[i],b=hull[(i+1)%hull.length];
    if(cross(a,b,c)<0)inside=false;
    const u=sub(c,a),d=sub(b,a);
    const f=Math.min(1,Math.max(0,(u[0]*d[0]+u[1]*d[1])/(xy(d)**2||1)));
    distance=Math.min(distance,xy(sub(u,mul(d,f))));
  }
  return inside?0:distance;
}

function measures(values){
  if(!values.length)return null;
  const abs=values.map(Math.abs).sort((a,b)=>a-b);
  return {count:values.length,mean:values.reduce((a,b)=>a+b)/values.length,
    mae:abs.reduce((a,b)=>a+b)/abs.length,rms:Math.sqrt(abs.reduce((a,b)=>a+b*b,0)/abs.length),
    p95:abs[Math.ceil(.95*abs.length)-1],max:abs.at(-1)};
}

// Un point de contact de capsule change de point matériel quand le pied
// roule. Réexprimer le point courant dans le pied puis le suivre exactement
// pendant un intervalle. Ne jamais soustraire deux centroïdes de pression.
function motion(points,foot,next){
  const load=points.reduce((s,p)=>s+p.load,0);
  if(!next||load<1)return null;
  const origin=mul(sub(next.pos,foot.pos),1000);
  let rotation=[0,0,0],path=0,slipSpeed=0;
  for(const p of points){
    const r=sub(p.position,foot.pos),local=inv(foot.rot,r);
    const displacement=mul(sub(rot(next.rot,local),r),1000);
    const w=p.load/load;
    rotation=add(rotation,mul(displacement,w));
    path+=xy(add(origin,displacement))*w;
    const [x,y,z]=r,[wx,wy,wz]=foot.w;
    slipSpeed+=Math.hypot(foot.vel[0]+wy*z-wz*y,foot.vel[1]+wz*x-wx*z)*w;
  }
  return {origin:origin.slice(0,2),rotation:rotation.slice(0,2),
    material:add(origin,rotation).slice(0,2),path,slipSpeed};
}

function drift(rows,body,count){
  const part=rows.slice(0,count).map(r=>r.feet[body].motion).filter(Boolean);
  if(!part.length)return null;
  const sum=key=>part.reduce((a,b)=>add(a,b[key]),[0,0]);
  const net=sum('material');
  return {samples:part.length,loadedOriginMM:sum('origin'),rotationMM:sum('rotation'),
    slipMM:net,netSlipMM:norm(net),pathMM:part.reduce((s,v)=>s+v.path,0),
    slipSpeed:measures(part.map(v=>v.slipSpeed))};
}

// Tracés de chaque échantillon de D08 jusqu'au premier arrêt moteur.
function plotD08(rows,events){
  const cut=Math.round(events.off*hz),series=rows.slice(0,cut+1);
  const x=t=>110+1100*t/events.off;
  const blue='#105b83',red='#bc482a',ink='#153043',muted='#465f69';
  const fmt=(v,k=2)=>Number(v.toFixed(k)).toString().replace('.',',');
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="1110" viewBox="0 0 1300 1110">',
    '<title>D08 · Mesures avant la coupure de la commande</title>',
    '<rect x="0" y="0" width="1300" height="1110" fill="#fafaf7"/>',
    '<g font-family="Segoe UI, Arial, sans-serif">'];
  const label=(u,v,text,size=18,color=ink,weight=400,anchor='start')=>
    svg.push(`<text x="${u}" y="${v}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${text}</text>`);
  const line=(x1,y1,x2,y2,c,w=1)=>
    svg.push(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}"/>`);
  label(60,40,'LABORATOIRE HUMAIN   /   R28     ·     D08     ·     MAIN GAUCHE     ·     CIBLE 25 cm À −15°',17,muted,600);
  label(58,94,'La cheville atteint sa limite bien avant la coupure',38,ink,700);
  label(60,131,`La bande indique les ${fmt(1000*(events.endAnkle-events.longAnkle))} ms de saturation continue. Les séries s’arrêtent à la coupure, à ${fmt(events.off,5)} s.`,21,muted);
  let net=[0,0];
  const slip=series.map(r=>{
    const value=norm(net);
    if(r.feet[7].motion)net=add(net,r.feet[7].motion.material);
    return value;
  });
  const panels=[
    ['Couple de cheville droite (N·m)',[-10,0,20,40,50],'Demandé','Appliqué',
      t=>t.ankle,t=>t.applied],
    ['Centre de pression, axe X (mm)',[-40,0,40,80,100],'Demandé','Mesuré',
      t=>1000*t.request[0],t=>1000*t.cop[0]],
    ['Inclinaison (°)',[0,10,20,30,40,50],'Pied droit','Tronc',
      t=>t.feet[7].tilt,t=>t.tilt],
    ['Déplacement horizontal net (mm)',[0,5,10,15,20,25,30],'Origine du pied','Glissement pondéré',
      t=>t.feet[7].distance,(_,i)=>slip[i]]
  ];
  for(const [k,[name,ticks,a,b,getA,getB]] of panels.entries()){
    const y0=207+206*k,h=139;
    const y=v=>y0+h*(ticks.at(-1)-v)/(ticks.at(-1)-ticks[0]);
    label(60,y0-20,name,23,ink,600);
    line(675,y0-26,716,y0-26,red,4);label(731,y0-20,a,19,red,600);
    line(929,y0-26,970,y0-26,blue,4);label(985,y0-20,b,19,blue,600);
    svg.push(`<rect x="${x(events.longAnkle)}" y="${y0}" width="${x(events.endAnkle)-x(events.longAnkle)}" height="${h}" fill="#f3e3d8"/>`);
    for(const t of ticks){
      line(x(0),y(t),x(events.off),y(t),t===0?'#99aeb1':'#d7dfdc');
      label(94,y(t)+5,t,15,muted,400,'end');
    }
    for(let t=0;t<=3.5;t+=.5){
      line(x(t),y0,x(t),y0+h,'#d7dfdc');
      if(k===3)label(x(t),y0+h+27,fmt(t),17,muted,400,'middle');
    }
    for(const [get,c] of [[getA,red],[getB,blue]]){
      const points=series.slice(0,k<2?cut:cut+1).map((t,i)=>x(t.time).toFixed(2)+','+y(get(t,i)).toFixed(2));
      svg.push(`<polyline fill="none" stroke="${c}" stroke-width="2.7" stroke-linejoin="round" points="${points.join(' ')}"/>`);
    }
  }
  label(x(events.off),991,fmt(events.off,5)+' s',17,muted,400,'middle');
  label(60,1037,`À la coupure, le pied droit s’incline de ${fmt(series.at(-1).feet[7].tilt)}° et le tronc de ${fmt(series.at(-1).tilt)}°. Le déplacement matériel net atteint ${fmt(slip.at(-1))} mm.`,20,ink,600);
  label(60,1074,`Temps depuis la saisie · 800 Hz · Lâcher à 3,8 s · Premier contact hors pied à ${fmt(events.nonfoot,5)} s · Critère de chute à ${fmt(events.fall,5)} s`,18,muted);
  svg.push('</g></svg>');
  writeFileSync(join(output,'D08.svg'),svg.join('\n')+'\n');
}

function analyse(id){
  assert(/^[a-zA-Z0-9_-]+$/.test(id));
  const hashes={},frames=[];
  for(let i=800;i<=4800;i+=800){
    const file='trace-'+i+'.json.gz',bytes=readFileSync(join(input,id,file));
    hashes[file]=sha(bytes);
    frames.push(...JSON.parse(gunzipSync(bytes)));
  }
  assert.equal(frames.length,4800);
  const end=readFileSync(join(input,id,'terminal.json')),terminal=JSON.parse(end);
  hashes['terminal.json']=sha(end);
  assert.equal(terminal.i,4800);
  const events={},rows=[],streak=new Array(21).fill(0);
  let maxAnkle=0,maxAny=0,any=0,lost=0,capped=0;
  const sat=[],allSat=[],failedIntervals=[];
  for(let i=0;i<frames.length;i++){
    const r=frames[i],next=frames[i+1]??terminal,time=i/hz;
    assert.equal(r.i,i);
    if(!r.check?.passed)failedIntervals.push(i);
    const event=key=>events[key]??=time;
    if(r.abort)event('abort');
    if(r.fallen||r.q[2]<.65||Math.cos(r.tilt)<.4)event('fall');
    const running=!r.abort&&!r.fallen&&r.requested?.length===21;
    if(!running)event('off');
    if(r.points.some(p=>!feet.includes(p.body)&&p.load>.1))event('nonfoot');
    if(r.qp&&!r.qp.ok)event('qpFailure');
    const points=r.points.filter(p=>feet.includes(p.body));
    const load=points.reduce((a,b)=>a+b.load,0);
    const cop=load>1?[0,1].map(k=>points.reduce((s,p)=>s+p.position[k]*p.load,0)/load):null;
    const request=running?r.cop:null;
    const edge=outside(points.filter(p=>p.load>.1),request);
    if(edge!=null&&edge>.0001)event('outside');
    const error=cop&&request?xy(sub(cop,request))*1000:null;
    const data={};
    for(const body of feet){
      const pts=points.filter(p=>p.body===body);
      const f=pts.reduce((a,b)=>add(a,b.forceWorld),[0,0,0]);
      assert.equal(f[2],r.loads[body]??0);
      assert(pts.every(p=>p.frame.length===9&&p.dim===3&&p.normal[2]===1));
      const foot=r.side[body],initial=frames[0].side[body],reference=r.qp?.ok?r.qp.forces[body]:null;
      const distance=xy(sub(foot.pos,initial.pos))*1000;
      const ratios=pts.map(p=>Math.hypot(...p.forceWorld.slice(0,2))/(p.load*p.friction[0]));
      const loaded=pts.filter(p=>p.load>=1);
      const reserve=loaded.map(p=>p.load*p.friction[0]-xy(p.forceWorld));
      const pyramid=loaded.map(p=>[0,1].reduce((v,k)=>
        v+Math.abs(p.frame[3+3*k]*p.forceWorld[0]+p.frame[4+3*k]*p.forceWorld[1])/(p.friction[k]*p.load),0));
      const friction=Math.max(0,...ratios);
      data[body]={f,friction,minReserve:reserve.length?Math.min(...reserve):null,
        pyramid:pyramid.length?Math.max(...pyramid):null,
        distance,yaw:(foot.yaw-initial.yaw)*deg,tilt:Math.acos(Math.min(1,Math.max(-1,foot.rot[8])))*deg,
        motion:motion(pts,foot,next?.side[body]),points:pts.length,
        predicted:reference,delta:reference?sub(reference,f):null};
      if(pyramid.some(v=>v>=1-1e-8))event('pyramid'+body);
      if(pyramid.some(v=>v>1+128*Number.EPSILON))event('overPyramid'+body);
      if(friction>1+128*Number.EPSILON)event('friction'+body);
      if(distance>=25)event('drift'+body);
    }
    const active=[];
    let rom=Infinity,limiting=null,peak=null;
    for(const j of joints){
      const margin=Math.min(r.q[j.q]*deg-j.lo,j.hi-r.q[j.q]*deg);
      if(margin<rom){rom=margin;limiting=j.name;}
      const at=Math.abs(r.ctrl[j.a])===1;
      if(at)active.push(j.name);
      streak[j.a]=at?streak[j.a]+1:0;
      if(running){
        const ratio=Math.abs(r.requested[j.a]/j.gear);
        if(!peak||ratio>peak.ratio)peak={joint:j.name,ratio,requested:r.requested[j.a],applied:r.torque[j.v]};
      }
    }
    if(rom<0)event('rom');
    if(r.tilt*deg>=20)event('tilt');
    lost=data[7].f[2]<1?lost+1:0;
    if(lost===20)events.lost??=(i+1)/hz;
    if(active.length)event('motor');
    any=active.length?any+1:0;
    if(any===200)events.saturation??=(i+1)/hz;
    maxAny=Math.max(maxAny,any);
    const n=streak[ankle.a];
    if(n){event('ankle');capped++;}
    if(n>maxAnkle){maxAnkle=n;events.longAnkle=(i+1-n)/hz;events.endAnkle=(i+1)/hz;}
    if(n===1)sat.push({time,ms:0});
    if(n)sat.at(-1).ms=n*1000/hz;
    if(any===1)allSat.push({time,ms:0});
    if(any)allSat.at(-1).ms=any*1000/hz;
    rows.push({time,active,peak,ankle:running?r.requested[ankle.a]:null,applied:r.torque[ankle.v],
      v:r.v,H:r.H,force:r.force,tilt:r.tilt*deg,rom,limiting,cop,request,error,
      outside:edge===null?null:edge*1000,feet:data,qp:r.qp?{ok:r.qp.ok,it:r.qp.iterations,res:r.qp.residual}:null,
      abort:r.abort??null,fallen:r.fallen});
  }
  const cut=Math.round(hz*(events.off??6)),pre=rows.slice(0,cut);
  const around=at=>[...new Set([-200,-80,-40,-1,0,1,40,80,200].map(offset=>Math.round(at*hz)+offset))]
    .map(i=>rows[i]).filter(Boolean);
  const qp=pre.filter(r=>r.qp),valid=qp.filter(r=>r.qp.ok);
  const difference=body=>{
    const delta=valid.map(r=>r.feet[body].delta);
    const peak=valid.reduce((a,b)=>!a||Math.abs(b.feet[body].delta[2])>Math.abs(a.feet[body].delta[2])?b:a,null);
    return {normal:measures(delta.map(d=>d[2])),horizontal:measures(delta.map(xy)),
      force:measures(delta.map(norm)),peak:peak&&{time:peak.time,
        predicted:peak.feet[body].predicted,observed:peak.feet[body].f}};
  };
  const at=events.longAnkle??events.off??3.8;
  const before=pre.slice(0,Math.round((events.motor??6)*hz));
  const margins=before.flatMap(r=>feet.map(k=>r.feet[k]));
  const beforeFirstMotor=before.length?{
    samples:before.length,maxFriction:Math.max(...margins.map(f=>f.friction)),
    maxPyramid:Math.max(...margins.map(f=>f.pyramid??0)),
    minReserve:Math.min(...margins.map(f=>f.minReserve??Infinity)),
    maxOutsideMM:Math.max(...before.map(r=>r.outside??0)),
    minRomDeg:Math.min(...before.map(r=>r.rom)),
    maxSpeed:Math.max(...before.map(r=>norm(r.v))),
    maxMomentum:Math.max(...before.map(r=>norm(r.H)))}:null;
  const summary={id,hashes,events,cut,failedIntervals,ankleMs:maxAnkle*1000/hz,anyMs:maxAny*1000/hz,
    totalAnkleMs:capped*1000/hz,sat,allSat,peakRequired:pre.reduce((a,b)=>
      !a||b.peak.ratio>a.ratio?{...b.peak,time:b.time}:a,null),
    peakAnkle:measures(pre.map(r=>r.ankle)),
    copError:measures(pre.map(r=>r.error).filter(Number.isFinite)),
    edge:measures(pre.map(r=>r.outside).filter(Number.isFinite)),
    drift:drift(rows,7,cut),driftBefore:drift(rows,7,Math.round(hz*at)),
    around:around(at),beforeFirstMotor,firstMotor:events.motor!=null?around(events.motor):null,
    off:events.off!=null?rows[cut]:null,lastCommand:pre.at(-1),
    qp:qp.length?{calls:qp.length,failures:qp.length-valid.length,
      iterations:measures(qp.map(r=>r.qp.it)),residual:measures(valid.map(r=>r.qp.res)),
      right:difference(7),left:difference(10)}:null};
  save(id+'-contraintes.json.gz',rows);
  save(id+'.json',summary);
  if(id==='D08')plotD08(rows,events);
  return {id,events,cut,failedIntervals,ankleMs:summary.ankleMs,anyMs:summary.anyMs,peak:summary.peakRequired,
    ankle:summary.peakAnkle?.max,cop:summary.copError?.mae,drift:summary.drift,qp:summary.qp};
}

mkdirSync(output,{recursive:true});
const summary=cases.map(analyse);
save('lecture.json',{reader:sha(readFileSync(new URL(import.meta.url))),live:0,predictions:0,summary});
console.table(summary.map(r=>({id:r.id,start:r.events.longAnkle,ms:r.ankleMs,
  ankle:r.ankle?.toFixed(2),any:r.anyMs,off:r.events.off,fall:r.events.fall,
  cop:r.cop?.toFixed(2),slip:r.drift?.netSlipMM.toFixed(2),qp:r.qp?.failures})));
