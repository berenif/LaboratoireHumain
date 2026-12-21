// npm run build && node --test tests/manual-interaction.test.mjs
import {startWaiting,captureGreeting} from '../web/dist/waiting.js';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics,add,sub,mul} from '../web/dist/engine.js';
import {origin,sole} from '../web/dist/recovery.js';
import {GuidedBalance} from '../web/dist/guided-balance.js';
import {BalanceMeter} from '../web/dist/balance-meter.js';
import {Recorder} from '../web/dist/recorder.js';
import {mannequin} from '../web/dist/mannequin.js';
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

function checkGrip(frame){
  const {body,point}=frame.grab;
  const shown=mannequin(frame),plain=mannequin(frame,{expressive:false});
  const root=5+3*Math.floor((body-5)/3);
  for(const id of [root,root+1,root+2,7,10])
    assert.deepEqual(shown.matrices[id],plain.matrices[id]);
  assert.deepEqual(shown.point(body,point),plain.point(body,point));
  const free=body===13?16:13;
  return Math.hypot(...sub(shown.matrices[free].elements.slice(12,15),plain.matrices[free].elements.slice(12,15)));
}

function pull(c,id,vector,ramp,duration){
  const {p}=c,arm=id>=11,root=id-2;
  for(let i=0;i<2*hz;i++)c.step();
  const relative=()=>sub(origin(p,id),origin(p,root));
  const rest=relative(),initial=p.data.qpos.slice(),steps=p.steps;
  const meter=new BalanceMeter(p),rec=new Recorder(),drag=grab(c,id);
  const direction=mul(vector,1/Math.hypot(...vector));
  // Mesurer les deux axes de l’épaule et les trois de la hanche.
  // Une abduction peut laisser presque immobile l’axe de flexion.
  const proximal=drag.joints.slice(0,arm?2:3),bend=drag.joints[proximal.length].q;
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
      if(i===Math.round(.56*hz)){
        look=frame.expression;
        if(frame.grab)assert(checkGrip(frame)>.02,'Le bras libre accompagne la prise');
      }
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
    for(const j of proximal)angle=Math.max(angle,Math.abs(p.data.qpos[j.q]-initial[j.q]));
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
  const drag=grab(c,16),meter=new BalanceMeter(p),rec=new Recorder();
  function hold(x,seconds){
    drag.point=add(drag.origin,[x,0,0]);
    const samples=[];
    for(let i=0;i<Math.round(seconds*hz);i++){
      if(p.grab)drag.step(p);
      meter.before(p);
      c.step(()=>meter.inspect(p));
      meter.after(p,c);
      if(i%16===0){
        const frame=rec.capture(p,'omni',c);
        if(frame.grab)checkGrip(frame);
        samples.push(frame.expression);
      }
      assert(!p.fallen);
    }
    return samples;
  }
  hold(.27,1);
  assert(!c.memory.gait&&!meter.pull&&drag.tension>.45);
  hold(.28,.15);
  assert(!c.memory.gait&&!meter.pull);
  hold(.28,.06);
  assert(c.memory.gait&&meter.pull);
  const walk=hold(.34,2).slice(-50);
  assert(meter.steps>=2&&meter.pull.flights===0);
  const run=hold(.5,3).slice(-50);
  assert(meter.pull.peakSpeed>1&&meter.pull.flights>=3);
  const peak=(samples,key)=>Math.max(...samples.map(e=>Math.abs(e[key])));
  assert(peak(run,'lean')>peak(walk,'lean'));
  assert(peak(run,'swing')>peak(walk,'swing'));
  assert(run.every(e=>e.leftFree===0&&e.rightFree===1));
  assert(run.some(e=>e.chest<-.005)&&run.some(e=>e.chest>.01));
  assert(run.some(e=>e.twist*e.hips<-.003));
  hold(0,1);
  assert.equal(Math.hypot(...p.grab.pace),0);
  p.release();
  const release=hold(0,4);
  assert(release[0].leftFree<.3&&release[10].leftFree>.8);
  assert(peak(release,'relief')>.5&&release.at(-1).relief<.02);
  assert(Math.abs(release.at(-1).swing)<.01);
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
  assert.equal(commands.changes.filter(e=>e.interaction==='limb-v3').length,2);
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

// Même pointeur et mêmes articulations. Dans le témoin, placer l'ancre
// au point d'effort nul du ressort amorti sans toucher au monde MuJoCo.
for(const id of [13,7])test('Prise '+id+' · sans tension le même geste ne déplace pas le membre',t=>{
  function trial(slack){
    return simulate((p,c)=>{
      for(let i=0;i<2*hz;i++)c.step();
      const drag=grab(c,id),arm=id===13;
      let reach=0,lift=0,peak=0;
      for(let i=0;i<1.6*hz;i++){
        const d=Math.min(1,i/hz)*(arm ? .22 : .15);
        drag.point=add(drag.origin,arm?[d,0,0]:[0,0,d]);
        drag.step(p);
        if(slack){
          const pt=p.worldPoint(id,p.grab.local);
          p.moveGrab(add(pt,mul(sub(pt,p.grab.previous),.1/p.dt)));
        }
        c.step();
        const moved=sub(sub(origin(p,id),origin(p,id-2)),drag.rest);
        peak=Math.max(peak,p.lastForce);
        reach=Math.max(reach,moved[arm?0:2]);
        lift=Math.max(lift,sole(p,7));
        assert(!p.fallen&&!c.memory.gait);
      }
      return {reach,lift,peak};
    });
  }
  const ordinary=trial(false),slack=trial(true);
  t.diagnostic('Excursion dans l’axe avec et sans effort '+[ordinary,slack].map(x=>(100*x.reach).toFixed(2)).join(' / ')+' cm');
  assert(slack.peak<1e-8&&ordinary.peak>2);
  assert(slack.reach<.025&&ordinary.reach-slack.reach>.105);
  if(id===7)assert(ordinary.lift>.03&&slack.lift<.002);
});

for(const [id,distance] of [[13,.33],[16,.33],[13,.25]])test('Inversion brusque · bras '+id+' · '+distance+' m, inertie et butées',()=>simulate((p,c)=>{
  for(let i=0;i<2*hz;i++)c.step();
  const drag=grab(c,id);
  let protective=false;
  function advance(x,n){
    drag.point=add(drag.origin,[x,0,0]);
    for(let i=0;i<n;i++){
      if(p.grab)drag.step(p);
      c.step();
      assert(!c.memory.gait&&!p.grab?.pace&&!p.fallen);
      protective||=!!c.memory.swing;
      for(const j of p.joints){
        const q=p.data.qpos[j.q],range=p.model.jnt_range;
        assert(q>=range[2*j.j]&&q<=range[2*j.j+1],j.name);
      }
    }
    return origin(p,id)[0]-origin(p,id-2)[0];
  }
  const before=advance(distance,80);
  const after=advance(-distance,4);
  const turned=advance(-distance,80);
  assert(after>before&&turned<before-.02);
  p.release();
  advance(0,2*hz);
  assert(protective&&!c.memory.swing&&p.reactions.normalLoads[7]>30&&p.reactions.normalLoads[10]>30);
}));

function verifyArchive(tape,expected){
  const pair=new InteractionPair(lab,tape),h=createHash('sha256');
  try{
    while(pair.tick<tape.end){
      pair.advance();
      trace(h,pair.worlds[1].p);
    }
    assert.equal(h.digest('hex'),expected);
  }finally{pair.dispose()}
}

test('Archive limb-v1 · positions, vitesses, moteurs et efforts inchangés à chaque pas',()=>{
  const file=readFileSync(new URL('./fixtures/coordination/limb-v1.json',import.meta.url),'utf8');
  // Mesuré avec la prise libre publiée dans a93ea78.
  verifyArchive(readComparison(file).tape,'cf49578fcf54fd7787ee8227484e16c4c4db18e9f54214c6aeeb63df57c9a8fe');
});

test('Archive limb-v2 · inversion et pas de rattrapage de 0538440',()=>{
  const adaptive=true;
  const tape={hz,yaw:0,onset:1600,end:4964,relative:true,changes:[
    {tick:0,kind:'idle',start:true,adaptive,vector:null},
    {tick:1600,kind:'drag',start:true,adaptive,vector:[.33,0,0],body:13,local:zero,interaction:'limb-v2'},
    {tick:1680,kind:'drag',start:false,adaptive,vector:[-.33,0,0]},
    {tick:1764,kind:'idle',start:true,adaptive,vector:null}
  ]};
  verifyArchive(readComparison(comparisonFile(tape,null,[])).tape,
    'c0c562488642215f6f7c63c7de6433f68b3afa912e58b83e44a97dd1eb9ac0da');
});

test('Pied libre · hauteur et durée de décharge varient avec l’effort maintenu',t=>{
  function lift(distance){
    return simulate((p,c)=>{
      for(let i=0;i<2*hz;i++)c.step();
      const drag=grab(c,7);
      drag.point=add(drag.origin,[0,0,distance]);
      let height=0,air=0;
      for(let i=0;i<2*hz;i++){
        drag.step(p);
        c.step();
        const clearance=sole(p,7);
        if(clearance>.008)air++;
        height=Math.max(height,clearance);
        assert(!p.fallen&&!c.memory.gait);
      }
      assert(p.reactions.normalLoads[7]>30);
      return {height,duration:air/hz};
    });
  }
  const light=lift(.065),strong=lift(.40);
  t.diagnostic('Dégagement et durée au-dessus de 8 mm '+[light,strong].map(x=>
    Math.round(1000*x.height)+' mm pendant '+x.duration.toFixed(2)+' s').join(' / '));
  assert(light.height>.02&&strong.height-light.height>.03);
  assert(strong.duration>.25&&light.duration-strong.duration>.10);
});

test('Prise continue · garder les appuis vers l’intérieur puis céder vers le haut',()=>simulate((p,c)=>{
  for(let i=0;i<2*hz;i++)c.step();
  const drag=grab(c,10),meter=new BalanceMeter(p);
  function hold(delta){
    let height=0;
    drag.point=add(drag.origin,delta);
    for(let i=0;i<2*hz;i++){
      drag.step(p);
      meter.before(p);
      c.step(()=>meter.inspect(p));
      meter.after(p,c);
      height=Math.max(height,sole(p,10));
      assert(!c.memory.gait&&!p.fallen);
    }
    return height;
  }
  assert(hold([0,-.15,0])<.003);
  assert(p.reactions.normalLoads[7]>p.reactions.normalLoads[10]&&p.reactions.normalLoads[10]>30);
  assert(hold([0,0,.15])>.04);
  const m=meter.snapshot();
  assert(m.drift<.018&&m.peak<12&&!m.pull);
}));

test('Le saluer · le regard précède le bras, sans perdre les appuis',()=>{
  simulate((p,c)=>{
    startWaiting(c);
    const rec=new Recorder();
    for(const id of [7,10])assert(Math.abs(sole(p,id))<1e-6);
    rec.capture(p,'omni',c);
    const first=captureGreeting(rec,c);
    assert(first.expression.nod>.5&&first.expression.eyeContact===0);
    for(let i=1;i<=1600;i++){
      c.step();
      const loads=p.reactions.normalLoads;
      assert(loads[7]>0&&loads[10]>0);
      if(i===480){
        rec.capture(p,'omni',c);
        const glance=captureGreeting(rec,c);
        assert(glance.expression.eyeContact>.95&&p.data.xpos[41]>1.1);
      }
    }
    assert(!p.fallen&&!c.waiting&&c.stepsTaken===0);
    assert(p.data.xpos[41]<.85);
  });
});

test('Le saluer · interruption et reprise de la pose par le journal A/B',()=>{
  simulate((p,c)=>{
    const tape=new InteractionTape(),pad=new PadDrive();
    startWaiting(c);
    tape.waiting=true;
    for(let i=0;i<80;i++){tape.record(p,pad,null,true);c.step()}
    p.push={body:1,remaining:Infinity,force:[10,0,0],held:true};
    tape.record(p,pad,null,true);
    c.step();
    assert(!c.waiting);
    const saved=readComparison(comparisonFile(tape.finish(),null,[])).tape;
    const pair=new InteractionPair(lab,saved);
    try{
      for(let i=0;i<81;i++)pair.advance();
      assert.deepEqual(Array.from(pair.worlds[1].p.data.qpos),Array.from(p.data.qpos));
    }finally{pair.dispose()}
  });
});
