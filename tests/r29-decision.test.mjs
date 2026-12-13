import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {assess} from '../web/mujoco/r28.js';
import {preview,margin,redistribute} from '../web/mujoco/r29.js';
const eps=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' != '+y);
const hash=f=>createHash('sha256').update(read(f)).digest('hex');
test('Témoin immuable et candidat gelé sur les séries déclarées',()=>{
 assert.equal(hash('web/mujoco/recovery.js'),'a5d5b9f55d69f01203b27206558343baee51536825afac9c8ad7d8477865ada2');
 assert.equal(hash('web/mujoco/r29.js'),'d4a22584eedf4ce57823b86e328542e40a2cf24f8601451dbcb374b9217d3f77');
 for(const s of ['H','V','M']){
   const p=JSON.parse(read('docs/experiments/r29-'+s+'.json'));
   assert.equal(p.budget,p.cases.length*4800);
   assert.equal(new Set(p.cases.map(x=>x.id)).size,p.cases.length);
   if(s==='V'){
     assert.equal(p.cases.length,48);
     for(let i=0;i<48;i+=2){
       const [{id:a,policy:x,...u},{id:b,policy:y,...v}]=p.cases.slice(i);
       assert.deepEqual([x,y],['r26','r29']);assert.deepEqual(u,v);
     }
   }
 }
});
const rectangle=[[-.07,-.12],[.14,-.12],[.14,.12],[-.07,.12]];
test('Marge signée sur toutes les arêtes, même avec doublons',()=>{
 eps(margin([...rectangle,...rectangle],[0,0]),.07);
 eps(margin(rectangle,[.16,.06]),-.02);
 eps(margin(rectangle,[0,-.12]),0);
 assert(margin([], [0,0])<0);
});
test('Bornes de redistribution, symétrie et pied sans charge',()=>{
 eps(redistribute(24,12,200,200,.04,.04),-6);
 eps(redistribute(24,12,200,0,.04,.04),0);
 for(const x of [-.08,-.06,.02,.1,.15])for(const y of [-.02,.04,.11]){
   const a=redistribute(26,12,170,230,x,y);
   eps(a,-redistribute(12,26,230,170,y,x));
   assert(a>=-7&&a<=0);
 }
});
function compute({angle=0,sign=1,shift=[0,0],x=-.018,load=200,arm=.22,force=30}={}){
 const c=Math.cos(angle),s=Math.sin(angle);
 const rotate=([a,b,z=0])=>[a*c-b*sign*s,a*s+b*sign*c,z];
 const pos=q=>rotate(q).map((v,k)=>v+(shift[k]??0));
 const feet=[pos([0,-.1]),pos([0,.1])];
 if(sign<0)feet.reverse();
 const points=rectangle.map(pos);
 const loads={7:sign===1?load:400-load,10:sign===1?400-load:load};
 const d=assess({feet,forward:[c,s],loads,c:pos([x,0,.84]),v:[0,0,0],
   f:rotate([force,0]),point:pos([.28,arm,1.22]),weight:400,limit:20,contacts:points});
 return preview({d,loads,feet,points,H:[0,0,0],reserves:{arms:20,hips:40,ankles:[10,10]},
    friction:[1,1],weight:400,omega:Math.sqrt(9.81/.84),pressure:pos([.01,0])});
}
test('Équivariance de la décision, transfert de charge et égalité',()=>{
 const a=compute(),b=compute({angle:.76,shift:[.93,-1.47]}),c=compute({sign:-1});
 for(const key of ['current','bilateral','mos','release']){eps(a[key],b[key]);eps(a[key],c[key])}
 assert.equal(a.best.b,b.best.b);assert.equal(c.best.b,17-a.best.b);
 assert(compute({arm:0}).ambiguous);
 assert.equal(compute({arm:0,load:330}).best.b,7);
 assert.equal(compute({arm:0,load:70}).best.b,10);
});
test('Un effort seul ne suffit pas à conclure au pas',()=>{
 const safe=compute({x:-.045,force:36}),risk=compute({x:.02,force:36});
 assert(safe.effort>40&&safe.current>0&&!safe.critical);
 assert(risk.current<0&&risk.critical&&risk.best.post<0);
 assert(risk.best.runout>safe.best.runout);
 assert.notDeepEqual(safe.held,safe.coast);
});
