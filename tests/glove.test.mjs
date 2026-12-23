import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPose} from '../web/dist/contact-feedback.js';
import {gloveFrame} from '../web/dist/glove.js';
import {PresenceContact} from '../web/dist/presence-interaction.js';

test('Gant · une tape reste distincte de la caresse et de la prise',()=>{
  assert.equal(contactPose({body:2},.14),'touch');
  assert.equal(contactPose({body:2},.2),'caress');
  assert.equal(contactPose({body:2,dx:.045},0),'caress');
  assert.equal(contactPose({body:2,pose:'caress'},.08),'caress');
  assert.equal(contactPose({body:1,dx:.24},.3),'touch');
  assert.equal(contactPose({body:11,kind:'shoulder'},.3),'touch');
  assert.equal(contactPose({body:16,guideFrom:[0,0],dz:.32},0),'grasp');
});

test('Gant · saisir, soulever et redescendre les douze segments des membres',()=>{
  for(let body=5;body<=16;body++){
    assert.equal(contactPose({body},.1),'touch');
    assert.equal(contactPose({body},.25),'grasp');
    assert.equal(contactPose({body,dx:-.1},0),'grasp');
    assert.equal(contactPose({body,dz:-.1},0),'grasp');
    let pose='grasp';
    const move=(dx,dz)=>pose=contactPose({body,dx,dz,pose},.4);
    assert.equal(move(0,.034),'grasp');
    assert.equal(move(0,.04),'lift');
    assert.equal(move(0,.034),'lift');
    assert.equal(move(.12,.11),'lift');
    assert.equal(move(.12,.04),'grasp');
    assert.equal(move(.12,.11),'grasp');
    assert.equal(move(.12,.16),'lift');
    assert.equal(move(0,0),'grasp');
  }
});

test('Présence · la pose cesse au lâcher même si le solveur termine la tape',()=>{
  const p={morphology:{id:'compact'},data:{time:0,xpos:new Float64Array(9),subtree_com:[]}};
  const ball={point:[1,0,1],target:[1,0,1],userForce:[1,0,0],hold(){}};
  const contact=new PresenceContact({p,ball});
  contact.begin('head',2,{});
  assert.equal(contact.feedback.pose,'touch');
  contact.move(.05,0);
  assert.equal(contact.feedback.pose,'caress');
  assert.deepEqual(contact.feedback.motion,{dx:.05,dz:0});
  contact.end();
  assert(contact.current.ended);
  assert.equal(contact.feedback,null);
  contact.end(true);
  contact.begin('ball',0,{});
  assert.deepEqual(contact.feedback,{kind:'ball',body:0,load:ball.userForce});
});

test('Gant · cinq doigts et poignet, inversion en cours de mouvement et lâcher',()=>{
  const point={x:180,y:200};
  const view={canvas:{clientWidth:600,clientHeight:420},project:p=>p,
    pose:{coat:{center:{toArray:()=>({x:300})}},geometries:[{body:13,a:point,b:point,radius:.096}]}};
  const at=(pose,ms,x=180,scale=350)=>gloveFrame(view,{body:13,x,y:200,scale,pose},null,ms);
  const grasp=at('grasp',0);
  assert.equal(grasp.side,-1);
  assert.deepEqual(at('lift',20).shape,grasp.shape);
  const middle=at('lift',110);
  const lift=at('lift',200);
  assert(middle.angle>grasp.angle&&middle.angle<lift.angle);
  assert.equal(middle.shape.fingers.length,5);
  for(const [i,f] of middle.shape.fingers.entries()){
    assert.notDeepEqual(f,grasp.shape.fingers[i]);
    assert.notDeepEqual(f,lift.shape.fingers[i]);
  }
  at('grasp',210);
  const partial=at('grasp',270);
  assert.deepEqual(at('lift',270).shape,partial.shape);
  const moved=at('lift',450,220,420);
  assert.equal(moved.limb.x,220);
  assert.equal(moved.size,1.2*lift.size);
  assert.deepEqual(moved.shape,lift.shape);
  assert.equal(gloveFrame(view,null),null);
  const next=at('touch',451,420);
  assert(!next.limb&&next.side===1);
  const edge=at('touch',452,588);
  assert.equal(edge.side,1);
  assert(edge.bounds.right<=597);
  const [px,py]=edge.shape.pivot;
  assert(Math.abs(edge.palmX+edge.size*(px*Math.cos(edge.angle)-py*Math.sin(edge.angle))-588)<1e-8);
});

