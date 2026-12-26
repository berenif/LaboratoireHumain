import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startPreview} from './start-preview.mjs';

const output = process.env.MUJOCO_PROOFS ?? '.sites-runtime/browser-' + Date.now();
const report = {engine: 'MuJoCo 3.17.0', rapierHistoricalTicks: 45735, checks: [], browserErrors: []};
const state = page => page.evaluate(() => window.__lhMujoco.state);
const painted = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(resolve))));
const photo = (page, name) => page.screenshot({path: `${output}/mujoco-${name}.png`});

async function checkPhoneCamera(page, companion) {
  const desktop = page.viewportSize();
  for (const [width, height, name] of [[390, 844, 'mobile'], [844, 390, 'landscape']]) {
    await page.setViewportSize({width, height});
    await painted(page);
    const phone = await state(page);
    assert(phone.camera.pitch > companion.camera.pitch, 'Raised phone camera · ' + name);
    assert.deepEqual(phone.qpos, companion.qpos);
    assert.equal(phone.steps, companion.steps);
    assert(await page.locator('#simulation').isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await photo(page, name);
  }
  await page.setViewportSize(desktop);
  await painted(page);
  assert.deepEqual((await state(page)).camera, companion.camera);
  report.checks.push('portrait and landscape fit the viewport and raise the camera without moving the body');
}

async function checkStartup(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__lhMujoco?.state?.time > 0);
  const live = await state(page);
  assert.equal(live.body, 'compact');
  assert(!live.paused && !live.failed);
  report.checks.push('workshop starts automatically with the small companion');

  await page.goto(url + 'index.html#pause=1');
  await page.waitForSelector('#pad:enabled');
  const companion = await state(page);
  assert(companion.paused);
  assert.equal(companion.time, 0);
  assert.equal(companion.body, 'compact');
  assert.equal(companion.profile, null);
  await checkPhoneCamera(page, companion);

  await page.selectOption('#live-body', 'reference');
  const guidance = page.locator('#human-coordination');
  const startup = await state(page);
  assert(await guidance.isChecked());
  assert.equal(startup.controller, 'GuidedBalance');
  assert(startup.profile);
  await guidance.uncheck();
  const unguided = await state(page);
  assert.equal(unguided.controller, 'Balance');
  assert.equal(unguided.profile, null);
  await guidance.check();
  const guided = await state(page);
  assert.equal(guided.profile, startup.profile);
  assert.deepEqual(guided.qpos, startup.qpos);
  report.checks.push('compact at startup, reference human coordination, reversible without changing pose');
}

async function checkGravity(page) {
  await page.selectOption('#mode', 'passive');
  const initial = await state(page);
  assert.equal(initial.physicalBodies, 16);
  assert.equal(initial.actuators, 21);
  assert.equal(initial.time, 0);
  assert(initial.paused && !initial.failed && initial.qpos.every(Number.isFinite));
  report.checks.push('official WASM, 16 bodies / 21 actuators, finite initial state');
  await photo(page, 'initial');

  const pause = page.locator('#pause');
  await pause.click();
  await page.waitForFunction(() => window.__lhMujoco.state.time > .4);
  assert((await state(page)).contacts > 0);
  report.checks.push('real gravity integration and ground contacts');

  await pause.click();
  const frozen = await state(page);
  assert(frozen.paused);
  await page.waitForTimeout(120);
  assert.equal((await state(page)).steps, frozen.steps);
  report.checks.push('pause stops integration');
  await page.locator('#reset').click();
  assert.deepEqual((await state(page)).qpos, initial.qpos);
  return initial;
}

// Le point de prise n’est à jour qu’après le rendu de la dernière pose.
async function selectHand(page) {
  await painted(page);
  const box = await page.locator('#simulation').boundingBox();
  const hand = (await state(page)).screen.find(p => p.name === 'left_hand');
  const x = box.x + hand.x, y = box.y + hand.y;
  await page.mouse.move(x, y);
  await page.mouse.down();
  assert.equal((await state(page)).grab, null, 'selection alone applies no force');
  return {x, y};
}

