// npm run test:terrain
// Les vérifications portent sur la trajectoire intégrée et les contacts résolus.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Balance} from '../web/dist/balance.js';
import {PullDrive} from '../web/dist/pull-gait.js';
import {PadDrive} from '../web/dist/push-pad.js';
import {origin,sole} from '../web/dist/recovery.js';
import {makeTerrain,terrainClearance,terrainXML} from '../web/dist/terrain.js';

const mj=await load(),xml=readFileSync('web/dist/humanoid.xml','utf8');
const feet=[7,10],hz=800;
const pad={force:35},walk={pull:.24},run={pull:.50};
const name=gesture=>gesture.force?'disque '+gesture.force+' N':'traction '+gesture.pull*100+' cm';

// Projeter les deux axes de capsules mesurés dans le monde, rotation comprise.
function ends({model:m,data:d},id){
  let heel=Infinity,toe=-Infinity,radius=0;
  for(let i=m.body_geomadr[id];i<m.body_geomadr[id]+m.body_geomnum[id];i++){
    const dx=Math.abs(d.geom_xmat[9*i+2])*m.geom_size[3*i+1],x=d.geom_xpos[3*i];
    heel=Math.min(heel,x-dx);
    toe=Math.max(toe,x+dx);
    radius=Math.max(radius,m.geom_size[3*i]);
  }
  return {heel,toe,radius};
}

function trial(terrain,{force,pull,hand=16,degrees=0},duration,{observe,rest=2,excess=false,pause}={}){
  const p=new Physics(mj,terrainXML(xml,terrain)),{data:d,model:m}=p;
  p.terrain=terrain;
  p.setMode('balance');
  const c=new Balance(p),drive=new PadDrive(),q=new mj.DoubleBuffer(m.nq);
  const angle=degrees*Math.PI/180,dx=Math.cos(angle),dy=Math.sin(angle);
  const result={peakTilt:0,knees:[0,0],flight:0,impact:0};
  const knees=p.joints.filter(j=>j.name.endsWith('knee'));
  let grip,air=0;
  function inspect(){
    const contacts=d.contact;
    try{
      for(let j=0;j<d.ncon;j++){
        const contact=contacts.get(j);
        try{
          const geom=[contact.geom1,contact.geom2].find(i=>m.geom_bodyid[i]===0);
          if(!geom)continue;
          mj.mj_contactForce(m,d,j,p.contactBuffer);
          const load=p.contactBuffer.GetView()[0];
          if(terrain.id==='hurdles'||Math.abs(contact.frame[2])<.9)
            result.impact=Math.max(result.impact,load);
        }finally{contact.delete()}
      }
    }finally{contacts.delete()}
  }
  try{
    assert.deepEqual([...m.opt.gravity],[0,0,-9.81]);
    for(let i=-2*hz;i<(duration+rest)*hz;i++){
      if(i===0||i===pause?.[1]*hz){
        if(force)drive.set([force*dx,force*dy,0]);
        else{
          const point=p.worldPoint(hand,[0,0,0]);
          p.beginGrab(hand,point);
          grip=new PullDrive(p,point);
          grip.point=[point[0]+pull*dx,point[1]+pull*dy,point[2]];
        }
      }
      if(i===duration*hz||i===pause?.[0]*hz){p.release();drive.set(null)}
      if(p.grab)grip.step(p);
      if(force)p.push=drive.step(p);
      q.GetView().set(d.qpos);
      c.step(i>=0&&terrain.blocks.length?inspect:null);
      if(i<0)continue;
      // Une seule intégration, aucun moteur sur la base et aucun effort auxiliaire.
      mj.mj_integratePos(m,q,d.qvel,p.dt);
      assert(d.qpos.every((x,j)=>Math.abs(x-q.GetView()[j])<1e-12));
      assert(d.ctrl.every(u=>Math.abs(u)<=1)&&d.qfrc_applied.every(x=>x===0));
      assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
      assert(d.xfrc_applied.every((x,j)=>p.grab?x===0||Math.floor(j/6)===hand:x===(p.push?.force[j-6]??0)));
      if(excess&&p.fallen)break;
      assert(!p.fallen,'Chute à '+i/hz+' s');
      assert.notEqual(c.state.phase,'Appui indisponible');
      const loads=p.reactions.normalLoads;
      air=feet.every(id=>!(loads[id]>1))?air+1:0;
      if(air===.02*hz&&c.state.com[0]<2)result.flight++;
      result.peakTilt=Math.max(result.peakTilt,p.balance.tilt);
      for(const [j,knee] of knees.entries())
        result.knees[j]=Math.max(result.knees[j],-d.qpos[knee.q]);
      observe?.(p,c.state,i/hz);
    }
    assert.equal(p.resets,1);
    if(!excess){
      assert(result.peakTilt<.50,'Inclinaison excessive du tronc');
      assert(result.impact<1,'Collision avec une haie ou une contremarche '+result.impact+' N');
      if(rest>=2){
        assert(Math.hypot(...c.state.velocity)<.08,'Arrêt instable');
        for(const id of feet)assert(p.reactions.normalLoads[id]>40,'Pied délesté après arrêt');
      }
    }
    return {...result,com:c.state.com,fallen:p.fallen,feet:feet.map(id=>origin(p,id))};
  }finally{q.delete();c.dispose();p.dispose()}
}

