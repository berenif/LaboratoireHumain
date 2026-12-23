import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { installContactReader, checkContactPixels } from './contact-pixels.mjs';

// Un bouton translucide peut rester « visible » pour Playwright tout en
// laissant le clic traverser la barre jusqu’à la scène.
async function reachable(frame, selector) {
  const blocked = await frame.locator(selector).evaluateAll(elements => elements.filter(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ||
      !el.checkVisibility({ opacityProperty: true }) || !el.contains(hit);
  }).map(el => el.id || el.textContent.trim()));
  assert.deepEqual(blocked, [], 'Commandes masquées ou hors écran');
}

async function workshop(page) {
  await page.waitForFunction(() => window.__lhMujoco?.state?.time > 0);
  await reachable(page, '#mobile-nav button, #presence-link, #pause, #help, #pad');
  // À cette échelle, le polygone vert peut être à moins de 150 px
  // du poignet. Aucun gant ne doit être détecté avant le premier appui.
  await page.evaluate(installContactReader);
  const idle = await page.evaluate(() => {
    const hand = window.__lhMujoco.state.screen.find(point => point.body === 13);
    return window.contactPixels(document.querySelector('#overlay'), hand);
  });
  checkContactPixels(idle, null);
  await page.keyboard.press('a');
  await page.locator('aside[role="dialog"][aria-modal="true"] #close-panel:focus').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#simulation:focus').waitFor();
  const setup = page.locator('[data-mobile="setup"]');
  await setup.press('Enter');
  await page.locator('#close-panel:focus').waitFor();
  await page.keyboard.press('Escape');
  assert(await setup.evaluate(el => el === document.activeElement));
  await page.locator('#mobile-nav [data-open="layers"]').press('Enter');
  assert.equal(await page.inputValue('#decor'), 'room');
  await page.locator('#playroom').evaluate(image => image.decode());
  await page.selectOption('#decor', 'plain');
  assert.equal(await page.inputValue('#mitten'), 'mitt');
  await page.selectOption('#mitten', 'sleeve');
  await page.keyboard.press('Escape');
  await page.locator('#presence-link').press('Enter');
  await page.frameLocator('#adjacent-room').locator('#pause:enabled').waitFor();
}

async function presence(page) {
  const room = page.frames()[1];
  const state = () => room.evaluate(() => window.__lhPresence.state);
  const controls = '#controls button, #journal, #atelier';
  await reachable(room, controls);
  await page.setViewportSize({ width: 1100, height: 760 });
  await room.locator('#controls.idle').waitFor();
  await reachable(room, controls);
  await page.keyboard.press('g');
  await room.locator('#notebook #close:focus').waitFor();
  assert.equal(await room.inputValue('#decor'), 'plain');
  await room.locator('#playroom').evaluate(image => image.decode());
  await room.selectOption('#decor', 'room');
  assert.equal(await room.inputValue('#mitten'), 'sleeve');
  await room.selectOption('#mitten', 'ring');
  assert.equal(await page.inputValue('#mitten'), 'ring');
  assert.equal(await page.inputValue('#decor'), 'room');
  await room.locator('[data-family="contact"]').press('Enter');
  await room.locator('[data-activity="highFive"] .begin').press('Enter');
  await room.waitForFunction(() => window.__lhPresence.state.activity?.stage === 'five');

  // Lire le carnet ne consomme pas le temps de réponse du jeu.
  await page.keyboard.press('j');
  await room.locator('#memories').waitFor();
  await room.locator('#close:focus').waitFor();
  assert(await room.locator('#game-pause').isVisible());
  const held = await state();
  await page.waitForTimeout(250);
  const reading = await state();
  assert.equal(reading.t, held.t);
  assert.equal(reading.activity.deadline, held.activity.deadline);
  await page.keyboard.press('Escape');
  await room.locator('#presence:focus').waitFor();
  await room.waitForFunction(t => window.__lhPresence.state.t > t + .1, held.t);
  const { hands, target } = await state();
  const hand = hands.find(h => h.body === target.body);
  await room.locator('#presence').click({ position: { x: hand.x, y: hand.y } });
  await room.waitForFunction(() => window.__lhPresence.state.activity?.state === 'completed');
  await room.locator('#atelier').press('Enter');
  await page.locator('#presence-link:focus').waitFor();
}

// Lire les pixels pendant l’appui, avant que la simulation ne reparte.
async function styles(page, root) {
  await page.goto(root + 'presence.html');
  await page.locator('#pause:enabled').waitFor();
  await page.locator('#mitten-art').evaluate(image => image.decode());
  assert.equal(await page.inputValue('#mitten'), 'ring');
  await page.evaluate(installContactReader);
  await page.tap('#guide');
  await page.tap('#free-help summary');
  await page.tap('[data-arm="elbow"]');
  await page.locator('#hint').filter({ hasText: 'soulevez son coude' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#hint').filter({ hasText: 'soulevez son coude' }).waitFor({ state: 'hidden' });
  for (const [mode, expected] of [['ring', 'discreet'], ['sleeve', 'sleeve'], ['mitt', 'glove']]) {
    await page.tap('#guide');
    await page.tap('#display-jump');
    await page.selectOption('#mitten', mode);
    await page.tap('#close');
    await page.evaluate(() => {
      const layer = document.querySelector('#contact-layer');
      window.touchEdges = [];
      const read = e => window.touchEdges.push(window.contactPixels(layer, {x: e.clientX, y: e.clientY}));
      for (const type of ['pointerdown', 'pointerup']) document.addEventListener(type, read, {once: true});
    });
    const head = await page.evaluate(() => window.__lhPresence.state.head);
    await page.touchscreen.tap(head.x, head.y);
    const [down, up] = await page.evaluate(() => window.touchEdges);
    checkContactPixels(down, expected);
    assert.equal(up.painted, 0, 'Le contact reste visible après le lâcher');
    assert.equal(up.sleeve, 0);
  }
}

async function retry(page, root) {
  for (const [file, button, hint] of [['', '#restart', '#status'], ['presence.html', '#reload', '#hint']]) {
    await page.route('**/humanoid.xml', route => route.abort(), { times: 1 });
    await page.goto(root + file);
    await page.locator(button + ':focus').waitFor();
    assert(await page.locator(hint).isHidden());
    await reachable(page, button);
    await page.keyboard.press('Enter');
    await page.locator('#pause:enabled').waitFor();
    assert(await page.locator(button).isHidden());
  }
}

const server = spawn(process.execPath, ['scripts/serve-rust-preview.mjs', 'web/dist', '0', '/LaboratoireHumain/'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const [line] = await Promise.race([once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw Error('Serveur arrêté'); })]);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-webgl', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, locale: 'fr-FR', reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const root = line.toString().trim().split(' ').at(-1);
  await page.goto(root);
  await workshop(page);
  await presence(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await styles(page, root);
  await retry(page, root);
  assert.deepEqual(errors, []);
  console.log('Petit écran, clavier, trois styles de main, décor partagé, commandes au repos, souvenirs en jeu, retour et rechargement · OK');
} finally {
  await browser?.close();
  server.kill();
}
