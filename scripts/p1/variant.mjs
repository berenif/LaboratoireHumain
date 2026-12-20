// Variantes en mémoire pour les deux expériences de commande. Les modules
// du paquet restent inchangés. Chaque substitution doit être unique dans
// la source signée. Refuser toute évolution du bloc visé.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export function variant(name,replacements){
  assert(['balance','balance-dynamics'].includes(name));
  const path=new URL('../../web/dist/'+name+'.js',import.meta.url);
  let code=readFileSync(path,'utf8');
  for(const [key,value] of replacements){
    assert.equal(code.split(key).length,2,'Bloc expérimental absent ou ambigu · '+key);
    code=code.replace(key,()=>value);
  }
  code=code.replace(/from '(\.\/[^']+)'/g,(_,file)=>"from '"+new URL(file,path).href+"'");
  return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
}
