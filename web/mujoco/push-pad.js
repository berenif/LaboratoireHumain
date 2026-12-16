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

// Le disque ne pilote qu'une poussée au torse. L'aide facultative laisse
// poser les pieds au départ. En virage, si le geste prend trop d'avance
// sur la poussée, la couper et attendre une nouvelle prise d'appui.
const angle=(x,y)=>Math.atan2(Math.sin(x-y),Math.cos(x-y));
function centered(d){
 // Au cours d’un transfert, les deux pieds peuvent être chargés et le
 // corps momentanément immobile, tout en restant décalé d’un côté.
 const c=d.subtree_com,x=d.xpos;
 const dx=c[3]-(x[3*7]+x[3*10])*.5;
 const dy=c[4]-(x[3*7+1]+x[3*10+1])*.5;
 // Au milieu d’un grand écart, la jambe suivante ne peut pas toujours
 // s’ouvrir davantage. Laisser le rapprochement se terminer.
 return Math.hypot(dx,dy)<.025&&Math.hypot(x[30]-x[21],x[31]-x[22])<.26;
}

export class PadDrive {
 stable=0;
 get active(){return !!this.request}
 get source(){return this.request?.force?this.request:null}
 set(force,assist=true){
  if(!force){
   this.request=this.turn=this.heading=null;
   return;
  }
  if(!this.active){
   this.request={held:true,remaining:Infinity,body:1,pad:true};
   this.assist=assist;
  }
  this.target=force;
 }
 step(p){
  const {dt,data:d}=p;
  if(!this.active||this.assist&&this.heading==null){
   const loads=p.reactions.normalLoads;
   const planted=!p.push&&!p.grab&&!p.fallen&&loads[7]>30&&loads[10]>30&&d.xpos[8]>1.4
    &&Math.hypot(...d.subtree_linvel.subarray(3,6))<.02&&centered(d);
   this.stable=planted?this.stable+dt:0;
   if(!this.active)return null;
  }
  let force=this.target;
  if(this.assist){
   const goal=Math.atan2(force[1],force[0]),level=Math.hypot(...force);
   if(this.heading==null){
    // Tolérer le tremblement d'un doigt qui s'immobilise.
    if(this.turn){
     if(Math.abs(angle(goal,this.turn.goal))>.08||Math.abs(level-this.turn.level)>2)
      this.turn={goal,level,time:0};
     this.turn.time+=dt;
    }
    if(this.stable<.08||this.turn&&this.turn.time<.12)return null;
    this.turn=null;
    this.heading=goal;
    this.level=level;
   }
   const change=angle(goal,this.heading),step=1.4*dt;
   // Un petit pas déjà engagé laisse peu de marge pour augmenter la
   // poussée. Limiter la montée seule, jamais la réduction ni le lâcher.
   this.level=Math.min(level,this.level+65*dt);
   if(Math.abs(change)>.55||level-this.level>(this.level<25?6:12)){
    this.heading=null;
    this.turn={goal,level,time:0};
    return null;
   }
   if(level>this.level)force=force.map(x=>x*this.level/level);
   if(Math.abs(change)>step){
    this.heading+=Math.sign(change)*step;
    const n=Math.hypot(...force);
    force=[n*Math.cos(this.heading),n*Math.sin(this.heading),0];
   }else this.heading=goal;
  }
  this.stable=0;
  this.request.force=force;
  return this.request;
 }
}

// Une seule prise à la fois. Ne jamais réarmer une poussée à partir d'un
// mouvement résiduel après sortie du direct, perte de focus ou Échap.
export function attachPad(element,{ready,change,yaw}){
 const button=element.querySelector('button'),label=element.querySelector('span');
 const keys=new Set();
 let owner=null,requested=null,playing=false;
 const active=()=>owner!==null;
 // Le bouton suit la consigne. Le repère sur la couronne suit la poussée
 // réellement appliquée. Tous deux se lisent dans la vue courante.
 function position(force){
  const n=force?Math.hypot(...force):0;
  const a=n?Math.atan2(force[1],force[0])-yaw():0;
  const r=n?33*(dead+(radius-dead)*n/limit)/radius:0;
  button.style.setProperty('--dx',r*Math.cos(a)+'%');
  button.style.setProperty('--dy',-r*Math.sin(a)+'%');
  button.setAttribute('aria-pressed',String(!!force));
  if(!force){
   button.removeAttribute('data-waiting');
   button.removeAttribute('data-pushing');
   label.textContent=playing?'Lâché':active()?'0 N':'Pousser';
  }
 }
 function move(x,y){
  requested=pushVector(x,y,yaw());
  position(requested);
  change(requested);
 }
 function display(force,recording){
  if(playing!==!!recording){
   playing=!!recording;
   button.toggleAttribute('data-replay',playing);
   button.setAttribute('aria-label',playing?'Disque enregistré':'Pousser le torse');
   if(!playing)position(null);
  }
  if(!playing&&!active())return;
  const goal=playing?recording.intent:requested;
  if(playing)position(goal);
  if(!goal)return;
  const n=force?Math.hypot(...force):0;
  button.toggleAttribute('data-waiting',!n);
  button.toggleAttribute('data-pushing',!!n);
  if(n)button.style.setProperty('--bearing',(yaw()-Math.atan2(force[1],force[0]))+'rad');
  const text=n?Math.round(n)+' N':'Appuis…';
  if(label.textContent!==text)label.textContent=text;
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
 return {active,cancel,display};
}
