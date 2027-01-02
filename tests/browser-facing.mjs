// Face Camera checks in headless Chromium (NOT iPhone Safari).
// CHROMIUM_PATH=... PLAYWRIGHT=... THREE_DIR=.../node_modules/three node tests/browser-facing.mjs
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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_ARGS ? JSON.parse(process.env.CHROMIUM_ARGS) : [] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', (r) => r.fulfill({
  contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
  body: fs.readFileSync(path.join(process.env.THREE_DIR, r.request().url().split('three@0.160.0/')[1])),
}));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(origin + '/README.md');
await page.evaluate(() => {
  const key = (t, x, r, pose) => ({ t, x, z: 0, r, s: 1, pose });
  const line = { duration: 6, fps: 30, say: [], tracks: {
    cam: [{ t: 0, p: [-8, 3, 6], g: [0, 1.5, 0], fov: 48 }, { t: 4, p: [8, 4, 5], g: [1, 1.5, 0], fov: 40 }],
    i1: [key(0, -2, 1.2, 'walk'), key(2, 1, 1.2, 'attack'), key(5, 2, 1.2, 'idle')],
    i2: [key(0, 3, -0.5, 'idle')],
  }, vfx: [{ id: 'v', fx: 'sword_trail', target: 'i1', t: 2, d: 2 }, { id: 'a', fx: 'purple_aura', target: 'i1', t: 1, d: 4 }] };
  const items = [{ id: 'i1', kind: 'char', ref: 'c1', x: -2, z: 0 }, { id: 'i2', kind: 'char', ref: 'c2', x: 3, z: 0 }];
  const data = { world: 'medieval', items, timeline: line, env: { 'medieval:': { people: 0, traffic: 0, weather: 'clear', strength: 0.5, time: 'day', animate: true } } };
  const look = { weapon: 'sword' };
  localStorage.setItem('hyperframe.v1', JSON.stringify({ version: 1, projects: [{ id: 'p', title: 'T', characters: [{ id: 'c1', name: 'Ann', look }, { id: 'c2', name: 'Bo', look }], settings: { worldType: 'medieval', lastScene: 's', sceneData: { s: data, s2: structuredClone(data) } }, scenes: [{ id: 's', name: 'One' }, { id: 's2', name: 'Two' }] }] }));
});
const load = async () => {
  await page.goto(origin + '/scene.html?id=p');
  await page.waitForFunction(() => window.appReady && window.stage, null, { timeout: 60000 });
  await page.waitForTimeout(500);
};
// Angle between where each character was last DRAWN facing and the direction to the camera.
const errorsNow = () => page.evaluate(() => window.stage.items().filter((i) => i.kind === 'char').map((i) => {
  const m = i.node.matrixWorld.elements, c = window.stage.camera.position;
  const drawn = Math.atan2(m[8], m[10]), want = Math.atan2(c.x - m[12], c.z - m[14]);
  return { id: i.id, off: Math.abs(Math.atan2(Math.sin(drawn - want), Math.cos(drawn - want))), drawn, own: i.node.rotation.y };
}));
const faces = async (label) => {
  const [a, b] = await errorsNow();
  assert.ok(a.off < 1e-4, `${label}: off by ${a.off}`);
  assert.ok(Math.abs(a.own - 1.2) < 1e-9, `${label}: own rotation changed to ${a.own}`);
  assert.ok(Math.abs(b.drawn + 0.5) < 1e-6, `${label}: other character was turned`);
};
const frames = (times) => page.evaluate((times) => {
  const s = window.hyperframe.begin({ width: 320, height: 180 });
  try { return times.map((t) => { s.renderAt(t); const m = window.stage.items()[0].node.matrixWorld.elements, c = window.stage.camera.position; const d = Math.atan2(m[8], m[10]) - Math.atan2(c.x - m[12], c.z - m[14]); return { url: document.getElementById('view').toDataURL(), off: Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) }; }); }
  finally { s.end(); }
}, times);
const saved = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('hyperframe.v1')).projects[0].settings.sceneData; return ['s', 's2'].map((s) => d[s].items.map((i) => [i.id, i.faceCam === true, i.r])); });
const time = () => page.locator('#tl output').textContent();
const ruler = (x) => page.locator('#ruler').tap({ position: { x, y: 10 } });
const button = (name) => page.getByRole('button', { name });
const check = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + ': ' + e.message.split('\n')[0]); process.exitCode = 1; } };

await load();
let off;
await check('off by default: characters keep their own rotation', async () => {
  off = await frames([1, 3]);
  await ruler(50); await page.waitForTimeout(800);
  const [a] = await errorsNow();
  assert.ok(Math.abs(a.drawn - 1.2) < 1e-6);
});
await check('enabling turns only the selected character', async () => {
  await page.locator('#item').selectOption('i1');
  await ruler(50);
  await page.locator('#facecam').check();
  await page.waitForTimeout(1500);
  await faces('paused');
});
await check('faces the moving camera during playback, pause and resume', async () => {
  await button('■ Stop').tap();
  await button('▶ Play').tap();
  for (let n = 0; n < 4; n++) { await page.waitForTimeout(600); await faces('playing'); }
  await button('❚❚ Pause').tap();
  const paused = await time();
  await page.waitForTimeout(600); await faces('paused');
  assert.equal(await time(), paused);
  await button('▶ Play').tap(); await page.waitForTimeout(700); await faces('resumed');
  await button('❚❚ Pause').tap();
});
await check('faces the camera when scrubbing', async () => {
  for (const x of [10, 100, 180, 260, 40]) { await ruler(x); await page.waitForTimeout(700); await faces('scrub ' + x); }
});
await check('renderAt faces the camera and repeats exactly, trail and aura included', async () => {
  const a = await frames([1, 3, 3, 1]), b = await frames([1, 3]);
  for (const f of a) assert.ok(f.off < 1e-4, `off by ${f.off}`);
  assert.equal(a[1].url, a[2].url); assert.equal(a[0].url, a[3].url);
  assert.equal(a[0].url, b[0].url); assert.equal(a[1].url, b[1].url);
  assert.notEqual(a[1].url, off[1].url);
  await page.waitForTimeout(800); await faces('preview after export');
});
await check('saved per character and per scene, and survives a reload', async () => {
  assert.deepEqual((await saved()).map((s) => s.map((i) => i[1])), [[true, false], [false, false]]);
  await page.locator('#scene').selectOption('s2');
  await page.waitForTimeout(1200);
  await page.locator('#item').selectOption('i1');
  assert.equal(await page.locator('#facecam').isChecked(), false);
  await page.locator('#scene').selectOption('s');
  await load();
  await page.locator('#item').selectOption('i1');
  assert.equal(await page.locator('#facecam').isChecked(), true);
  await ruler(80); await page.waitForTimeout(800); await faces('after reload');
});
await check('disabling restores normal rotation and identical frames', async () => {
  await page.locator('#facecam').uncheck();
  await page.waitForTimeout(1500);
  const [a] = await errorsNow();
  assert.ok(Math.abs(a.drawn - 1.2) < 1e-6, `drawn ${a.drawn}`);
  const back = await frames([1, 3]);
  assert.equal(back[0].url, off[0].url); assert.equal(back[1].url, off[1].url);
  assert.equal((await saved())[0][0][1], false);
});
await check('no page errors', () => assert.deepEqual(errors, []));
await browser.close();
server.close();
