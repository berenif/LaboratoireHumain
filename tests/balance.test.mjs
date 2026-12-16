// npm run build && node --test tests/balance.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';
import {SlipMeter} from '../scripts/balance-slip.mjs';
import {measureGesture} from '../scripts/check-pad.mjs';
import {padCases} from '../scripts/pad-cases.mjs';
import {Physics} from '../web/dist/engine.js';
import {origin,sole} from '../web/dist/recovery.js';

const lab=await balanceLab();
const push=(degrees,newtons=100,seconds=.1)=>({degrees,newtons,seconds});

function standing(r){
  assert(!r.fall&&!r.nonfoot&&!r.getup&&r.steady,JSON.stringify(r));
  assert(r.stop.ok,'Arrêt ou tenue des appuis insuffisants '+JSON.stringify(r.stop));
}

function caught(r){
  standing(r);
  assert(r.headingStep,'Pas chargé attendu dans le sens de la poussée '+JSON.stringify(r));
  assert.equal(r.steps.length,2,'Rattrapage puis rapprochement attendus '+JSON.stringify(r));
  assert.notEqual(r.steps[0].foot,r.steps[1].foot);
  assert(r.steps.every(s=>s.advance>.02),'Les deux pieds doivent progresser dans le sens de la poussée');
  assert(r.reportedSteps>=r.steps.length);
}

test('Un faible déséquilibre latéral se résorbe sans pas',()=>{
  const [r]=simulate(lab,[push(270,15,.15)]);
  standing(r);
  assert.equal(r.steps.length,0);
  assert.equal(r.reportedSteps,0);
});

test('Pas arrière puis avant sans réinitialiser la simulation',()=>{
  const [back,forward]=simulate(lab,[push(180),push(0)]);
  caught(back);
  caught(forward);
  assert.equal(forward.reportedSteps,back.reportedSteps+forward.steps.length);
});

test('À gauche et à droite, le pied du côté de la poussée se déplace et se recharge',()=>{
  for(const [degrees,foot] of [[90,10],[270,7]]){
    const [side]=simulate(lab,[push(degrees)]);
    caught(side);
    assert.equal(side.steps[0].foot,foot);
  }
});

test('La diagonale arrière droite fonctionne aussi en tournant le mannequin de 37°',()=>{
  const [diagonal]=simulate(lab,[push(202.5)],37);
  caught(diagonal);
  assert.equal(diagonal.steps[0].foot,7);
});

test('Tourner ensemble le corps et la poussée conserve les deux premiers appuis',()=>{
  const event=push(359,45,.75);
  const [reference]=simulate(lab,[event]);
  const [rotated]=simulate(lab,[event],90);
  for(const r of [reference,rotated]){
    standing(r);
    assert(r.steps.length>=2&&r.steps[1].lift<event.seconds);
  }
  for(const i of [0,1]){
    const a=reference.steps[i],b=rotated.steps[i];
    assert.equal(b.foot,a.foot);
    assert.equal(b.lift,a.lift);
    assert.equal(b.touch,a.touch);
    assert(Math.abs(b.advance-a.advance)<1e-6);
  }
});

test('Si la poussée dure encore à la réception, le second pied prend le relais',()=>{
  const [r]=simulate(lab,[push(180,100,.2)]);
  standing(r);
  assert(r.steps.length>=2);
  const [first,second]=r.steps;
  assert.notEqual(first.foot,second.foot);
  assert(second.lift>=first.touch&&second.lift<first.touch+.25);
  assert(first.loaded<second.touch);
  assert(first.advance>.08&&second.advance>.08);
});

test('Une cible fixe permet de tenir la prise sans continuer à marcher',()=>{
  const [r]=simulate(lab,[{degrees:225,meters:.50,seconds:3.8}]);
  caught(r);
  assert(r.steps[0].loaded<3.8&&r.steps[1].lift>=3.8);
});

test('Une traction presque axiale de la main droite est rattrapée du bon côté',()=>{
  const [r]=simulate(lab,[{degrees:175,meters:.50,seconds:3.8,body:13}]);
  caught(r);
  assert.equal(r.steps[0].foot,7);
});

