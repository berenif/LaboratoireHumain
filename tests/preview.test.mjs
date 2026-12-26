import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {test} from 'node:test';
import {startPreview} from '../scripts/start-preview.mjs';

const script = resolve('scripts/serve-rust-preview.mjs');
const mount = '/LaboratoireHumain/';

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lh-apercu-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  return dir;
}

async function preview(t, cwd, directory) {
  const server = await startPreview({cwd, directory, mount});
  t.after(server.close);
  return new URL(server.url);
}

test('Sans construction, la commande de démarrage indique comment créer le paquet', async t => {
  const result = spawnSync(process.execPath, [script, 'web/dist', '0'], {
    cwd: await workspace(t), encoding: 'utf8', timeout: 5000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /npm run build/);
  assert.match(result.stderr, /npm run dev/);
});

test('Le serveur expose les fichiers construits sous le préfixe de Pages', async t => {
  const cwd = await workspace(t);
  const dir = join(cwd, 'web/dist');
  await mkdir(dir, {recursive: true});
  await writeFile(join(dir, 'index.html'), 'atelier');
  await writeFile(join(dir, 'presence.html'), 'présence');
  const url = await preview(t, cwd, 'web/dist');
  assert.equal(url.pathname, mount);
  assert.equal(await (await fetch(url)).text(), 'atelier');
  assert.equal(await (await fetch(new URL('presence.html', url))).text(), 'présence');
  assert.equal((await fetch(new URL('/', url))).status, 404);
  assert.equal((await fetch(new URL('absent.html', url))).status, 404);
});

test('L’ancien worker Rust peut toujours démarrer sans index.html', async t => {
  const url = await preview(t, await workspace(t), 'rust/dist/worker');
  assert.match(await (await fetch(url)).text(), /Rust worker verification/);
});
