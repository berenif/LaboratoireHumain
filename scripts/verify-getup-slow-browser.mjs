import assert from 'node:assert/strict';
import {checkGetupActor} from './getup-browser-parity.mjs';

const result = await checkGetupActor('student');
assert(result.raw < 2e-4 && result.action < 5e-5, JSON.stringify(result));
assert(result.physicalError < 2e-5 && result.bounded && result.ticks === 0, JSON.stringify(result));
console.log(JSON.stringify(result));
