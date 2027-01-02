// Runs export-test.html in a desktop browser. NOT iPhone Safari: it only checks the page's own logic.
// CHROMIUM_PATH=... PLAYWRIGHT=... MB=.../node_modules node tests/browser-export.mjs [out.mp4]
// MB holds mediabunny@1.66.8 and @mediabunny/aac-encoder@1.66.8. Needs a browser with H.264 encoding.
// Linux browsers have no AAC encoder, so AAC_POLYFILL=1 adds a software one for the test only.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const MB = process.env.MB, polyfill = !!process.env.AAC_POLYFILL;
const CDN = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
const ORIGIN = 'https://test.local';
const js = (body) => ({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
const real = fs.readFileSync(`${MB}/mediabunny/dist/bundles/mediabunny.min.mjs`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_ARGS ? JSON.parse(process.env.CHROMIUM_ARGS) : [] });

// fault: 'stall' = the first encoder never returns output; 'no-aac' = AudioEncoder is missing.
async function run(fault) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  let html = fs.readFileSync(new URL('../export-test.html', import.meta.url), 'utf8');
  // The wrapper that adds the polyfill changes the file, so its integrity hash must go.
  if (polyfill) html = html.replace(/,\n"integrity":\{[^\n]*\}\}/, '}');
  await context.route(ORIGIN + '/export-test.html', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await context.route(CDN, (r) => r.fulfill(js(polyfill ? `export * from '${ORIGIN}/mb.mjs'; import { registerAacEncoder } from '${ORIGIN}/aac.mjs'; registerAacEncoder();` : real)));
  await context.route(ORIGIN + '/mb.mjs', (r) => r.fulfill(js(real)));
  await context.route(ORIGIN + '/aac.mjs', (r) => r.fulfill(js(fs.readFileSync(`${MB}/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.min.mjs`, 'utf8').replace(/from\s*(["'])mediabunny\1/g, `from"${ORIGIN}/mb.mjs"`))));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((fault) => {
    if (fault === 'no-aac') delete window.AudioEncoder;
    if (fault === 'stall') {
      const Real = VideoEncoder;
      let made = 0;
      window.VideoEncoder = class extends Real {
        constructor(init) { const first = made++ === 0; super({ ...init, output: (...a) => { if (!first) init.output(...a); } }); }
        static isConfigSupported(c) { return Real.isConfigSupported(c); }
      };
    }
  }, fault);
  await page.goto(ORIGIN + '/export-test.html');
  await page.click('#run');
  await page.waitForFunction(() => /^(MP4 ready|Failed)/.test(document.getElementById('status').textContent), null, { timeout: 90000 });
  const result = { page, context, errors, status: await page.textContent('#status'), log: await page.textContent('#log') };
  return result;
}

const ok = await run();
console.log(ok.log);
assert.match(ok.status, /^MP4 ready/, ok.status);
assert.match(ok.log, /avc \+ aac, 1280×720, 150 frames/);
assert.deepEqual(ok.errors, []);
if (process.argv[2]) {
  const [download] = await Promise.all([ok.page.waitForEvent('download'), ok.page.click('#download')]);
  await download.saveAs(process.argv[2]);
}
await ok.context.close();
console.log('ok   full export');

const stalled = await run('stall');
assert.match(stalled.log, /quality: failed/);
assert.match(stalled.status, /^MP4 ready/, stalled.log);
await stalled.context.close();
console.log('ok   stalled encoder falls back to the next setting');

const missing = await run('no-aac');
assert.match(missing.status, /^Failed: This browser has no AudioEncoder/);
await missing.context.close();
console.log('ok   missing AudioEncoder shows a clear error');
await browser.close();
