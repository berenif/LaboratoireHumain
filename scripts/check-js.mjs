// Analyse syntaxique sans exécuter les modules ni charger MuJoCo.
import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';

let count = 0;
for (const root of ['web/mujoco', 'scripts', 'tests', 'rust/browser', 'rust/crates/browser']) {
  for (const file of readdirSync(root, {recursive: true}).sort()) {
    if (!/\.m?js$/.test(file)) continue;
    execFileSync(process.execPath, ['--check', join(root, file)], {stdio: 'inherit'});
    count++;
  }
}
console.log(`Syntaxe vérifiée pour ${count} fichiers JavaScript.`);