test('Gant · la caresse suit le front de profil et reste sur le pelage au zoom',()=>{
  const head={x:390,y:265},crown={x:368,y:175,scale:350};
  const view={canvas:{clientWidth:820,clientHeight:610},project:p=>p,
    pose:{coat:{center:{toArray:()=>({x:365})},crown},geometries:[{body:2,a:head}]}};
  const frame=(pose,ms)=>gloveFrame(view,{body:2,scale:crown.scale,pose,...head},head,ms);
  const tap=frame('touch',0);
  assert.equal(tap.x,head.x);
  assert.equal(tap.y,head.y);
  frame('caress',30);
  assert.equal(frame('caress',210).y,crown.y);
  Object.assign(head,{x:520,y:235});
  Object.assign(crown,{x:448,y:149,scale:440});
  const stroke=frame('caress',250);
  assert.equal(stroke.x,crown.x);
  assert.equal(stroke.y,crown.y);
});

function edgeView(w,h,point,body){
  return {canvas:{clientWidth:w,clientHeight:h},project:p=>p,
    pose:{coat:{center:{toArray:()=>({x:w/2})},crown:point},
      geometries:[{body,a:point,b:point,radius:.096}]}};
}

test('Gant · le premier appui choisit le bras du visiteur jusqu’au lâcher, même en vue décalée',()=>{
  const point={x:300,y:210,scale:350},view=edgeView(600,460,point,13);
  const frame=(x,origin,ms)=>gloveFrame(view,{body:13,pose:'grasp',...point,x},origin,ms);
  for(const side of [-1,1]){
    // La paume chevauche le milieu. Le doigt et le centre du segment
    // sont sur deux moitiés différentes de la scène.
    const origin={...point,x:300+side*8};
    const first=frame(300-side*6,origin,0);
    const crossed=frame(300-side*110,origin,200);
    for(const f of [first,crossed]){
      assert.equal(f.side,side);
      const corner=f.sleeve.x+f.side*f.size*f.sleeve.dx;
      assert(side<0?corner<150:corner>450);
    }
    gloveFrame(view,null);
    // Au clavier, le compagnon a été décentré au-delà du point touché.
    view.pose.coat.center.toArray=()=>({x:300+side*170});
    assert.equal(frame(300+side*80,null,250).side,side);
    gloveFrame(view,null);
  }
});

test('Gant · la charge fléchit les doigts autour de la prise sans déplacer le poignet',()=>{
  const point={x:420,y:240,scale:350},view=edgeView(740,600,point,13);
  const at=(ms,force)=>gloveFrame(view,{body:13,pose:'grasp',...point,force},null,ms);
  const loose=at(0,0),closing=at(36,32),firm=at(180,32);
  assert.equal(loose.palmX,firm.palmX);
  assert.equal(loose.palmY,firm.palmY);
  for(const [i,f] of loose.shape.fingers.entries()){
    const bent=firm.shape.fingers[i];
    assert.deepEqual(bent.slice(0,2),f.slice(0,2));
    assert.deepEqual(bent.slice(-2),f.slice(-2));
    const delta=g=>Math.hypot(g[6]-f[6],g[7]-f[7]);
    assert(delta(closing.shape.fingers[i])>0);
    assert(delta(closing.shape.fingers[i])<delta(bent));
  }
  gloveFrame(view,null);
  assert.deepEqual(at(181,0),loose);
  // En appui, seul l'index doit rester tendu jusqu'au point touché.
  const press=(ms,force)=>gloveFrame(view,{body:1,pose:'touch',...point,force},null,ms);
  const tap=press(200,0),push=press(350,32);
  assert.deepEqual(tap.shape.fingers[0],push.shape.fingers[0]);
  assert.notDeepEqual(tap.shape.fingers[1],push.shape.fingers[1]);
});

