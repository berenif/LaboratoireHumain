// Comparer les réseaux sur des entrées enregistrées sans avancer la simulation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startPreview} from './start-preview.mjs';

const policy = 'rust/crates/sim/data/getup-policy/';
const json = async file => JSON.parse(await readFile(file, 'utf8'));

export async function checkGetupActor(name) {
  assert(['teacher', 'student'].includes(name));
  const {actors} = await json(policy + 'parity.json');
  const fixtures = actors.filter(f => f.actor === name);
  assert.equal(fixtures.length, 16);
  const frame = name === 'student'
    ? (await json('docs/fixtures/getup-step/source-SLOW-final-frame.json')).frame : null;
  const server = await startPreview();
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
    const page = await browser.newPage();
    // Le réseau enseignant reste hors du paquet. Seul cet onglet de test y a accès.
    if (name === 'teacher') {
      await page.route(server.url + 'getup-assets/teacher.bin', route =>
        route.fulfill({path: policy + 'teacher.bin', contentType: 'application/octet-stream'}));
    }
    await page.goto(server.url + '#pause=1');
    await page.waitForFunction(() => window.__lhMujoco?.state?.paused);
    const result = await page.evaluate(compare, {name, fixtures, frame});
    assert.equal(result.uiTicks, 0);
    return result;
  } finally {
    server.close();
    await browser?.close();
  }
}

async function compare({name, fixtures, frame}) {
  const {DenseActor, physicalObservation, SlowHolding} = await import('/local-getup/slow.js');
  const weights = await fetch('/getup-assets/' + name + '.bin');
  const actor = new DenseActor(await weights.arrayBuffer());
  const maxError = (values, reference) => Math.max(...values.map((v, i) => Math.abs(v - reference[i])));
  let raw = 0, action = 0;
  const start = performance.now();
  for (const f of fixtures) {
    const out = actor.infer(f.input);
    raw = Math.max(raw, maxError(out.raw, f.raw));
    action = Math.max(action, maxError(out.action, f.action));
  }
  if (!frame) return {fixtures: fixtures.length, raw, action, uiTicks: window.__lhMujoco.state.steps};

  const inferenceMsPerDecision = (performance.now() - start) / fixtures.length;
  const {Physics} = await import('/engine.js');
  const {default: load} = await import('/vendor/mujoco.js');
  const xml = await (await fetch('/humanoid.xml')).text();
  const {referenceMetadata} = await (await fetch('/getup-assets/getup-v1.json')).json();
  const world = new Physics(await load(), xml);
  try {
    world.data.qpos.set(frame.qpos);
    world.data.qvel.set(frame.qvel);
    const physicalError = maxError(physicalObservation(world), frame.physicalObservation);
    new SlowHolding(world, actor, referenceMetadata.standingPose).command();
    const bounded = world.data.ctrl.every(x => Number.isFinite(x) && Math.abs(x) <= 1);
    return {raw, action, physicalError, inferenceMsPerDecision, bounded,
      ticks: world.steps, uiTicks: window.__lhMujoco.state.steps};
  } finally {
    world.dispose();
  }
}
