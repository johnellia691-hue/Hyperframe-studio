// SIMULATED tests: real timeline and audio code, fake DOM, clock, AudioContext and IndexedDB.
// They do not replace testing on an iPhone. Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });

const nodes = [], listeners = { doc: {}, win: {} };
const element = (tag) => {
  const n = {
    tag, kids: [], dataset: {}, classList: { add() {}, remove() {} }, value: '', textContent: '',
    append(...k) { this.kids.push(...k); }, prepend(...k) { this.kids.unshift(...k); }, replaceChildren(...k) { this.kids = k; },
    querySelectorAll: () => [], getBoundingClientRect: () => ({ bottom: 300, left: 0 }),
  };
  const style = { setProperty() {} };
  Object.defineProperty(n, 'style', { get: () => style, set() {} });
  nodes.push(n);
  return n;
};
globalThis.document = {
  createElement: element, hidden: false,
  addEventListener: (type, fn) => (listeners.doc[type] ||= []).push(fn),
};
globalThis.addEventListener = (type, fn) => (listeners.win[type] ||= []).push(fn);
globalThis.Option = function (text) { return { text }; };

const contexts = [];
// WebKit's shared output device (SharedAudioDestinationAdapter): one per page, started only
// when no context is attached yet. If iOS kills it, it stays "started" until every context lets go.
const device = { attached: new Set(), started: false, broken: false };
const attach = (c) => { if (!device.started) { device.started = true; device.broken = false; } device.attached.add(c); };
const detach = (c) => { device.attached.delete(c); if (!device.attached.size) device.started = false; };
class FakeContext {
  constructor() { this.state = 'suspended'; this.born = clock; this.dead = false; this.live = new Set(); contexts.push(this); }
  // Advances with the wall clock unless the context has become a zombie.
  get currentTime() { if (!this.dead && !(device.broken && device.attached.has(this))) this.last = (clock - this.born) / 1000; return this.last || 0; }
  async resume() { attach(this); this.dead = false; this.state = 'running'; this.onstatechange?.(); }
  // close() lets go of the device only later, as in a real browser; suspend() lets go at once.
  async suspend() { detach(this); this.dead = false; this.state = 'suspended'; this.onstatechange?.(); }
  async close() { this.state = 'closed'; this.live.clear(); await null; detach(this); }
  createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
  createBufferSource() {
    const ctx = this, source = { connect() {}, disconnect() {}, start() { if (source.buffer?.duration) ctx.live.add(source); }, stop() { ctx.live.delete(source); } };
    return source;
  }
  createBuffer() { return {}; }
  decodeAudioData(data, ok) { ok({ duration: 20 }); }
  set(state) { this.state = state; this.onstatechange?.(); }
}
globalThis.window = { AudioContext: FakeContext };

const request = (result) => { const r = { result }; queueMicrotask(() => r.onsuccess?.()); return r; };
globalThis.indexedDB = {
  open: () => request({
    transaction: () => {
      const tx = { objectStore: () => ({ get: (id) => { const r = { result: { id, data: new ArrayBuffer(8) } }; queueMicrotask(() => tx.oncomplete()); return r; } }) };
      return tx;
    },
  }),
};

const { createTimeline } = await import('../js/timeline.js');
const settle = () => new Promise((r) => setTimeout(r, 10));
const vector = () => { const v = [0, 0, 0]; return { fromArray: (a) => a.forEach((x, i) => (v[i] = x)), toArray: () => [...v] }; };

const scene = (withAudio) => ({
  duration: 20, fps: 30,
  tracks: {
    cam: [{ t: 0, p: [0, 2, 10], g: [0, 1, 0], fov: 48 }, { t: 20, p: [20, 2, 10], g: [20, 1, 0], fov: 48 }],
    hero: [{ t: 0, x: 0, z: 0, r: 0, s: 1, pose: 'walk' }, { t: 20, x: 20, z: 0, r: 0, s: 1, pose: 'idle' }],
  },
  say: [{ id: 'l1', t: 0, end: 20, who: 'Kael', text: 'Hold.' }],
  ...(withAudio && { audio: { tracks: [{ id: 'a', name: 'Audio 1' }], clips: [{ id: 'c', assetId: 'f', trackId: 'a', t: 0, duration: 20 }] } }),
});

