import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {bodyXML,compact,CompactBalance} from '../web/dist/compact.js';
import {LiveRecorder} from '../web/dist/live-session.js';
import {startWaiting} from '../web/dist/waiting.js';
import {mannequin} from '../web/dist/mannequin.js';
import {humanSkins} from '../web/dist/human.js';
import {humanMaterial} from '../web/dist/human-material.js';
import {canvasHuman} from '../web/dist/human-canvas.js';
import {attachPointer} from '../web/dist/pointer.js';
import {projectTargets} from '../web/dist/presence-field.js';
import {hitTest} from '../web/dist/presence-interaction.js';
import {Vector3} from '../web/dist/vendor/three.module.min.js';
import {brushAt,brushLimit,StrokeField} from '../web/dist/companion-brush.js';
import {headTarget} from '../web/dist/presence-touch.js';

const {mj,xml,assets}=await balanceLab();
function standing(){
  const p=new Physics(mj,bodyXML(xml,compact.id));
  try{
    p.morphology=compact;
    startWaiting({p,memory:{}},{wristRaised:false});
    return new LiveRecorder().capture(p,'passive');
  }finally{p.dispose()}
}

const pose=(f,e={})=>mannequin({...f,expression:{...f.expression,interest:0,eyeContact:0,...e}});
const leaning={tilt:.23,joy:.22,liftEyes:.28};
const sleepy={open:.06,tired:1,comfort:.3,tilt:-.14,step:.63};

test('Pelage · sens, vitesse, voisinage, reprise et disparition sans dérive',()=>{
  const field=new StrokeField(),{point}=headTarget('forehead');
  const [x,y,z]=point;
  const stroke=(at,speed,sign)=>field.stroke({localized:true,region:'forehead',at,speed,
    previous:[x,y-.025*sign,z],point,direction:[0,sign,0],travel:.025});
  const work=new Vector3(),read=(t,p=point)=>brushAt(field.sample(t),...p,work).y;
  stroke(3,0,1);
  assert(!field.sample(3));
  stroke(3,.2,1);
  const slow=read(3),frozen=field.sample(3);
  assert(slow>.5&&read(3.4)>read(4.5)&&read(4.5)>read(4.99));
  assert.equal(read(3,headTarget('cheek',-1).point),0);
  stroke(3.03,1.9,-1);
  assert(read(3.03)<-slow);
  assert.equal(brushAt(frozen,x,y,z,work).y,slow);
  for(let i=0;i<10000;i++){
    const sign=i%2?1:-1,t=4+i*.06;
    stroke(t,1.7,sign);
    assert(Math.abs(read(t)-sign)<1e-12);
  }
  assert.equal(field.slots.length,brushLimit);
  assert.equal(field.sample(604).count,1); // même emplacement, sens remplacé
  for(let i=0;i<200;i++){
    const tip=headTarget('cheek',i%2?1:-1).point;
    field.stroke({point:tip,previous:point,travel:.3,at:604+.01*i,
      direction:[0,i%2?1:-1,0],localized:true,speed:2,region:'cheek'});
  }
  assert.equal(field.sample(606).count,brushLimit);
  const active=field.capture(606);
  assert.deepEqual(active,field.sample(606));
  const bounds=active.bounds,marks=active.centres;
  for(let i=0;i<4*active.count;i+=4){
    const d=Math.hypot(marks[i]-bounds[0],marks[i+1]-bounds[1],marks[i+2]-bounds[2]);
    assert(d+1/Math.sqrt(marks[i+3])<Math.sqrt(bounds[3]));
  }
  assert.equal(field.capture(607.97).centres,marks);
  assert.deepEqual(field.capture(607.97),field.sample(607.97));
  assert.equal(field.sample(608),undefined);
  stroke(700,.2,1);
  assert.equal(read(700),slow);
  assert.deepEqual(field.capture(700),field.sample(700));
});

test('Pelage · racines et géométries réutilisées sur les deux qualités et à la relecture',()=>{
  const f=standing(),rig=humanSkins(humanMaterial()),field=new StrokeField();
  const {point}=headTarget('cheek',1);
  field.stroke({point,previous:headTarget('cheek',1,.15).point,at:0,travel:.08,
    direction:[0,0,1],region:'cheek',speed:.75,localized:true});
  const snapshot=field.sample(1);
  const display=(simple,brush)=>{
    rig.update(pose({...f,brush},leaning),compact,simple);
    return rig.mesh.children.find(c=>c.isSkinnedMesh);
  };
  for(const simple of [false,true]){
    const {geometry,material}=display(simple);
    const roots=geometry.attributes.root.array.slice();
    assert.equal(material.uniforms.brushCount.value,0);
    for(let i=0;i<6;i++)assert.equal(display(simple,snapshot).geometry,geometry);
    assert.equal(material.uniforms.brushCount.value,snapshot.count);
    assert.equal(material.uniforms.flows.value,snapshot.flows);
    assert.deepEqual(geometry.attributes.root.array,roots);
    display(!simple);
    assert.equal(material.uniforms.brushCount.value,0);
    assert.equal(display(simple).geometry,geometry);
    assert.deepEqual(geometry.attributes.root.array,roots);
    assert.equal(f.brush,undefined);
  }
});