test('Chute réelle, GetUp et retour au contrôle des appuis dans le même monde',()=>{
  const [fall,after]=simulate(lab,[push(180,120,.4),push(0,15,.15)]);
  assert(fall.fall&&fall.nonfoot&&fall.getup&&fall.steady,JSON.stringify(fall));
  assert.equal(fall.falls,1);
  assert.equal(fall.rises,1);
  standing(after);
  assert.equal(after.falls,1);
  assert.equal(after.rises,1);
});

test('Une poussée maintenue jusqu’à la chute interrompt la marche et permet le relevage au lâcher',()=>{
  const [r]=simulate(lab,[push(90,120,4.5)]);
  assert(r.fall&&r.getup&&r.steady);
  assert(r.walking.interrupted&&!r.walking.continuous&&!r.walking.stopped);
  assert.equal(r.falls,1);
  assert.equal(r.rises,1);
});

test('À 94°, stabiliser le transfert après GetUp sans rechute puis repartir',()=>{
  const [down,next]=simulate(lab,[push(94,120,.4),push(135,35,4.5)]);
  assert(down.fall&&down.getup&&down.steady);
  assert.equal(down.falls,1);
  assert.equal(down.rises,1);
  standing(next);
  assert(next.walking.continuous);
  assert.equal(next.falls,1);
  assert.equal(next.rises,1);
});

test('Après GetUp, rapprocher les pieds pour pouvoir marcher de nouveau',()=>{
  const [walk,catching,down,resumed,drag]=simulate(lab,[
    push(0,35,5),push(90),push(180,120,.4),push(315,25,4),
    {degrees:120,speed:.18,seconds:7,body:16},
  ]);
  assert(walk.walking.continuous&&catching.headingStep);
  assert(down.getup&&down.steady);
  for(const r of [resumed,drag]){
    assert(r.walking.continuous&&r.steady&&!r.fall);
    assert.equal(r.falls,1);
    assert.equal(r.rises,1);
  }
});

for(const [gesture,event] of [
  ['Poussée diagonale arrière',push(135,35,5)],
  ['Poussée soutenue en reculant',push(150,45,12)],
  ['Réception du premier pas en diagonale',push(152,45,5)],
  ['Pied déjà en charge au lâcher',push(168,35,20)],
  ['Freinage près des talons',push(24,45,20)],
  ['Lâcher en cours de transfert',push(126,45,4.35)],
  ['Traction prolongée de la main vers l’avant',{degrees:0,speed:.18,seconds:12,body:16}],
  ['Traction latérale du torse',{degrees:270,speed:.18,seconds:6,body:1}],
  ['Traction diagonale sans dérive du torse',{degrees:45,speed:.18,seconds:20,body:1}],
]){
  test(gesture+' · alterner les pieds jusqu’au lâcher puis s’arrêter',()=>{
    const [r]=simulate(lab,[event]);
    standing(r);
    const motion=r.walking;
    assert(motion.continuous&&motion.stopped,JSON.stringify(r));
    assert(motion.meanN>1&&motion.peakN<=180+1e-10);
    assert(r.stop.timeToQuiet<=3&&r.quietTail>=1);
    assert(motion.final.com>=.20&&motion.final.left>=.10&&motion.final.right>=.10);
    if(event.speed)assert(Math.abs(motion.release.com-event.speed*event.seconds)<.20);
  });
}

for(const [series,index,name,assisted] of [
  ['curves',24,'demi-tour sans interrompre la poussée',false],
  ['ramps',8,'poussée latérale de 6 à 45 N en 700 ms',false],
  ['ramps',10,'hausse de 20 N en 60 ms',true],
  ['mirrors',52,'changement de cap pendant le transfert',true],
  ['launch',1,'glissement du centre au bord à 30 Hz',true],
  ['bend',10,'lâcher en virage à 60 Hz',true],
]){
  test('Disque · '+name,()=>{
    const job=padCases(series)[index],result=measureGesture(lab,job,assisted);
    assert(result.ok,JSON.stringify({job,result}));
    assert(result.measurement.steps>=3);
    if(!assisted||series==='bend'){
      assert.equal(result.applied,Math.round(job.duration*800));
      assert(Math.abs(result.deliveredNs-result.requestedNs)<1e-8);
    }else{
      assert(result.measurement.waitingTime>0);
      assert(result.deliveredNs<result.requestedNs);
    }
  });
}

