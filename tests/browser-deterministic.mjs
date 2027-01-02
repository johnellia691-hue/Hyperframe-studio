// Checks Stage 1 deterministic rendering in headless Chromium (NOT iPhone Safari).
// CHROMIUM_PATH=... PLAYWRIGHT=... THREE_DIR=.../node_modules/three node tests/browser-deterministic.mjs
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
// One browser per scene: software WebGL can crash when contexts pile up.
const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_ARGS ? JSON.parse(process.env.CHROMIUM_ARGS) : [] });

const busy = { people: 4, traffic: 3, weather: 'rain', strength: 1, time: 'night', animate: true };
const quiet = { people: 0, traffic: 0, weather: 'clear', strength: 0.6, time: 'day', animate: true };
const key = (t, x, pose) => ({ t, x, z: 0, r: 0, s: 1, pose });
const timeline = {
  duration: 8, fps: 30, say: [{ id: 'l', who: 'Ann', text: 'Hello', t: 1, end: 3 }],
  tracks: {
    cam: [{ t: 0, p: [0, 3, 10], g: [0, 1.5, 0], fov: 48 }, { t: 4, p: [6, 4, 8], g: [2, 1.5, 0], fov: 40 }],
    i1: [key(0, 0, 'walk'), key(2, 2, 'attack'), key(5, 2, 'idle')],
  },
  vfx: [{ id: 'v1', fx: 'sword_trail', target: 'i1', t: 2, d: 3 }, { id: 'v2', fx: 'purple_aura', target: 'i1', t: 1, d: 4 }],
};

async function open({ world = 'modern', env = busy, line = timeline } = {}) {
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', (route) => route.fulfill({
    contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
    body: fs.readFileSync(path.join(process.env.THREE_DIR, route.request().url().split('three@0.160.0/')[1])),
  }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin + '/README.md');
  await page.evaluate(({ world, env, line }) => {
    const data = { worldType: world, lastScene: 's', sceneData: { s: { world, timeline: line, env: { [world + ':']: env }, items: [{ id: 'i1', kind: 'char', ref: 'c1', x: 0, z: 0 }] } } };
    localStorage.setItem('hyperframe.v1', JSON.stringify({ version: 1, projects: [{ id: 'p', title: 'Test', characters: [{ id: 'c1', name: 'Ann', look: { weapon: 'sword' } }], settings: data, scenes: [{ id: 's', name: 'Scene 1' }] }] }));
  }, { world, env, line });
  await page.goto(origin + '/scene.html?id=p');
  await page.waitForFunction(() => window.appReady && window.hyperframe, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { page, context: browser, errors };
}

// One session; returns a picture of the canvas after each requested time.
const shots = (page, times) => page.evaluate((times) => {
  const s = window.hyperframe.begin({ width: 320, height: 180 });
  try { return times.map((t) => { s.renderAt(t); return document.getElementById('view').toDataURL(); }); }
  finally { s.end(); }
}, times);
const check = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + ': ' + e.message.split('\n')[0]); process.exitCode = 1; } };

const a = await open();
const first = await shots(a.page, [1, 2.5, 4]);
await check('different timestamps give different frames', () => assert.equal(new Set(first).size, 3));
await check('the same timestamp twice gives the same frame', async () => {
  const [x, y] = await shots(a.page, [2.5, 2.5]);
  assert.equal(x, y); assert.equal(x, first[1]);
});
await check('a new session later gives the same frames (traffic ignores the real clock)', async () => {
  await a.page.waitForTimeout(1500);
  assert.deepEqual(await shots(a.page, [1, 2.5, 4]), first);
});
await check('jumping straight to a time matches stepping through every frame (trails included)', async () => {
  const all = await a.page.evaluate(() => {
    const s = window.hyperframe.begin({ width: 320, height: 180 });
    for (let n = 0; n <= 75; n++) s.renderFrame(n);
    const out = document.getElementById('view').toDataURL();
    s.end();
    return out;
  });
  assert.equal(all, first[1]);
});
await check('off-grid times repeat exactly', async () => {
  const [x, , y] = await shots(a.page, [2.0171, 3, 2.0171]);
  assert.equal(x, y);
});
await check('no page errors', () => assert.deepEqual(a.errors, []));
await a.context.close();

await check('a different scene without VFX renders differently (effects are in the frame)', async () => {
  const b = await open({ line: { ...timeline, vfx: [] } });
  assert.notEqual((await shots(b.page, [2.5]))[0], first[1]);
  await b.context.close();
});

// No traffic or effects, so only the camera keys or the character can change the picture.
for (const [name, tracks, same] of [
  ['with no camera keys the current view is held', {}, true],
  ['camera keyframes move the view', { cam: timeline.tracks.cam }, false],
  ['character keyframes and animation change the picture', { i1: timeline.tracks.i1 }, false],
]) {
  await check(name, async () => {
    const d = await open({ world: 'medieval', env: quiet, line: { ...timeline, say: [], vfx: [], tracks } });
    const [x, y] = await shots(d.page, [0, 3]);
    assert.equal(x === y, same);
    await d.context.close();
  });
}

const c = await open({ world: 'medieval', env: quiet });
const button = (name) => c.page.getByRole('button', { name });
const clock = () => c.page.locator('#tl output').textContent();
await check('a session restores the canvas size, time readout and preview picture', async () => {
  await c.page.locator('#ruler').tap({ position: { x: 60, y: 10 } });
  await c.page.waitForTimeout(1500);
  const before = await c.page.screenshot({ clip: await c.page.locator('#view').boundingBox() }), time = await clock();
  await shots(c.page, [0, 3.5]);
  await c.page.waitForTimeout(1500);
  const after = await c.page.screenshot({ clip: await c.page.locator('#view').boundingBox() });
  assert.equal(await clock(), time);
  assert.ok(before.equals(after), 'preview picture changed');
});
await check('Play, Pause, scrub and Stop still work after a session', async () => {
  await button('▶ Play').tap();
  await c.page.waitForTimeout(900);
  await assert.rejects(() => shots(c.page, [1]), /Pause the preview/);
  await button('❚❚ Pause').tap();
  const paused = await clock();
  await c.page.waitForTimeout(500);
  assert.equal(await clock(), paused);
  assert.ok(parseFloat(paused) > 0.5);
  await c.page.locator('#ruler').tap({ position: { x: 150, y: 10 } });
  assert.ok(parseFloat(await clock()) > 2);
  await button('■ Stop').tap();
  assert.match(await clock(), /^0\.00s/);
  assert.deepEqual(c.errors, []);
});
await c.context.close();
server.close();
