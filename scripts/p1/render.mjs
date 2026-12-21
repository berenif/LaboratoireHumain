// Une seule page autonome, construite à partir de la relecture vérifiée.
// Les lignes de chaque tableau gardent les mêmes colonnes que le CSV.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {writeArtifact} from '../write-movement-file.mjs';
import {plan} from './plan.mjs';
import {checkPublished,collect} from './verify.mjs';

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');

function packed(rows){
  const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
  return [keys,...rows.map(r=>keys.map(k=>r[k]??null))];
}

export function documentHTML({results,tables}){
  const data={results,plan,tables:Object.fromEntries(Object.entries(tables).map(([k,rows])=>[k,packed(rows)]))};
  const json=JSON.stringify(data).replaceAll('<','\\u003c');
  return source('report.html')
    .replace('/*STYLE*/',()=>source('report.css'))
    .replace('/*APPLICATION*/',()=>source('report.js'))
    .replace('/*DATA*/',()=>json);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv.length===3,'node scripts/p1/render.mjs SORTIE.html');
  const data=await collect();
  checkPublished(data.files);
  writeArtifact(process.argv[2],documentHTML(data));
}
