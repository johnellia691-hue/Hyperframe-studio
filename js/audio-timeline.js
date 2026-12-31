// Audio lane and controls inside the timeline. v0.8.0a edits one clip; other saved clips are kept.
import { store, uid } from './store.js';
import { putAudio, getAudio, deleteAudio } from './audio-store.js';
import { createAudioEngine } from './audio-engine.js';

const MAX_BYTES = 60 * 1024 * 1024, MAX_SECONDS = 300;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// Duplicated scenes share files, so a file is deleted only when no saved scene uses it.
async function release(assetId) {
  const data = await store.load();
  const used = data.projects.some((p) => Object.values(p.settings.sceneData || {})
    .some((s) => s?.timeline?.audio?.clips?.some((c) => c.assetId === assetId)));
  if (!used) await deleteAudio(assetId);
}

export function createAudioLane({ state, update, playhead, interrupted }) {
  let scene = 0, cache = null, zoom = 50, busy = false;
  const note = el('p', { role: 'status', style: 'font-size:13px;margin:4px 0' });
  const say = (text) => { note.textContent = text; };
  const engine = createAudioEngine({
    onInterrupt: () => interrupted('Audio interrupted. Tap Play to continue.'),
    onBlocked: () => say('Safari has not started the audio. Tap Pause, then Play.'),
  });
  const first = () => state()?.clips?.[0];
  const trackOf = (clip) => state()?.tracks?.find((t) => t.id === clip.trackId);

  async function load(clip, mine) {
    try {
      if (cache?.id !== clip.assetId) {
        const asset = await getAudio(clip.assetId);
        if (mine !== scene) return;
        if (!asset) return say('The audio file is not on this device. Import it again.');
        const buffer = await engine.decode(asset.data);
        if (mine !== scene) return;
        cache = { id: clip.assetId, buffer };
      }
      const current = first();
      if (current?.assetId !== cache.id) return;
      engine.set(current, trackOf(current), cache.buffer);
      engine.retry();
    } catch (e) {
      if (mine === scene) say('Audio did not load: ' + e.message);
    }
  }

  async function add(file) {
    if (!/\.(mp3|m4a|wav)$/i.test(file.name) && !/^audio\/(mpeg|mp3|mp4|x-m4a|wav|x-wav|wave)$/.test(file.type)) return say('Choose an MP3, M4A or WAV file.');
    if (file.size > MAX_BYTES) return say('That file is over 60 MB. Choose a smaller one.');
    const mine = scene;
    busy = true; draw(); say('Importing…');
    try {
      const data = await file.arrayBuffer();
      const buffer = await engine.decode(data);
      if (mine !== scene) return;
      if (buffer.duration > MAX_SECONDS) throw new Error('Audio can be 5 minutes at most.');
      const assetId = uid();
      await putAudio({ id: assetId, name: file.name, type: file.type, size: file.size, createdAt: Date.now(), data });
      if (mine !== scene) return void (await deleteAudio(assetId));
      const old = first(), saved = state() || {};
      const tracks = saved.tracks?.length ? saved.tracks : [{ id: uid(), name: 'Audio', type: 'audio', volume: 1, mute: false, solo: false }];
      const clip = { id: uid(), trackId: tracks[0].id, assetId, name: file.name, t: Math.min(old?.t || 0, MAX_SECONDS - buffer.duration), offset: 0, duration: buffer.duration, volume: 1, fadeIn: 0, fadeOut: 0, lineId: null };
      cache = { id: assetId, buffer };
      engine.set(clip, tracks[0], buffer);
      await update({ ...saved, tracks, clips: [clip, ...(saved.clips || []).slice(1)] }, clip.t + clip.duration);
      say(`Added ${file.name} (${buffer.duration.toFixed(1)}s).`);
      if (old) await release(old.assetId);
    } catch (e) {
      if (mine === scene) say('Not imported: ' + e.message);
    } finally {
      if (mine === scene) { busy = false; draw(); }
    }
  }

  const move = () => {
    const clip = first();
    if (!clip) return;
    const next = { ...clip, t: Math.max(0, Math.min(playhead(), MAX_SECONDS - clip.duration)) };
    if (cache?.id === next.assetId) engine.set(next, trackOf(next), cache.buffer);
    else engine.expect(next);
    update({ ...state(), clips: [next, ...state().clips.slice(1)] }, next.t + next.duration);
    say(`Audio now starts at ${next.t.toFixed(2)}s.`);
  };
  const remove = async () => {
    const clip = first();
    if (!clip) return;
    cache = null;
    engine.set(null, null, null);
    await update({ ...state(), clips: state().clips.slice(1) }, 0);
    say('Audio removed from this scene.');
    release(clip.assetId).catch(() => {});
  };

  const input = el('input', { type: 'file', accept: '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav', hidden: true, ariaLabel: 'Audio file' });
  input.onchange = () => { const file = input.files[0]; input.value = ''; if (file) add(file); };
  const button = (text, fn) => el('button', { type: 'button', textContent: text, onclick: fn, style: 'min-height:44px' });
  const pick = button('Import audio', () => input.click()), shift = button('Audio to playhead', move), drop = button('Remove audio', remove);
  const panel = el('div', {}, el('div', { className: 'row' }, pick, shift, drop), note,
    el('small', { textContent: 'Audio stays in this browser and is not part of story backups. Keep your original files.' }), input);
  const lane = el('div', { className: 'lane' });

  function draw(z = zoom) {
    zoom = z;
    const clip = first();
    const blocks = clip ? [el('s', { textContent: clip.name || 'Audio', style: `left:${clip.t * zoom}px;width:${clip.duration * zoom}px;top:17px;height:15px;background:#27679b` })] : [];
    lane.replaceChildren(el('b', { textContent: 'Audio' }), ...blocks);
    pick.textContent = clip ? 'Replace audio' : 'Import audio';
    pick.disabled = busy;
    shift.disabled = drop.disabled = busy || !clip;
  }

  return {
    lane,
    panel,
    draw,
    say,
    play: engine.play,
    stop: engine.stop,
    unlock: engine.unlock,
    time: engine.time,
    // Called whenever a timeline is opened or closed: silences audio and loads that scene's clip.
    open() {
      const mine = ++scene, clip = first();
      engine.stop();
      busy = false;
      say('');
      if (!clip) { cache = null; engine.set(null, null, null); return; }
      engine.expect(clip);
      load(clip, mine);
    },
  };
}
