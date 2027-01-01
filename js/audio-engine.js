// Web Audio playback for every clip in a scene, with the clock the timeline follows.
export { audioEnd } from './audio-model.js';
import { audioLog } from './audio-log.js';

export function createAudioEngine({ state, buffers, onInterrupt, onBlocked }) {
  let ctx = null, voices = [], position = null, anchor = null, token = 0;
  // After an interruption iOS Safari can leave a context that says "running" but makes no
  // sound and never advances. Such a context is marked stale and replaced on the next tap.
  let stale = false, watch = null;
  // iPhone Safari can stay silent on a context made while the scene loads, so playback
  // only uses one made inside a tap. Loading still needs a context to decode files.
  let fromTap = false;
  // iPhone Safari shares one output device between every context on the page and only restarts
  // it after all of them have let go. suspend() lets go; opening another context does not.
  // ran: this context has played, so it can be resumed again. tried: reconnected, clock not yet seen.
  let ran = false, tried = false, reconnecting = null, tapAt = null;
  const decoding = new Set();

  const describe = () => (ctx ? `${ctx.state} clock ${(ctx.currentTime || 0).toFixed(2)}s` : 'no context');
  // After another app has had the audio, ask iOS for the session again instead of
  // assigning the value it already holds.
  let interrupted = false;
  function renewSession() {
    try {
      if (!navigator.audioSession) return;
      navigator.audioSession.type = 'auto';
      navigator.audioSession.type = 'playback';
      audioLog('audio session renewed');
    } catch { /* unsupported */ }
  }

  function context() {
    if (ctx && ctx.state !== 'closed') return ctx;
    // Without this, the iPhone silent switch mutes Web Audio.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // A call, Siri or an app switch moves a running context to "interrupted" or "suspended".
    fromTap = ran = tried = false;
    const made = ctx;
    made.onstatechange = () => {
      if (made !== ctx) return;
      audioLog(`statechange: ${describe()}`);
      if (made.state === 'interrupted') stale = true;
      if (anchor && made.state !== 'running') { stale = true; stop(); onInterrupt(); }
      // Safari can start the context while the resume() promise never settles: schedule from here too.
      else if (!anchor && !reconnecting && position && made.state === 'running') schedule();
    };
    return ctx;
  }
  function discard() {
    stop();
    if (ctx) {
      const old = ctx;
      old.onstatechange = null;
      // Let go of the output device now: close() may wait for decoding.
      if (old.state !== 'closed') old.suspend?.()?.catch(() => {});
      // Files may still be decoding on it, so close it only after they finish.
      const close = () => { if (old.state !== 'closed') old.close?.()?.catch(() => {}); };
      if (decoding.size) Promise.allSettled([...decoding]).then(close);
      else close();
    }
    ctx = null;
    stale = false;
  }
  // Release the output device and take it again, keeping the same context.
  function reconnect() {
    const c = ctx;
    stale = false;
    tried = true;
    let late = false;
    const suspended = Promise.resolve(c.suspend()).catch(() => {});
    // WebKit can leave suspend() pending during an interruption, so do not wait for ever.
    const mine = reconnecting = new Promise((resolve) => {
      const timer = setTimeout(() => { late = true; resolve(); }, 400);
      suspended.then(() => { clearTimeout(timer); resolve(); });
    }).then(() => { if (reconnecting === mine) reconnecting = null; });
    // A suspend() that lands late must not leave a playing context stopped.
    suspended.then(() => { if (late && c === ctx && position && !document.hidden) c.resume().catch(() => {}); });
    audioLog(`reconnecting output: ${describe()}`);
  }
  // The audio position, or null. A clock that stays frozen across many frames counts as interrupted.
  function time() {
    if (!anchor || ctx.state !== 'running') return null;
    const wall = performance.now(), clock = ctx.currentTime;
    if (clock > anchor.ctx) {
      tried = false;
      if (tapAt !== null) { audioLog(`clock moving ${Math.round(wall - tapAt)}ms after the Play tap, ${latency()}`); tapAt = null; }
    }
    if (!watch || watch.clock !== clock) watch = { clock, wall, stalled: 0 };
    else {
      // Capped per frame, so one long pause of the page is not mistaken for a dead clock.
      watch.stalled += Math.min(100, wall - watch.wall);
      watch.wall = wall;
      if (watch.stalled >= 750) { stale = true; stop(); onInterrupt(); return null; }
    }
    return anchor.t + clock - anchor.ctx;
  }
  // How far the speaker is behind the clock, where the browser reports it.
  const latency = () => {
    const ms = (v) => (Number.isFinite(v) ? `${Math.round(v * 1000)}ms` : 'not reported');
    return `base latency ${ms(ctx?.baseLatency)}, output latency ${ms(ctx?.outputLatency)}`;
  };
  function halt() {
    for (const v of voices) {
      try { v.source.stop(); } catch { /* already stopped */ }
      v.source.disconnect();
      v.gain.disconnect();
    }
    voices = [];
  }
  // How long the tap now being handled waited for the page's code, to locate any delay.
  function tapped(name) {
    const tap = globalThis.event;
    if (tap?.type !== 'click') return null;
    audioLog(`${name} tap handled after ${Math.round(performance.now() - tap.timeStamp)}ms, ${latency()}`);
    return tap.timeStamp;
  }
  function stop() {
    if (anchor) tapped('Pause/Stop');
    token++;
    position = anchor = watch = null;
    halt();
  }
  const level = (clip, tracks) => {
    const track = tracks.find((t) => t.id === clip.trackId);
    return track?.mute ? 0 : (clip.volume ?? 1) * (track?.volume ?? 1);
  };
  const playable = () => (state()?.clips || []).some((c) => buffers.has(c.assetId));

  function schedule() {
    halt();
    anchor = watch = null;
    if (!position || ctx.state !== 'running' || !playable()) return;
    const audio = state(), at = position(), now = ctx.currentTime;
    anchor = { ctx: now, t: at };
    ran = true;
    const scheduled = ctx;
    // One second later: did the clock really move?
    setTimeout(() => { if (scheduled === ctx && anchor) audioLog(`after 1s: ${describe()}, started at ${now.toFixed(2)}s`); }, 1000);
    for (const clip of audio.clips) {
      const buffer = buffers.get(clip.assetId);
      if (!buffer) continue;
      const offset = clip.offset || 0, into = at - clip.t, skip = Math.max(0, into);
      const length = Math.min(clip.duration, buffer.duration - offset);
      if (skip >= length) continue;
      const gain = ctx.createGain(), source = ctx.createBufferSource();
      gain.gain.value = level(clip, audio.tracks || []);
      gain.connect(ctx.destination);
      source.buffer = buffer;
      source.connect(gain);
      source.start(now + Math.max(0, -into), offset + skip, length - skip);
      voices.push({ id: clip.id, source, gain });
    }
    audioLog(`scheduled ${voices.length} source(s) at ${at.toFixed(2)}s, ${describe()}`);
  }
  // getTime returns the timeline position in seconds at the moment audio can start.
  async function play(getTime) {
    stop();
    position = getTime;
    if (!playable()) return;
    const mine = token, c = context(), pending = reconnecting;
    if (pending) await pending;
    if (mine !== token) return;
    if (pending || c.state !== 'running') {
      const timer = setTimeout(() => { if (mine === token && c.state !== 'running') { stale = true; onBlocked(); } }, 1500);
      try { await c.resume(); } catch { if (mine === token) { stale = true; onBlocked(); } }
      if (c.state === 'running') clearTimeout(timer);
    }
    if (mine === token) schedule();
  }

  // Going to the background: silence everything and distrust the current context.
  const interrupt = () => {
    audioLog(`leaving: ${describe()}`);
    stop();
    if (!ctx) return;
    stale = true;
    interrupted = true;
    // Let go of the output device while away, so a dead one is not carried back.
    if (ctx.state !== 'closed') ctx.suspend?.()?.catch(() => {});
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
    else audioLog(`returned: ${describe()}, ${buffers.size} decoded file(s) in memory`);
  });
  addEventListener('pagehide', interrupt);

  return {
    play,
    stop,
    // Call directly from a tap: Safari only unlocks audio inside a user gesture.
    unlock() {
      if (!state()?.clips?.length) return;
      // Decoded buffers are not tied to a context, so they carry over to the new one.
      tapAt = tapped('Play');
      audioLog(`play tap: ${describe()}${stale ? ' (stale)' : ''}`);
      if (ctx?.state === 'interrupted') interrupted = true;
      // A context that has played is reconnected. It is replaced only if that did not work.
      const broken = ctx && (stale || ctx.state === 'interrupted');
      if (ctx && (!fromTap || ctx.state === 'closed' || (broken && (!ran || tried)))) discard();
      if (interrupted) { interrupted = false; renewSession(); }
      const c = context();
      fromTap = true;
      if (broken && c === ctx && ran) reconnect();
      // resume() straight after suspend() would race it; play() resumes once it has settled.
      else if (c.state !== 'running') c.resume().catch(() => {});
      // Start something inside the tap itself: one silent sample.
      const silence = c.createBufferSource();
      silence.buffer = c.createBuffer(1, 1, 22050);
      silence.connect(c.destination);
      silence.start();
    },
    retry() { if (position) play(position); },
    // Live volume change while a slider is moving.
    preview(clip) {
      for (const v of voices) if (v.id === clip.id) v.gain.gain.value = level(clip, state()?.tracks || []);
    },
    decode(data) {
      const c = context();
      const done = new Promise((resolve, reject) => {
        const fail = () => reject(new Error('This file could not be read. Try an MP3, M4A or WAV file.'));
        c.decodeAudioData(data.slice(0), resolve, fail)?.catch(() => {});
      });
      decoding.add(done);
      done.catch(() => {}).then(() => decoding.delete(done));
      return done;
    },
    time,
  };
}
