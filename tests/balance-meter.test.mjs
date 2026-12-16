import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';
import {SlipMeter} from '../scripts/balance-slip.mjs';
import {BalanceMeter} from '../web/dist/balance-meter.js';

const lab=await balanceLab();
const near=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' au lieu de '+y);

// Le banc ignore les mesures de l'interface et reconstitue lui-même les pas,
// la dérive, le calme et chaque fenêtre de glissement des deux semelles.
for(const [degrees,newtons,seconds] of [[152,45,5],[168,35,20],[24,45,5],[225,120,.4]]){
 test('Mesures en direct et banc indépendant, '+degrees+'° · '+newtons+' N · '+seconds+' s',()=>{
  const a=degrees*Math.PI/180;
  const slip=new SlipMeter(Math.round(800*seconds));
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
  assert.equal(m.fall,r.fall||r.getup);
  assert.equal(m.other,r.nonfoot);
  assert.equal(m.walk,r.walking.continuous);
  assert.equal(m.stop,r.stop.ok);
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
