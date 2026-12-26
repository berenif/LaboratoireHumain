import assert from 'node:assert/strict';
import {link, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {copyRuntimeAsset} from '../scripts/copy-runtime-asset.mjs';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lh-paquet-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const source = join(dir, 'source.bin');
  await writeFile(source, 'original');
  return {dir, source, copy: join(dir, 'copy.bin')};
}

test('Une construction répétée isole les ressources et conserve toute copie modifiée', async t => {
  const {source, copy} = await fixture(t);
  await copyRuntimeAsset(source, copy);
  await copyRuntimeAsset(source, copy);
  assert.equal(await readFile(copy, 'utf8'), 'original');
  await writeFile(copy, 'local');
  assert.equal(await readFile(source, 'utf8'), 'original');
  await assert.rejects(copyRuntimeAsset(source, copy), /Stale build asset/);
  assert.equal(await readFile(copy, 'utf8'), 'local');
});

test('La première reconstruction détache les anciens liens physiques', async t => {
  const {dir, source, copy} = await fixture(t);
  try {
    await link(source, copy);
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) return t.skip('Liens physiques indisponibles');
    throw error;
  }
  await copyRuntimeAsset(source, copy);
  assert.deepEqual((await readdir(dir)).sort(), ['copy.bin', 'source.bin']);
  assert.equal(await readFile(copy, 'utf8'), 'original');
  await writeFile(copy, 'local');
  assert.equal(await readFile(source, 'utf8'), 'original');
});
