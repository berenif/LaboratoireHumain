import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

// Laisser le système attribuer le port pour permettre plusieurs clones en parallèle.
export async function startPreview({cwd, directory = 'web/dist', mount = '/'} = {}) {
  const script = fileURLToPath(new URL('./serve-rust-preview.mjs', import.meta.url));
  const server = spawn(process.execPath, [script, directory, '0', mount], {
    cwd, stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    const [line] = await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => { throw Error('Serveur arrêté avant le démarrage de l’atelier'); }),
    ]);
    const url = new URL(String(line).trim().split(' ').at(-1)).href;
    return {url, close: () => server.kill()};
  } catch (error) {
    server.kill();
    throw error;
  }
}
