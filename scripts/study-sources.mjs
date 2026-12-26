import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Les journaux de décembre identifient le verrou complet, y compris jsdom.
// Conserver leurs octets et vérifier séparément la mise à jour des outils.
const original = new URL('../docs/evidence/npm-85050d0.json', import.meta.url);
const current = new URL('../package-lock.json', import.meta.url);
const approved = 'a789fab03fba61106b77b64d1d27fa1566731f574c92dde7ff49cd76d6c70897';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function studyPackages(bytes) {
  const {packages} = JSON.parse(bytes);
  // Lucide est intégré au site et Playwright mesure les parcours navigateur.
  return Object.fromEntries(Object.entries(packages).filter(([name, entry]) =>
    name && (!entry.dev || /^node_modules\/(lucide-static|playwright|playwright-core)(\/|$)/.test(name))));
}

export function checkStudyFile(name, actual, recorded) {
  if (name !== 'package-lock.json' || actual === recorded) {
    assert.equal(actual, recorded, 'Source différente · ' + name);
    return;
  }
  const before = readFileSync(original);
  const after = readFileSync(current);
  assert.equal(sha(before), recorded, 'Verrou de l’étude différent');
  assert.equal(actual, approved, 'Modification du verrou npm à examiner');
  assert.equal(sha(after), actual, 'Verrou npm local différent');
  assert.deepEqual(studyPackages(after), studyPackages(before), 'Dépendances de simulation ou de rendu différentes');
}

export function checkStudySources(actual, recorded) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(recorded).sort(), 'Liste des sources différente');
  for (const [file, hash] of Object.entries(actual)) checkStudyFile(file, hash, recorded[file]);
}
