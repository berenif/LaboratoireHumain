import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';
import {SlipMeter} from '../scripts/balance-slip.mjs';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {parseWalkId,walkId,WalkTrial,orientStart} from '../web/dist/walk-trial.js';
import {cases} from '../scripts/balance-cases.mjs';

const lab=await balanceLab();
const near=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' au lieu de '+y);

test('Chaque identifiant du banc donne le même geste sur le même pas de temps',()=>{
 for(const name of ['grid','reserve','long']){
  for(const {group,...job} of cases(name)){
   const id=walkId(job),settings=parseWalkId(id);
   assert.deepEqual(settings,job);
   const p={steps:975};
   const trial=new WalkTrial(p,settings);
   assert.equal(trial.id,id);
   const n=Math.round(800*job.seconds);
   assert.equal(trial.end,n+4800);
   p.steps+=1600;
   trial.prepare(p);
   const angle=(job.degrees+job.yaw)*Math.PI/180;
   near(p.push.force[0],job.newtons*Math.cos(angle));
   near(p.push.force[1],job.newtons*Math.sin(angle));
   assert.equal(p.push.remaining,Infinity);
   p.steps+=n-1;
   trial.prepare(p);
   assert(p.push);
   p.steps++;
   trial.prepare(p);
   assert.equal(p.push,null);
   p.steps+=3199;
   assert(trial.prepare(p));
  }
 }
});

test('Un lâcher anticipé conserve sa durée exacte et le départ ne peut tourner en cours de marche',()=>{
 const p={steps:500,data:{time:0,qpos:new Float64Array(7)},forward(){this.synced=true}};
 const settings=parseWalkId(' 42,3045/37/40/16000 ');
 orientStart(p,settings.yaw);
 assert(p.synced);
 near(p.data.qpos[3],Math.cos(37*Math.PI/360));
 near(p.data.qpos[6],Math.sin(37*Math.PI/360));
 const trial=new WalkTrial(p,settings);
 p.steps+=1600;
 p.data.time=2;
 assert.throws(()=>orientStart(p,90));
 trial.prepare(p);
 p.steps+=3501;
 trial.release(p);
 assert.equal(trial.id,'42.3045/37/40/3501');
 assert.equal(trial.end,8301);
 for(const bad of ['','360/0/45/4000','-1/0/35/1','0/3/45/100','0/0/10/4','0/0/45/0',
   '10/0/35/24001','1.23567/0/35/10','4/0/35/2.5','2/0/35/2/0','1/0/35/1e3'])
  assert.equal(parseWalkId(bad),null);
});

// Le banc ignore les mesures de l'interface et reconstitue lui-même les pas,
// la dérive, le calme et chaque fenêtre de glissement des deux semelles.
for(const [degrees,newtons,seconds] of [[152,45,5],[168,35,20],[24,45,5],[90,40,.25],[225,120,.4]]){
 test('Mesures en direct et banc indépendant, '+degrees+'° · '+newtons+' N · '+seconds+' s',()=>{
  const a=degrees*Math.PI/180;
  const slip=new SlipMeter(Math.round(800*seconds));
  const totals={7:[0],10:[0]};
  let live,first;
  const observer={
   get complete(){return slip.complete},
   before(p){
    live??=new BalanceMeter(p,[Math.cos(a),Math.sin(a)]);
    live.before(p);
    slip.before(p);
   },
   inspect(){
    live.inspect(slip.p);
    slip.inspect();
   },
   after(p,c){
    slip.after(p,c);
    live.after(p,c);
    for(const foot of live.feet){
     const f=slip.feet[foot.id];
     totals[foot.id].push(f.total);
     if(p.reactions.normalLoads[foot.id]>30)near(foot.copX,f.stances.at(-1).lastX);
     else assert.equal(foot.copX,null);
    }
    assert.equal(live.complete,slip.complete);
    if(live.ticks===399){
     const f=live.snapshot();
     assert.equal(f.peak,null);
     assert.equal(f.leftSlip,null);
     assert.equal(f.rightSlip,null);
     assert.equal(f.stop,null);
     assert.equal(f.walk,null);
    }
    if(live.ticks===400){
     first=live.snapshot();
     near(first.leftSlip,slip.feet[10].score);
     near(first.rightSlip,slip.feet[7].score);
    }
   }
  };
  const [r]=simulate(lab,[{degrees,newtons,seconds,sustained:true,observer}]);
  const s=slip.result(),m=live.snapshot();
  assert(m.complete);
  assert(!first.complete&&first.peak!=null&&first.peak<=m.peak);
  near(m.start,2);
  near(m.release,2+seconds);
  near(m.peak,s.score);
  near(m.peakTime,2+s.start/800);
  near(m.leftSlip,slip.feet[10].sum);
  near(m.rightSlip,slip.feet[7].sum);
  assert.equal(m.peakFoot,s.foot);
  for(const id of [7,10]){
   const f=m.feet[id],ref=s.feet[id];
   near(f.peak,ref.score);
   near(f.peakBase,totals[id][ref.start]);
   near(f.peakBase+f.peak,totals[id][ref.start+400]);
   near(f.peakTime,2+ref.start/800);
   near(f.total,ref.mm);
   near(f.net,Math.hypot(...ref.net));
   near(f.loaded,ref.loadedTicks/800);
   near(f.speed,ref.meanMMs);
   near(f.impulse,ref.impulseNs);
  }
  assert.equal(m.fall,r.fall||r.getup);
  assert.equal(m.other,r.nonfoot);
  assert.equal(m.walk,r.walking.continuous);
  assert.equal(m.stop,r.stop.ok);
  assert.deepEqual(m.solver,s.solver);
  for(const key of ['advancing','alternating','interrupted'])assert.equal(m.walking[key],r.walking[key]);
  near(m.walking.maxGap,r.walking.maxGap);
  near(m.walking.right,r.walking.release.right);
  near(m.walking.left,r.walking.release.left);
  if(seconds===.25)assert(m.stop&&!m.walk&&!m.walking.alternating);
  near(m.progress,r.walking.release.com);
  if(!m.fall){
   assert.equal(m.steps,r.steps.length);
   near(m.drift,r.stop.maxDrift);
   near(m.postDrift,r.stop.postDrift);
   near(m.excursion,r.stop.maxExcursion);
   near(m.lastLift,r.stop.lastLift);
   near(m.calm,r.quietTail);
   near(m.quiet,r.stop.timeToQuiet);
  }else assert(!m.stop);
 });
}