function measure(mesh){
  const point=new Vector3(),{part,position,finish}=mesh.geometry.attributes;
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity,bib=Infinity;
  for(let i=0;i<position.count;i++){
    mesh.getVertexPosition(i,point);
    assert(Number.isFinite(point.lengthSq()));
    left=Math.min(left,point.y);right=Math.max(right,point.y);
    top=Math.max(top,point.z);bottom=Math.min(bottom,point.z);
    if(part.getX(i)===4&&finish.getX(i)===1)bib=Math.min(bib,point.z);
  }
  return {aspect:(right-left)/(top-bottom),height:top-bottom,bib};
}

test('Compagnon · proportions, inclinaison, tassement et extension aux deux résolutions',()=>{
  const f=standing(),rig=humanSkins();
  for(const simple of [true,false]){
    function show(e){
      const p=pose(f,e);
      rig.update(p,compact,simple);
      return measure(rig.mesh);
    }
    const start=show({});
    assert(start.aspect>.87&&start.aspect<.95);
    assert(start.bib<.05&&start.bib>-.005);
    const joy=show({joy:1,open:0,comfort:1});
    const stretch=show({step:1,joy:.56,rise:.018,chest:.03,rightAir:1,leftAir:1});
    assert(joy.height<.87*start.height&&joy.aspect>1.18);
    assert(stretch.height>1.035*start.height);
    const tilt=pose(f,leaning),g=id=>tilt.geometries.find(v=>v.body===id).a;
    const pawAngle=Math.atan2(g(16)[2]-g(13)[2],g(16)[1]-g(13)[1]);
    assert(pawAngle>.1&&pawAngle<.24);
    assert(tilt.coat.bones[2].elements[6]>.2);
  }
});

test('Compagnon · les deux iris suivent la même cible et les reflets restent sous les paupières',()=>{
  const view=pose(standing()),material=humanMaterial(),rig=humanSkins(material);
  const {gaze,aperture}=material.uniforms;
  for(const simple of [true,false]){
    const show=expression=>rig.update({...view,expression},compact,simple);
    for(const direction of [-1,1])for(const liftEyes of [-1,0,1]){
      show({open:1,gaze:direction,liftEyes,joy:.2});
      const {x,y:focus,z,w:radius}=gaze.value;
      assert.equal(aperture.value,1);
      assert(focus>0&&radius>70);
      for(const side of [-1,1]){
        const centre=x-side*focus;
        assert(direction*centre>0);
        // Le reflet principal est un disque de rayon 21 pour un iris de 82 mm.
        const size=radius/82;
        assert(Math.hypot(centre-32*size,z+34*size)+21*size<119);
      }
    }
    const lids=tired=>{
      show({open:.08,tired});
      assert.equal(aperture.value,0);
      const {comb,position,finish}=rig.mesh.geometry.attributes;
      const heights=[];
      for(let i=0;i<position.count;i++){
        if(finish.getX(i)===2&&comb.getZ(i)===-1&&Math.abs(Math.abs(position.getY(i))-.151)<.005){
          heights.push(position.getZ(i));
        }
      }
      assert(heights.length>0);
      return heights;
    };
    const happy=lids(0),asleep=lids(1);
    assert(happy.every((z,i)=>z>asleep[i]+.03));
  }
});

