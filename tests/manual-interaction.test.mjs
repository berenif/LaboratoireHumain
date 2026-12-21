// npm run build && node --test tests/manual-interaction.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics,add,sub,mul} from '../web/dist/engine.js';
import {origin,sole} from '../web/dist/recovery.js';
import {GuidedBalance} from '../web/dist/guided-balance.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {Recorder} from '../web/dist/recorder.js';
import {beginDrag} from '../web/dist/manual-interaction.js';
import {InteractionTape,InteractionPair} from '../web/dist/manual-replay.js';
import {comparisonFile,readComparison} from '../web/dist/coordination-file.js';
import {PadDrive} from '../web/dist/push-pad.js';
import {PullDrive} from '../web/dist/pull-gait.js';
import {reuseViews} from '../web/dist/wasm-views.js';

const lab=await balanceLab(),hz=800,zero=[0,0,0];
function simulate(run,Controller=GuidedBalance){
  const p=reuseViews(new Physics(lab.mj,lab.xml));
  p.setMode('balance');
  const c=new Controller(p,{assets:lab.assets});
  assert.equal(p.dt,1/hz);
  try{return run(p,c)}finally{c.dispose();p.dispose()}
}

function grab(c,id,local=zero){
  const p=c.p,point=p.worldPoint(id,local);
  p.beginGrab(id,point);
  return beginDrag(c,point);
}

function pull(c,id,vector,ramp,duration){
  const {p}=c,arm=id>=11,root=id-2;
  for(let i=0;i<2*hz;i++)c.step();
  const relative=()=>sub(origin(p,id),origin(p,root));
  const rest=relative(),initial=p.data.qpos.slice(),steps=p.steps;
  const meter=new BalanceMeter(p),rec=new Recorder(),drag=grab(c,id);
  const direction=mul(vector,1/Math.hypot(...vector));
  const [joint,bend]=arm?(id===13?[23,24]:[26,27]):(id===7?[12,13]:[18,19]);
  let reach=0,along=0,angle=0,flex=0,peak=0,brace=0,loaded=0,lift=0,look,held,support;
  for(let i=0;i<(duration+2)*hz;i++){
    const t=i/hz;
    if(i===duration*hz){
      held=relative();
      p.release();
    }
    if(p.grab){
      drag.point=add(drag.origin,mul(vector,ramp?Math.min(1,t/ramp):1));
      drag.step(p);
      assert(!p.grab.pace);
    }
    meter.before(p);
    c.step(()=>meter.inspect(p));
    meter.after(p,c);
    if(i%16===0){
      const frame=rec.capture(p,'omni',c);
      if(i===Math.round(.56*hz))look=frame.expression;
    }
    assert(!p.fallen&&!c.memory.gait);
    assert(p.data.ctrl.every(u=>Math.abs(u)<=1));
    assert(p.data.qfrc_applied.every(x=>x===0));
    assert(p.data.xfrc_applied.every((x,j)=>x===0||p.grab&&Math.floor(j/6)===id));
    assert(p.lastForce<=180+1e-8);
    if(!p.grab){assert.equal(p.lastForce,0);continue}
    const move=sub(relative(),rest);
    reach=Math.max(reach,Math.hypot(...move));
    along=Math.max(along,move.reduce((a,x,k)=>a+x*direction[k],0));
    angle=Math.max(angle,Math.abs(p.data.qpos[joint]-initial[joint]));
    flex=Math.max(flex,Math.abs(p.data.qpos[bend]-initial[bend]));
    if(t<.10)brace=Math.max(brace,drag.tension);
    if(t<1.2)peak=Math.max(peak,p.lastForce);
    if(!arm){
      const loads=p.reactions.normalLoads;
      if(sole(p,id)>.008){
        if(!lift){
          assert(loaded>=.04*hz,'Départ avant la mise en charge du porteur');
          support=loads[17-id];
        }
        assert(loads[17-id]>250&&!(loads[id]>1));
        lift++;
      }
      loaded=loads[17-id]>270?loaded+1:0;
    }
  }
  assert.equal(p.steps,steps+(duration+2)*hz);
  assert.equal(p.resets,1);
  assert(!c.memory.swing&&!c.manualDrive.active);
  assert.equal(meter.solver.unavailable,0);
  assert(meter.calm>.35*hz&&p.reactions.normalLoads[7]>30&&p.reactions.normalLoads[10]>30);
  assert(Math.hypot(...sub(relative(),rest))<.045);
  return {reach,along,angle,flex,brace,peakForce:peak,lift,support,look,held:Math.hypot(...sub(held,rest)),...meter.snapshot()};
}

for(const [hand,foot,sign] of [[13,7,-1],[16,10,1]]){
  for(const [id,span] of [[hand,.22],[foot,.15]]){
    const arm=id===hand;
    for(const [label,vector] of [['avant',[span,0,0]],['côté',[0,sign*span,0]],['haut',[0,0,span]]]){
      test('Prise douce · '+id+' · '+label,t=>simulate((p,c)=>{
        const m=pull(c,id,vector,1,2.5);
        t.diagnostic('Excursion relative '+(m.reach*100).toFixed(1)+' cm, dont '+(m.along*100).toFixed(1)+
          ' cm dans l’axe, glisse maximale sur 500 ms '+m.peak.toFixed(2)+' mm'+
          (arm?'':', appui opposé au décollage '+Math.round(m.support)+' N'));
        assert(m.reach>span-.035&&m.reach<span+.04&&m.along>span-.045);
        assert(m.flex>.09&&m.angle>.025);
        assert(m.brace<.1&&m.steps===0&&m.drift<.018&&m.peak<12);
        assert(!m.pull&&m.look.turn*sign>.12);
        if(arm)assert(m.peakForce<10);
        else assert(m.look.nod>.55&&m.lift>.12*hz&&m.held<.05);
      }));
    }
    test('À-coup · '+id+' · réaction rapide sans marche imposée',()=>simulate((p,c)=>{
      const m=pull(c,id,[.46,0,0],0,arm ? .125:2.5);
      assert(m.brace>.8&&m.peakForce>15);
      if(!arm)assert(m.lift>0&&m.held<.05);
    },lab.Controller));
    test('Traction vers le sol · '+id+' · limite anatomique ou contact conservé',()=>simulate((p,c)=>{
      const m=pull(c,id,[0,0,-.28],.75,1.5);
      assert(m.along<.06&&m.lift===0&&!m.pull);
    }));
  }
}

