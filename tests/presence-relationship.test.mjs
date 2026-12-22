import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {PresenceMemory,memoryKey} from '../web/dist/presence-memory.js';
import {PresenceBalance} from '../web/dist/presence-behavior.js';
import {PresenceActivities} from '../web/dist/presence-activities.js';
import {guide} from '../web/dist/presence-guide.js';
import {catalogue} from '../web/dist/presence-catalog.js';
import {responseWeight} from '../web/dist/presence-relationship.js';
import {Physics} from '../web/dist/engine.js';
import {bodyXML,compact} from '../web/dist/compact.js';
import {startWaiting} from '../web/dist/waiting.js';
import {reuseViews} from '../web/dist/wasm-views.js';

function home(){
  let store=null,clock=1700000000000;
  const local={
    getItem:key=>{assert.equal(key,memoryKey);return store},
    setItem:(key,raw)=>{assert.equal(key,memoryKey);store=raw},
    removeItem:()=>store=null
  };
  return {
    open:()=>new PresenceMemory({storage:()=>local,now:()=>clock}),
    advance:s=>clock+=s*1000,
    get raw(){return store},set raw(value){store=value}
  };
}

function play(life){
  const c={life,time:0},games=new PresenceActivities(c);
  function show(key,duration=.42){
    for(const k of key){
      c.time+=1.65;
      const body=k==='c'?2:k.toLowerCase()==='g'?16:13;
      const g={body,kind:body===2?'head':'hand',impulse:.25,peak:5,duration};
      if(k==='D'||k==='G')Object.assign(g,{lift:.12,arm:[-.32,-.41,-.8],moved:true});
      if(k==='!')g.impulse=0;
      games.begin(g);
      games.contact(g);
    }
  }
  return {show,games};
}

test('Jeu libre · reconnaître deux à quatre signes indépendants, jusque dans une autre visite',()=>{
  for(const key of ['gc','dGg','cgDd']){
    const h=home(),one=h.open();
    play(one).show(key);
    assert(!one.ritual);
    one.save();
    const two=h.open();
    play(two).show(key);
    assert.equal(two.ritual.key,key);
    assert.equal(two.ritual.seen,2);
    assert.equal(two.ritual.reunions,0);
    assert(!two.familiarity.greeting);
    assert(!two.routines.length);
    two.save();
    assert.deepEqual(h.open().ritual,two.ritual);
  }
  const life=home().open(),{show,games}=play(life);
  show('dgdgd');
  assert(!life.relationship.rituals.some(t=>t.key==='dgd'));
  games.breakSequence();
  show('c!gc!g');
  assert(!life.relationship.rituals.some(t=>t.key==='cg'));
  assert.equal(life.relationship.samples,9);
});

test('Choix · les refus, le rythme et la douceur influencent ses gestes et survivent à la pause',()=>{
  const h=home(),life=h.open();
  const original=life.hesitation;
  for(let i=0;i<8;i++){
    life.remember('stroke');
    h.advance(45);
  }
  assert(life.hesitation<original);
  const confidence=life.relationship.confidence;
  life.remember('startle');
  assert(life.relationship.confidence<confidence&&life.wary);
  life.remember('stroke',{soothing:true});
  assert(!life.wary);
  play(life).show('dgdgdg',.15);
  assert(life.pace<.88);
  play(life).show('gdgdgd',1.25);
  assert(life.pace>1.17);
  for(const reply of ['ignored','declined'])life.remember('answer',{id:'double',reply});
  const quiet=life.relationship.quiet;
  assert(quiet>=60&&responseWeight(life.relationship,'double')<1);
  life.save(true);
  h.advance(90*86400);
  const paused=h.open();
  assert.equal(paused.relationship.quiet,quiet);
  assert.equal(paused.pace,life.pace);
  assert(!play(paused).games.reunion);
  paused.save();
  h.advance(365*86400);
  const later=h.open();
  assert.equal(later.relationship.quiet,0);
  assert.equal(later.relationship.confidence,life.relationship.confidence);
  assert(later.traits.trust>.46);
  assert.equal(later.relationship.responses.double.ignored,1);
});

test('Carnet · premières fois et records au-delà des douze lignes, synchronisation et oubli',()=>{
  const h=home(),life=h.open();
  life.remember('activity',{id:'rhythm',success:true,score:3});
  const first=life.relationship.records.rhythm.first;
  h.advance(70);
  life.remember('activity',{id:'rhythm',success:true,score:6});
  for(const id of catalogue.keys()){
    life.remember('activity',{id,success:true});
    life.remember('answer',{id,reply:'accepted'});
  }
  life.remember('walk',{body:13,steps:8});
  for(let i=0;i<21;i++){
    life.remember('palm',{body:i%2?13:16});
    h.advance(40);
  }
  play(life).show('cdgcdg');
  life.save();
  const other=h.open();
  assert(other.ritual);
  assert.equal(other.relationship.records.walk.best,8);
  assert.equal(other.relationship.records.rhythm.first,first);
  assert.equal(other.relationship.records.rhythm.best,6);
  assert(!other.moments.some(m=>m.kind==='walk'));
  assert(!other.achievements.some(m=>m.id==='rhythm'));
  life.remember('answer',{id:'double',reply:'declined'});
  play(other).show('dGcGdGcG');
  other.save();
  assert.equal(life.save(),'updated');
  assert.equal(other.sync(),'updated');
  assert.deepEqual(life.relationship,other.relationship);
  assert(life.relationship.rituals.some(t=>t.key==='dGcG'));
  assert(h.raw.length<24576);
  const old=JSON.parse(h.raw);
  old.relationship.rituals.push(null,{key:'xx',seen:5});
  old.relationship.pace=-1;
  old.relationship.records.unknown={first:0,at:1,best:9};
  h.raw=JSON.stringify(old);
  const clean=h.open();
  assert.equal(clean.pace,1);
  assert(!clean.relationship.records.unknown);
  assert.deepEqual(clean.relationship.rituals,life.relationship.rituals);
  assert(life.forget());
  assert.equal(other.sync(),'erased');
  other.save();
  assert.equal(h.raw,null);
  assert.deepEqual(other.relationship,h.open().relationship);
});

