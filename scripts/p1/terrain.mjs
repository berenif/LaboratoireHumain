import assert from 'node:assert/strict';
import {GuidedBalance} from '../../web/dist/guided-balance.js';
import {makeTerrain,surfaces} from '../../web/dist/terrain.js';
import {PadDrive} from '../../web/dist/push-pad.js';
import {PullDrive} from '../../web/dist/pull-gait.js';
import {origin,tilt,vec} from '../../web/dist/recovery.js';
import {plan} from './plan.mjs';
import {world,hz,feet,force,calm,other,down} from './world.mjs';

export const files=['scripts/p1/world.mjs'];
const spec=plan.terrain;
export function jobs(){
  const rows=[];
  for(const [kind,settings] of Object.entries(spec.settings))for(const value of settings){
    for(const surface of spec.surfaces)for(const degrees of spec.directions){
      for(const [i,driver] of spec.drivers.entries()){
        rows.push({id:[kind,value,surface,degrees,i].join('/'),kind,value,surface,degrees,
          driver,holdS:spec.holdS[kind][i],boundary:false});
      }
    }
  }
  for(const i of spec.boundary.drivers){
    rows.push({id:'boundary/'+i,kind:'hurdles',value:spec.boundary.cm,surface:'normal',degrees:0,
      driver:spec.drivers[i],holdS:spec.boundary.holdS,boundary:true});
  }
  return rows;
}

// Un même point matériel, la normale du contact initial et un seul pas
// d'intégration. Le signe de la normale ne change pas la projection.
export function travel(from,to,{point,normal}){
  const u=point[0]-from.x[0],v=point[1]-from.x[1],w=point[2]-from.x[2];
  const a=from.r,b=to.r;
  const x=a[0]*u+a[3]*v+a[6]*w,y=a[1]*u+a[4]*v+a[7]*w,z=a[2]*u+a[5]*v+a[8]*w;
  const dx=to.x[0]+b[0]*x+b[1]*y+b[2]*z-point[0];
  const dy=to.x[1]+b[3]*x+b[4]*y+b[5]*z-point[1];
  const dz=to.x[2]+b[6]*x+b[7]*y+b[8]*z-point[2];
  const [nx,ny,nz]=normal,d=nx*dx+ny*dy+nz*dz;
  return {horizontal:Math.hypot(dx,dy),tangent:Math.hypot(dx-nx*d,dy-ny*d,dz-nz*d)};
}

const pose=(p,id)=>({x:origin(p,id),r:p.data.xmat.slice(id*9,id*9+9)});
class Distance {
  ring=new Float64Array(hz/2);
  totalMm=0;
  sum=0;
  peakMm=null;
  startTick=null;
  add(i,mm){
    const j=i%this.ring.length;
    this.totalMm+=mm;
    this.sum-=this.ring[j];
    this.sum+=mm;
    this.ring[j]=mm;
    if(i+1>=this.ring.length&&this.sum>(this.peakMm??-1)){
      this.peakMm=this.sum;
      this.startTick=i+1-this.ring.length;
    }
  }
  result(){return {totalMm:this.totalMm,peakMm:this.peakMm,startTick:this.startTick}}
}