function live(t){
  const p=new Physics(lab.mj,lab.xml);
  p.setMode('balance');
  const controller=new lab.Controller(p,{assets:lab.assets});
  t.after(()=>{controller.dispose();p.dispose()});
  return {p,controller};
}

test('En station, soulager les jambes sans décoller les pieds ni s’appuyer sur une force extérieure',t=>{
  const {p,controller}=live(t),d=p.data;
  let min=Infinity,max=-Infinity,toRight=false,toLeft=false,planted;
  for(let i=0;i<16/p.dt;i++){
    controller.step();
    if(i<2/p.dt)continue;
    const loads=p.reactions.normalLoads;
    const feet=[7,10].map(id=>origin(p,id));
    planted??=feet;
    for(const [k,foot] of feet.entries()){
      assert(Math.hypot(foot[0]-planted[k][0],foot[1]-planted[k][1])<.003);
    }
    assert(loads[7]>100&&loads[10]>100&&controller.state.phase==='Station');
    assert(Math.hypot(...controller.state.velocity)<.03);
    assert(d.xfrc_applied.every(x=>x===0)&&d.qfrc_applied.every(x=>x===0));
    // Les poignets descendent sous les coudes et restent près du bassin.
    for(const id of [13,16]){
      assert(d.xpos[3*id+2]<d.xpos[3*(id-1)+2]-.10);
      assert(Math.abs(d.xpos[3*id]-d.xpos[12])<.20);
    }
    const y=controller.state.com[1]-.5*(feet[0][1]+feet[1][1]);
    min=Math.min(min,y);
    max=Math.max(max,y);
    if(y>.004&&loads[10]>loads[7]+10)toLeft=true;
    if(y<-.004&&loads[7]>loads[10]+10)toRight=true;
  }
  t.diagnostic('Transfert latéral du centre de masse sur '+((max-min)*1000).toFixed(2)+' mm');
  assert(toLeft&&toRight&&max-min<.035);
  assert.equal(controller.stepsTaken,0);
  assert.equal(controller.falls,0);
  assert.equal(p.resets,1);
});

test('Les mains accompagnent le pied opposé et les épaules tournent à l’inverse du bassin',t=>{
  let total=0,opposite=0,twists=0,handMin=Infinity,handMax=-Infinity;
  class Measure extends lab.Controller{
    step(){
      super.step();
      const p=this.p,{xpos:q,xmat:m}=p.data;
      if(!p.push||p.data.time<3)return;
      const lead=q[3*10]-q[3*7];
      const right=q[3*13]-q[3*11],left=q[3*16]-q[3*14];
      handMin=Math.min(handMin,right);
      handMax=Math.max(handMax,right);
      if(Math.abs(lead)<.055)return;
      total++;
      if(lead*(right-left)>0)opposite++;
      if(m[12]*m[39]<0)twists++;
    }
  }
  const [r]=simulate({...lab,Controller:Measure},[push(0,35,5)]);
  standing(r);
  assert(r.walking.continuous&&total>800);
  t.diagnostic('Course du poignet droit par rapport à l’épaule '+((handMax-handMin)*1000).toFixed(1)+' mm');
  assert(handMax-handMin>.08&&opposite>.70*total&&twists>.70*total);
});

