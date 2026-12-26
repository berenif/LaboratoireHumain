import assert from 'node:assert/strict';
import {checkGetupActor} from './getup-browser-parity.mjs';

const result = await checkGetupActor('teacher');
assert(result.raw <= 2e-4 && result.action <= 5e-5, JSON.stringify(result));
// Le relevé du 23 octobre dans web/proofs reste une pièce d’archive.
console.log(JSON.stringify(result));