class Shoe {
  horizontal=new Distance();
  tangent=new Distance();
  loadedTicks=0;
  slopeTicks=0;
  slopeXY=new Distance();
  slopeTangent=new Distance();
  peakN=0;
  constructor(id,terrain){
    this.id=id;
    this.topTicks=terrain.blocks.map(()=>0);
    this.crossed=terrain.blocks.map(()=>null);
  }
  before(p){
    this.from=pose(p,this.id);
    this.contacts=[];
  }
  after(p,i){
    const {id,from}=this;
    const load=p.reactions.normalLoads[id]??0,to=pose(p,id);
    this.peakN=Math.max(this.peakN,load);
    let xy=0,tangent=0,base=0,slopeXY=0,slopeTangent=0;
    this.top=this.topTicks.map(()=>0);
    if(load>spec.loadN){
      this.loadedTicks++;
      let total=0;
      for(const c of this.contacts){
        const d=travel(from,to,c);
        total+=c.weight;
        xy+=c.weight*d.horizontal;
        tangent+=c.weight*d.tangent;
        if(!c.geom)base+=c.weight;
        else if(Math.abs(c.normal[2])>=.9){
          this.top[c.geom-1]+=c.weight;
          if(p.terrain.id==='slope'){
            slopeXY+=c.weight*d.horizontal;
            slopeTangent+=c.weight*d.tangent;
          }
        }
      }
      assert(Math.abs(total-load)<1e-8);
      xy*=1000/load;
      tangent*=1000/load;
      for(const [j,n] of this.top.entries())if(n>spec.loadN)this.topTicks[j]++;
    }
    if(p.terrain.id==='slope'){
      const loaded=this.top[0]>spec.loadN;
      if(loaded)this.slopeTicks++;
      this.slopeXY.add(i,loaded?1000*slopeXY/this.top[0]:0);
      this.slopeTangent.add(i,loaded?1000*slopeTangent/this.top[0]:0);
    }
    this.horizontal.add(i,xy);
    this.tangent.add(i,tangent);
    this.base=base>spec.loadN;
    this.position=to.x;
  }
  result(){
    return {id:this.id,position:this.position??null,topTicks:this.topTicks,crossed:this.crossed,
      slope:this.slopeTicks?{ticks:this.slopeTicks,horizontal:this.slopeXY.result(),tangent:this.slopeTangent.result()}:null,
      peakN:this.peakN,loadedTicks:this.loadedTicks,horizontal:this.horizontal.result(),tangent:this.tangent.result()};
  }
}

function extent({data:d,model:m},body){
  let heel=Infinity,toe=-Infinity;
  for(let g=m.body_geomadr[body];g<m.body_geomadr[body]+m.body_geomnum[body];g++){
    const x=d.geom_xpos[3*g],dx=Math.abs(d.geom_xmat[9*g+2])*m.geom_size[3*g+1]+m.geom_size[3*g];
    heel=Math.min(heel,x-dx);
    toe=Math.max(toe,x+dx);
  }
  return {heel,toe};
}

class Course {
  impactTicks=0;
  impacts=0;
  peakN=0;
  exitTick=null;
  targetTick=null;
  next=0;
  constructor(terrain){
    this.terrain=terrain;
    this.shoes=feet.map(id=>new Shoe(id,terrain));
    this.touched=terrain.blocks.map(()=>false);
  }
  inspect({mj,model:m,data:d,contactBuffer},tick){
    const contacts=d.contact;
    let impact=false;
    try{
      for(let j=0;j<d.ncon;j++){
        const c=contacts.get(j);
        try{
          const a=m.geom_bodyid[c.geom1],b=m.geom_bodyid[c.geom2];
          if(a&&b)continue;
          const geom=a?c.geom2:c.geom1;
          mj.mj_contactForce(m,d,j,contactBuffer);
          const weight=contactBuffer.GetView()[0];
          if(weight<=0)continue;
          const normal=c.frame.slice(0,3);
          this.shoes.find(f=>f.id===(a||b))?.contacts.push({point:c.pos.slice(),normal,weight,geom});
          if(!geom||this.terrain.id!=='hurdles'&&Math.abs(normal[2])>=.9)continue;
          if(weight>this.peakN){
            this.peakN=weight;
            this.peak={tick,geom,body:a||b};
          }
          if(weight>=spec.impactN){
            impact=true;
            this.touched[geom-1]=true;
          }
        }finally{c.delete()}
      }
    }finally{contacts.delete()}
    if(impact){
      this.impactTicks++;
      if(!this.lastImpact)this.impacts++;
    }
    this.lastImpact=impact;
  }
  update(p,i){
    const {terrain:{id,blocks},shoes}=this;
    const on=(f,j)=>f.top[j]>spec.loadN;
    let exit=false,success=false;
    for(const f of shoes){
      f.after(p,i);
      const [x,y]=f.position;
      if(id==='hurdles'){
        const {heel,toe}=extent(p,f.id);
        for(const [j,b] of blocks.entries()){
          const front=b.x-b.length/2,back=b.x+b.length/2;
          if(toe>=front&&heel<=back&&Math.abs(y-b.y)>b.width/2-.07)exit=true;
          if(heel>back)f.crossed[j]??=i;
        }
      }else if(id==='stairs'){
        // Le plancher initial est légitime en amont de la première marche.
        if(f.base&&x>blocks[0].x-blocks[0].length/2)exit=true;
        if(x>0&&Math.abs(y)>blocks[0].width/2)exit=true;
      }else if(f.base)exit=true;
    }
    if(id==='hurdles')success=shoes.every(f=>f.crossed.every(t=>t!==null));
    else if(id==='stairs'||id==='stones'){
      const first=id==='stairs'?0:blocks.findIndex(b=>b.x>0);
      if(shoes.some(f=>on(f,first+this.next)))this.next++;
      success=this.next===blocks.length-first&&(id==='stones'||shoes.every(f=>on(f,blocks.length-1)));
    }else{
      const target=id==='beam'?spec.beamTargetM:spec.slopeTargetM;
      success=shoes.every(f=>f.position[0]>=target&&on(f,0));
    }
    if(exit)this.exitTick??=i;
    if(success&&this.exitTick==null)this.targetTick??=i;
  }
  result(){
    return {targetTick:this.targetTick,exitTick:this.exitTick,levels:this.next,
      impacts:this.impacts,impactTicks:this.impactTicks,peakImpactN:this.peakN,peakImpact:this.peak??null,
      touched:this.touched,feet:this.shoes.map(f=>f.result())};
  }
}