// MuJoCo WASM 3.17.0, révision ad5ef04. Toutes les positions, vitesses
// et commandes à 800 Hz, du début du geste à une seconde après le lâcher.
for(const [gesture,seconds,reference] of [
  [pad,4,'7786da079320b7999a6454bed3d2f24b37e340996b1a22f963dc2d2684d90e2b'],
  [walk,3,'510a30c4851c6854489758005890c0d033a0bf8636064eb3da7937cfd1b83993'],
  [run,3,'8daeab82fd5780726334e1d6d3d0b3739c9dd8e398c8d2216eb4e464e5468724']
])test('Sol plat inchangé · '+name(gesture),()=>{
  const hash=createHash('sha256');
  trial(makeTerrain(),gesture,seconds,{rest:1,observe({data:d}){
    for(const a of [d.qpos,d.qvel,d.ctrl])hash.update(a);
  }});
  assert.equal(hash.digest('hex'),reference);
});

function hurdles(gesture,height,seconds,offset=0){
  const terrain=makeTerrain('hurdles',height);
  for(const block of terrain.blocks)block.x+=offset;
  const gaps=feet.map(()=>terrain.blocks.map(()=>Infinity));
  const result=trial(terrain,gesture,seconds,{observe(p){
    const {model:m,data:d}=p;
    for(const [j,id] of feet.entries()){
      const {heel,toe,radius}=ends(p,id);
      for(const [i,b] of terrain.blocks.entries()){
        if(toe+radius<b.x-b.length/2||heel-radius>b.x+b.length/2)continue;
        if(gaps[j][i]===Infinity)assert(sole(p,id)>b.z,'Levée trop tardive devant la haie '+(i+1));
        // Pendant tout le passage, de la pointe au talon. Exclure un détour.
        assert(Math.abs(d.xpos[3*id+1]-b.y)<b.width/2-.07);
        for(let g=m.body_geomadr[id];g<m.body_geomadr[id]+m.body_geomnum[id];g++){
          const gap=mj.mj_geomDistance(m,d,g,1+i,1,null);
          gaps[j][i]=Math.min(gaps[j][i],gap);
        }
      }
    }
  }});
  for(const gap of gaps.flat())assert(Number.isFinite(gap)&&gap>.008,'Garde minimale '+gap+' m');
  const last=terrain.blocks.at(-1);
  for(const [x] of result.feet)assert(x>last.x+last.length/2+.1);
  return result;
}

for(const gesture of [pad,walk,run]){
  test('Les deux pieds franchissent les trois haies de 10 cm · '+name(gesture),()=>{
    const result=hurdles(gesture,10,gesture===run?4.5:6);
    for(const angle of result.knees)assert(angle>1,'Flexion insuffisante '+angle);
    if(gesture===run)assert(result.flight>=2,'Pas de suspension pendant le parcours');
    if(gesture===pad){
      const low=hurdles(gesture,5,6);
      for(const [j,knee] of result.knees.entries())assert(knee>low.knees[j]+.05);
    }
  });

  test('Cinq marches de 5 cm puis arrêt en haut · '+name(gesture),()=>{
    const stairs=makeTerrain('stairs',5),levels=new Map();
    const result=trial(stairs,gesture,5,{observe(p,state){
      const loads=p.reactions.normalLoads;
      for(const id of feet){
        if(!(loads[id]>70))continue;
        const [x]=origin(p,id);
        const step=stairs.blocks.find(b=>Math.abs(x-b.x)<b.length/2);
        if(!step)continue;
        const {heel,toe}=ends(p,id);
        assert(heel>step.x-step.length/2+.01&&toe<step.x+step.length/2-.01,'Pied à cheval sur le bord');
        assert(Math.abs(sole(p,id)-step.z)<.006);
        if(!levels.has(step))levels.set(step,{id,z:state.com[2],ticks:0});
        levels.get(step).ticks++;
      }
    }});
    assert.deepEqual([...levels.keys()],stairs.blocks);
    let previous;
    for(const level of levels.values()){
      assert(level.ticks>.1*hz);
      if(previous){
        assert.notEqual(level.id,previous.id);
        assert(level.z-previous.z>.015&&level.z-previous.z<.09);
      }
      previous=level;
    }
    for(const [x,,z] of result.feet)assert(x>1.68&&x<1.78&&Math.abs(z-.277)<.005);
    assert(Math.abs(result.com[2]-1.06)<.03);
  });
}

