// The audio section of the timeline: tracks, clips, touch editing and import.
import { store, uid } from './store.js';
import { putAudio, getAudio, deleteAudio } from './audio-store.js';
import { createAudioEngine } from './audio-engine.js';
import * as model from './audio-model.js';

const MAX_BYTES = 60 * 1024 * 1024;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const css = `.atrack{position:relative;border-top:1px solid #333a50}.atrack.on{background:#252b45}
.atrack>b{position:sticky;left:4px;font-size:11px;line-height:16px;pointer-events:none}
.aclip{position:absolute;height:40px;box-sizing:border-box;border-radius:5px;background:#27679b;color:#fff;font-size:11px;line-height:40px;overflow:hidden;white-space:nowrap;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
.aclip.sel{touch-action:none;outline:2px solid #ffd23f;z-index:2}.aclip.muted{opacity:.45}.aclip.lost{background:#8a2f3a}
.aclip>span{display:block;padding:0 6px;pointer-events:none;overflow:hidden}.aclip.sel>span{padding:0 26px}
.aclip>i{position:absolute;top:0;bottom:0;background:#ffd23f;cursor:ew-resize}
#apanel button,#apanel select,#apanel input[type=number]{min-height:44px;font-size:16px}#apanel input[type=number]{width:80px}#apanel input[type=range]{width:100%;min-height:44px}`;

// Duplicated clips and scenes share files, so a file is deleted only when no saved clip uses it.
async function release(assetIds) {
  if (!assetIds.length) return;
  const data = await store.load();
  const used = new Set(data.projects.flatMap((p) => Object.values(p.settings.sceneData || {})
    .flatMap((s) => s?.timeline?.audio?.clips?.map((c) => c.assetId) || [])));
  for (const id of new Set(assetIds)) if (!used.has(id)) await deleteAudio(id);
}

