// Conserver les modules et leurs dépendances relatifs dans une carte
// d'importation du document. Aucune résolution sur le réseau à l'ouverture.
import {readFileSync} from 'node:fs';
import {posix,resolve} from 'node:path';
import assert from 'node:assert/strict';

export const dataModule=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');

export function includeModule(imports,file,transform=(_file,source)=>source){
 const key='lh/'+file;
 if(Object.hasOwn(imports,key))return key;
 assert(!file.startsWith('..')&&!posix.isAbsolute(file)&&file.endsWith('.js'));
 imports[key]='';
 const source=transform(file,readFileSync(resolve('web/dist',file),'utf8'));
 const relative=/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}\/[^'"]+\.js)\2/g;
 imports[key]=dataModule(source.replace(relative,(_,keyword,q,path)=>{
  const dependency=posix.join(posix.dirname(file),path);
  return keyword+q+includeModule(imports,dependency,transform)+q;
 }));
 return key;
}