test('Une traction de la main droite franchit les haies décalées de 10 cm',()=>{
  hurdles({...walk,hand:13},10,6,.10);
});

test('Une faible poussée permet de préparer le franchissement des trois haies',()=>{
  hurdles({force:8},10,6);
});

test('Une traction oblique garde la suspension de la course pendant le franchissement',()=>{
  const result=hurdles({...run,degrees:-27.5},10,5);
  assert(result.flight>=2);
});

test('Une poussée oblique garde la semelle sur le parcours',()=>{
  const gesture={force:45,degrees:15};
  hurdles(gesture,10,6);
  const stairs=makeTerrain('stairs'),last=stairs.blocks.at(-1);
  const result=trial(stairs,gesture,5);
  for(const [x,y,z] of result.feet){
    assert(Math.abs(x-last.x)<.09&&Math.abs(y-last.y)<last.width/2-.07);
    assert(Math.abs(z-last.z-.027)<.005);
  }
});

for(const angle of [4,-4])for(const gesture of [pad,walk,run]){
  test('Appuis sur la pente de '+angle+'° · '+name(gesture),()=>{
    const slope=makeTerrain('slope',angle),radians=angle*Math.PI/180;
    const landings=[[],[]],unloaded=[0,0];
    const result=trial(slope,gesture,gesture===pad?7:4,{observe(p){
      for(const [j,id] of feet.entries()){
        const force=p.reactions.normalLoads[id]??0;
        if(force<1)unloaded[j]++;
        if(force<50||!unloaded[j])continue;
        if(unloaded[j]>.06*hz){
          const pitch=Math.asin(p.data.xmat[9*id+6]);
          assert(Math.abs(terrainClearance(p,id))<.006);
          landings[j].push(pitch);
        }
        unloaded[j]=0;
      }
    }});
    for(const pitches of landings){
      assert(pitches.length>=3);
      const errors=pitches.map(x=>Math.abs(x-radians)).sort((a,b)=>a-b);
      assert(errors[Math.floor(errors.length/2)]<.035,'Angles de pose '+pitches);
    }
    const [x,,z]=result.com;
    assert(x>1&&x<1.48);
    assert(Math.abs(z-x*Math.tan(radians)-.81)<.02);
    if(angle>0&&gesture===pad)assert(result.knees.every(k=>k>.73));
  });
}

for(const [gesture,stop,index] of [[pad,2,1],[{force:45},1,0]]){
  test('Lâcher à cheval sur une haie, rapprocher les pieds et repartir · '+name(gesture),()=>{
    const terrain=makeTerrain('hurdles'),bar=terrain.blocks[index];
    let across=false,joined=false;
    const result=trial(terrain,gesture,stop+6,{pause:[stop,stop+2],observe(p,state,time){
      if(time<stop||time>=stop+2||!feet.every(id=>p.reactions.normalLoads[id]>40))return;
      const [a,b]=feet.map(id=>origin(p,id)[0]).sort((a,b)=>a-b);
      if(a<bar.x-.17&&b>bar.x+.13)across=true;
      if(across&&a>bar.x+.13&&b-a<.08)joined=true;
    }});
    assert(across&&joined);
    assert(result.feet.every(([x])=>x>2.1));
  });
}

test('La marche reprend après un arrêt sur le palier intermédiaire',()=>{
  let stopped=false;
  const result=trial(makeTerrain('stairs'),walk,8,{pause:[2,4],observe(p,state,time){
    if(time>3&&time<4&&Math.hypot(...state.velocity)<.05&&
       feet.every(id=>p.reactions.normalLoads[id]>40&&Math.abs(sole(p,id)-.15)<.006))stopped=true;
  }});
  assert(stopped);
  assert(result.feet.every(([,,z])=>Math.abs(z-.277)<.005));
});

for(const gesture of [pad,run])test('Une haie de 24 cm oppose une réaction réelle à la jambe · '+name(gesture),()=>{
  const result=trial(makeTerrain('hurdles',24),gesture,2,{excess:true,rest:0});
  assert(result.impact>10);
  assert(result.fallen||result.com[0]<.45);
});
