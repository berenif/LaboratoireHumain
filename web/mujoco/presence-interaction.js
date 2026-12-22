import {PullDrive} from './pull-gait.js';
import {origin} from './recovery.js';

// Conserver le repère du geste même si la caméra suit ensuite plusieurs
// mètres de marche. Seule la consigne de déplacement est bornée. PullDrive
// transporte le ressort et AdaptiveBalance choisit la réponse à chaque pas.
export function pullHand(p,body,right){
  const point=origin(p,body);
  p.beginGrab(body,point);
  const drive=new PullDrive(p,point);
  const still=[0,0],start=p.data.time;
  return {
    move(dx,dz){
      // 22 cm correspondent à une allure d'environ 0,66 m/s, sans course.
      const vertical=Math.abs(dz)>Math.abs(dx);
      const distance=Math.min(vertical?.075:.22,Math.abs(dx)*.68)*Math.sign(dx);
      const lift=Math.abs(distance)>=.08?.022:.17;
      drive.point=[point[0]+right[0]*distance,point[1]+right[1]*distance,
        point[2]+Math.max(-lift,Math.min(lift,dz))];
    },
    step(){
      // Sur un petit geste, laisser HandIntent lire la direction de la
      // force et allonger le bras. Puis demander la station avant que
      // le recul du ressort puisse guider les pas dans le sens opposé.
      if(p.grab.pace===still)delete p.grab.pace;
      drive.step(p);
      if(p.data.time-start>.25)p.grab.pace??=still;
    }
  };
}

// La silhouette visible s'étend de la paume au bout des doigts. La prise
// physique, elle, est toujours le centre de la sphère MuJoCo correspondante.
function nearest(hands,x,y,touch){
  let best;
  for(const hand of hands){
    const {tip,scale}=hand;
    const dx=tip.x-hand.x,dy=tip.y-hand.y;
    const u=((x-hand.x)*dx+(y-hand.y)*dy)/(dx*dx+dy*dy||1);
    const k=Math.max(0,Math.min(1,u));
    const distance=Math.hypot(x-hand.x-k*dx,y-hand.y-k*dy);
    const hit=distance<=Math.max(touch?17:9,.047*scale+(touch?5:2));
    if(distance<=Math.max(touch?50:34,.165*scale)&&
      (!best||distance<best.distance||distance===best.distance&&hand.depth<best.depth)){
      best={...hand,distance,hit};
    }
  }
  return best;
}

export function handInteraction(canvas,scene,p,{enabled,approach,release,flush}){
  let near,active;
  function clear(){
    const gesture=active;
    near=active=null;
    canvas.style.cursor='';
    if(!gesture)return;
    if(gesture.pull){
      p.release();
      release(gesture.body);
    }
    if(canvas.hasPointerCapture(gesture.id))canvas.releasePointerCapture(gesture.id);
  }
  function locate(e){
    const rect=canvas.getBoundingClientRect();
    const hand=nearest(scene.hands,e.clientX-rect.left,e.clientY-rect.top,e.pointerType!=='mouse');
    if(hand&&near!==hand.body)approach(hand.body);
    near=hand?.body;
    canvas.style.cursor=hand?.hit?'grab':'';
    return hand;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||e.button!==0)return;
    if(!e.isPrimary||active){clear();return}
    const hand=locate(e);
    if(!hand?.hit)return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    active={id:e.pointerId,x:e.clientX,y:e.clientY,body:hand.body,scale:hand.scale,right:scene.u};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!enabled()||!e.isPrimary)return;
    if(!active){
      locate(e);
      return;
    }
    if(e.pointerId!==active.id)return;
    if(!(e.buttons&1)){clear();return}
    const dx=e.clientX-active.x,dy=e.clientY-active.y;
    if(!active.pull){
      if(Math.hypot(dx,dy)<(e.pointerType==='touch'?5:2))return;
      active.pull=pullHand(p,active.body,active.right);
      active.start=p.data.time;
      canvas.style.cursor='grabbing';
    }
    active.pull.move(dx/active.scale,-dy/active.scale);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>{
      if(active&&active.id!==e.pointerId)return;
      // Une prise très brève peut se faire entre deux rafraîchissements.
      if(event==='pointerup'&&active?.pull&&active.start===p.data.time)flush();
      clear();
    });
  }
  canvas.addEventListener('pointerleave',()=>{if(!active)clear()});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',clear);
  window.addEventListener('pagehide',clear);
  return {clear,step:()=>active?.pull?.step()};
}
