import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {gzipSync} from 'node:zlib';
import {readPullSheet} from '../scripts/pull-contact-sheet.mjs';

function fixture(t, ledger, rows = []) {
  const dir = mkdtempSync(join(tmpdir(), 'lh-planche-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  writeFileSync(join(dir, 'ledger.json'), JSON.stringify(ledger));
  const trace = rows.map(row => JSON.stringify(row)).join('\n') + '\n';
  writeFileSync(join(dir, 'trace.ndjson.gz'), gzipSync(trace));
  return dir;
}

test('Un instant à mi-chemin ou répété garde la première observation et sa légende', t => {
  const rows = [{t: 1}, {t: 3}, {t: 4, phase: 'fin'}, {t: 4, phase: 'doublon'}];
  const dir = fixture(t, {completed: true, pendingMaxTicks: 0}, rows);
  const {frames, captions} = readPullSheet(dir, () => ({
    times: [2, 2.9, 4], captions: ['début', 'milieu', row => row.phase],
  }));
  assert.deepEqual(frames, rows.slice(0, 3));
  assert.deepEqual(captions, ['début', 'milieu', 'fin']);
});

test('Une trace sans intégration conserve les deux vues au même instant', t => {
  const dir = fixture(t, {completed: true, pendingTicks: 0}, [{t: 12}]);
  const {frames} = readPullSheet(dir, () => ({captions: ['début', 'fin']}));
  assert.deepEqual(frames, [{t: 12}, {t: 12}]);
  assert.throws(() => readPullSheet(dir, () => ({captions: ['début']})), /légende/);
});

test('Un essai incomplet ou vide ne produit pas de planche', t => {
  const partial = fixture(t, {completed: false, pendingTicks: 0});
  const pending = fixture(t, {completed: true, pendingTicks: 0, pendingMaxTicks: 1});
  const empty = fixture(t, {completed: true, pendingTicks: 0});
  assert.throws(() => readPullSheet(partial), /Essai incomplet/);
  assert.throws(() => readPullSheet(pending), /Essai incomplet/);
  assert.throws(() => readPullSheet(empty), /Trace vide/);
});

test('Une planche existante reste intacte', t => {
  const dir = fixture(t, {completed: true, pendingTicks: 0});
  const out = join(dir, 'observed-contact-sheet.png');
  writeFileSync(out, 'original');
  assert.throws(() => readPullSheet(dir), /déjà présente/);
  assert.equal(readFileSync(out, 'utf8'), 'original');
});