test('Compagnon · une recherche dans le film retrouve le même regard, les mêmes poils et appuis',()=>{
  const f=standing(),before=structuredClone({geometries:f.geometries,xpos:f.xpos,xmat:f.xmat});
  const direct=humanSkins(humanMaterial()),replay=humanSkins(humanMaterial());
  const locks=rig=>rig.mesh.children.find(c=>c.isSkinnedMesh);
  const counts=[];
  for(const simple of [true,false]){
    // La première image reçue est différente, y compris les antennes.
    direct.update(pose(f,leaning),compact,simple);
    replay.update(pose(f,sleepy),compact,simple);
    const fur=locks(replay),hair=fur.geometry.attributes;
    assert(fur.visible&&fur.skeleton===replay.mesh.skeleton);
    // Les deux poids de chaque sommet restent complémentaires après compactage.
    const {skinWeight}=hair;
    for(let i=0;i<skinWeight.count;i++){
      assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6);
    }
    assert.notEqual(replay.mesh.material.uniforms.aperture.value,direct.mesh.material.uniforms.aperture.value);
    assert.notDeepEqual(hair.root.array,locks(direct).geometry.attributes.root.array);
    replay.update(mannequin({...f,morphology:null}),undefined,simple);
    assert(!fur.visible);
    replay.update(pose(f,leaning),compact,simple);
    assert(fur.visible);
    for(const key of ['root','stroke','variation','skinIndex','skinWeight']){
      assert.deepEqual(hair[key].array,locks(direct).geometry.attributes[key].array);
    }
    counts.push(fur.geometry.userData.count);
    for(const key of ['gaze','aperture']){
      assert.deepEqual(replay.mesh.material.uniforms[key].value,direct.mesh.material.uniforms[key].value);
    }
    assert.deepEqual(replay.mesh.geometry.attributes.position.array,direct.mesh.geometry.attributes.position.array);
    assert.deepEqual(replay.fingers,direct.fingers);
    for(let i=1;i<=16;i++)assert.deepEqual(replay.mesh.skeleton.bones[i].matrix,direct.mesh.skeleton.bones[i].matrix);
  }
  assert(counts[0]>500&&counts[1]>2*counts[0]);
  assert.deepEqual({geometries:f.geometries,xpos:f.xpos,xmat:f.xmat},before);
});

test('Compagnon · les prises restent fixes, bras tendu compris, quand le mouvement est réduit',()=>{
  const f=standing();
  for(const hand of [13,16])for(const body of [hand-2,hand-1,hand]){
    const frame={...f,xpos:f.xpos.slice(),grab:{body}};
    frame.xpos[3*hand]+=.46;
    const quiet=mannequin(frame,{expressive:false});
    const moving=pose(frame,{...leaning,joy:.8,chest:.03,lean:.04,sway:.025});
    for(const id of [7,10,hand-2,hand-1,hand]){
      assert.deepEqual(moving.coat.bones[id],quiet.coat.bones[id]);
      assert.deepEqual(moving.geometries.find(g=>g.body===id),quiet.geometries.find(g=>g.body===id));
    }
    assert.deepEqual(moving.coat.fingers[hand],quiet.coat.fingers[hand]);
    const free=hand===13?16:13;
    assert.notDeepEqual(moving.coat.fingers[free],quiet.coat.fingers[free]);
  }
});

function withCanvas(run){
  const w=360,h=390,scale=240;
  let pixels;
  const context={createImageData:()=>({data:new Uint8ClampedArray(4*w*h)}),putImageData:p=>pixels=p.data.slice()};
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>context})};
    const draw=canvasHuman();
    run((f,pose,fineFur,options={},yaw=0)=>{
      const a=Math.cos(yaw),b=Math.sin(yaw);
      const stage={w,h,pose,fineFur,maxRatio:1,focal:5*scale,ctx:{drawImage(){}},center:[0,0,.7],
        back:[a,b,0],u:[-b,a,0],v:[0,0,1],
        project:([x,y,z])=>({x:w/2+scale*(-b*x+a*y),y:h-24-scale*z,depth:5-a*x-b*y,scale})};
      draw(stage,f,options);
      return {pixels,stage};
    });
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
}

test('Compagnon · Canvas dessine les fibres visibles et retrouve les mêmes pixels après changement de qualité',()=>{
  const f=standing();
  withCanvas(draw=>{
    const render=(fineFur,e)=>draw(f,pose(f,e),fineFur).pixels;
    const light=render(false,leaning);
    const fine=render(true,leaning);
    assert.notDeepEqual(fine,light);
    for(const image of [light,fine]){
      // Les triangles sont opaques. Seuls les brins du contour ont un alpha partiel.
      let wisps=0;
      for(let i=3;i<image.length;i+=4)if(image[i]>0&&image[i]<255)wisps++;
      assert(wisps>250);
    }
    render(false,sleepy);
    assert.deepEqual(render(true,leaning),fine);
    assert.deepEqual(render(false,leaning),light);
  });
});

