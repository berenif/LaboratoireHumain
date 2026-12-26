// Relecture des géométries enregistrées. Aucun moteur ni pas de simulation.
import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';

function selectFrames(rows, times) {
  // En cas d’égalité, conserver la première observation comme dans les planches originales.
  return times.map(t => rows.reduce((best, row) =>
    Math.abs(row.t - t) < Math.abs(best.t - t) ? row : best));
}

export function readPullSheet(directory, describe) {
  assert(directory, 'Indiquez le dossier contenant ledger.json et trace.ndjson.gz');
  const ledger = JSON.parse(readFileSync(join(directory, 'ledger.json')));
  assert(ledger.completed && (ledger.pendingMaxTicks ?? ledger.pendingTicks) === 0, 'Essai incomplet');
  const out = join(directory, 'observed-contact-sheet.png');
  assert(!existsSync(out), 'Planche déjà présente · ' + out);

  const trace = gunzipSync(readFileSync(join(directory, 'trace.ndjson.gz'))).toString().trim();
  assert(trace, 'Trace vide');
  const rows = trace.split('\n').map(JSON.parse);
  const {title, subtitle, captions: labels, times = [rows[0].t, rows.at(-1).t]} = describe(ledger, rows);
  const frames = selectFrames(rows, times);
  assert.equal(labels.length, frames.length, 'Une légende par observation');
  const captions = labels.map((label, i) => typeof label === 'function' ? label(frames[i]) : label);
  return {out, title, subtitle, captions, frames};
}

export async function renderPullProof(directory, describe) {
  const {out, title, subtitle, captions, frames} = readPullSheet(directory, describe);
  const width = 1080, height = frames.length > 3 ? 860 : 475;
  const {chromium} = await import('playwright');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-dev-shm-usage', '--disk-cache-size=0'],
  });
  try {
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 1});
    await page.setContent(`<body style="margin:0"><canvas width="${width}" height="${height}"></canvas></body>`);
    await page.evaluate(drawSheet, {frames, title, subtitle, captions});
    const screenshot = await page.screenshot();
    assert(screenshot.length < 400000);
    writeFileSync(out, screenshot, {flag: 'wx'});
    console.log(JSON.stringify({out, bytes: screenshot.length, integrations: 0, times: frames.map(f => f.t)}));
  } finally {
    await browser.close();
  }
}

function drawSheet({frames, title, subtitle, captions}) {
  const canvas = document.querySelector('canvas'), c = canvas.getContext('2d');
  const yaw = .65, pitch = .26;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const columns = Math.min(3, frames.length), panel = canvas.width / columns;
  function project([x, y, z]) {
    const depth = x * sy - y * cy;
    return {
      x: panel / 2 - 4 + (x * cy + y * sy) * 142,
      y: 321 - (z * cp - depth * sp) * 142,
      depth: z * sp + depth * cp,
    };
  }
  function line(a, b, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  c.fillStyle = '#142c32';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#f0f5f2';
  c.font = 'bold 23px sans-serif';
  c.fillText(title, 22, 31);
  c.font = '15px sans-serif';
  c.fillText(subtitle, 22, 57);

  frames.forEach((row, k) => {
    c.save();
    c.translate((k % columns) * panel, 75 + Math.floor(k / columns) * 390);
    c.beginPath();
    c.rect(0, 0, panel - 2, 388);
    c.clip();
    c.fillStyle = '#e7e3d8';
    c.fillRect(0, 0, panel - 2, 388);
    c.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {
      line(project([i * .25, -1, 0]), project([i * .25, 1, 0]), '#bdc4b5', 1);
      line(project([-1, i * .25, 0]), project([1, i * .25, 0]), '#bdc4b5', 1);
    }
    const parts = row.geoms.map(g => ({...g, pa: project(g.a), pb: project(g.b), r: g.radius * 142}));
    parts.sort((a, b) => (b.pa.depth + b.pb.depth) - (a.pa.depth + a.pb.depth));
    for (const {pa, pb, name, body, r} of parts) {
      const color = body === row.grab?.body ? '#e6b471' : name.includes('head') ? '#d8cbb1'
        : name.includes('foot') ? '#709d86' : '#9fc7b9';
      line(pa, pb, '#31554e', 2 * r + 2);
      line(pa, pb, color, 2 * r);
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < .1) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(pa.x, pa.y, r, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (row.grab) {
      const target = project(row.grab.target);
      line(project(row.grab.point), target, '#b96e39', 2);
      c.beginPath();
      c.arc(target.x, target.y, 4, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#142c32';
    c.font = 'bold 19px sans-serif';
    c.fillText(`t = ${row.t.toFixed(3)} s`, 14, 24);
    c.font = '14px sans-serif';
    c.fillText(captions[k], 14, 46);
    c.fillText(`Charges D / G : ${row.loads.map(x => x.toFixed(1)).join(' / ')} N`, 14, 352);
    c.fillText(`Minimum pied G : ${(row.clear[1] * 1000).toFixed(2)} mm`, 14, 373);
    c.restore();
  });
}
