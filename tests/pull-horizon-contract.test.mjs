import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/verify-pull-horizon-contract.mjs', import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], {cwd, encoding:'utf8'});

// Keep private evidence entirely outside these tests, even on a workstation
// containing real checkpoints. Inputs below live only in a fresh sandbox.
test('portable and strict diagnostics on a checkout without private archives', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'lh-horizon-'));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));

  const portable = run(cwd, '--portable');
  assert.equal(portable.status, 0, portable.stderr);
  const result = JSON.parse(portable.stdout);
  assert.equal(result.passed, true);
  assert.equal(result.cases, 18);
  assert.equal(result.names.length, 18);
  assert.equal(result.historyStatus, 'skipped');
  assert.equal(result.historyPreserved, null);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0], /archived/);
  assert.equal(result.nativeLibraryLoaded, false);
  for (const key of ['nativeForwards', 'nativeSteps', 'forecastSteps', 'optimizerCalls']) {
    assert.equal(result[key], 0);
  }

  const strict = run(cwd);
  assert.equal(strict.status, 1);
  const failure = JSON.parse(strict.stdout);
  assert.equal(failure.passed, false);
  assert.equal(failure.historyStatus, 'failed');
  assert.equal(failure.historyPreserved, null);
  assert.deepEqual(failure.names, result.names);
  for (const name of ['final.json.gz', 'executed-sources.json', 'closure.json']) {
    assert(strict.stderr.includes(name), strict.stderr);
  }
  assert.equal(run(cwd, '--portable', '--unknown').status, 2);

  const checkpoint = join(cwd, 'web/proofs/pull-gravity-frame-001');
  const archives = join(cwd, 'web/proofs/pull-native-horizon-001-qualified');
  mkdirSync(checkpoint, {recursive:true});
  mkdirSync(archives, {recursive:true});
  writeFileSync(join(checkpoint, 'final.json.gz'), 'unverified');
  writeFileSync(join(archives, 'executed-sources.json'), '{}');
  writeFileSync(join(archives, 'closure.json'), '{}');
  const invalid = run(cwd);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Checkpoint SHA-256 mismatch/);
  assert.equal(JSON.parse(invalid.stdout).passed, false);
});
