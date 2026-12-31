// Web Audio playback for every clip in a scene, with the clock the timeline follows.
export { audioEnd } from './audio-model.js';

export function createAudioEngine({ state, buffers, onInterrupt, onBlocked }) {
  let ctx = null, voices = [], position = null, anchor = null, token = 0;
  // After an interruption iOS Safari can leave a context that says "running" but makes no
  // sound and never advances. Such a context is marked stale and replaced on the next tap.
  let stale = false, watch = null;

  function context() {
    if (ctx && ctx.state !== 'closed') return ctx;
    // Without this, the iPhone silent switch mutes Web Audio.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // A call, Siri or an app switch moves a running context to "interrupted" or "suspended".
    const made = ctx;
    made.onstatechange = () => {
      if (made !== ctx) return;
      if (made.state === 'interrupted') stale = true;
      if (anchor && made.state !== 'running') { stale = true; stop(); onInterrupt(); }
      // Safari can start the context while the resume() promise never settles: schedule from here too.
      else if (!anchor && position && made.state === 'running') schedule();
    };
    return ctx;
  }
  function discard() {
    stop();
    if (ctx) {
      ctx.onstatechange = null;
      if (ctx.state !== 'closed') ctx.close?.()?.catch(() => {});
    }
    ctx = null;
    stale = false;
  }
  // The audio position, or null. A clock that stays frozen across many frames counts as interrupted.
  function time() {
    if (!anchor || ctx.state !== 'running') return null;
    const wall = performance.now(), clock = ctx.currentTime;
    if (!watch || watch.clock !== clock) watch = { clock, wall, stalled: 0 };
    else {
      // Capped per frame, so one long pause of the page is not mistaken for a dead clock.
      watch.stalled += Math.min(100, wall - watch.wall);
      watch.wall = wall;
      if (watch.stalled >= 750) { stale = true; stop(); onInterrupt(); return null; }
    }
    return anchor.t + clock - anchor.ctx;
  }
  function halt() {
    for (const v of voices) {
      try { v.source.stop(); } catch { /* already stopped */ }
      v.source.disconnect();
      v.gain.disconnect();
    }
    voices = [];
  }
  function stop() {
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
  }
  // getTime returns the timeline position in seconds at the moment audio can start.
  async function play(getTime) {
    stop();
    position = getTime;
    if (!playable()) return;
    const mine = token, c = context();
    if (c.state !== 'running') {
      const timer = setTimeout(() => { if (mine === token && c.state !== 'running') { stale = true; onBlocked(); } }, 1500);
      try { await c.resume(); } catch { if (mine === token) { stale = true; onBlocked(); } }
      if (c.state === 'running') clearTimeout(timer);
    }
    if (mine === token) schedule();
  }

  // Going to the background: silence everything and distrust the current context.
  const interrupt = () => { stop(); if (ctx) stale = true; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  addEventListener('pagehide', interrupt);

  return {
    play,
    stop,
    // Call directly from a tap: Safari only unlocks audio inside a user gesture.
    unlock() {
      if (!state()?.clips?.length) return;
      // Decoded buffers are not tied to a context, so they carry over to the new one.
      if (stale || ctx?.state === 'interrupted') discard();
      const c = context();
      if (c.state !== 'running') c.resume().catch(() => {});
    },
    retry() { if (position) play(position); },
    // Live volume change while a slider is moving.
    preview(clip) {
      for (const v of voices) if (v.id === clip.id) v.gain.gain.value = level(clip, state()?.tracks || []);
    },
    decode(data) {
      const c = context();
      return new Promise((resolve, reject) => {
        const fail = () => reject(new Error('This file could not be read. Try an MP3, M4A or WAV file.'));
        c.decodeAudioData(data.slice(0), resolve, fail)?.catch(() => {});
      });
    },
    time,
  };
}
