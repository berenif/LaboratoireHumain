// Exécuter depuis le dépôt. Le manifeste est relatif à la racine de livraison.
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [base='..',mode='--verify']=process.argv.slice(2);
assert(['--create','--verify'].includes(mode));
const root=resolve(base),file=join(root,'SHA256.txt');
const ignored=new Set(['.git','node_modules','.sites-runtime']);
const files=[];
function collect(folder=''){
  for(const entry of fs.readdirSync(join(root,folder),{withFileTypes:true})){
    if(ignored.has(entry.name))continue;
    const rel=folder?folder+'/'+entry.name:entry.name;
    if(rel==='SHA256.txt')continue;
    if(entry.isDirectory())collect(rel);
    else {
      assert(entry.isFile()&&!/[\r\n\\]/.test(rel),rel);
      files.push(rel);
    }
  }
}
collect();
const sha=b=>createHash('sha256').update(b).digest('hex');
let count=0,size=0;
function line(name){
  const b=fs.readFileSync(join(root,name));
  count++;size+=b.length;
  return sha(b)+'  '+name;
}
if(mode==='--create'){
  assert(!fs.existsSync(file));
  for(const f of ['Atlas.html','Lancer-R29.cmd','Rapport.md','LaboratoireHumain-R29.bundle',
    'Relecture.json','LaboratoireHumain/docs/evidence/r29.json'])assert(files.includes(f),f);
  fs.writeFileSync(file,files.sort().map(line).join('\n')+'\n',{flag:'wx'});
}else{
  const valid=new Set(files),errors=[];
  for(const row of fs.readFileSync(file,'utf8').trimEnd().split(/\r?\n/)){
    assert(/^[a-f0-9]{64}  .+/.test(row));
    const name=row.slice(66);
    if(!valid.delete(name)||line(name)!==row)errors.push(name);
  }
  assert(!errors.length,'Fichiers absents, modifiés ou répétés\n'+errors.join('\n'));
  if(valid.size)console.warn(valid.size,'fichiers supplémentaires hors manifeste');
}
console.log({mode,count,size,manifestSHA256:sha(fs.readFileSync(file))});
