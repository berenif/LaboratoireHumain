import test from 'node:test';
import assert from 'node:assert/strict';
import {PresenceMemory,memoryKey} from '../web/dist/presence-memory.js';
import {propose} from '../web/dist/presence-activities.js';
import {confidence} from '../web/dist/presence-experience.js';
import {five,lift,palm} from '../web/dist/presence-activity.js';
import {catalogue} from '../web/dist/presence-catalog.js';

function local(){
  let raw=null,now=1700000000000;
  const store={
    getItem(key){assert.equal(key,memoryKey);return raw},
    setItem(key,value){assert.equal(key,memoryKey);raw=value},
    removeItem(key){assert.equal(key,memoryKey);raw=null}
  };
  return {
    read:()=>JSON.parse(raw),write:data=>raw=JSON.stringify(data),size:()=>raw?.length,
    open:()=>new PresenceMemory({storage:()=>store,now:()=>now}),
    advance:seconds=>now+=seconds*1000
  };
}
const complete=(life,id,signs)=>life.remember('activity',{id,success:true,signs,score:signs?.length});
const choose=(life,n=.42,ritual=false)=>propose(life,()=>n,ritual);

test('Souvenirs · rouvrir une sauvegarde v1, ajouter une suite et garder les trois gestes et les douze rencontres',()=>{
  const home=local(),life=home.open();
  for(let i=0;i<9;i++){
    life.remember(i%2?'palm':'handshake',{body:i%3?13:16});
    home.advance(35);
  }
  for(const entry of [lift(13),lift(16),{...lift(13),arm:[-.08,-.28,-.35]}]){
    const {arm,body,tempo}=entry;
    life.remember('lift',{body,arm,tempo});
    home.advance(35);
  }
  life.save();
  const old=home.read();
  for(const key of ['routines','recent','achievements','proposals','familiarity'])delete old[key];
  home.write(old);
  const loaded=home.open();
  assert.equal(loaded.repertoire.length,3);
  assert.equal(loaded.moments.length,12);
  assert.deepEqual(loaded.moments,old.moments);
  assert.deepEqual(loaded.routines,[]);
  const signs=[lift(13),palm(16),five(13)];
  complete(loaded,'secret',signs);
  complete(loaded,'secret',signs);
  loaded.save();
  home.advance(86400);
  const again=home.open();
  assert.equal(again.routines.length,1);
  assert.deepEqual(again.routines[0].signs,signs);
  assert.equal(again.routines[0].successes,2);
  assert.equal(again.familiarity.secret.successes,2);
  assert.deepEqual(again.repertoire.map(s=>s.arm),loaded.repertoire.map(s=>s.arm));
  assert.deepEqual(again.moments,old.moments);
});

test('Souvenirs · nettoyage indépendant, données bornées, synchronisation et oubli dans deux onglets',()=>{
  const home=local(),life=home.open();
  life.remember('stroke');
  for(const id of catalogue.keys()){
    complete(life,id);
    life.remember('proposal',{id});
  }
  for(let i=0;i<16;i++){
    const signs=Array.from({length:4},(_,j)=>lift(i&(1<<j)?13:16));
    complete(life,'teach',signs);
  }
  life.save();
  const data=home.read();
  assert(home.size()<24576);
  assert.equal(data.recent.length,8);
  assert.equal(data.proposals.length,3);
  assert.equal(data.achievements.length,8);
  assert.equal(data.routines.length,6);
  assert.equal(Object.keys(data.familiarity).length,catalogue.size);
  assert.deepEqual(home.open().routines,data.routines);
  data.routines[0].signs[0].arm=[500,0,0];
  data.routines[1].signs[1].body=0;
  data.routines[2].signs.length=1;
  data.routines[3].signs.push(palm(16));
  data.familiarity.duel.fatigue=8;
  data.familiarity.unknown=data.familiarity.pats;
  data.recent.unshift('constructor','__proto__');
  data.achievements[0].at=9e15;
  home.write(data);
  const first=home.open(),second=home.open();
  assert.equal(first.routines.length,2);
  assert.equal(first.moments[0].kind,'stroke');
  assert.equal(first.achievements.length,7);
  assert(first.recent.every(id=>catalogue.has(id)));
  assert(!first.familiarity.duel&&!first.familiarity.unknown);
  complete(first,'duel');
  complete(second,'secret',[palm(13),five(16)]);
  first.save();
  assert.equal(second.save(),'updated');
  assert.equal(first.sync(),'updated');
  assert.deepEqual(first.routines,second.routines);
  assert.equal(first.familiarity.duel.successes,1);
  assert(first.forget());
  assert.equal(second.sync(),'erased');
  second.save();
  assert.equal(home.read(),null);
  for(const page of [first,second,home.open()]){
    for(const key of ['moments','routines','favorites','proposals','recent','achievements','repertoire']){
      assert.equal(page[key].length,0);
    }
    assert.deepEqual(page.familiarity,{});
  }
});

test('Invitations · tenir compte de la prudence, de la fatigue, des habitudes et des trois dernières idées',()=>{
  const home=local(),life=home.open();
  for(let i=0;i<12;i++){
    const choice=choose(life);
    assert(!life.proposals.includes(choice));
    life.remember('proposal',{id:choice});
  }
  life.reset();
  for(let i=0;i<5;i++)complete(life,'rally');
  assert.equal(choose(life,.5,true),'rally');
  assert.equal(life.familiarity.rally.fatigue,1);
  const before=confidence(life,'rally');
  life.elapse(120);
  assert(life.familiarity.rally.fatigue<.14);
  assert(confidence(life,'rally')>before);
  life.traits.energy=.11;
  for(let i=0;i<100;i++)assert(['pats','greeting','double','practice'].includes(choose(life,i/100)));
  life.traits.energy=.9;
  life.remember('startle');
  for(let i=0;i<100;i++)assert(['reconcile','pats','shoulder'].includes(choose(life,i/100)));
  assert(!life.favorites.includes('reconcile'));
  life.remember('activity',{id:'reconcile',success:false});
  assert.equal(life.familiarity.reconcile.attempts,1);
  assert.equal(life.familiarity.reconcile.successes,0);
  assert(!life.recent.includes('reconcile'));
});

test('Souvenirs · une pause ne dissipe pas la fatigue, une vraie absence le permet',()=>{
  const home=local(),life=home.open();
  complete(life,'teach',[lift(16),palm(13)]);
  life.save(true);
  home.advance(7200);
  const paused=home.open();
  assert.deepEqual(paused.familiarity,life.familiarity);
  paused.save(false);
  home.advance(7200);
  const rested=home.open();
  assert(rested.familiarity.teach.fatigue<.001);
  assert.deepEqual(rested.routines,life.routines);
});
