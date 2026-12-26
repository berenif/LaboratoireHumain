// Parcours long facultatif avec le vrai modèle et le même contrôleur
// pendant toute la séance. Aucun raccourci dans l'intégration physique.
import test from 'node:test';
import assert from 'node:assert/strict';
import {camera,playroom} from './presence-fixture.mjs';
import {headTarget} from '../web/dist/presence-touch.js';

test('Cinq minutes · repos, échanges, rangements, annulations et caresses à 800 Hz',async t=>{
  let seed=307;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  await playroom(({c,p,life,step,contact,store})=>{
    const hands=new Set(),gestures=new Set();
    const pendant=structuredClone(c.ball);
    let attempt,credit,tries=0,returns=0,height=0,speed=0,normal=Infinity;
    function inspect(i){
      const {toy,gesture}=c;
      if(gesture)gestures.add(gesture.kind);
      if(c.attempt&&c.attempt!==attempt){
        attempt=c.attempt;
        tries++;
      }
      if(c.attempt?.result==='returned'&&credit!==c.attempt){
        credit=c.attempt;
        const {contact:hit,body}=credit;
        assert(hit?.body===body&&hit.depth>0&&hit.impulse>0);
        assert(credit.since<hit.at&&hit.at<c.time);
        if(toy.kind==='balloon')assert(hit.up>.006&&toy.velocity[2]>.115);
        else assert(Math.hypot(...hit.angular)>0);
        hands.add(body);
        returns++;
      }
      speed=Math.max(speed,toy.speed);
      if(toy.kind==='balloon')height=Math.max(height,toy.point[2]);
      if(toy.kind==='wobbler')normal=Math.min(normal,toy.support[2]);
      if(i%80===0){
        assert(!p.fallen&&p.data.qpos.every(Number.isFinite));
        assert(toy.point.every(Number.isFinite)&&!p.grab&&!p.lastForce);
        assert(!life.rally&&!life.achievements.length);
      }
    }
    for(const kind of ['balloon','wobbler']){
      c.selectToy(kind);
      step(120,inspect);
      assert.equal(c.toy.kind,kind);
      assert(!life.moments.length);
      if(c.activities.current)c.activities.clear();
      if(c.canRecall){c.recall();step(3,inspect)}
    }
    assert(gestures.has('firefly')&&gestures.has('company'));
    // Changer à tour de rôle d'objet et de patte, en interrompant de
    // temps en temps la prise. Le pendule ne doit jamais bouger.
    for(let n=0;n<16;n++){
      const balloon=n%2===0;
      c.selectToy(balloon?'balloon':'wobbler');
      const {toy}=c,base=n%4===3,point=base?toy.pivot:toy.point;
      contact.begin('toy',0,camera,.55,{base,point});
      const span=(point[1]<0?1:-1)*(balloon||base?1.49:.2+.51*random());
      const up=balloon?.91-point[2]+random()*.23:-.09;
      for(let i=1;i<=16;i++){
        contact.move(span*i/16,up*i/16);
        step(.036,inspect);
      }
      step(.14,inspect);
      contact.end(n%5===3);
      assert(!toy.target&&!toy.userForce);
      step(1.96,inspect);
      const side=n%4<2?-1:1;
      contact.begin('head',2,camera,.55,headTarget('cheek',side));
      for(let i=1;i<=32;i++){
        const target=headTarget('cheek',side,i/32);
        contact.move(target.point[1]-.317*side,target.point[2],target);
        step(.025,inspect);
      }
      contact.end();
      step(.62,inspect);
      assert(contact.field.count<=10);
      life.save(false,c.snapshot());
      assert(!/cheek|antenna|forehead|wobbler|balloon|reversals|brush/.test(store.getItem()));
      assert(life.moments.every(m=>m.kind==='stroke'));
      assert.deepEqual(structuredClone(c.ball),pendant);
    }
    assert(c.time>=300&&p.steps>=240000&&!c.falls);
    assert(height<1.6&&normal>0&&speed<5);
    assert(tries>returns&&returns>=3);
    assert.deepEqual(hands,new Set([13,16]));
    t.diagnostic(p.steps+' pas, '+returns+' réponses mesurées sur '+tries+' tentatives, '+
      'vitesse maximale '+speed.toFixed(2)+' m/s, appui du socle ≥ '+normal.toFixed(2)+' N');
  },random);
});
