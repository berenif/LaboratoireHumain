import {add,sub,mul,rotate,inverseRotate} from './engine.js';
import {contactPose} from './contact-feedback.js';

export const bodies=['','Torse','Tête','Taille','Bassin','Cuisse droite','Jambe droite','Pied droit','Cuisse gauche','Jambe gauche','Pied gauche','Bras droit','Avant-bras droit','Main droite','Bras gauche','Avant-bras gauche','Main gauche'];

export function projected(stage,frame,includeCoat=false){
 const patches=includeCoat&&stage.pose?.coat?.patches;
 const shapes=patches?stage.pose.geometries.concat(patches):stage.pose?.geometries??frame.geometries;
 return shapes.map((g,i)=>{
  const a=stage.project(g.a),b=stage.project(g.b);
  return {...g,physical:frame.geometries[i]??frame.geometries.find(p=>p.body===g.body),pa:a,pb:b,x:(a.x+b.x)/2,y:(a.y+b.y)/2,scale:(a.scale+b.scale)/2,depth:(a.depth+b.depth)/2};
 });
}
export function attachPointer(canvas,stage,hooks){
 const pointers=new Map();
 let active=null,tool='pick',hover=null,over=null,selected=null;
 const xy=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
 function hit([x,y],touch){
  const frame=hooks.frame();
  if(!frame||!stage.center)return;
  const hits=[],coat=[];
  for(const g of projected(stage,frame,true)){
   const tip=stage.fingers?.[g.body];
   const a=g.pa,b=tip?stage.project(tip):g.pb,dx=b.x-a.x,dy=b.y-a.y;
   const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
   const dist=Math.hypot(x-a.x-t*dx,y-a.y-t*dy),r=g.radius*g.scale;
   // The final coat patches only fill gaps in the silhouette. Keep
   // every existing grip and the orbit gesture outside the coat.
   const reach=g.outer?r+(touch?4:1):Math.max(touch?21:10,r+(touch?9:5));
   if(dist>reach)continue;
   // Apply the spring at the corresponding point on the physical capsule.
   // The two endpoints coincide for hands, even when picking a finger.
   const physical=g.physical,point=add(physical.a,mul(sub(physical.b,physical.a),t)),isHand=g.body===13||g.body===16;
   (g.outer?coat:hits).push({body:g.body,point:isHand?point:add(point,mul(stage.back,physical.radius)),
     score:(isHand&&dist<=r+4?-100:0)+Math.max(dist-r,0)+g.depth+(stage.pose?.coat ? .32*dist/r : 0),scale:g.scale});
  }
  return (hits.length?hits:coat).sort((a,b)=>a.score-b.score)[0];
 }
 function cursor(){
  const glove=active?.body&&hooks.showingGlove?.();
  canvas.style.cursor=glove?'none':active?'grabbing':tool==='pan'?'move':hover?'pointer':'grab';
 }
 // Le premier doigt indique une cible provisoire. Ne modifier la sélection
 // et la cible du panneau qu'après un clic ou au début de la traction.
 function select(){
  selected=active.body;
  hooks.select(selected);
 }
 function pose(){
  if(active?.kind!=='armed'&&active?.kind!=='drag')return null;
  active.pose=contactPose(active,hooks.frame().t-active.begin);
  return active.pose;
 }
 // Refaire le test après le rendu. Le membre peut avoir quitté un
 // pointeur immobile. Une fois armé, suivre le même point local.
 function hint(){
  if(active?.kind==='armed'&&hooks.allowed()){
   const {body,local}=active,{xmat,xpos}=hooks.frame();
   const offset=rotate(xmat.subarray(body*9,body*9+9),local);
   return {body,armed:true,pose:pose(),point:add(offset,xpos.subarray(body*3,body*3+3))};
  }
  const h=!active&&over&&hooks.allowed()?hit(xy(over),false):null;
  const next=h?.body??null;
  if(next!==hover){hover=next;cursor()}
  return h;
 }
 function release(){
  if(active?.kind==='drag')hooks.release();
  else if(active?.kind==='armed')hooks.clearContact?.();
 }
 function clear(){
  release();
  active=null;
  for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  pointers.clear();hover=over=null;cursor();hooks.redraw();
 }
 function pair(){
  const [[x,y],[a,b]]=[...pointers.values()];
  return {x:(x+a)/2,y:(y+b)/2,d:Math.max(1,Math.hypot(a-x,b-y))};
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{
  if(!hooks.frame()||pointers.size>=2)return;
  e.preventDefault();canvas.focus({preventScroll:true});
  const pos=xy(e),[x,y]=pos;
  hover=over=null;
  pointers.set(e.pointerId,pos);
  canvas.setPointerCapture(e.pointerId);
  if(pointers.size===2){
   release();
   active={kind:'pinch',...pair()};
  }else{
   const kind=e.button>0||e.shiftKey?'pan':tool;
   const canPick=kind==='pick'&&hooks.allowed();
   const h=canPick&&hit(pos,e.pointerType!=='mouse');
   if(h){
    // Un simple clic ou le premier doigt d’un pincement ne crée aucune force.
    const f=hooks.frame(),id=h.body;
    const local=inverseRotate(f.xmat.subarray(id*9,id*9+9),sub(h.point,Array.from(f.xpos.subarray(id*3,id*3+3))));
    active={kind:'armed',x,y,...h,local,begin:f.t,preview:e.ctrlKey,threshold:e.pointerType==='touch'?6:3,
      touchId:e.pointerType==='touch'?e.pointerId:null};
    hooks.mark?.();
   }else active={kind:kind==='pan'?'pan':'orbit',x,y,deselect:canPick};
  }
  cursor();hooks.redraw();
 });
 canvas.addEventListener('pointermove',e=>{
  const pos=xy(e);
  if(!pointers.has(e.pointerId)){
   if(active||e.pointerType==='touch')return;
   if(tool==='pick'){
    over={clientX:e.clientX,clientY:e.clientY};
    if(hover||hint())hooks.redraw();
   }
   return;
  }
  pointers.set(e.pointerId,pos);
  if(!active)return;
  if(active.kind==='pinch'){
   const p=pair();stage.pan(p.x-active.x,p.y-active.y);stage.magnify(p.d/active.d);
   Object.assign(active,p);hooks.camera();
  }else{
   const [x,y]=pos,dx=x-active.x,dy=y-active.y;
   if(active.kind==='armed'){
    if(Math.hypot(dx,dy)<=active.threshold||!hooks.allowed())return;
    select();
    active.point=hooks.grab(active.body,active.local);
    active.kind='drag';
   }
   if(active.kind==='drag'){
    active.dx=dx/active.scale;
    active.dz=-dy/active.scale;
    const target=add(active.point,add(mul(stage.right,active.dx),mul(stage.up,active.dz)));
    hooks.move(target,!active.preview&&Math.hypot(dx,dy)>3);
    cursor();
   }else{
    stage[active.kind](dx,dy);Object.assign(active,{x,y});hooks.camera();
   }
  }
  hooks.redraw();
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
  if(!pointers.delete(e.pointerId))return;
  if(event==='pointerup'){
   if(active?.kind==='armed')select();
   else if(active?.deselect)selected=null;
  }
  release();
  if(pointers.size){const [[x,y]]=pointers.values();active={kind:'orbit',x,y}}
  else active=null;
  hover=null;cursor();hooks.redraw();
 });
 canvas.addEventListener('pointerleave',()=>{if(!active&&over){hover=over=null;cursor();hooks.redraw()}});
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();stage.magnify(Math.exp(-e.deltaY*.0012));hooks.redraw();
 },{passive:false});
 return {clear,hint,get mode(){return tool},tool(value){clear();tool=value;cursor()},deselect(){selected=null;clear()},
   get pose(){return pose()},
   get origin(){
    return active?.kind==='armed'||active?.kind==='drag'?{x:active.x,y:active.y,dx:active.dx,dz:active.dz}:null;
   },
   get finger(){
    const p=pointers.get(active?.touchId);
    return p?{x:p[0],y:p[1]}:null;
   },
   get discover(){return tool==='pick'&&!active&&!selected&&!hover&&hooks.allowed()},
   get hover(){return hover},get selected(){return active?.kind==='armed'?active.body:selected},
   get dragging(){return active?.kind==='drag'}};
}
