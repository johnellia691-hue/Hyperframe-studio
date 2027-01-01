// Real-browser check of the Scene Builder at iPhone size (headless Chromium, NOT iPhone Safari).
// Needs playwright, a Chromium binary and a local copy of three@0.160.0:
//   CHROMIUM_PATH=... THREE_DIR=.../node_modules/three node tests/browser-timeline.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const root = new URL('..', import.meta.url).pathname;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const file = path.join(root, new URL(req.url, 'http://x').pathname);
  fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'content-type': types[path.extname(file)] || 'text/plain' }); res.end(body); });
});
await new Promise((r) => server.listen(0, r));
const extra = process.env.CHROMIUM_ARGS ? JSON.parse(process.env.CHROMIUM_ARGS) : [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: [...extra, '--autoplay-policy=user-gesture-required'] });
const origin = `http://localhost:${server.address().port}`;

async function open({ hangResume = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await context.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', (route) => route.fulfill({
    contentType: 'text/javascript', body: fs.readFileSync(path.join(process.env.THREE_DIR, route.request().url().split('three@0.160.0/')[1])),
  }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((hang) => {
    // Tap the real output so the test measures signal, not just that start() was called.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode) {
        const meter = this.context.__meter ||= this.context.createAnalyser();
        connect.call(this, meter);
        window.meter = meter;
      }
      return connect.call(this, to, ...rest);
    };
    window.level = () => { if (!window.meter) return 0; const a = new Float32Array(2048); window.meter.getFloatTimeDomainData(a); return Math.max(...a.map(Math.abs)); };
    // The fault being modelled: the context starts, but the resume() promise never settles.
    if (hang) {
      const Base = AudioContext, resume = Base.prototype.resume;
      window.AudioContext = class extends Base { constructor() { super(); this.suspend(); } };
      Base.prototype.resume = function () { resume.call(this); return new Promise(() => {}); };
    }
  }, hangResume);
  await page.goto(origin + '/README.md');
  await page.evaluate(async () => {
    const rate = 8000, seconds = 4, wav = new DataView(new ArrayBuffer(44 + rate * seconds * 2));
    const text = (at, s) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); wav.setUint32(4, 36 + rate * seconds * 2, true); text(8, 'WAVEfmt ');
    [[16, 16, 4], [20, 1, 2], [22, 1, 2], [24, rate, 4], [28, rate * 2, 4], [32, 2, 2], [34, 16, 2]].forEach(([at, v, n]) => (n === 4 ? wav.setUint32(at, v, true) : wav.setUint16(at, v, true)));
    text(36, 'data'); wav.setUint32(40, rate * seconds * 2, true);
    for (let i = 0; i < rate * seconds; i++) wav.setInt16(44 + i * 2, Math.sin(i / 3) * 16000, true);
    const db = await new Promise((r) => { const q = indexedDB.open('hyperframe-audio', 1); q.onupgradeneeded = () => q.result.createObjectStore('assets', { keyPath: 'id' }); q.onsuccess = () => r(q.result); });
    await new Promise((r) => { const tx = db.transaction('assets', 'readwrite'); tx.objectStore('assets').put({ id: 'tone', name: 'tone.wav', data: wav.buffer }); tx.oncomplete = r; });
    const timeline = { duration: 8, fps: 30, tracks: {}, say: [],
      audio: { tracks: [{ id: 'a', name: 'Audio 1' }], clips: [{ id: 'c', assetId: 'tone', name: 'tone.wav', trackId: 'a', t: 1, offset: 0, duration: 4, volume: 1 }] },
      vfx: [{ id: 'v1', fx: 'purple_aura', target: '', t: 1, d: 4, intensity: 1, color: '#9b4dff' }] };
    localStorage.setItem('hyperframe.v1', JSON.stringify({ version: 1, projects: [{ id: 'p', title: 'Test', settings: { worldType: 'village', lastScene: 's', sceneData: { s: { timeline } } }, scenes: [{ id: 's', name: 'Scene 1' }] }] }));
  });
  await page.goto(origin + '/scene.html?id=p');
  await page.waitForFunction(() => window.appReady && document.querySelector('.aclip') && document.querySelector('.vfx'), null, { timeout: 60000 });
  await page.waitForTimeout(500);
  return { page, context, errors };
}