test('À poussée axiale identique, la jambe allégée part la première',t=>{
  const lifted=[];
  for(const start of [4.5,9]){
    const {p,controller}=live(t);
    for(let i=0;i<start/p.dt;i++)controller.step();
    const l=p.reactions.normalLoads;
    const lighter=l[7]<l[10]?7:10;
    assert(Math.abs(l[7]-l[10])>10);
    p.push={body:1,held:true,remaining:1,force:[35,0,0]};
    for(let i=0;i<.4/p.dt;i++){
      controller.step();
      const foot=[7,10].find(id=>sole(p,id)>.008&&(p.reactions.normalLoads[id]??0)<1);
      if(foot){
        assert.equal(foot,lighter);
        assert(p.reactions.normalLoads[17-foot]>100);
        lifted.push(foot);
        break;
      }
    }
  }
  assert.equal(lifted.length,2);
  assert.notEqual(lifted[0],lifted[1]);
});

test('Ouvrir le pas quand la poussée latérale arrive du côté déjà chargé',t=>{
  for(const [start,sign,lead] of [[4.5,1,10],[9,-1,7]]){
    const {p,controller}=live(t);
    for(let i=0;i<start/p.dt;i++)controller.step();
    const before=p.reactions.normalLoads;
    assert(before[lead]>before[17-lead]+10);
    const y=controller.state.com[1];
    p.push={body:1,held:true,remaining:4.5-p.dt/2,force:[0,sign*45,0]};
    const lifts=[];
    let quiet=0;
    for(let i=0;i<8.5/p.dt;i++){
      controller.step();
      const l=p.reactions.normalLoads;
      if(i<4.5/p.dt){
        for(const id of [7,10]){
          if(sole(p,id)>.008&&(l[id]??0)<1&&lifts.at(-1)!==id)lifts.push(id);
        }
      }else quiet=l[7]>30&&l[10]>30&&Math.hypot(...controller.state.velocity)<.03 ? quiet+1 : 0;
    }
    assert.equal(controller.falls,0);
    assert(lifts.length>=4&&lifts[0]===lead);
    assert(sign*(controller.state.com[1]-y)>.20&&quiet*p.dt>=1);
  }
});

test('Main saisie en hauteur avant le premier contact puis tirée vers l’arrière',t=>{
  const {p,controller}=live(t);
  const [x,y,z]=origin(p,16),height=controller.state.com[2];
  p.beginGrab(16,[x,y,z]);
  let drop=0,peak=0;
  for(let i=0;i<6/p.dt;i++){
    // Comme dans l’atelier, la prise suit la descente initiale du corps.
    if(p.data.time<.45)drop=controller.state.com[2]-height;
    p.moveGrab([x-.18*(i+1)*p.dt,y,z+drop]);
    controller.step();
    peak=Math.max(peak,p.lastForce);
  }
  t.diagnostic('Pic à la main '+peak.toFixed(2)+' N');
  assert(peak<45&&controller.stepsTaken>=4);
  p.release();
  for(let i=0;i<4/p.dt;i++)controller.step();
  assert.equal(controller.falls,0);
  assert(Math.hypot(...controller.state.velocity)<.03);
  assert([7,10].every(id=>p.reactions.normalLoads[id]>30));
});

// Même état et même poussée jusqu’à 105 ms. Aucun indice sur la seconde
// direction avant de l’appliquer, alors que le premier pied est déjà en vol.
test('Changer la poussée en plein pas modifie la pose du pied avant le prochain appui',t=>{
  function run(degrees){
    const {p,controller}=live(t);
    for(let i=0;i<2/p.dt;i++)controller.step();
    p.push={body:1,held:true,remaining:4-p.dt/2,force:[35,0,0]};
    const angle=degrees*Math.PI/180;
    let before,landing,quiet=0;
    for(let i=0;i<8/p.dt;i++){
      if(i===Math.round(.105/p.dt)){
        assert(sole(p,10)>.008&&(p.reactions.normalLoads[10]??0)<1);
        before=origin(p,10);
        p.push.force=[35*Math.cos(angle),35*Math.sin(angle),0];
      }
      controller.step();
      const loads=p.reactions.normalLoads;
      if(before&&!landing&&loads[10]>30)landing=origin(p,10);
      quiet=loads[7]>30&&loads[10]>30&&Math.hypot(...controller.state.velocity)<.03 ? quiet+1 : 0;
    }
    assert(landing&&controller.stepsTaken>=4&&quiet*p.dt>=1);
    assert.equal(controller.falls,0);
    assert.equal(p.resets,1);
    return {before,landing};
  }
  const straight=run(0),turn=run(40);
  assert.deepEqual(straight.before,turn.before);
  const shift=turn.landing[1]-straight.landing[1];
  t.diagnostic('Écart latéral à la réception '+(1000*shift).toFixed(1)+' mm');
  assert(shift>.03);
});

