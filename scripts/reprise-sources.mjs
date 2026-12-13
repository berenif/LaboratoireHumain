// Fixed input set. A ledger must never select arbitrary files on the machine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

const writer='scripts/reprise-run.mjs';
export const originalWriter='42ef4cd627d919c8aa7598b514c316ceb9a53d5b3d709318f484ed7e3b09b6a8';
const shared={
  'scripts/reprise-numeric.mjs':'d68d44056abd2f389c20c4e5b9942029aa0765789c1864306669bca695580c5b',
  'web/mujoco/recovery.js':'a5d5b9f55d69f01203b27206558343baee51536825afac9c8ad7d8477865ada2',
  'web/dist/engine.js':'8e6f0383161a0506f510b236b1d1e262be8efef327710d3d6ea441aea02d7d40',
  'web/dist/vendor/mujoco.wasm':'d0a496a9b0d1cc780857fdf5026980ae653da850e840919ca58ac0cfbb248889',
  'web/dist/humanoid.xml':'7a6e3dfc83a9e30bebe81e3e8c6e6b146f8447d1dbfaacd83de90f4937ea5765'
};
const extra=['scripts/reprise-sources.mjs','scripts/pull-step-restoration.mjs','scripts/pull-native-horizon.mjs',
  'scripts/pull-horizon-contract.mjs','scripts/pull-direct-qr.mjs','scripts/pull-stance-geometry.mjs',
  'web/mujoco/pull-step.js','web/dist/vendor/mujoco.js'];
function digest(file) {
  return createHash('sha256').update(fs.readFileSync(new URL('../'+file,import.meta.url))).digest('hex');
}
export function sourcesForRun() {
  const sources=Object.fromEntries([writer,...Object.keys(shared),...extra].map(f=>[f,digest(f)]));
  for(const [f,h] of Object.entries(shared))assert.equal(sources[f],h,f);
  return sources;
}
export function verifySources(sources) {
  const historical=sources?.[writer]===originalWriter;
  if(historical){
    assert.deepEqual(sources,{[writer]:originalWriter,...shared},'frozen R26 source set');
    for(const [f,h] of Object.entries(shared))assert.equal(digest(f),h,f);
  }else assert.deepEqual(sources,sourcesForRun(),'current R26 source set');
  return historical;
}