async function setup(withAudio = true) {
  nodes.length = 0; contexts.length = 0; device.attached.clear(); device.started = device.broken = false; listeners.doc = {}; listeners.win = {}; document.hidden = false;
  const camera = { position: vector(), fov: 48, updateProjectionMatrix() {} }, controls = { target: vector() };
  const hero = { id: 'hero', kind: 'char', node: { position: { x: 0, set(x) { this.x = x; } }, rotation: {}, scale: { setScalar() {} } } };
  const saved = [];
  const timeline = createTimeline({ host: element('div'), view: element('canvas'), camera, controls, items: () => [hero], label: () => 'Kael', save: async (d) => saved.push(d) });
  const data = scene(withAudio);
  timeline.open(data);
  await settle();
  const button = (text) => nodes.find((n) => n.tag === 'button' && n.textContent === text);
  const play = button('▶ Play'), stop = button('■ Stop');
  const run = (ms) => { let T; for (let i = 0; i < ms / 16; i++) { clock += 16; T = timeline.tick(clock); } return T; };
  return {
    timeline, camera, hero, saved, data, run, play,
    async press() { play.onclick(); await settle(); },
    stop: () => stop.onclick(),
    hide() { document.hidden = true; listeners.doc.visibilitychange.forEach((f) => f()); },
    show() { document.hidden = false; listeners.doc.visibilitychange.forEach((f) => f()); },
    voices: () => contexts.reduce((n, c) => n + c.live.size, 0),
  };
}
const near = (a, b, slack = 0.1) => assert.ok(Math.abs(a - b) <= slack, `${a} is not near ${b}`);

test('background and return: reconnects the same context and resumes in place, in sync', async () => {
  const s = await setup();
  await s.press(); const before = s.run(2000);
  s.hide();
  assert.equal(s.play.textContent, '▶ Play'); assert.equal(s.voices(), 0);
  device.broken = true; // the iOS zombie: still "running", clock frozen
  clock += 60000; s.show();
  near(s.run(500), before);
  await s.press(); const after = s.run(2000);
  near(after, before + 2);
  // Camera and hero ease between keyframes, so compare with the eased position at the same time.
  const k = after / 20, eased = 20 * k * k * (3 - 2 * k);
  near(s.camera.position.toArray()[0], eased, 0.01); near(s.hero.node.position.x, eased, 0.01);
  assert.equal(contexts.length, 2); assert.equal(s.voices(), 1);
});

test('audio clock that freezes with no event pauses, then Play recovers', async () => {
  const s = await setup();
  await s.press(); s.run(1000);
  contexts.at(-1).dead = true;
  const stuck = s.run(2000);
  assert.equal(s.play.textContent, '▶ Play'); assert.equal(s.voices(), 0);
  await s.press(); near(s.run(1000), stuck + 1);
  assert.equal(contexts.length, 2);
});

test('interrupted context (call or Siri) is reconnected on the next Play', async () => {
  const s = await setup();
  await s.press(); const before = s.run(1000);
  contexts.at(-1).set('interrupted');
  assert.equal(s.play.textContent, '▶ Play');
  await s.press(); near(s.run(1000), before + 1);
  assert.equal(contexts.length, 2); assert.equal(s.voices(), 1);
});

test('scene without audio does not jump ahead while hidden', async () => {
  const s = await setup(false);
  await s.press(); const before = s.run(1000);
  s.hide(); clock += 60000; s.show();
  near(s.run(100), before);
  await s.press(); near(s.run(1000), before + 1);
});

test('frames that stop without a visibility event do not skip the timeline', async () => {
  const s = await setup(false);
  await s.press(); const before = s.run(1000);
  clock += 30000;
  near(s.run(16), before);
});