// Moves the playhead over a clip, then asks the browser which element is painted on top there.
const onTop = (page, selector) => page.evaluate((selector) => {
  const head = document.getElementById('head'), clip = document.querySelector(selector);
  clip.scrollIntoView({ block: 'center' });
  const r = clip.getBoundingClientRect(), x = r.left + r.width / 2;
  head.style.left = x - head.parentElement.getBoundingClientRect().left - 1 + 'px';
  head.style.pointerEvents = 'auto';
  const top = document.elementFromPoint(x, r.top + r.height / 2);
  head.style.pointerEvents = '';
  return top === head;
}, selector);

const results = [];
const check = async (name, fn) => { try { await fn(); results.push('ok   ' + name); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); process.exitCode = 1; } };

const a = await open();
await check('playhead is above unselected audio and VFX clips', async () => {
  assert.equal(await onTop(a.page, '.aclip'), true); assert.equal(await onTop(a.page, '.vfx'), true);
});
await check('playhead is above a selected audio clip and a selected VFX clip', async () => {
  await a.page.locator('.aclip').tap();
  assert.equal(await a.page.locator('.aclip.sel').count(), 1);
  assert.equal(await onTop(a.page, '.aclip.sel'), true);
  await a.page.locator('.vfx').tap();
  assert.equal(await onTop(a.page, '.vfx.sel'), true);
});
await check('playhead does not intercept touches, and the clip can still be dragged and trimmed', async () => {
  assert.equal(await a.page.evaluate(() => getComputedStyle(document.getElementById('head')).pointerEvents), 'none');
  const drag = async (locator, dx) => {
    await locator.scrollIntoViewIfNeeded();
    const b = await locator.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await a.page.mouse.move(x, y); await a.page.mouse.down(); await a.page.mouse.move(x + dx, y, { steps: 5 }); await a.page.mouse.up();
    await a.page.waitForTimeout(400);
  };
  const clip = () => a.page.evaluate(() => JSON.parse(localStorage.getItem('hyperframe.v1')).projects[0].settings.sceneData.s.timeline.audio.clips[0]);
  await drag(a.page.locator('.aclip'), 25); assert.ok((await clip()).t > 1.3);
  await drag(a.page.locator('.aclip [data-edge=end]'), -25); assert.ok((await clip()).duration < 3.7);
});
await check('no page errors and no sideways page scroll', async () => {
  assert.deepEqual(a.errors, []);
  assert.ok(await a.page.evaluate(() => document.documentElement.scrollWidth <= 390));
});
await a.context.close();

for (const hangResume of [false, true]) {
  const b = await open({ hangResume });
  await check(`tone is heard inside the clip and not outside it${hangResume ? ' when resume() never settles' : ''}`, async () => {
    const play = b.page.getByRole('button', { name: '▶ Play' });
    await play.tap();
    await b.page.waitForTimeout(400);
    assert.ok(await b.page.evaluate(() => window.level()) < 0.01, 'sound before the clip starts');
    await b.page.waitForTimeout(1800);
    const heard = await b.page.evaluate(() => window.level());
    assert.ok(heard > 0.2, `silent inside the clip, peak ${heard}`);
    await b.page.waitForTimeout(3500);
    assert.ok(await b.page.evaluate(() => window.level()) < 0.01, 'sound after the clip ends');
  });
  await b.context.close();
}
const c = await open();
await check('after leaving and returning, Play reconnects and Pause silences at once', async () => {
  const button = (name) => c.page.getByRole('button', { name });
  const away = (hidden) => c.page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await button('▶ Play').tap();
  await c.page.waitForTimeout(1800);
  await away(true); await away(false);
  await button('▶ Play').tap();
  await c.page.waitForTimeout(600);
  const heard = await c.page.evaluate(() => window.level());
  assert.ok(heard > 0.2, `silent after return, peak ${heard}`);
  await button('❚❚ Pause').tap();
  await c.page.waitForTimeout(200);
  assert.ok(await c.page.evaluate(() => window.level()) < 0.01, 'still sounding 200ms after Pause');
  console.log((await c.page.evaluate(() => JSON.parse(localStorage.getItem('hyperframe.audiolog')))).filter((l) => /tap|reconnect|clock moving/.test(l)).join('\n'));
  assert.deepEqual(c.errors, []);
});
await c.context.close();
console.log(results.join('\n'));
await browser.close();
server.close();
