// Réintégrer une sélection sans modifier les fichiers signés du banc.
// node scripts/trace-balance.mjs --build=. --records=../mesures/candidate/dev1 152/0/45/4000
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync as read,writeFileSync as write} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {fingerprints} from './verify-balance-evidence.mjs';

const {values,positionals}=parseArgs({allowPositionals:true,options:{
 build:{type:'string',default:'.'},records:{type:'string'},
}});
assert(values.records&&positionals.length,'Indiquer --records et au moins un identifiant');
const build=resolve(values.build),prefix=resolve(values.records),out=prefix+'.traces';
const lines=path=>read(path,'utf8').trimEnd().split(/\r?\n/);
const hashes=Object.fromEntries(lines(join(dirname(prefix),'sources.sha256')).map(line=>line.split('  ').reverse()));
assert.deepEqual(fingerprints(build),hashes,'Construction différente du relevé');
const load=path=>import(pathToFileURL(join(build,path)));
const {balanceLab,simulate}=await load('scripts/check-balance.mjs');
const {SlipMeter}=await load('scripts/balance-slip.mjs');
const {sole}=await load('web/dist/recovery.js');
const lab=await balanceLab();
const hz=800,feet=[7,10];
const key=j=>[j.degrees,j.yaw,j.newtons,Math.round(j.seconds*hz)].join('/');
const index=ext=>new Map(lines(prefix+ext).map(line=>{
 const row=JSON.parse(line);
 return [key(row),row];
}));
const results=index('.out'),slips=index('.slip');
const columns=['tick','offset','com_x','com_y','com_vx','com_vy','force_x','force_y','saturated','retried',
 ...feet.flatMap(id=>['x','y','clearance','normal','cop_x','approach','mm','dx','dy','window'].map(k=>k+'_'+id))];

class Trace extends SlipMeter {
 rows=[columns.join(',')];
 add(sample){
  const i=this.ticks,{p}=this,d=p.data;
  super.add(sample);
  const row=[i,i-this.release,...d.subtree_com.subarray(3,5),...d.subtree_linvel.subarray(3,5),
   ...d.xfrc_applied.subarray(6,8),p.balance?.saturated?.length??0,+!!p.balance?.retried];
  for(const id of feet){
   const {load,cop,approach,mm,dx,dy}=sample[id];
   row.push(...d.xpos.subarray(3*id,3*id+2),sole(p,id),load,load?cop:null,load?approach:null,
    load>30?mm:0,load>30?dx:0,load>30?dy:0,i>=399?this.feet[id].sum:null);
  }
  assert(row.length===columns.length&&row.every(x=>x===null||Number.isFinite(x)));
  this.rows.push(row.join(','));
 }
}

for(const id of positionals)assert(results.has(id)&&slips.has(id),'Identifiant inconnu '+id);
mkdirSync(out,{recursive:true});
for(const id of positionals){
 const {result,...job}=results.get(id),{slip,...second}=slips.get(id);
 assert.deepEqual(job,second);
 const observer=new Trace(Math.round(job.seconds*hz));
 const [r]=simulate(lab,[{...job,sustained:true,observer}],job.yaw);
 assert.deepEqual(r,result,id);
 assert.deepEqual(observer.result(),slip,id);
 const csv=observer.rows.join('\n')+'\n';
 const file=id.replaceAll('/','_')+'.csv.gz';
 write(join(out,file),gzipSync(csv),{flag:'wx'});
 console.log(JSON.stringify({id,file,ticks:slip.ticks,sha256:createHash('sha256').update(csv).digest('hex')}));
}