for(const degrees of [20,104,145]){
  test('Adapter le premier appui à une impulsion prolongée à '+degrees+'°',()=>{
    const [r]=simulate(lab,[push(degrees,100,.2)]);
    standing(r);
    assert(r.headingStep);
  });
}

for(const [degrees,newtons,seconds=5] of [
  [129,45],[176,35],[183,35],[233,45],
  [65,45,19.875],[69,45,20],[291,45,19.8],[291,45,20.05],[143,45,19.725],[214,45,20.125],[208,45,4.75],
  [111,45,4.125],[187,45,4.575],[214,45,4.35],[217,45,4.35],
]){
  test('Freiner sur des appuis décalés à '+degrees+'° après '+seconds+' s',()=>{
    const [r]=simulate(lab,[push(degrees,newtons,seconds)]);
    standing(r);
    assert(r.walking.continuous);
  });
}

// Le centre de pression est mesuré dans le repère du pied, en mm.
// Il doit parcourir la semelle même si celle-ci glisse très peu.
for(const [degrees,sign] of [[0,1],[180,-1]]){
  test('Dérouler les deux pieds dans le sens de la marche à '+degrees+'°',()=>{
    const observer=new SlipMeter(4000);
    const [r]=simulate(lab,[{...push(degrees,35,5),observer}]);
    standing(r);
    assert(r.walking.continuous);
    for(const foot of Object.values(observer.result().feet)){
      const stances=foot.stances.filter(s=>s.contact>400&&s.end<4000&&s.end-s.loaded>=80);
      assert(stances.length>=3);
      for(const s of stances)assert(sign*(s.lastX-s.firstX)>100,JSON.stringify(s));
    }
  });
}

// Repères arrondis par défaut sur 78f37a6. Mesurer à l'instant où le
// contact reprend, y compris la rotation de la semelle avant la pose.
for(const [degrees,lead,speed,early,peak] of [[152,10,940,8.57,27.62],[208,7,800,7.66,28.45]]){
  test('Ralentir la semelle avant le premier contact à '+degrees+'°',()=>{
    const observer=new SlipMeter(4000);
    const [r]=simulate(lab,[{...push(degrees,45,5),sustained:true,observer}]);
    standing(r);
    assert(r.walking.continuous&&r.steps[0].foot===lead);
    const s=observer.result(),first=s.feet[lead].stances.find(f=>f.contact>0);
    assert.equal(first.contact,Math.round(800*r.steps[0].touch));
    assert(first.end-first.loaded>=80);
    assert(first.approachMMs>0&&first.approachMMs<speed,JSON.stringify(first));
    assert(first.earlyMM<early&&s.score<peak,JSON.stringify({first,peak:s.score}));
    assert.equal(s.solver.unavailable,0);
  });
}

// Une brève séparation après le premier contact peut faire disparaître
// le premier pas des verdicts sans interrompre le reste de la marche.
// Vérifier le porteur, la garde et la reprise de charge des deux pas
// avec les mêmes critères que pour la marche complète.
for(const [degrees,newtons,lead] of [
  [97,35,10],[55,45,10],[285,45,7],[213,45,7],[214,45,7],
  // Rebond sur la pointe, puis difficulté à recharger la jambe opposée
  // après une grande ouverture latérale.
  [161,45,10],[163,45,10],[164,45,10],[68,45,10],[69,45,10],[72,45,10],
]){
  test('Charger les deux premiers appuis à '+degrees+'° sous '+newtons+' N',()=>{
    const [r]=simulate(lab,[push(degrees,newtons,5)]);
    standing(r);
    assert(r.walking.continuous);
    const [first,second]=r.steps;
    assert.deepEqual([first.foot,second.foot],[lead,17-lead]);
    assert(first.lift<.1&&first.loaded<second.lift&&second.lift<.85);
  });
}