test('Lâcher pendant le transfert · conserver les deux appuis',()=>simulate((p,c)=>{
  const m=pull(c,7,[0,0,.15],0,.25);
  assert.equal(m.lift,0);
  assert.equal(m.steps,0);
}));

test('Bras gauche · seuil, délai, marche, course et freinage',()=>simulate((p,c)=>{
  for(let i=0;i<2*hz;i++)c.step();
  const drag=grab(c,16),meter=new BalanceMeter(p);
  function hold(x,seconds){
    drag.point=add(drag.origin,[x,0,0]);
    for(let i=0;i<Math.round(seconds*hz);i++){
      if(p.grab)drag.step(p);
      meter.before(p);
      c.step(()=>meter.inspect(p));
      meter.after(p,c);
      assert(!p.fallen);
    }
  }
  hold(.27,1);
  assert(!c.memory.gait&&!meter.pull&&drag.tension>.45);
  hold(.28,.15);
  assert(!c.memory.gait&&!meter.pull);
  hold(.28,.06);
  assert(c.memory.gait&&meter.pull);
  hold(.34,2);
  assert(meter.steps>=2&&meter.pull.flights===0);
  hold(.5,3);
  assert(meter.pull.peakSpeed>1&&meter.pull.flights>=3);
  hold(0,1);
  assert.equal(Math.hypot(...p.grab.pace),0);
  p.release();
  hold(0,4);
  assert(!c.memory.gait&&!c.manualDrive.active&&meter.snapshot().calm>=1);
}));

test('Lâcher au sol · GetUp reprend sans consigne manuelle résiduelle',()=>simulate((p,c)=>{
  for(let i=0;i<2*hz;i++)c.step();
  p.push={body:1,remaining:.4,force:[-120,0,0]};
  for(let i=0;i<2*hz&&!p.fallen;i++)c.step();
  assert(p.fallen);
  const drag=grab(c,13);
  for(let i=0;i<.2*hz;i++){drag.step(p);c.step()}
  p.release();
  c.step();
  assert(!c.manualDrive.active);
  for(let i=0;i<10*hz&&!c.rises;i++)c.step();
  assert.equal(c.rises,1);
  assert.equal(p.resets,1);
  assert(!c.memory.gait&&!p.fallen);
}));

test('Prise du torse et pilote historique inchangés',()=>simulate((p,c)=>{
  for(const [body,manual] of [[1,true],[13,false]]){
    const point=origin(p,body);
    p.beginGrab(body,point);
    const drag=beginDrag(c,point,manual);
    assert(drag instanceof PullDrive);
    drag.point=add(point,[.09,0,0]);
    drag.step(p);
    assert(p.grab.pace);
    p.release();
  }
}));

function trace(h,p){
  for(const a of [p.data.qpos,p.data.qvel,p.data.ctrl,p.data.xfrc_applied])h.update(a);
}

// Inclure plusieurs prises dans le même journal et un point hors de l'origine
// du segment. Seules les commandes horodatées sont exportées.
test('Relecture 800 Hz · jambe, bras, marche puis lâcher dans le même monde',()=>{
  const tape=new InteractionTape(),pad=new PadDrive(),direct=createHash('sha256');
  const end=7*hz+4*hz;
  simulate((p,c)=>{
    let drag;
    for(let i=0;i<end;i++){
      if(i===2*hz)drag=grab(c,9,[0,.04,-.2]);
      if(i===4*hz||i===7*hz){drag=null;p.release()}
      if(i===5*hz)drag=grab(c,13);
      if(drag){
        const x=i<6*hz ? .15 : .34;
        drag.point=add(drag.origin,[x,0,0]);
        drag.step(p);
      }
      tape.record(p,pad,drag,true);
      c.step();
      trace(direct,p);
    }
  });
  const commands=tape.finish();
  assert.equal(commands.end,end);
  assert.equal(commands.changes.filter(e=>e.interaction==='limb-v1').length,2);
  const {tape:saved}=readComparison(comparisonFile(commands,null,[]));
  assert.deepEqual(saved,JSON.parse(JSON.stringify(commands)));
  const pair=new InteractionPair(lab,saved),replay=createHash('sha256');
  try{
    while(pair.tick<end){
      pair.advance();
      trace(replay,pair.worlds[1].p);
    }
    assert.equal(replay.digest('hex'),direct.digest('hex'));
    for(const w of pair.worlds)assert(!w.p.fallen&&w.controller.stepsTaken>0);
  }finally{pair.dispose()}
  for(const change of [{interaction:'unknown'},{body:1},{kind:'grab'}]){
    const invalid=structuredClone(saved);
    Object.assign(invalid.changes[1],change);
    assert.throws(()=>readComparison(comparisonFile(invalid,null,[])));
  }
});
