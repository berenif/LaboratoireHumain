import assert from 'node:assert/strict';
import {protocolSHA256,protocol,sha} from './bvh.mjs';
import {round} from './cycles.mjs';

const harmonics=4;
const extra=['pelvisYaw','shoulderYaw','lean','pelvisHeight','right_footPitch','left_footPitch',
  'right_lift','left_lift','right_contact','left_contact'];
const centered=new Set(['pelvisYaw','shoulderYaw','pelvisHeight']);
const invert=new Set(['abdomen_z','abdomen_x','shoulderYaw','pelvisYaw','ankle_x','shoulder1','shoulder2']);
const wave=Array.from({length:100},(_,i)=>{
  const v=[1];
  for(let k=1;k<=harmonics;k++){
    const a=2*Math.PI*k*i/100;
    v.push(2*Math.cos(a),2*Math.sin(a));
  }
  return v;
});

// Cette symétrisation n'intervient que dans le profil de développement.
// Les deux banques de mesure conservent les pas et l'horloge d'origine.
function fourier({foot,angles,phase},name){
  let key=name,sign=1;
  if(foot==='left'){
    key=name.replace(/^(left|right)_/,(_,side)=>side==='left'?'right_':'left_');
    if(invert.has(name.replace(/^(left|right)_/,'')))sign=-1;
  }
  const row=angles[key],offset=centered.has(key)?row.reduce((a,b)=>a+b,0)/row.length:0;
  const coefficients=wave[0].map(()=>0);
  for(let i=0;i<100;i++){
    const t=i<=50?2*i*phase:100*phase+2*(i-50)*(1-phase);
    const j=Math.floor(t);
    const value=sign*(row[j]+(row[j+1]-row[j])*(t-j)-offset);
    for(let k=0;k<coefficients.length;k++)coefficients[k]+=wave[i][k]*value/100;
  }
  return coefficients;
}

function group(channels,input,width,first,last){
  const cycles=input.map(c=>({...c,coefficients:channels.map(key=>fourier(c,key))}));
  const bins=[];
  for(let j=first;j<=last;j++){
    const center=width*j,totals=new Map(),items=[];
    for(const c of cycles){
      const delta=(c.speedMS-center)/width;
      if(Math.abs(delta)>1.25)continue;
      const weight=Math.exp(-delta*delta);
      totals.set(c.subject,(totals.get(c.subject)??0)+weight);
      items.push({c,weight});
    }
    // Empêcher un seul sujet très représenté de peser plus d'une unité.
    for(const item of items)item.weight/=Math.max(1,totals.get(item.c.subject));
    const sum=items.reduce((s,x)=>s+x.weight,0);
    assert(sum>0);
    const average=f=>round(items.reduce((s,x)=>s+x.weight*f(x.c),0)/sum);
    const curves=channels.map((_,i)=>wave[0].map((_,k)=>average(c=>c.coefficients[i][k])));
    bins.push({speedMS:average(c=>c.speedMS),strideS:average(c=>c.duration),
      cycles:items.length,subjects:totals.size,curves});
  }
  const speeds=cycles.map(c=>c.speedMS);
  const subjects=[...new Set(cycles.map(c=>c.subject))].sort((a,b)=>a-b);
  return {minMS:round(Math.min(...speeds)),maxMS:round(Math.max(...speeds)),count:cycles.length,subjects,bins};
}

export function profile(target,cycles){
  assert(cycles.length&&cycles.every(c=>c.split==='development'),'Développement exclusivement');
  const channels=[...target.axes,...extra];
  const walk=group(channels,cycles.filter(c=>c.gait==='walk'),.25,1,8);
  const run=group(channels,cycles.filter(c=>c.gait==='run'),.8,2,5);
  const data={version:1,source:'CMU',protocolSHA256,revision:protocol.cmu.revision,target,harmonics,channels,walk,run};
  return {id:'cmu-v1-'+sha(JSON.stringify(data)).slice(0,12),...data};
}

export function moduleText(data){
  return '// Généré par scripts/coordination/convert.mjs · CMU, sujets de développement seulement.\n'+
    'export const cmuProfile='+JSON.stringify(data)+';\n';
}
