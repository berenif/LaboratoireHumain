// Le lecteur vérifie les reçus. Le lanceur dépend du lecteur, jamais l’inverse.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {directory} from './plan.mjs';
import {writeArtifact} from '../write-movement-file.mjs';
import {collect} from './verify.mjs';
import {receipt,differences} from './repeat-report.mjs';

if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv.length===4,'node scripts/p1/repetition.mjs DOSSIER_DE_REPRISE SORTIE.json');
  const dir=process.argv[2];
  const primary=receipt(directory,(await collect(directory,directory,false)).files);
  const repeat=receipt(dir,(await collect(dir,directory,false)).files);
  const delta=differences(primary,repeat);
  writeArtifact(process.argv[3],JSON.stringify({primary,repeat,delta},null,2)+'\n');
  console.log('Différences de la répétition',delta);
}