test('Compagnon · le grain Canvas couvre le ventre, les flancs et le dos sans trou sur un tour complet',()=>{
  const f=standing(),rest=pose(f);
  withCanvas(draw=>{
    for(const fine of [false,true])for(let i=0;i<16;i++){
      const {pixels}=draw(f,rest,fine,{},i*Math.PI/8);
      // Au centre du tronc, loin du contour et des mains. Une seconde
      // différence élimine les dégradés d’éclairage du maillage nu.
      let contrast=0,holes=0;
      for(let y=270;y<315;y++)for(let x=151;x<210;x++){
        const k=4*(360*y+x)+1;
        if(pixels[k+2]!==255)holes++;
        contrast+=Math.abs(2*pixels[k]-pixels[k-4]-pixels[k+4]);
      }
      assert.equal(holes,0);
      assert(contrast/(45*59)>5,'Disparition du grain à '+i*22.5+'°');
    }
  });
});

test('Compagnon · les prises tactiles des deux pièces couvrent le dos, la tête et les flancs',()=>{
  const f=standing();
  withCanvas(draw=>{
    for(const yaw of [0,Math.PI/4,Math.PI/2,Math.PI]){
      const {stage,pixels}=draw(f,pose(f,leaning),false,{},yaw);
      const canvas=Object.assign(new EventTarget(),{style:{},focus(){},setPointerCapture(){},
        getBoundingClientRect:()=>({left:0,top:0})});
      Object.assign(stage,projectTargets(stage,f));
      const target=attachPointer(canvas,stage,{frame:()=>f,allowed:()=>true,redraw(){}});
      const picks=(x,y)=>{
        const event=type=>Object.assign(new Event(type),{pointerId:1,pointerType:'touch',clientX:x,clientY:y});
        canvas.dispatchEvent(event('pointerdown'));
        const studio=target.selected;
        canvas.dispatchEvent(event('pointercancel'));
        const contact=hitTest(stage,x,y,true);
        return [studio,contact?.kind&&contact.body];
      };
      let total=0,hits=0;
      for(let y=3;y<stage.h;y+=10)for(let x=3;x<stage.w;x+=10){
        if(pixels[4*(y*stage.w+x)+3]!==255)continue;
        total++;
        if(picks(x,y).every(Boolean))hits++;
      }
      assert(total>300&&hits/total>.93,'Contacts à '+yaw+' rad · '+hits+' / '+total);
      assert(!picks(2,2).some(Boolean));
      if(yaw===0){
        const feet=stage.limbs.filter(p=>p.kind==='foot');
        for(const {x,y,body} of [...stage.hands,...feet])assert.deepEqual(picks(x,y),[body,body]);
        let bulbs=0;
        // Loin des taches de rousseur, ne retenir que l'or des antennes.
        for(let y=2;y<98;y+=4)for(let x=2;x<stage.w;x+=4){
          const i=4*(y*stage.w+x);
          if(pixels[i]>218&&pixels[i+1]>145&&pixels[i+2]<140&&pixels[i+3]===255){
            assert.deepEqual(picks(x,y),[2,2]);
            bulbs++;
          }
        }
        assert(bulbs>24);
      }
    }
  });
});

test('Compagnon · le ventre cache les tibias même quand les hanches basculent avant le torse',t=>{
  const p=new Physics(mj,bodyXML(xml,compact.id));
  p.morphology=compact;
  p.setMode('balance');
  const controller=new CompactBalance(p,{assets});
  t.after(()=>{controller.dispose();p.dispose()});
  const recorder=new LiveRecorder();
  // Même poussée arrière que dans le test de relevage. Retenir la
  // transition où le bassin est horizontal et le buste encore debout.
  for(let i=0;i<1600;i++){
    if(i===1200)p.push={body:1,remaining:.2,force:[-350,0,0]};
    controller.step();
    if(p.data.xmat[44]<.12&&p.data.xmat[17]>.9)break;
  }
  const f=recorder.capture(p,'balance',controller);
  assert(f.xmat[44]<.12&&f.xmat[17]>.9);
  withCanvas(draw=>{
    for(const fine of [false,true]){
      const view=mannequin(f);
      const {pixels:coat}=draw(f,view,fine);
      // Teinter les deux tibias pour mesurer leur surface visible
      // après le test de profondeur, indépendamment de la lumière.
      const {pixels:marked}=draw(f,view,fine,{selected:6,highlight:9});
      let area=0,shins=0;
      for(let i=0;i<coat.length;i+=4){
        if(coat[i+3])area++;
        if(coat[i]!==marked[i]||coat[i+1]!==marked[i+1])shins++;
      }
      assert(area>10000&&shins/area<.015,shins+' / '+area);
    }
  });
});