async function checkForces(page) {
  const {x, y} = await selectHand(page);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__lhMujoco.state.time > 0);
  assert.equal((await state(page)).grab, null, 'a running selection is still force-free');
  await page.mouse.move(x + 75, y - 55, {steps: 4});
  assert.equal((await state(page)).grab?.body, 16, 'the pointer remains on the selected hand');
  await page.waitForFunction(() => window.__lhMujoco.state.force > 0);
  const pulled = await state(page);
  assert.equal(pulled.grab?.body, 16, 'drag picks the left hand');
  assert(pulled.force > 0 && pulled.force <= 180.0001);
  assert(pulled.qvel.some(v => Math.abs(v) > .1));
  await photo(page, 'pull');
  await page.mouse.up();
  const released = await state(page);
  assert.equal(released.grab, null);
  assert.equal(released.force, 0);
  report.checks.push('pointer pick, bounded spring traction, body response, release');
  report.pull = {body: pulled.grab.body, forceN: pulled.force, time: pulled.time};

  await page.locator('#reset').click();
  await page.locator('#scenarios').click();
  await page.locator('#push').click();
  await page.waitForFunction(() => window.__lhMujoco.state.time > .10);
  const pushed = await state(page);
  assert(pushed.qvel[0] > .01);
  report.push = {rootVelocityX: pushed.qvel[0], time: pushed.time};
  report.checks.push('explicit push changes physical velocity');
  await page.waitForFunction(() => window.__lhMujoco.state.time > 1.2);
  await page.locator('#pause').click();
  assert(!(await state(page)).failed);
  await photo(page, 'ground');
}

async function checkResetAndCamera(page, initial) {
  for (let i = 0; i < 25; i++) {
    await page.locator('#reset').click();
    const reset = await state(page);
    assert.equal(reset.time, 0);
    assert(reset.paused);
    assert.equal(reset.grab, null);
    assert.deepEqual(reset.qpos, initial.qpos);
    assert(reset.qvel.every(v => v === 0));
  }
  report.checks.push('25 repeated resets restore initial state with zero velocity');

  const camera = (await state(page)).camera;
  const box = await page.locator('#simulation').boundingBox();
  await page.mouse.move(box.x + 50, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 125, {steps: 4});
  await page.mouse.up();
  assert.notEqual((await state(page)).camera.yaw, camera.yaw);
  await page.locator('#zoom-in').click();
  assert((await state(page)).camera.zoom > camera.zoom);
  await page.locator('#camera-reset').click();
  assert.deepEqual((await state(page)).camera, camera);
  report.checks.push('background orbit, zoom and camera reset');

  const {x, y} = await selectHand(page);
  await page.mouse.move(x + 12, y);
  assert.equal((await state(page)).grab?.body, 16);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const blurred = await state(page);
  assert.equal(blurred.grab, null);
  assert(blurred.paused);
  await page.mouse.up();
  report.checks.push('focus loss releases body and pauses');
}

await mkdir(output, {recursive: true});
const server = await startPreview();
let browser, page;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  });
  page = await browser.newPage({viewport: {width: 1280, height: 850}});
  page.on('pageerror', error => report.browserErrors.push(String(error)));
  await checkStartup(page, server.url);
  const initial = await checkGravity(page);
  await checkForces(page);
  await checkResetAndCamera(page, initial);
  assert.deepEqual(report.browserErrors, []);
  report.mujocoIntegrationSteps = (await state(page)).steps;
  report.passed = true;
  console.log(JSON.stringify(report, null, 2));
} finally {
  try {
    if (page) report.mujocoIntegrationSteps ??= await page.evaluate(() => window.__lhMujoco?.state?.steps).catch(() => null);
    await writeFile(output + '/acceptance.json', JSON.stringify(report, null, 2) + '\n');
  } finally {
    server.close();
    await browser?.close();
  }
}