test('repeated cycles keep one voice and one listener; Pause, Stop and data still work', async () => {
  const s = await setup();
  await s.press();
  for (let i = 0; i < 5; i++) {
    s.run(300); s.hide(); listeners.win.pagehide.forEach((f) => f()); s.show(); await s.press();
    assert.equal(s.voices(), 1);
    assert.equal(contexts.filter((c) => c.state !== 'closed').length, 1);
  }
  // One listener each for the timeline and the audio engine, however many cycles run.
  assert.equal(listeners.doc.visibilitychange.length, 2); assert.equal(listeners.win.pagehide.length, 2);
  const at = s.run(300);
  await s.press(); assert.equal(s.voices(), 0); near(s.run(500), at);
  await s.press(); near(s.run(500), at + 0.5);
  s.stop(); assert.equal(s.voices(), 0); assert.equal(s.run(100), 0);
  assert.equal(s.saved.length, 0); assert.deepEqual(s.data, scene(true));
});

test('audio is scheduled even if resume() never settles', async () => {
  const s = await setup();
  const resume = FakeContext.prototype.resume;
  FakeContext.prototype.resume = function () { resume.call(this); return new Promise(() => {}); };
  try {
    await s.press(); s.run(500);
    assert.equal(s.voices(), 1);
  } finally { FakeContext.prototype.resume = resume; }
});

test('first Play uses a context made in the tap, not the one that loaded the files', async () => {
  const s = await setup();
  assert.equal(contexts.length, 1);
  await s.press(); s.run(500);
  assert.equal(contexts.length, 2); assert.equal(contexts[0].state, 'closed');
  assert.equal(contexts[1].live.size, 1);
  // Later taps reuse it.
  await s.press(); await s.press();
  assert.equal(contexts.length, 2); assert.equal(s.voices(), 1);
});

// A second context, like the diagnostic beep: does its clock move?
async function beep() {
  const c = new FakeContext(); await c.resume(); clock += 600;
  const heard = c.currentTime > 0; await c.close(); contexts.pop(); return heard;
}

test('dead shared output device with no event: Play recovers it for the app and the beep', async () => {
  const s = await setup();
  await s.press(); s.run(1000);
  device.broken = true;
  assert.equal(await beep(), false);
  const stuck = s.run(2000);
  assert.equal(s.play.textContent, '▶ Play');
  await s.press(); near(s.run(1000), stuck + 1);
  assert.equal(s.play.textContent, '❚❚ Pause'); assert.equal(s.voices(), 1);
  assert.equal(await beep(), true);
});

test('leaving the page releases the output device, so the beep works before any Play', async () => {
  const s = await setup();
  await s.press(); s.run(1000);
  s.hide(); device.broken = true; clock += 60000; s.show();
  assert.equal(await beep(), true);
});

test('a suspend() that never settles does not block Play', async () => {
  const s = await setup();
  await s.press(); const before = s.run(1000);
  s.hide(); s.show();
  const suspend = FakeContext.prototype.suspend;
  FakeContext.prototype.suspend = () => new Promise(() => {});
  try {
    await s.press(); await new Promise((r) => setTimeout(r, 450));
    near(s.run(500), before + 0.5); assert.equal(s.voices(), 1);
  } finally { FakeContext.prototype.suspend = suspend; }
});

test('a context that stays dead after reconnecting is replaced on the following tap', async () => {
  const s = await setup();
  await s.press(); s.run(1000);
  contexts.at(-1).dead = true;
  Object.defineProperty(contexts.at(-1), 'currentTime', { get: () => 1 });
  s.run(2000); await s.press(); s.run(2000);
  assert.equal(s.play.textContent, '▶ Play'); assert.equal(contexts.length, 2);
  await s.press(); s.run(1000);
  assert.equal(s.play.textContent, '❚❚ Pause'); assert.equal(contexts.length, 3); assert.equal(s.voices(), 1);
});

test('Pause stops every source inside the tap, and Pause during a reconnect stays paused', async () => {
  const s = await setup();
  await s.press(); s.run(500);
  s.play.onclick(); assert.equal(s.voices(), 0);
  await s.press(); s.hide(); s.show();
  s.play.onclick(); s.play.onclick(); await settle(); await settle();
  assert.equal(s.play.textContent, '▶ Play'); assert.equal(s.voices(), 0);
});
