// Stage 2 silent MP4 export in headless Chromium (NOT iPhone Safari).
// CHROMIUM_PATH=... PLAYWRIGHT=... THREE_DIR=.../node_modules/three MB=.../node_modules node tests/browser-mp4.mjs [out.mp4] [case]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = new URL('..', import.meta.url).pathname;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const file = path.join(root, new URL(req.url, 'http://x').pathname);
  fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'content-type': types[path.extname(file)] || 'text/plain' }); res.end(body); });
});
await new Promise((r) => server.listen(0, r));
const origin = `http://localhost:${server.address().port}`;
const [out, only] = process.argv.slice(2);
const serve = (context, prefix, dir) => context.route(prefix + '**', (r) => r.fulfill({
  contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
  body: fs.readFileSync(path.join(dir, r.request().url().split(prefix)[1])),
}));

// fault: 'stall' = first encoder gives no output; 'dead' = none ever does; 'render' = drawing fails.
async function open(fault, duration = 2) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_ARGS ? JSON.parse(process.env.CHROMIUM_ARGS) : [] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await serve(context, 'https://cdn.jsdelivr.net/npm/three@0.160.0/', process.env.THREE_DIR);
  await serve(context, 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/', process.env.MB + '/mediabunny');
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((fault) => {
    if (fault !== 'stall' && fault !== 'dead') return;
    const Real = VideoEncoder;
    let made = 0;
    window.VideoEncoder = class extends Real {
      constructor(init) { const mute = fault === 'dead' || made++ === 0; super({ ...init, output: (...a) => { if (!mute) init.output(...a); } }); }
      static isConfigSupported(c) { return Real.isConfigSupported(c); }
    };
  }, fault);
  await page.goto(origin + '/README.md');
  await page.evaluate((duration) => {
    const key = (t, x, pose) => ({ t, x, z: 0, r: 0, s: 1, pose });
    const timeline = { duration, fps: 30, say: [{ id: 'l', who: 'Ann', text: 'This caption must be inside the video', t: 0.5, end: 1.5 }],
      tracks: { cam: [{ t: 0, p: [0, 3, 10], g: [0, 1.5, 0], fov: 48 }, { t: 2, p: [5, 4, 8], g: [1, 1.5, 0], fov: 40 }], i1: [key(0, 0, 'walk'), key(1, 2, 'attack')] },
      vfx: [{ id: 'v', fx: 'sword_trail', target: 'i1', t: 1, d: 1 }] };
    const settings = { worldType: 'modern', lastScene: 's', sceneData: { s: { world: 'modern', timeline, env: { 'modern:': { people: 3, traffic: 2, weather: 'rain', strength: 1, time: 'day', animate: true } }, items: [{ id: 'i1', kind: 'char', ref: 'c1', x: 0, z: 0 }] } } };
    localStorage.setItem('hyperframe.v1', JSON.stringify({ version: 1, projects: [{ id: 'p', title: 'Test', characters: [{ id: 'c1', name: 'Ann', look: { weapon: 'sword' } }], settings, scenes: [{ id: 's', name: 'Scene 1' }] }] }));
  }, duration);
  await page.goto(origin + '/scene.html?id=p');
  await page.waitForFunction(() => window.appReady && window.hyperframe, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.locator('#export-mp4').tap();
  return { browser, page, errors };
}
const status = (page) => page.locator('#mp4 [role=status]').textContent();
const finished = (page) => page.waitForFunction(() => /^(MP4 ready|Export)|stopped|memory/.test(document.querySelector('#mp4 [role=status]').textContent), null, { timeout: 200000 });
const tap = (page, name) => page.locator('#mp4').getByRole('button', { name }).tap();
// After any outcome: panel closes, the preview is live at its own size and Play works.
async function previewWorks({ page, errors }) {
  assert.equal(await page.evaluate(() => window.hyperframe.active), false);
  await tap(page, 'Close');
  assert.deepEqual(await page.evaluate(() => [document.getElementById('view').width, document.querySelectorAll('[inert]').length]), [390, 0]);
  await page.getByRole('button', { name: '▶ Play' }).tap();
  // Software rendering is slow, so wait for the playhead instead of a fixed time.
  await page.waitForFunction(() => parseFloat(document.querySelector('#tl output').textContent) > 0.3, null, { timeout: 15000 });
  assert.deepEqual(errors, []);
}
const cases = {
  async success() {
    const t = await open();
    await tap(t.page, 'Start export');
    await finished(t.page);
    assert.match(await status(t.page), /^MP4 ready\. H\.264, 1280×720, 60 frames, 2\.00s/);
    if (out) {
      const [download] = await Promise.all([t.page.waitForEvent('download'), t.page.locator('#mp4 a').tap()]);
      await download.saveAs(out);
    }
    await t.page.waitForFunction(() => document.querySelector('#mp4 video').readyState >= 2);
    await previewWorks(t);
    await t.browser.close();
  },
  async cancel() {
    const t = await open(undefined, 8);
    await tap(t.page, 'Start export');
    await t.page.waitForFunction(() => /Frame \d/.test(document.querySelector('#mp4 [role=status]').textContent), null, { timeout: 60000 });
    assert.equal(await t.page.evaluate(() => document.getElementById('editor').inert), true);
    await tap(t.page, 'Cancel export');
    await finished(t.page);
    assert.equal(await status(t.page), 'Export cancelled.');
    assert.equal(await t.page.locator('#mp4 video').isHidden(), true);
    await previewWorks(t);
    await t.browser.close();
  },
  async stall() {
    const t = await open('stall', 1);
    await tap(t.page, 'Start export');
    await finished(t.page);
    assert.match(await status(t.page), /^MP4 ready.*30 frames/);
    assert.match(await t.page.locator('#mp4 pre').textContent(), /quality: /);
    await previewWorks(t);
    await t.browser.close();
  },
  async dead() {
    const t = await open('dead', 1);
    await tap(t.page, 'Start export');
    await finished(t.page);
    assert.match(await status(t.page), /^Export failed: This browser could not encode/);
    await previewWorks(t);
    await t.browser.close();
  },
  async render() {
    const t = await open();
    await t.page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = () => { throw new Error('drawing broke'); }; });
    await tap(t.page, 'Start export');
    await finished(t.page);
    assert.equal(await status(t.page), 'Export failed: drawing broke');
    await previewWorks(t);
    await t.browser.close();
  },
  async background() {
    const t = await open(undefined, 8);
    await tap(t.page, 'Start export');
    await t.page.waitForFunction(() => /Frame \d/.test(document.querySelector('#mp4 [role=status]').textContent), null, { timeout: 60000 });
    await t.page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
    await finished(t.page);
    assert.match(await status(t.page), /left the page/);
    await previewWorks(t);
    await t.browser.close();
  },
};
for (const name of only ? only.split(',') : Object.keys(cases)) {
  try { await cases[name](); console.log('ok   ' + name); } catch (e) { console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`); process.exit(1); }
}
server.close();
