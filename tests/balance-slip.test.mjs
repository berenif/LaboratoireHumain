import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';
import {rank} from '../scripts/compare-balance-stops.mjs';
import {cases} from '../scripts/balance-cases.mjs';
import {soleMotion,SlipMeter} from '../scripts/balance-slip.mjs';

const flat=(x=0)=>({x:[x,0,0],r:[1,0,0,0,1,0,0,0,1]});
const pivot={x:[0,-.10,0],r:[0,-1,0,1,0,0,0,0,1]};
const contacts=[{point:[0,0,0],force:100},{point:[.12,0,0],force:300}];
const close=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' ≠ '+b);
const sample=(mm=0,load=160)=>({mm,dx:mm,dy:0,load,cop:0,approach:0});

test('Le point sur un pivot reste fixe, les autres comptent suivant leur charge',()=>{
  const turn=soleMotion(flat(-.10),pivot,contacts.slice(0,1),100);
  close(turn.mm,0);
  const two=soleMotion(flat(-.10),pivot,contacts,400,flat(-.11));
  close(two.mm,.75*Math.hypot(120,120));
  close(two.approach,8000);
  const move=soleMotion(flat(),flat(.01),contacts,400);
  close(move.mm,10);
  close(move.cop,90);
  assert.throws(()=>soleMotion(flat(),flat(),contacts,401),/Charge/);
});

test('Aller-retour, décharge à 30 N et lâcher dans une même fenêtre de 400 intervalles',()=>{
  const meter=new SlipMeter(800);
  const out=soleMotion(flat(),flat(.01),contacts,400);
  const back=soleMotion(flat(.01),flat(),contacts,400);
  for(let i=0;i<4000;i++){
    const step=i===600?out:i===999?back:i===800?sample(70,30):sample();
    meter.add({7:step,10:sample(i===599||i===999?12:0)});
  }
  const r=meter.result();
  assert.equal(r.foot,7);
  assert.equal(r.start,600);
  close(r.score,20);
  close(r.feet[7].mm,20);
  close(r.feet[7].net[0],0);
  assert.equal(r.feet[7].loadedTicks,3999);
  assert.equal(r.feet[7].stances.length,1);
  close(r.feet[10].score,12);
  assert.throws(()=>new SlipMeter(800).result(),/incomplète/);
});

test('Distinguer le toucher, la prise de charge et les 100 premières ms, même en fin de trace',()=>{
  const meter=new SlipMeter(800);
  for(let i=0;i<4000;i++)
    meter.add({7:sample(),10:i<3900?sample(0,0):i===3900?sample(4,8):sample(i>=3981?2:1)});
  const {feet,score,start}=meter.result();
  const [s]=feet[10].stances;
  assert.deepEqual([s.contact,s.loaded,s.earlyMM,s.laterMM,s.postMM],[3900,3901,80,38,118]);
  assert.equal(score,118);
  assert.equal(start,3600);
});

test('Entrées fixées avant comparaison, sans doublons entre grille et séries réservées',()=>{
  const digests={
    development:'f402c87ef9dee0becfcdc3962b8c0879315075f2bb8317c608c342f79f1eacce',
    grid:'bc04d56cf27ac0747065d4c2123ada015d11612e1a51e6073659079b37bf1d7b',
    reserve:'d97dd4e6bd0293856a48d7b1669d0cd075616b8bb3624b87a258a62de4f7f7f8',
    long:'6dd4f1e1dfe882b58f9332e35436631210c29ac91af5bbb27e949414d6ff92aa',
  };
  const seen=new Set(),pairs=new Set();
  for(const [name,sha] of Object.entries(digests)){
    const rows=cases(name);
    const hash=createHash('sha256');
    for(const [i,row] of rows.entries()){
      hash.update(JSON.stringify(row)+'\n');
      const {degrees:d,yaw,newtons,seconds}=row;
      if(name==='development')continue;
      const key=[d,yaw,newtons,seconds].join('/');
      assert(!seen.has(key));
      seen.add(key);
      if(name!=='long'||i%2)continue;
      assert(seconds>=16&&seconds<20);
      close(800*seconds,Math.round(800*seconds));
      assert(d>0&&d<180&&!Number.isInteger(2*d));
      pairs.add([Math.floor(d/12),yaw,newtons].join('/'));
      const mirror=rows[i+1];
      close(d+mirror.degrees,360);
      assert.deepEqual({...mirror,degrees:d},row);
    }
    assert.equal(hash.digest('hex'),sha);
  }
  assert.equal(seen.size,2160);
  assert.equal(pairs.size,180);
});

test('Classer les glissements dans chaque série, sans arrondir les mesures',()=>{
  const values=Array.from({length:360},(_,i)=>(i*139)%360);
  assert.deepEqual(rank(values),{median:179.5,tail:18,tailMean:350.5});
  const grid=rank(values.concat(values,values,values));
  assert.deepEqual(grid,{median:179.5,tail:72,tailMean:350.5});
  assert.throws(()=>rank([0,NaN]));
});

const lab=await balanceLab();
const mirrors=cases('development').filter(c=>c.degrees>180);
assert.equal(mirrors.length,12);
for(const job of mirrors){
  test('Appuis en miroir à '+job.degrees+'° sous '+job.group,()=>{
    const observer=new SlipMeter(Math.round(job.seconds*800));
    const event={...job,sustained:true};
    const [r]=simulate(lab,[{...event,observer}]);
    if(job.degrees===208&&job.newtons===45&&job.seconds===5)
      assert.deepEqual(r,simulate(lab,[event])[0]);
    const slip=observer.result();
    assert.equal(slip.solver.unavailable,0);
    assert(r.walking.continuous&&r.stop.ok,JSON.stringify(r.stop));
    for(const foot of Object.values(slip.feet)){
      assert(foot.mm>=foot.score-1e-8);
      assert(foot.impulseNs>0&&foot.loadedTicks>0);
      assert(foot.stances.some(s=>s.contact>0&&s.approachMMs>0));
    }
  });
}
