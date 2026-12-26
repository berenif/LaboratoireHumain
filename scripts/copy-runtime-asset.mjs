import {randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {copyFile, lstat, readFile, rename, unlink} from 'node:fs/promises';

// Une copie sur écriture partage les blocs si possible, jamais le fichier source.
const flags = constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE;

export async function copyRuntimeAsset(source, destination) {
  try {
    await copyFile(source, destination, flags);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  if (!(await readFile(source)).equals(await readFile(destination))) {
    throw Error('Stale build asset; preserve and replace explicitly: ' + destination);
  }

  // Détacher les liens laissés par les anciennes constructions, seulement
  // après vérification des octets. Un échec laisse la copie initiale en place.
  const file = await lstat(destination);
  if (file.nlink === 1 && !file.isSymbolicLink()) return;
  const temporary = destination + '.' + randomUUID();
  await copyFile(source, temporary, flags);
  try {
    await rename(temporary, destination);
  } catch (error) {
    await unlink(temporary);
    throw error;
  }
}
