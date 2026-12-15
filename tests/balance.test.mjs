// npm run build && node --test tests/balance.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceLab,simulate} from '../scripts/check-balance.mjs';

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
