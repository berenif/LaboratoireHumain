// Ordre stable, angles relatifs au corps et lâcher sur un intervalle entier à 800 Hz.
import assert from 'node:assert/strict';

export const seed=0x5e17c0de;
const orientations=[0,37,90,180];
const forces=[35,40,45];
const indices=Array.from({length:360},(_,i)=>i);
const anchors=[24,152,168];

// Suite de xorshift32 reproductible indépendamment de la version de Node.
function randomFor(round){
  let x=seed+round;
  return n=>{
    x^=x<<13;x^=x>>>17;x^=x<<5;
    return Math.floor((x>>>0)*n/2**32);
  };
}

function longPushes(round){
  const random=randomFor(round);
  // Un tirage dans chacune de 180 tranches de durée, puis Fisher-Yates.
  const durations=[];
  for(let i=0;i<180;i++){
    const lo=Math.floor(3200*i/180),hi=Math.floor(3200*(i+1)/180);
    durations.push((12800+lo+random(hi-lo))/800);
    const j=random(i+1);
    [durations[j],durations[i]]=[durations[i],durations[j]];
  }
  const pairs=[],used=new Set();
  for(let sector=0;sector<15;sector++){
    for(const newtons of forces)for(const yaw of orientations){
      let angle;
      do{
        angle=120000*sector+random(120000);
      }while(angle%5000===0||used.has(angle));
      used.add(angle);
      const seconds=durations[pairs.length];
      pairs.push([angle,3600000-angle].map(t=>({
        group:'long',degrees:t/10000,yaw,newtons,seconds,
      })));
    }
  }
  return pairs.flat();
}

export function cases(name,round=0){
  assert(Number.isSafeInteger(round)&&round>=0&&round<800,'Numéro de série invalide');
  if(name==='long')return longPushes(round);
  if(name==='reserve'){
    return indices.map(i=>({
      group:'reserve',degrees:i+.5,yaw:orientations[i%4],
      newtons:35+5*(i%3),seconds:(3200+(137*i+round*317)%800)/800,
    }));
  }
  assert.equal(round,0,'--round réservé aux séries reserve et long');
  const angles={grid:indices,anchors,development:anchors.concat(anchors.map(x=>360-x))}[name];
  assert(Array.isArray(angles),'--series=anchors|development|grid|reserve|long');
  return [[35,5],[35,20],[45,5],[45,20]].flatMap(([newtons,seconds])=>
    angles.map(degrees=>({group:newtons+'N-'+seconds+'s',degrees,yaw:0,newtons,seconds})));
}
