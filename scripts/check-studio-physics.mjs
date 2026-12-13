// Exécuter après npm run build. Aucune relecture ni réinjection d'état.
// Chaque essai repart de MuJoCo, y compris les 8 000 pas avant la prise.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read} from 'node:fs';
import {endianness} from 'node:os';
import load from '../web/dist/vendor/mujoco.js';
import {Physics} from '../web/dist/engine.js';
import {Recovery, sole} from '../web/dist/recovery.js';
import {Decision} from '../web/dist/r29.js';
import {auditEuler} from './reprise-numeric.mjs';

const hash = () => createHash('sha256');
const sha = bytes => hash().update(bytes).digest('hex');
const json = file => JSON.parse(read(file));
const {source} = json('docs/evidence/r29.json');
for (const file of [
  'web/dist/engine.js', 'web/dist/humanoid.xml', 'web/dist/vendor/mujoco.js',
  'web/dist/vendor/mujoco.wasm', 'web/mujoco/recovery.js', 'web/mujoco/r28.js',
  'web/mujoco/r29.js', 'scripts/reprise-numeric.mjs'
]) {
  // Contrôler les octets livrés au navigateur, y compris l'adaptateur WASM.
  const path = file.replace('web/mujoco/', 'web/dist/');
  assert.equal(sha(read(path)), source[file], path);
}
assert.equal(endianness(), 'LE', 'Le format figé emploie des Float64 little-endian');
const mj = await load();
const xml = read('web/dist/humanoid.xml', 'utf8');
const spec = mj.mjtState.mjSTATE_INTEGRATION.value;
const onset = 8000, duration = 12800, hz = 800;
assert.equal(mj.mj_versionString(), '3.17.0');

// Même stimulation que trialTick à 05f5bf1. F-step est un témoin de chute
// au lâcher, pas une nouvelle entrée dans le registre expérimental H.
// Indices à partir de zéro, comme dans le journal de l'intégrateur.
// L'intervalle n=8503 correspond donc au 8 504e pas.
const trials = [
  // id, contrôleur, déplacement du ressort en m, intervalle de lâcher relatif, corps
  ['F04',    'recovery', 0.25, 3040, 16],
  ['F06',    'recovery', 1.80, 3040, 16],
  ['S',      'r29',      0.33, 3040, 16],
  ['S-step', 'r29-step', 0.33, 3040, 16],
  ['M-step', 'r29-step', 0.33, 3040, 13],
  ['F',      'r29',      0.33, 1760, 16],
  ['F-step', 'r29-step', 0.33, 1760, 16]
];

function integrate(id, mode, distance, release, hand) {
  const p = new Physics(mj, xml);
  const {data:d, model:m} = p;
  p.setMode('balance');
  const controller = mode === 'recovery'
    ? new Recovery(p)
    : new Decision(p, {action:mode === 'r29-step' ? 'step' : 'auto'});
  assert.equal(p.dt, 1/hz);
  assert.equal(mj.mj_stateSize(m, spec), 233);
  const state = new mj.DoubleBuffer(233);
  const frames = hash(), normals = hash();
  const loads = new Float64Array(m.nbody);
  const failures = [];
  let target, peak = 0, fall = null;
  let leftAir = 0, rightAir = 0;
  try {
    for (let n = 0; n < duration; n++) {
      const i = n - onset;
      if (i === 0) {
        mj.mj_getState(m, d, state, spec);
        const base64 = Buffer.from(state.GetView().slice().buffer).toString('base64');
        assert.equal(sha(base64), '6426ba1e75c3acd3e86cebc790116a3e282bb4d5f0364d776a10ee5b796a6884',
          id+' · départ F04 commun');
        target = p.worldPoint(hand, [0,0,0]);
        p.beginGrab(hand, target);
      }
      if (i >= 0 && i < release) {
        const u = Math.min(1, i/400);
        const x = distance * (u*u*u*(10+u*(6*u-15)));
        p.moveGrab([target[0]+x, target[1], target[2]]);
      }
      if (i === release) p.release();

      // Garde, commande et réactions du même intervalle. Contrôle d'Euler
      // AVANT le rafraîchissement cinématique, comme dans le banc historique.
      const before = {time:d.time, qpos:d.qpos.slice(), qvel:d.qvel.slice()};
      const left = sole(p,10), right = sole(p,7);
      controller.step(() => {
        if (!auditEuler(p,before).passed) failures.push(n);
      });
      assert.equal(p.steps, n+1);
      assert.equal(p.resets, 1);
      assert(d.qfrc_actuator.subarray(0,6).every(x=>x===0));
      assert(d.qfrc_applied.every(x=>x===0));
      assert(d.xfrc_applied.every((x,j)=>x===0 ||
        (i>=0 && i<release && Math.floor(j/6)===hand && j%6<3)));
      assert(d.ctrl.every(x=>Math.abs(x)<=1));
      assert(p.lastForce<=180*(1+128*Number.EPSILON));
      mj.mj_getState(m, d, state, spec);
      // Chaque empreinte couvre les 12 800 états complets ou, séparément,
      // les normales par identifiant de corps, y compris les appuis non plantaires.
      frames.update(state.GetView());
      for (let b=0; b<loads.length; b++) loads[b]=p.reactions.normalLoads[b]??0;
      normals.update(loads);
      peak = Math.max(peak, p.lastForce);
      if (p.fallen) fall ??= n;
      // Durée cumulée de séparation par pied depuis la prise. Elle ne
      // suffit pas à valider un pas, en particulier lors d'une chute.
      if (i>=0) {
        if (left>0 && loads[10]<1) leftAir++;
        if (right>0 && loads[7]<1) rightAir++;
      }
    }
    assert(!p.grab);
    const q = [...d.qpos, ...d.qvel];
    const poseSHA256 = sha(Float64Array.from(q));
    if (id==='F04') assert.equal(poseSHA256, '28ea94ff58045dc6599c189cf8949038d50b59705eacbc43969e897e5e2cb52d');
    return {mode,distance,hand,release,steps:p.steps,peakN:+peak.toFixed(6),
      leftAirMs:leftAir*1.25, rightAirMs:rightAir*1.25,
      firstFallenInterval:fall, rejectedEulerIntervals:failures,
      trajectorySHA256:frames.digest('hex'), loadsSHA256:normals.digest('hex'),
      poseSHA256, q};
  } finally {
    state.delete();
    controller.dispose();
    p.dispose();
  }
}

const ref = json('tests/studio-physics.json');
assert.equal(ref.reference, '05f5bf10d0f51741926068cc0d90ee6d66ce9058');
assert.equal(ref.mujoco, mj.mj_versionString());
const cases = {};
for (const trial of trials) {
  const id = trial[0];
  const result = integrate(...trial);
  assert.deepEqual(result.rejectedEulerIntervals, id==='F06' ? [8503] : [],
    id+' · contrôle numérique original à 128 ε');
  assert.equal(result.firstFallenInterval !== null, id==='F06' || id==='F-step', id+' · chute');
  assert.deepEqual(result, ref.cases[id], id+' · écart à la référence '+ref.reference);
  const {q, ...summary} = result;
  cases[id] = summary;
}
console.log(JSON.stringify({
  reference:ref.reference, referenceNode:ref.node, node:process.version, mujoco:ref.mujoco,
  integrations:trials.length*duration, dt:1/hz, matched:true,
  scope:"Identité des états et charges. F06 reste non concluant au 8 504e pas. Aucun nouveau verdict scientifique.",
  cases
}, null, 2));