test('Oubli · un stockage en lecture seule ne restaure pas la relation dans la page',()=>{
  const h=home(),one=h.open();
  play(one).show('cgcg');
  one.save();
  const life=new PresenceMemory({storage:()=>({
    getItem:()=>h.raw,removeItem(){throw Error('refus')},setItem(){throw Error('refus')}
  })});
  assert(life.ritual);
  assert(!life.forget());
  life.save();
  life.sync();
  assert(!life.ritual&&!life.persistent);
  life.remember('palm',{body:16});
  life.save();
  assert(!life.ritual&&life.moments.length===1);
});

test('Souvenirs · le carnet explique la découverte, le premier succès et le record',async t=>{
  const {JSDOM}=await import('jsdom');
  const {window}=new JSDOM('<dialog id="notebook"><div id="families"></div><div id="catalogue"></div></dialog>'+
    '<button id="leave-game"></button><div id="shared"></div>');
  const before=globalThis.document;
  globalThis.document=window.document;
  t.after(()=>{
    if(before)globalThis.document=before;
    else delete globalThis.document;
    window.close();
  });
  const h=home(),life=h.open();
  play(life).show('cgcg');
  const book=guide({});
  life.remember('activity',{id:'rhythm',success:true,score:3});
  h.advance(24*3600);
  life.remember('activity',{id:'rhythm',success:true,score:6});
  book.memories(life);
  const album=window.document.querySelector('#shared');
  assert.match(album.textContent,/Caresse sur la tête → Paume · gauche/);
  assert.match(album.textContent,/Si je commence, tu la finis/);
  assert.match(album.querySelector('.keepsakes').textContent,/première fois.+6 tapes en rythme/);
  life.forget();
  book.memories(life);
  assert.equal(album.textContent,'');
});

test('Compact · salut spontané mesuré, interrompu, ignoré ou terminé au retour',async()=>{
  const h=home(),{mj,xml,assets}=await balanceLab();
  const cam={u:[Math.sin(.52),Math.cos(.52),0],back:[.855,-.49,.16]};
  function visit(run){
    const life=h.open(),p=reuseViews(new Physics(mj,bodyXML(xml,'compact')));
    p.morphology=compact;
    p.setMode('balance');
    const c=new PresenceBalance(p,{intent:'auto',assets},life,()=>.42);
    function step(seconds,until){
      for(let i=0;i<Math.round(800*seconds);i++){
        c.step();
        if(until?.())break;
      }
    }
    function touch(body,cancel=false){
      c.contact.begin(body===2?'head':'hand',body,cam);
      step(body===2?.62:.14);
      assert(c.contact.current.impulse>.04);
      c.contact.end(cancel);
      step(.2);
    }
    try{
      startWaiting(c,{wristRaised:false});
      if(life.arrival)c.beginActivity(life.arrival);
      step(1.3);
      run({life,c,step,touch});
      assert(!p.fallen);
    }finally{c.dispose();p.dispose()}
  }
  visit(({touch,life})=>{
    touch(2);touch(16,true);
    assert.equal(life.relationship.samples,1);
    touch(2);touch(16);
    assert(!life.ritual);
    touch(2);touch(16);
    assert.equal(life.ritual.key,'cg');
    life.save();
  });
  const learned=h.raw;
  for(const outcome of ['interrupted','ignored','wrong','completed']){
    h.raw=learned;
    visit(({touch,c,life,step})=>{
      const game=()=>c.activities.current;
      step(2,()=>game()?.state==='demonstration');
      assert.equal(game()?.automatic,true);
      assert.equal(game().player.signs.length,1);
      if(outcome==='interrupted')touch(13);
      else{
        step(6,()=>game()?.state==='response');
        assert.equal(game().expected?.body,16,game().hint);
        if(outcome==='ignored')step(12.1);
        else touch(outcome==='wrong'?13:16);
      }
      const success=outcome==='completed';
      assert.equal(game()?.state==='completed',success);
      assert.equal(life.ritual.reunions,Number(success));
      assert.equal(!!life.relationship.records.reunion,success);
      assert.equal(!!life.familiarity.greeting?.successes,success);
      assert.equal(life.relationship.samples,5);
      if(outcome==='ignored')assert.equal(life.relationship.responses.greeting.ignored,1);
      life.save();
      assert.equal(h.open().ritual.reunions,Number(success));
    });
  }
});
