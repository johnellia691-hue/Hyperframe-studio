// TEMPORARY audio diagnostic. To remove: delete this file and its <script> line in scene.html.
// Uses its own AudioContext and only reads saved data. It never writes anything.
const box = document.createElement('div');
box.id = 'audio-diagnostic';
box.style.cssText = 'margin:8px;padding:8px;border:2px dashed #ffd23f;border-radius:6px';
const button = document.createElement('button');
button.type = 'button';
button.textContent = 'Test Audio (diagnostic beep)';
button.style.cssText = 'width:100%;min-height:48px;font-size:16px';
const out = document.createElement('pre');
out.setAttribute('role', 'status');
out.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;margin:8px 0 0';
const history = document.createElement('button');
history.type = 'button';
history.textContent = 'Show audio log';
history.style.cssText = button.style.cssText;
history.onclick = async () => {
  const { readAudioLog } = await import('./audio-log.js');
  out.textContent = readAudioLog().slice(-25).join('\n') || 'The log is empty.';
};
box.append(button, history, out);
document.getElementById('status').before(box);

const describe = (e) => `${e?.name || 'Error'}: ${e?.message || e}`;
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('no answer after ' + ms + ' ms')), ms))]);

// Read-only look at the current scene's clips, to compare with the beep result.
async function clips() {
  const data = JSON.parse(localStorage.getItem('hyperframe.v1') || '{}');
  const project = data.projects?.find((p) => p.id === new URLSearchParams(location.search).get('id'));
  const audio = project?.settings?.sceneData?.[document.getElementById('scene').value]?.timeline?.audio;
  if (!audio?.clips?.length) return ['Clips in this scene: none saved'];
  const { getAudio } = await import('./audio-store.js');
  const lines = [];
  for (const c of audio.clips) {
    const track = audio.tracks?.find((t) => t.id === c.trackId);
    let file = 'missing';
    try { const asset = await within(getAudio(c.assetId), 3000); if (asset) file = `${asset.data?.byteLength ?? 0} bytes`; } catch (e) { file = describe(e); }
    lines.push(`Clip ${c.name || 'Audio'}: starts ${c.t}s, lasts ${c.duration}s, volume ${Math.round((c.volume ?? 1) * 100)}%, track ${track?.mute ? 'MUTED' : 'on'}, file ${file}`);
  }
  return lines;
}

button.onclick = async () => {
  button.disabled = true;
  const errors = [];
  let context, meter, session = 'not supported', first = 'none';
  // Everything up to start() and resume() runs inside the tap, as iPhone Safari requires.
  try {
    // Same setting the app uses, so the silent switch affects both alike.
    if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) { errors.push('audioSession ' + describe(e)); } session = navigator.audioSession.type; }
    context = new (window.AudioContext || window.webkitAudioContext)();
    first = context.state;
    const tone = context.createOscillator(), gain = context.createGain();
    meter = context.createAnalyser();
    tone.frequency.value = 880;
    gain.gain.value = 0.2;
    tone.connect(gain);
    gain.connect(meter);
    meter.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.6);
    within(context.resume(), 2000).catch((e) => errors.push('resume() ' + describe(e)));
  } catch (e) { errors.push(describe(e)); }
  out.textContent = 'Beeping…';
  let peak = 0, state = context?.state || 'not created', seconds = 0;
  try {
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (!meter) break;
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData?.(samples);
      for (const v of samples) peak = Math.max(peak, Math.abs(v));
      state = context.state;
      seconds = context.currentTime;
    }
  } catch (e) { errors.push(describe(e)); }
  const sent = state === 'running' && seconds > 0 && peak > 0.01;
  let saved;
  try { saved = await clips(); } catch (e) { saved = ['Clip check failed. ' + describe(e)]; }
  out.textContent = [
    sent ? 'RESULT: beep sent. Did you HEAR it? The page cannot know that.' : 'RESULT: FAILED, the beep did not play.',
    `AudioContext: ${first} at tap, then ${state}`,
    `Audio clock: ${seconds.toFixed(2)}s. Signal peak: ${peak.toFixed(2)}`,
    `Audio session: ${session}`,
    `Errors: ${errors.join('; ') || 'none'}`,
    ...saved,
    `Browser: ${navigator.userAgent}`,
  ].join('\n');
  context?.close().catch(() => {});
  button.disabled = false;
};
