// Web Audio playback for one clip, with the clock the timeline follows.
export const audioEnd = (audio) => Math.max(0, ...(audio?.clips || []).map((c) => (Number(c.t) || 0) + (Number(c.duration) || 0)));

export function createAudioEngine({ onInterrupt, onBlocked }) {
  let ctx = null, clip = null, track = null, buffer = null, source = null, position = null, anchor = null, token = 0;

  function context() {
    if (ctx && ctx.state !== 'closed') return ctx;
    // Without this, the iPhone silent switch mutes Web Audio.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // A call, Siri or an app switch moves a running context to "interrupted" or "suspended".
    ctx.onstatechange = () => { if (anchor && ctx.state !== 'running') { stop(); onInterrupt(); } };
    return ctx;
  }
  function halt() {
    if (!source) return;
    try { source.stop(); } catch { /* already stopped */ }
    source.disconnect();
    source = null;
  }
  function stop() {
    token++;
    position = anchor = null;
    halt();
  }
  function schedule() {
    halt();
    anchor = null;
    if (!clip || !buffer || !position || ctx.state !== 'running') return;
    const at = position(), now = ctx.currentTime, into = at - clip.t, skip = Math.max(0, into);
    anchor = { ctx: now, t: at };
    if (skip >= clip.duration) return;
    const gain = ctx.createGain();
    gain.gain.value = track?.mute ? 0 : (clip.volume ?? 1) * (track?.volume ?? 1);
    gain.connect(ctx.destination);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start(now + Math.max(0, -into), (clip.offset || 0) + skip, clip.duration - skip);
  }
  // getTime returns the timeline position in seconds at the moment audio can start.
  async function play(getTime) {
    stop();
    position = getTime;
    if (!buffer) return;
    const mine = token, c = context();
    if (c.state !== 'running') {
      const timer = setTimeout(() => { if (mine === token && c.state !== 'running') onBlocked(); }, 1500);
      try { await c.resume(); } catch { onBlocked(); }
      if (c.state === 'running') clearTimeout(timer);
    }
    if (mine === token) schedule();
  }

  return {
    play,
    stop,
    // Call directly from a tap: Safari only unlocks audio inside a user gesture.
    unlock() {
      if (!clip) return;
      const c = context();
      if (c.state !== 'running') c.resume().catch(() => {});
    },
    set(nextClip, nextTrack, nextBuffer) {
      clip = nextClip; track = nextTrack; buffer = nextBuffer;
      halt();
      anchor = null;
    },
    // Tells the engine a clip is coming, so a Play tap during loading still unlocks audio.
    expect(nextClip) { clip = nextClip; buffer = null; halt(); anchor = null; },
    retry() { if (position) play(position); },
    decode(data) {
      const c = context();
      return new Promise((resolve, reject) => {
        const fail = () => reject(new Error('This file could not be read. Try an MP3, M4A or WAV file.'));
        c.decodeAudioData(data.slice(0), resolve, fail)?.catch(() => {});
      });
    },
    time: () => (anchor && ctx.state === 'running' ? anchor.t + ctx.currentTime - anchor.ctx : null),
  };
}