test('Gant · le poignet accompagne puis amortit un changement de direction des deux côtés',()=>{
  for(const side of [-1,1]){
    const point={x:370+side*100,y:240,scale:350},view=edgeView(740,600,point,16);
    const at=(ms,dx=0,dz=0)=>gloveFrame(view,{body:16,pose:'lift',...point,motion:{dx:side*dx,dz}},null,ms);
    const held=at(0),away=at(120,.19),turn=at(121,-.19),back=at(300,-.19,.15);
    assert.equal(away.side,side);
    assert(away.angle<held.angle&&back.angle>held.angle);
    assert(Math.abs(turn.angle-away.angle)<.02);
    assert.notEqual(back.reach,away.reach);
    assert.notEqual(back.bend,away.bend);
    assert.equal(back.limb.x,point.x);
    assert.equal(back.limb.y,point.y);
    const cue={body:16,pose:'lift',...point},motion={dx:-side*.19,dz:.15};
    const pointer=edgeView(740,600,point,16);
    assert.deepEqual(gloveFrame(pointer,cue,{...point,...motion},0),
      gloveFrame(edgeView(740,600,point,16),{...cue,motion},null,0));
  }
});

test('Gant · la manche part du même coin bas quand le poignet se retourne sur le front',()=>{
  for(const [w,h,scale] of [[390,844,235],[1120,964,477],[640,320,179]]){
    for(const side of [-1,1]){
      const point={x:w*(.5+side*.08),y:h*.28,scale},view=edgeView(w,h,point,2);
      const at=(ms,dx)=>gloveFrame(view,{body:2,pose:'caress',...point,motion:{dx:side*dx}},null,ms);
      const rest=at(0,0),out=at(120,.13),back=at(300,-.13),held=at(700,-.13);
      const corner=f=>f.sleeve.x+f.side*f.size*f.sleeve.dx;
      assert(side>0?corner(rest)>.75*w:corner(rest)<.25*w);
      for(const f of [rest,out,back,held]){
        assert.equal(f.side,side);
        assert(Math.abs(corner(f)-corner(rest))<1e-8);
        assert(Math.abs(f.sleeve.y+f.size*f.sleeve.dy-h)<1e-8);
        const {ax,ay,bx,by,dx,dy}=f.sleeve;
        // La manche sort dans l'axe de la manchette, puis s'incline vers le coude.
        assert(Math.abs(Math.atan2(ay,ax)-(f.angle+f.bend))<1e-8);
        assert(by>ay&&dy>by);
        assert(Math.atan2(by-ay,bx-ax)>f.angle+f.bend+.2);
      }
      assert(out.x*side>back.x*side);
      assert(back.bend-out.bend>.25);
      assert(held.bend<back.bend);
    }
  }
});

test('Gant · les bouts restent arrondis en se dépliant et le pouce se détache au lever',()=>{
  const point={x:258,y:360,scale:220},view=edgeView(394,762,point,16);
  const at=(pose,ms)=>gloveFrame(view,{body:16,pose,...point},null,ms).shape.fingers;
  const width=f=>Math.hypot(f[6]-f[12],f[7]-f[13]);
  // Du doigt pointé à la paume ouverte en un seul geste tactile.
  const folded=at('touch',0);
  const frames=Array.from({length:19},(_,i)=>at('lift',i*10));
  const open=frames.at(-1);
  for(const fingers of frames)for(const [i,f] of fingers.entries()){
    assert(width(f)>=Math.min(width(folded[i]),width(open[i]))-1e-8);
    if(i<3)assert.deepEqual(f.slice(-2),fingers[i+1].slice(0,2));
  }
  // Milieux des arcs du bout des doigts, en coordonnées du gant.
  const tips=open.map(f=>[0,1].map(i=>(f[i+6]+3*f[i+8]+3*f[i+10]+f[i+12])/8));
  for(const [i,[x,y]] of tips.entries())for(const [u,v] of tips.slice(0,i)){
    assert(Math.hypot(x-u,y-v)>(i===4?30:18));
  }
});