test('Préparer la réception dès le vol initial sous une poussée maintenue',t=>{
  for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const {p,controller}=live(t);
    const start=controller.state.com;
    p.push={body:1,held:true,remaining:4.5-p.dt/2,force:[45*x,45*y,0]};
    for(let i=0;i<4.5/p.dt;i++)controller.step();
    const [cx,cy]=controller.state.com;
    assert(x*(cx-start[0])+y*(cy-start[1])>.20&&controller.stepsTaken>=4);
    let quiet=0;
    for(let i=0;i<4/p.dt;i++){
      controller.step();
      const l=p.reactions.normalLoads;
      quiet=l[7]>30&&l[10]>30&&Math.hypot(...controller.state.velocity)<.03 ? quiet+1 : 0;
    }
    assert(quiet*p.dt>=1);
    assert.equal(controller.falls,0);
    assert.equal(p.resets,1);
  }
});

test('Pendant une impulsion oblique, conserver une semelle en charge au premier pas',()=>{
  for(const degrees of [38,39,66,69]){
    const [r]=simulate(lab,[push(degrees)],37);
    standing(r);
    // L’observateur exige un appui opposé supérieur à 1 N sur chaque
    // intervalle de vol. Un pas de retour seul ne suffit pas.
    assert(r.steps[0]?.lift<.1&&r.steps[0].advance>.02,JSON.stringify(r.steps));
  }
});

test('Sous un effort léger, raccourcir les pas sans interrompre la marche',t=>{
  function forward(force){
    const [r]=simulate(lab,[push(0,force,5)]);
    standing(r);
    assert(r.walking.continuous);
    return r.walking.release.com;
  }
  const light=forward(5),firm=forward(25);
  t.diagnostic('Avance sous 5 et 25 N en cinq secondes, '+light.toFixed(3)+' et '+firm.toFixed(3)+' m');
  assert(firm>light+.15);
});

test('Sous une longue impulsion latérale, garder le porteur au sol pour ramener le pied libre',t=>{
  for(const [start,sign,lead] of [[4.5,1,10],[9,-1,7]]){
    const {p,controller}=live(t);
    for(let i=0;i<start/p.dt;i++)controller.step();
    const before=p.reactions.normalLoads;
    assert(before[lead]>before[17-lead]);
    p.push={body:1,held:false,remaining:.2-p.dt/2,force:[0,sign*100,0]};
    const lifts=[];
    let quiet=0;
    for(let i=0;i<4.2/p.dt;i++){
      controller.step();
      const l=p.reactions.normalLoads;
      for(const id of [7,10]){
        if(sole(p,id)>.008&&(l[id]??0)<1&&lifts.at(-1)!==id)lifts.push(id);
      }
      quiet=l[7]>30&&l[10]>30&&Math.hypot(...controller.state.velocity)<.03 ? quiet+1 : 0;
    }
    assert.equal(controller.falls,0);
    assert(quiet*p.dt>=1);
    assert.deepEqual(lifts.slice(0,2),[lead,17-lead]);
  }
});