export function measure(lab,{kind,value,surface,degrees,driver,holdS,boundary}){
  const terrain=makeTerrain(kind,value,surface),course=new Course(terrain);
  const preparation=new Course(terrain);
  const w=world(lab,{terrain,Controller:GuidedBalance,options:{adaptiveRecovery:true,assistedPad:true}});
  const {p,c}=w,pad=new PadDrive();
  const hold=holdS*hz,end=hold+spec.restS*hz;
  let grip,fallTick=null,nonFootTicks=0,quietTicks=0,appliedTicks=0,unavailable=0,guided=0;
  let peakTilt=0,peakForceN=0,releaseM=null,boundaryM=null,boundaryImpactN=null;
  try{
    assert.equal(p.model.body_geomnum[0],terrain.blocks.length+1);
    for(let i=-spec.settleS*hz;i<end;i++){
      if(i===0){
        if(driver.forceN)pad.set(force(degrees,driver.forceN),true);
        else{
          const point=p.worldPoint(driver.body,[0,0,0]);
          p.beginGrab(driver.body,point);
          grip=new PullDrive(p,point);
          grip.point=force(degrees,driver.pullM).map((u,k)=>u+point[k]);
        }
      }
      if(i===hold){p.release();pad.set(null)}
      if(p.grab)grip.step(p);
      if(driver.forceN)p.push=pad.step(p);
      const observer=i<0?preparation:course;
      for(const f of observer.shoes)f.before(p);
      w.step(()=>observer.inspect(p,i));
      observer.update(p,i<0?i+spec.settleS*hz:i);
      if(c.coordination?.state.weight>0)guided++;
      if(i>=0){
        peakTilt=Math.max(peakTilt,tilt(p));
        if(other(p))nonFootTicks++;
        if(c.state.phase==='Appui indisponible')unavailable++;
        const n=Math.hypot(...vec(p.data.xfrc_applied,(driver.body??1)*6));
        if(n>0)appliedTicks++;
        peakForceN=Math.max(n,peakForceN);
        if(i===hold-1)releaseM=vec(p.data.subtree_com,3);
        quietTicks=i>=hold&&calm(p)?quietTicks+1:0;
        if(boundary&&i<hold){
          boundaryImpactN=course.peakN;
          boundaryM=p.data.subtree_com[3];
        }
      }
      if(down(p)){fallTick=i;break}
    }
    const pre={peakImpactN:preparation.peakN,impactTicks:preparation.impactTicks,
      exitTick:preparation.exitTick==null?null:preparation.exitTick-spec.settleS*hz};
    return {ticks:p.steps,pre,trajectory:w.signature(),friction:surfaces[surface].friction,
      appliedTicks,peakForceN,peakTilt,fallTick,nonFootTicks,quietTicks,guided,unavailable,releaseM,
      boundaryM,boundaryImpactN,finalM:vec(p.data.subtree_com,3),...course.result()};
  }finally{w.dispose()}
}