test('Gant · une main visible reste ancrée et retrouve sa pose en revenant dans le cadre',()=>{
  const point={x:44,y:515,scale:250},view=edgeView(390,560,point,13);
  const frame=(pose,ms,x=point.x)=>gloveFrame(view,{...point,x,body:13,pose,radius:24},null,ms);
  const lift=frame('lift',0);
  for(let ms=0;ms<=180;ms+=10){
    const f=frame('grasp',ms),[px,py]=f.shape.pivot;
    assert.equal(f.side,lift.side);
    const c=Math.cos(f.angle),s=Math.sin(f.angle);
    assert(Math.abs(f.palmX+f.side*f.size*(c*px-s*py)-point.x)<1e-8);
    assert(Math.abs(f.palmY+f.size*(s*px+c*py)-point.y)<1e-8);
  }
  assert.equal(frame('grasp',200,-30).bounds,undefined);
  assert(frame('grasp',220,-5).bounds);
});

test('Gant · quatre bords et quatre coins, même pendant la rotation du poignet',()=>{
  const gestures=[[2,['touch','caress']],[13,['touch','grasp','lift','grasp']]];
  for(const [w,h,scale] of [[320,590,210],[568,210,160],[785,558,620]]){
    for(const x of [0,w/2,w])for(const y of [0,h/2,h]){
      for(const [body,poses] of gestures)for(const force of [0,30]){
        const point={x,y,scale},view=edgeView(w,h,point,body);
        const area=view.gloveArea={left:18,right:w-18,top:8,bottom:h-12};
        const dx=body===2?0:x<w/2?-.25:.25;
        let ms=0;
        for(const pose of poses){
          for(let dt=0;dt<=180;dt+=15){
            const motion=force?{dx,dz:dt<90?.3:-.3}:null;
            const f=gloveFrame(view,{body,pose,...point,motion,force},null,ms+dt);
            assert.equal(f.x,x);
            assert.equal(f.y,y);
            assert.equal(f.side,x<w/2?-1:1);
            assert(f.size>=.35);
            const b=f.bounds;
            assert(b.left>=area.left-1e-8&&b.right<=area.right+1e-8);
            assert(b.top>=area.top-1e-8&&b.bottom<=area.bottom+1e-8);
          }
          ms+=200;
        }
      }
    }
  }
});

test('Atelier · le gant reste lisible entre les outils au zoom et ne saute pas de côté',()=>{
  const tools=[[16,197,16,134],[16,65,200,425],[461,766,16,56],[675,766,95,129],
    [719,769,175,317],[671,770,425,546],[237,548,507,542]]
    .map(([left,right,top,bottom])=>({left,right,top,bottom}));
  const hand={x:65,y:150,scale:350},pan=edgeView(785,558,hand,13);
  const slide=x=>gloveFrame(pan,{body:13,pose:'grasp',...hand,x},null,x,tools);
  assert(Math.abs(slide(65).angle-slide(66).angle)<.06);
  for(const [body,x,y,scale] of [[7,210,535,383],[13,39,165,593],[16,757,386,577],[2,372,5,394]]){
    const point={x,y,scale},view=edgeView(785,558,point,body);
    const frame=(pose,ms)=>gloveFrame(view,{body,pose,...point},null,ms,tools);
    let prev=frame('touch',0),ms=0;
    assert.equal(prev.side,x<785/2?-1:1);
    for(const pose of body===2?['caress']:['grasp','lift','grasp']){
      for(let dt=0;dt<=180;dt+=10){
        const f=frame(pose,ms+dt),b=f.bounds;
        assert(f.size>=.5);
        assert.equal(f.side,prev.side);
        assert(Math.hypot(f.palmX-prev.palmX,f.palmY-prev.palmY)<10);
        assert(b.left>=2&&b.right<=783&&b.top>=2&&b.bottom<=556);
        for(const a of tools)assert(b.right<=a.left+1e-8||b.left>=a.right-1e-8||
          b.bottom<=a.top+1e-8||b.top>=a.bottom-1e-8);
        prev=f;
      }
      ms+=200;
    }
  }
});
