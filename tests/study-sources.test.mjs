import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {checkStudyFile, checkStudySources} from '../scripts/study-sources.mjs';

const name = 'package-lock.json';
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const recorded = JSON.parse(readFileSync('docs/evidence/p2/manifest.json')).sha256[name];
const current = digest(name);

test('Les archives gardent le verrou mesuré, les nouveaux relevés gardent le verrou installé', () => {
  assert.equal(digest('docs/evidence/npm-85050d0.json'), recorded);
  assert.notEqual(current, recorded);
  checkStudyFile(name, current, recorded);
  checkStudyFile(name, current, current);
});

test('La mise à jour de jsdom ne permet aucun autre changement de verrou ou de source', () => {
  const unknown = '0'.repeat(64);
  assert.throws(() => checkStudyFile(name, unknown, recorded), /verrou npm/);
  assert.throws(() => checkStudyFile(name, current, unknown), /Verrou de l’étude/);
  assert.throws(() => checkStudyFile('web/dist/engine.js', current, recorded), /Source différente/);
  assert.throws(() => checkStudySources({[name]: current}, {[name]: recorded, absent: unknown}), /Liste/);
  assert.throws(() => checkStudySources({[name]: current, added: unknown}, {[name]: recorded}), /Liste/);
});