// Enregistrer une marche ininterrompue, puis la rejouer avec trois lâchers.
// Le moteur connaît la durée de la force. Aucune commande ne peut anticiper
// l’intervalle où cette force disparaîtra.
test('Lâcher juste avant la correction, en vol et après le retour de la charge',t=>{
  const reference=[],active=[];
  const hz=800;
  function run(ticks,record){
    let matched=0,checked=false;
    class Observe extends lab.Controller {
      step(inspect){
        super.step(inspect);
        const i=this.p.steps-2*hz-1;
        if(i<0||i>ticks)return;
        if(!record&&i===ticks){
          assert(!this.memory.swing?.approach);
          checked=true;
          return;
        }
        const {qpos,qvel,ctrl}=this.p.data;
        const state=[...qpos,...qvel,...ctrl];
        if(record){
          reference.push(state);
          const s=this.memory.swing;
          active.push({foot:s?.approach?s.id:0,loads:this.p.reactions.normalLoads});
        }else{
          assert.deepEqual(state,reference[i]);
          matched++;
        }
      }
    }
    const [r]=simulate({...lab,Controller:Observe},[push(0,35,ticks/hz)]);
    standing(r);
    assert(r.walking.continuous);
    if(!record)assert(checked&&matched===ticks);
  }
  run(6*hz,true);
  const start=active.findIndex(({foot},i)=>i>=4*hz&&foot&&!active[i-1].foot);
  assert(start>4*hz);
  const id=active[start].foot;
  const touch=active.findIndex(({loads},i)=>i>start&&loads[id]>30);
  const during=Math.floor((start+touch)/2);
  assert(touch>start+2&&active[during].foot===id);
  const releases=[start,during,touch+2];
  t.diagnostic('Lâchers à '+releases.map(n=>n/hz).join(', ')+' s');
  for(const n of releases)run(n,false);
});

test('Lâcher dans le dernier centimètre interrompt le freinage de la semelle dès le même intervalle',t=>{
  const degrees=152,angle=degrees*Math.PI/180;
  const run=ticks=>{
    const {p,controller:c}=live(t);
    for(let i=0;i<1600;i++)c.step();
    const drive=c.drive,solve=drive.solve.bind(drive);
    const active=[],states=[];
    drive.solve=ref=>{
      if(ref.touch){
        assert(p.push&&ref.walking&&!ref.stop&&ref.nominal);
        assert.equal(p.reactions.normalLoads[ref.free]??0,0);
        assert(Math.abs(ref.touch[2]-sole(p,ref.free))<1e-10&&ref.touch[2]<.01);
        active.push(p.steps-1600);
      }
      return solve(ref);
    };
    p.push={body:1,held:true,remaining:(ticks-.5)*p.dt,force:[45*Math.cos(angle),45*Math.sin(angle),0]};
    for(let i=0;i<220;i++){
      c.step();
      states.push([...p.data.qpos,...p.data.qvel,...p.data.ctrl]);
      if(i>=ticks)assert(!c.memory.swing?.approach);
    }
    return {active,states};
  };
  const full=run(400);
  assert(full.active.length>=3);
  const release=full.active[Math.floor(full.active.length/2)],cut=run(release);
  assert.deepEqual(cut.active,full.active.filter(i=>i<release));
  assert.deepEqual(cut.states.slice(0,release),full.states.slice(0,release));
  assert.notDeepEqual(cut.states[release],full.states[release]);
});

for(const late of [false,true]){
  test('Reprendre la consigne initiale à la même intégration si le solveur refuse '+
    (late?'le freinage de la semelle':'le raccord'),t=>{
    const {p,controller}=live(t);
    for(let i=0;i<2/p.dt;i++)controller.step();
    const drive=controller.drive,solve=drive.solve.bind(drive);
    let rejected,accepted=false,step;
    drive.solve=ref=>{
      if(!rejected&&ref.nominal&&(!late||ref.touch)){
        rejected=ref.nominal;
        step=p.steps;
        return false;
      }
      if(rejected){
        assert.equal(p.steps,step);
        assert.deepEqual([ref.desired,ref.speed,ref.acc],rejected);
        assert(!ref.touch);
        accepted=solve(ref);
        return accepted;
      }
      return solve(ref);
    };
    const angle=152*Math.PI/180;
    const force=late?[45*Math.cos(angle),45*Math.sin(angle),0]:[35,0,0];
    p.push={body:1,held:true,remaining:2,force};
    for(let i=0;i<400&&!rejected;i++)controller.step();
    assert(rejected&&accepted&&p.balance.retried);
    assert.equal(controller.memory.swing.approach,null);
    assert.equal(p.steps,step+1);
    assert.equal(p.resets,1);
  });
}
