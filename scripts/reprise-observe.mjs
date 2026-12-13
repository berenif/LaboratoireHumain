// Offline, no controller import. Rebuild kinematics from q and dq on a
// separate MjData. Never call mj_step or a constraint force solver here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {checkBundle,ends} from './reprise-evidence.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const ms=1.25, feet=[7,10];
const vec=(a,k)=>Array.from(a.slice(3*k,3*k+3));
const close=(a,b)=>a.length===b.length&&a.every((x,j)=>Math.abs(x-b[j])<=128*Number.EPSILON*Math.max(1,Math.abs(x)));
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);

export function episodes(physical,condition){
  const events=[];
  let i=0;
  while(i<physical.length){
    if(!condition(physical[i])){i++;continue}
    const start=i;
    while(i<physical.length&&condition(physical[i]))i++;
    const rows=physical.slice(start,i);
    events.push({start,end:i,durationMs:(i-start)*ms,maxHeightMm:1000*Math.max(...rows.map(x=>x.z)),
      maxLoadN:Math.max(...rows.map(x=>x.load)),travelMm:1000*Math.hypot(
        rows.at(-1).x-rows[0].x,rows.at(-1).y-rows[0].y)});
  }
  return events;
}
export function analyze(physical,commands){
  const air=episodes(physical,x=>x.z>0&&x.load<1);
  const low=episodes(physical,x=>x.load<1).filter(e=>e.end-e.start>=20);
  // Commands are read only after the classification of every interval.
  const announced=(e)=>commands.slice(e.start,e.end).filter(x=>x==='Double appui').length*ms;
  const conflicts=episodes(physical.map((x,i)=>({...x,command:commands[i]})),x=>x.command==='Double appui'&&x.load<1)
    .filter(e=>e.end-e.start>=20);
  return {air:air.map(e=>({...e,doubleMs:announced(e)})),low,conflicts,
    loadedSlipMm:sum(physical,x=>x.load>30?x.slip*ms:0),maxLoadedMps:Math.max(0,...physical.filter(x=>x.load>30).map(x=>x.slip))};
}

export async function observe(root){
  const {default:load}=await import('../web/dist/vendor/mujoco.js');
  const mj=await load(),m=mj.MjModel.from_xml_string(fs.readFileSync('web/dist/humanoid.xml','utf8')),d=new mj.MjData(m);
  const J=new mj.DoubleBuffer(81),R=new mj.DoubleBuffer(81);
  const out={engine:mj.mj_versionString(),reconstructed:0,integrations:0,contactSolves:0,results:[]};
  const speed=(b,at)=>{
    mj.mj_jac(m,d,J,R,at,b);
    const j=J.GetView();
    let x=0,y=0;
    for(let i=0;i<27;i++){x+=j[i]*d.qvel[i];y+=j[i+27]*d.qvel[i]}
    return [x,y];
  };
  const measure=(b,contacts)=>{
    let z=Infinity;
    for(let k=m.body_geomadr[b];k<m.body_geomadr[b]+m.body_geomnum[b];k++){
      assert.equal(m.geom_type[k],mj.mjtGeom.mjGEOM_CAPSULE.value);
      z=Math.min(z,d.geom_xpos[3*k+2]-Math.abs(d.geom_xmat[9*k+8])*m.geom_size[3*k+1]-m.geom_size[3*k]);
    }
    const ps=contacts.filter(p=>p.body===b),load=sum(ps,p=>p.forceWorld[2]);
    const slip=load>0?sum(ps,p=>p.forceWorld[2]*Math.hypot(...speed(b,p.position)))/load:0;
    const [x,y]=vec(d.xpos,b);
    return {x,y,z,load,slip};
  };
  try{
    for(let n=1;n<=8;n++){
      const id='F0'+n,dir=join(root,id),read=f=>fs.readFileSync(join(dir,f));
      const ledger=JSON.parse(read('ledger.json'));
      checkBundle(dir,ledger);
      const rows=ends.flatMap(k=>JSON.parse(gunzipSync(read('trace-'+k+'.json.gz'))));
      assert.equal(rows.length,12800);
      const bytes=Buffer.from(JSON.parse(gunzipSync(read('checkpoint-12800.json.gz'))).native,'base64');
      const terminal=JSON.parse(read('summary.json')).finalPose;
      rows.push({...terminal,q:Array.from({length:28},(_,i)=>bytes.readDoubleLE(8*(i+1))),
        dq:Array.from({length:27},(_,i)=>bytes.readDoubleLE(8*(i+29))),points:[]});
      const physical={7:[],10:[]},commands=[];
      for(let k=0;k<rows.length;k++){
        const r=rows[k];
        assert.equal(r.i,k-8000);
        d.qpos.set(r.q);d.qvel.set(r.dq);
        mj.mj_fwdPosition(m,d);mj.mj_fwdVelocity(m,d);mj.mj_subtreeVel(m,d);
        out.reconstructed++;
        assert(close(r.c,vec(d.subtree_com,1))&&close(r.v,vec(d.subtree_linvel,1)),id+' COM '+r.i);
        const metrics=Object.fromEntries(feet.map(b=>[b,measure(b,r.points)]));
        // Identifiers below only cross-check the writer, never select the observed foot.
        const support=ledger.config.side==='L'?7:10,other=17-support;
        assert(close(r.foot,vec(d.xpos,support))&&close(r.free,vec(d.xpos,other)));
        assert(close([r.clear],[metrics[other].z])&&close(r.fv,speed(support,r.foot)),id+' sole '+r.i);
        if(r.grab)assert(close(r.grab.point,vec(d.xpos,ledger.config.side==='L'?16:13)));
        if(k<12800)assert(close([r.L,r.F],[metrics[support].load,metrics[other].load]));
        if(k>=8000&&k<12800){
          for(const b of feet)physical[b].push(metrics[b]);
          commands.push(r.phase);
        }
      }
      out.results.push({id,ledgerSHA:sha(read('ledger.json')),
        feet:Object.fromEntries(feet.map(b=>[b,analyze(physical[b],commands)]))});
    }
    return out;
  }finally{J.delete();R.delete();d.delete();m.delete()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(JSON.stringify(await observe(process.argv[2]),null,2));