export function createAudioLane({ state, update, playhead, interrupted }) {
  const buffers = new Map(), missing = new Set();
  let scene = 0, zoom = 50, busy = false, selected = null, current = null, drag = null;
  // blank is the unsaved default track of a scene without audio; it keeps one id until saved.
  let blank = model.newTrack('Audio 1'), ignoreClick = 0;
  const note = el('p', { role: 'status', style: 'font-size:13px;margin:4px 0' });
  const say = (text) => { note.textContent = text; };
  const engine = createAudioEngine({
    state, buffers,
    onInterrupt: () => interrupted('Audio interrupted. Tap Play to continue.'),
    onBlocked: () => say('Safari has not started the audio. Tap Pause, then Play.'),
  });
  const read = () => model.normalize(state()?.tracks?.length ? state() : { ...state(), tracks: [blank] });
  const clipById = (id) => state()?.clips?.find((c) => c.id === id);
  const trackId = (audio) => (audio.tracks.some((t) => t.id === current) ? current : audio.tracks[0].id);
  const commit = (next) => {
    const saved = update(next, model.audioEnd(next));
    draw();
    return saved;
  };
  // Saves first, then deletes files that no clip anywhere still uses.
  const commitAndRelease = async (next, assetIds) => {
    await commit(next);
    await release(assetIds).catch(() => {});
  };

  async function load(mine) {
    const ids = [...new Set((state()?.clips || []).map((c) => c.assetId))];
    for (const id of buffers.keys()) if (!ids.includes(id)) buffers.delete(id);
    missing.clear();
    for (const id of ids) {
      if (buffers.has(id)) continue;
      try {
        const asset = await getAudio(id);
        if (mine !== scene) return;
        if (!asset) { missing.add(id); continue; }
        const buffer = await engine.decode(asset.data);
        if (mine !== scene) return;
        buffers.set(id, buffer);
      } catch {
        if (mine !== scene) return;
        missing.add(id);
      }
    }
    if (missing.size) say('Some audio is not on this device (shown in red). Delete those clips or import the files again.');
    draw();
    engine.retry();
  }

  async function add(files) {
    const mine = scene, target = trackId(read()), names = [], problems = [];
    let at = playhead();
    busy = true; draw(); say('Importing…');
    for (const file of files) {
      try {
        const type = file.name.split('.').pop().toLowerCase();
        if (!['mp3', 'm4a', 'wav'].includes(type)) throw new Error('choose an MP3, M4A or WAV file.');
        if (file.size > MAX_BYTES) throw new Error('it is over 60 MB.');
        if ((state()?.clips?.length || 0) >= model.MAX_CLIPS) throw new Error(`a scene holds ${model.MAX_CLIPS} clips at most.`);
        const data = await file.arrayBuffer();
        const buffer = await engine.decode(data);
        if (mine !== scene) return;
        if (buffer.duration > model.MAX_SECONDS) throw new Error('audio can be 5 minutes at most.');
        const assetId = uid();
        await putAudio({ id: assetId, name: file.name, type: file.type, size: file.size, createdAt: Date.now(), data });
        if (mine !== scene) return void (await deleteAudio(assetId));
        buffers.set(assetId, buffer);
        const audio = read(), track = audio.tracks.some((t) => t.id === target) ? target : audio.tracks[0].id;
        const clip = model.makeClip({ assetId, name: file.name, duration: buffer.duration, trackId: track, t: at });
        selected = clip.id; current = track;
        await commit({ ...audio, clips: [...audio.clips, clip] });
        at = clip.t + clip.duration;
        names.push(file.name);
      } catch (e) {
        if (mine !== scene) return;
        problems.push(`${file.name}: ${e.message}`);
      }
    }
    if (mine !== scene) return;
    busy = false; draw();
    say([names.length && `Added ${names.join(', ')}.`, problems.length && `Not imported. ${problems.join(' ')}`].filter(Boolean).join(' '));
  }

  // Pointer editing. Touch: tap to select, then drag. Mouse: drag straight away.
  function startDrag(e, id, edge) {
    if (drag || busy || e.button > 0) return;
    if (e.pointerType !== 'mouse' && selected !== id) return;
    e.stopPropagation();
    const node = e.currentTarget.closest('.aclip'), clip = clipById(id);
    drag = { id, edge, node, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, next: null };
    try { node.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    node.onpointermove = moveDrag;
    node.onpointerup = endDrag;
    node.onpointercancel = cancelDrag;
  }
  function moveDrag(e) {
    if (!drag || e.pointerId !== drag.pointer) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.hypot(dx, e.clientY - drag.y) < 6) return;
    drag.moved = true;
    selected = drag.id;
    drag.node.classList.add('sel');
    const audio = read(), clip = audio.clips.find((c) => c.id === drag.id);
    if (!clip) return;
    if (drag.edge) {
      const time = (drag.edge === 'start' ? clip.t : clip.t + clip.duration) + dx / zoom;
      drag.next = model.trimClip(audio, clip.id, drag.edge, time, buffers.get(clip.assetId)?.duration);
    } else {
      const under = [...lanes.querySelectorAll('.atrack')].find((l) => { const r = l.getBoundingClientRect(); return e.clientY >= r.top && e.clientY < r.bottom; });
      drag.next = model.moveClip(audio, clip.id, clip.t + dx / zoom, under?.dataset.id);
      drag.node.style.transform = `translateY(${e.clientY - drag.y}px)`;
    }
    const shown = drag.next.clips.find((c) => c.id === drag.id);
    drag.node.style.left = shown.t * zoom + 'px';
    drag.node.style.width = shown.duration * zoom + 'px';
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { moved, next, id } = drag;
    drag = null;
    if (!moved) return;
    ignoreClick = performance.now() + 300;
    if (!next) return draw();
    current = next.clips.find((c) => c.id === id).trackId;
    commit(next);
  }
  function cancelDrag() { drag = null; draw(); }

  const lanes = el('div');
  function draw(z = zoom) {
    zoom = z;
    if (drag) return;
    const audio = read();
    if (!audio.clips.some((c) => c.id === selected)) selected = null;
    current = trackId(audio);
    lanes.replaceChildren(...audio.tracks.map((track) => {
      const clips = audio.clips.filter((c) => c.trackId === track.id), row = model.rows(clips);
      const lane = el('div', { className: 'atrack' + (track.id === current ? ' on' : '') }, el('b', { textContent: `♪ ${track.name}${track.mute ? ' (muted)' : ''}` }));
      lane.dataset.id = track.id;
      lane.style.height = 18 + 42 * Math.max(1, ...[...row.values()].map((r) => r + 1)) + 'px';
      lane.onclick = () => { if (performance.now() < ignoreClick) return; current = track.id; selected = null; draw(); };
      for (const clip of clips) {
        const sel = clip.id === selected, width = Math.max(6, clip.duration * zoom);
        const node = el('div', { className: `aclip${sel ? ' sel' : ''}${track.mute ? ' muted' : ''}${missing.has(clip.assetId) ? ' lost' : ''}`, title: clip.name }, el('span', { textContent: clip.name || 'Audio' }));
        node.dataset.id = clip.id;
        node.style.cssText = `left:${clip.t * zoom}px;width:${width}px;top:${17 + 42 * row.get(clip.id)}px`;
        node.onpointerdown = (e) => startDrag(e, clip.id, null);
        node.onclick = (e) => { e.stopPropagation(); if (selected !== clip.id) { selected = clip.id; current = track.id; draw(); } };
        if (sel) {
          const handle = Math.max(10, Math.min(24, width / 3));
          for (const edge of ['start', 'end']) {
            const grip = el('i', { ariaLabel: `Trim ${edge}` });
            grip.dataset.edge = edge;
            grip.style.cssText = `width:${handle}px;${edge === 'start' ? 'left' : 'right'}:0`;
            grip.onpointerdown = (e) => startDrag(e, clip.id, edge);
            node.append(grip);
          }
        }
        lane.append(node);
      }
      return lane;
    }));
    drawPanel(audio);
  }

  const button = (text, fn) => el('button', { type: 'button', textContent: text, onclick: fn });
  const input = el('input', { type: 'file', multiple: true, accept: '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav', hidden: true, ariaLabel: 'Audio file' });
  input.onchange = () => { const files = [...input.files]; input.value = ''; if (files.length && !busy) add(files); };

  // Track controls
  const trackName = el('b', { style: 'flex:1 0 100%' });
  const pick = button('Import audio', () => input.click());
  const more = button('+ Audio track', () => {
    const next = model.addTrack(read());
    current = next.tracks[next.tracks.length - 1].id; selected = null;
    commit(next);
  });
  const mute = button('Mute track', () => commit(model.toggleMute(read(), current)));
  const rename = button('Rename track', () => {
    const audio = read(), id = current, mine = scene;
    const name = prompt('Track name', audio.tracks.find((t) => t.id === id).name);
    if (name !== null && mine === scene) commit(model.renameTrack(read(), id, name));
  });
  const dropTrack = button('Delete track', () => {
    const audio = read(), gone = audio.clips.filter((c) => c.trackId === current);
    if (gone.length && !confirm(`Delete this track and its ${gone.length} clip(s)?`)) return;
    const id = current;
    current = null; selected = null;
    commitAndRelease(model.removeTrack(audio, id), gone.map((c) => c.assetId));
  });

  // Selected clip controls
  const clipName = el('b', { style: 'flex:1 0 100%;overflow-wrap:anywhere' });
  const field = (label, apply) => {
    const i = el('input', { type: 'number', step: 0.1, min: 0, ariaLabel: label });
    i.onchange = () => { const clip = clipById(selected), v = Number(i.value); if (clip && Number.isFinite(v) && i.value !== '') commit(apply(read(), clip, v)); else draw(); };
    return i;
  };
  const start = field('Clip start (seconds)', (a, c, v) => model.moveClip(a, c.id, v, c.trackId));
  const length = field('Clip length (seconds)', (a, c, v) => model.trimClip(a, c.id, 'end', c.t + v, buffers.get(c.assetId)?.duration));
  const skip = field('Trim from file start (seconds)', (a, c, v) => model.trimClip(a, c.id, 'start', c.t + v - (c.offset || 0), buffers.get(c.assetId)?.duration));
  const volumeText = el('span');
  const volume = el('input', { type: 'range', min: 0, max: 150, step: 5, ariaLabel: 'Clip volume' });
  volume.oninput = () => {
    const clip = clipById(selected);
    volumeText.textContent = `Volume ${volume.value}%`;
    if (clip) engine.preview({ ...clip, volume: volume.value / 100 });
  };
  volume.onchange = () => { if (clipById(selected)) commit(model.setVolume(read(), selected, volume.value / 100)); };
  const onTrack = el('select', { ariaLabel: 'Move clip to track', style: 'flex:1 0 100%' });
  onTrack.onchange = () => {
    const clip = clipById(selected);
    if (!clip) return;
    current = onTrack.value;
    commit(model.moveClip(read(), clip.id, clip.t, onTrack.value));
  };
  const toHead = button('Audio to playhead', () => { const c = clipById(selected); if (c) commit(model.moveClip(read(), c.id, playhead(), c.trackId)); });
  const copy = button('Duplicate clip', () => {
    const made = model.duplicateClip(read(), selected);
    if (!made.id) return say(`A scene holds ${model.MAX_CLIPS} clips at most.`);
    selected = made.id;
    commit(made.audio);
  });
  const drop = button('Delete clip', () => {
    const clip = clipById(selected);
    if (!clip || !confirm(`Delete "${clip.name || 'this clip'}"?`)) return;
    selected = null;
    commitAndRelease(model.removeClip(read(), clip.id), [clip.assetId]);
  });
  const clipPanel = el('div', {}, el('div', { className: 'row' }, clipName),
    el('div', { className: 'row' }, el('label', {}, 'Start ', start), el('label', {}, 'Length ', length), el('label', {}, 'Trim in ', skip)),
    el('div', {}, volumeText, volume),
    el('div', { className: 'row' }, onTrack, toHead, copy, drop));
  const panel = el('div', { id: 'apanel' }, el('style', { textContent: css }),
    el('div', { className: 'row' }, trackName, pick, more, mute, rename, dropTrack),
    clipPanel, note,
    el('small', { textContent: 'Tap a clip to select it, then drag it or its yellow edges. Audio stays in this browser and is not part of story backups.' }), input);

  function drawPanel(audio) {
    const track = audio.tracks.find((t) => t.id === current), clip = audio.clips.find((c) => c.id === selected);
    trackName.textContent = `Track: ${track.name}`;
    mute.textContent = track.mute ? 'Unmute track' : 'Mute track';
    pick.disabled = busy;
    more.disabled = busy || audio.tracks.length >= model.MAX_TRACKS;
    mute.disabled = rename.disabled = busy;
    dropTrack.disabled = busy || (audio.tracks.length === 1 && !audio.clips.length);
    clipPanel.hidden = !clip;
    if (!clip) return;
    clipName.textContent = `Clip: ${clip.name || 'Audio'}${missing.has(clip.assetId) ? ' (file missing)' : ''}`;
    start.value = +clip.t.toFixed(2);
    length.value = +clip.duration.toFixed(2);
    skip.value = +(clip.offset || 0).toFixed(2);
    volume.value = Math.round((clip.volume ?? 1) * 100);
    volumeText.textContent = `Volume ${volume.value}%`;
    onTrack.replaceChildren(...audio.tracks.map((t) => new Option(`On: ${t.name}`, t.id, false, t.id === clip.trackId)));
    for (const control of clipPanel.querySelectorAll('button,input,select')) control.disabled = busy;
  }

  return {
    lane: lanes,
    panel,
    draw,
    say,
    end: () => model.audioEnd(state()),
    play: engine.play,
    stop: engine.stop,
    unlock: engine.unlock,
    time: engine.time,
    // Called whenever a timeline is opened or closed: silences audio and loads that scene's files.
    open() {
      const mine = ++scene;
      engine.stop();
      busy = false; drag = null; selected = null; current = null; blank = model.newTrack('Audio 1');
      say('');
      load(mine);
    },
  };
}
