import assert from 'node:assert/strict';
import {balanceLab} from '../scripts/check-balance.mjs';
import {Physics} from '../web/dist/engine.js';
import {bodyXML,compact} from '../web/dist/compact.js';
import {PresenceBalance} from '../web/dist/presence-behavior.js';
import {PresenceMemory} from '../web/dist/presence-memory.js';
import {startWaiting} from '../web/dist/waiting.js';
import {reuseViews} from '../web/dist/wasm-views.js';

export const camera={u:[Math.sin(.52),Math.cos(.52),0],back:[.855,-.49,.16]};
let lab;
export async function playroom(run,random=()=>.42){
  const {mj,xml,assets}=await(lab??=balanceLab());
  const p=reuseViews(new Physics(mj,bodyXML(xml,'compact')));
  p.morphology=compact;
  p.setMode('balance');
  let saved;
  const store={getItem:()=>saved,setItem:(key,value)=>saved=value};
  const life=new PresenceMemory({storage:()=>store,now:()=>1700000000000+Math.round(p.data.time*1000)});
  const c=new PresenceBalance(p,{intent:'auto',adaptiveRecovery:true,assets},life,random);
  function step(seconds,watch){
    for(let i=0;i<Math.round(800*seconds);i++){
      c.step();
      watch?.(i);
    }
    assert.equal(p.dt,1/800);
    assert(p.data.qpos.every(Number.isFinite));
  }
  try{
    startWaiting(c,{wristRaised:false});
    step(1.3);
    await run({c,p,life,step,contact:c.contact,store});
  }finally{c.dispose();p.dispose()}
}
