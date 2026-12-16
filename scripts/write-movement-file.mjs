import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

// Les rapports sont déterministes. Autoriser une seconde vérification
// dans le même dossier sans jamais écraser un résultat différent.
export function writeArtifact(path,contents){
 if(existsSync(path)){
  if(readFileSync(path,'utf8')!==contents)throw Error('Fichier différent déjà présent · '+path);
  console.log('Fichier existant vérifié · '+path);
  return;
 }
 mkdirSync(dirname(path),{recursive:true});
 writeFileSync(path,contents,{flag:'wx'});
 console.log(path);
}
