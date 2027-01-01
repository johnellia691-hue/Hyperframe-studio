// SIMULATED: checks the state log and recovery order. Not an iPhone test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine } from '../js/audio-engine.js';
import { readAudioLog } from '../js/audio-log.js';

const store = {}, on = {}, sessions = [];
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
globalThis.document = { hidden: false, addEventListener: (t, f) => (on[t] = f) };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { audioSession: { set type(v) { sessions.push(v); } } }, configurable: true });
let live = 0;
class Fake {
  state = 'running'; currentTime = 0;
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
  createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
  createBuffer() { return {}; }
  createBufferSource() {
    const s = { connect() {}, disconnect() {}, start() { if (s.buffer?.duration) live++; }, stop() { live--; } };
    return s;
  }
}
globalThis.window = { AudioContext: Fake };

test('leaving and returning is logged, the session is renewed once, and one source plays', async () => {
  const engine = createAudioEngine({ state: () => ({ tracks: [], clips: [{ id: 'c', assetId: 'a', t: 0, duration: 5 }] }), buffers: new Map([['a', { duration: 5 }]]), onInterrupt() {}, onBlocked() {} });
  engine.unlock(); await engine.play(() => 0);
  assert.equal(live, 1);
  document.hidden = true; on.visibilitychange();
  assert.equal(live, 0);
  document.hidden = false; on.visibilitychange();
  sessions.length = 0;
  engine.unlock(); await engine.play(() => 2);
  assert.equal(live, 1);
  assert.deepEqual(sessions.slice(0, 2), ['auto', 'playback']);
  engine.unlock();
  assert.equal(sessions.filter((v) => v === 'auto').length, 1);
  const log = readAudioLog().join('\n');
  for (const part of ['leaving: running', 'returned:', '1 decoded file(s)', '(stale)', 'audio session renewed', 'scheduled 1 source(s) at 2.00s']) assert.ok(log.includes(part), part);
  engine.stop();
});
