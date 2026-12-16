// Le disque pilote le torse dans le plan du sol. Le haut du disque pointe
// vers le fond de la vue. La caméra ne change jamais la pose du mannequin.
const radius=.82,dead=.13,limit=45;
const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};

export function pushVector(x,y,yaw){
 const r=Math.hypot(x,y);
 if(r<=dead)return null;
 const n=limit*Math.min(1,(r-dead)/(radius-dead));
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [(x*c-y*s)*n/r,(x*s+y*c)*n/r,0];
}

// Une seule prise à la fois. Ne jamais réarmer une poussée à partir d'un
// mouvement résiduel après sortie du direct, perte de focus ou Échap.
export function attachPad(element,{ready,change,yaw}){
 const button=element.querySelector('button'),label=element.querySelector('span');
 const keys=new Set();
 let owner=null;
 const active=()=>owner!==null;
 function move(x,y){
  const force=pushVector(x,y,yaw());
  const amount=force?Math.hypot(...force):0;
  const scale=force?Math.min(.33/Math.hypot(x,y),.33/radius):0;
  button.style.setProperty('--dx',100*scale*x+'%');
  button.style.setProperty('--dy',-100*scale*y+'%');
  button.setAttribute('aria-pressed',String(!!force));
  label.textContent=active()?Math.round(amount)+' N':'Pousser';
  change(force);
 }
 function cancel(){
  if(!active())return;
  const previous=owner;
  owner=null;
  keys.clear();
  if(previous!=='keyboard'&&button.hasPointerCapture(previous))button.releasePointerCapture(previous);
  move(0,0);
 }
 function read(e){
  const b=button.getBoundingClientRect();
  move(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);
 }
 button.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||active()||!ready())return;
  e.preventDefault();
  button.focus({preventScroll:true});
  owner=e.pointerId;
  button.setPointerCapture(owner);
  read(e);
 });
 button.addEventListener('pointermove',e=>{if(owner===e.pointerId)read(e)});
 for(const name of ['pointerup','pointercancel','lostpointercapture']){
  button.addEventListener(name,e=>{if(owner===e.pointerId)cancel()});
 }
 button.addEventListener('contextmenu',e=>e.preventDefault());
 button.addEventListener('blur',cancel);
 function keyboard(e){
  const key=e.code;
  if(!Object.hasOwn(arrows,key)&&key!=='Space'&&key!=='Enter')return;
  if(e.type==='keydown'&&(e.ctrlKey||e.altKey||e.metaKey))return;
  e.preventDefault();
  e.stopPropagation();
  if(e.type==='keydown'){
   if(e.repeat||active()&&owner!=='keyboard'||!active()&&!ready())return;
   owner='keyboard';
   keys.add(key);
  }else if(!keys.delete(key))return;
  if(!keys.size)return cancel();
  let x=0,y=0;
  for(const k of keys)if(arrows[k]){x+=arrows[k][0];y+=arrows[k][1]}
  if(!x&&!y&&(keys.has('Space')||keys.has('Enter')))x=1;
  const distance=dead+(radius-dead)*35/limit;
  const scale=distance/Math.max(1,Math.hypot(x,y));
  move(x*scale,y*scale);
 }
 button.addEventListener('keydown',keyboard);
 button.addEventListener('keyup',keyboard);
 return {active,cancel};
}
