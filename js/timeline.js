// Per-scene timeline: camera, character, dialogue and audio tracks on one clock.
import { uid } from './store.js';
import { createAudioLane } from './audio-timeline.js';

const lerp = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
export function sample(keys, t) {
  if (!keys?.length) return null;
  let n = keys.findIndex((k) => k.t > t);
  if (n === 0) return { a: keys[0], b: keys[0], k: 0 };
  if (n < 0) n = keys.length;
  const a = keys[n - 1], b = keys[n] || a;
  let k = a.hold || a === b ? 0 : (t - a.t) / (b.t - a.t);
  return { a, b, k: k * k * (3 - 2 * k) };
}

export function createTimeline({ host, view, camera, controls, items, label, save }) {
  let d, T = 0, zoom = 50, track = 'cam', key = null, clip = null, playing = false, origin = 0, active = false, frame = null, fixed = null;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const css = el('style', { textContent: '#tl{padding:4px 8px;touch-action:manipulation}#tl .row{padding:2px 0;flex-wrap:wrap}#tl .row>*{flex:1 0 56px}#tlscroll{overflow-x:auto;border:1px solid #50566e}.lane{position:relative;height:34px;border-top:1px solid #333a50}.lane.on{background:#252b45}.lane>b{position:sticky;left:4px;font-size:11px;pointer-events:none}.lane>i{position:absolute;top:8px;width:18px;height:18px;margin-left:-9px;transform:rotate(45deg) scale(.8);background:#ffd23f}.lane>i.sel{background:#fff;outline:2px solid #f55}.lane>s{position:absolute;top:14px;height:16px;background:#3a7;font-size:10px;overflow:hidden;white-space:nowrap;text-decoration:none}#ruler{height:30px;touch-action:none;background:repeating-linear-gradient(90deg,#889 0 1px,transparent 1px var(--s))}#ruler span{position:absolute;font-size:10px;top:12px}#head{position:absolute;z-index:5;top:0;bottom:0;width:2px;background:#f55;pointer-events:none}#cap{position:fixed;left:8%;right:8%;text-align:center;background:#000b;color:#fff;padding:6px;border-radius:6px;pointer-events:none}' });
  const time = el('output'), ruler = el('div', { id: 'ruler' }), lanes = el('div'), head = el('div', { id: 'head' });
  // Audio changes save through the same path as keys, so every wrapper sees them.
  const audio = createAudioLane({
    state: () => d?.audio,
    playhead: () => T,
    interrupted: (message) => pause(message),
    update(next, end) {
      d.audio = next;
      if (end > d.duration) d.duration = Math.min(300, Math.ceil(end));
      const saved = save(structuredClone(d));
      draw();
      if (playing) audio.play(elapsed);
      return saved;
    },
  });
  const body = el('div', { style: 'position:relative;isolation:isolate' }, ruler, lanes, audio.lane, head);
  const cap = el('div', { id: 'cap', hidden: true });
  const btn = (text, fn) => el('button', { textContent: text, onclick: fn });
  const tracks = () => [['cam', 'Camera'], ...items().filter((i) => i.kind === 'char').map((i) => [i.id, label(i)]), ['say', 'Dialogue']];
  const list = (id) => (id === 'say' ? d.say : (d.tracks[id] ||= []));
  const snap = (t) => Math.round(Math.max(0, Math.min(d.duration, t)) * d.fps) / d.fps;
  const changed = () => { list(track).sort((a, b) => a.t - b.t); save(structuredClone(d)); draw(); apply(); };

  function apply() {
    if (!d) return;
    active = true;
    const c = sample(d.tracks.cam, T);
    if (c) {
      camera.position.fromArray(c.a.p.map((v, n) => lerp(v, c.b.p[n], c.k)));
      controls.target.fromArray(c.a.g.map((v, n) => lerp(v, c.b.g[n], c.k)));
      camera.fov = lerp(c.a.fov, c.b.fov, c.k);
      camera.updateProjectionMatrix();
    }
    for (const i of items()) {
      const s = sample(d.tracks[i.id], T);
      i.tlPose = s?.a.pose;
      if (!s) continue;
      i.node.position.set(lerp(s.a.x, s.b.x, s.k), 0, lerp(s.a.z, s.b.z, s.k));
      i.node.rotation.y = turn(s.a.r, s.b.r, s.k);
      i.node.scale.setScalar(lerp(s.a.s, s.b.s, s.k));
    }
    const lines = d.say.filter((l) => T >= l.t && T < l.end);
    cap.hidden = !lines.length;
    cap.textContent = lines.map((l) => `${l.who}: ${l.text}`).join(' / ');
    cap.style.top = view.getBoundingClientRect().bottom - 56 + 'px';
    time.value = `${T.toFixed(2)}s · f${Math.round(T * d.fps)}`;
    head.style.left = T * zoom + 'px';
  }
  const elapsed = () => Math.max(0, Math.min(d.duration, (performance.now() - origin) / 1000));
  const seek = (t) => { T = snap(t); origin = performance.now() - T * 1000; frame = null; if (playing) audio.play(elapsed); apply(); };

  function addKey() {
    let data;
    if (track === 'cam') data = { p: camera.position.toArray(), g: controls.target.toArray(), fov: camera.fov };
    else if (track === 'say') {
      const who = items().filter((i) => i.kind === 'char').map(label);
      const name = prompt('Who speaks?\n' + who.join(', '), who[0] || '');
      const text = name && prompt('Dialogue line');
      if (!text) return;
      data = { id: uid(), who: name, text, end: Math.min(d.duration, T + (Number(prompt('Seconds on screen', '2')) || 2)) };
    } else {
      const i = items().find((x) => x.id === track);
      if (!i) return;
      data = { x: i.node.position.x, z: i.node.position.z, r: i.node.rotation.y, s: i.node.scale.x, pose: action.value };
    }
    const keys = list(track), old = track !== 'say' && keys.findIndex((k) => Math.abs(k.t - T) < 0.5 / d.fps);
    key = { t: T, ...data };
    if (old !== false && old >= 0) keys[old] = key; else keys.push(key);
    changed();
  }
  const move = () => {
    if (!key) return;
    if (key.end) key.end = Math.min(d.duration, key.end + T - key.t);
    key.t = T;
    changed();
  };
  const action = el('select', { ariaLabel: 'Action' }, ...['idle', 'walk', 'run', 'jump', 'attack', 'sit', 'cheer'].map((v) => new Option(v)));
  action.onchange = () => { if (key && 'pose' in key) { key.pose = action.value; changed(); } };
  const number = (name, min, max, set) => { const i = el('input', { type: 'number', min, max, ariaLabel: name, title: name, style: 'font-size:16px;width:56px' }); i.onchange = () => { set(Math.max(min, Math.min(max, Number(i.value) || min))); save(structuredClone(d)); seek(T); draw(); }; return i; };
  const length = number('Duration (seconds)', 1, 300, (v) => {
    const need = Math.min(300, Math.ceil(audio.end()));
    d.duration = Math.max(v, need);
    audio.say(v < need ? `Duration stays at ${need}s so audio is not cut off.` : '');
  }), fps = number('Frames per second', 12, 60, (v) => (d.fps = v));
  const play = btn('▶ Play', () => {
    playing = !playing;
    if (playing) { audio.unlock(); seek(T >= d.duration ? 0 : T); }
    else audio.stop();
    play.textContent = playing ? '❚❚ Pause' : '▶ Play';
  });
  const pause = (message) => {
    playing = false; audio.stop(); play.textContent = '▶ Play';
    if (message) audio.say(message);
  };
  const stop = () => { pause(); seek(0); };
  // Pause every scene, with or without audio, so the playhead stays where the viewer left it.
  const hidden = () => { if (playing) pause('Paused in the background. Tap Play to continue.'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidden(); });
  addEventListener('pagehide', hidden);

  host.prepend(el('div', { id: 'tl' }, css,
    el('div', { className: 'row' }, play, btn('■ Stop', stop), time, btn('−', () => { zoom = Math.max(15, zoom / 1.5); draw(); }), btn('+', () => { zoom = Math.min(200, zoom * 1.5); draw(); })),
    el('div', { id: 'tlscroll' }, body),
    el('div', { className: 'row' }, btn('+ Key', addKey), action, btn('Move here', move),
      btn('Copy', () => (clip = key && { track, data: structuredClone(key) })),
      btn('Paste', () => { if (!clip || (clip.track === 'say') !== (track === 'say') || (clip.track === 'cam') !== (track === 'cam')) return; key = { ...structuredClone(clip.data), t: T }; if (track === 'say') key.id = uid(); if (key.end) key.end = T + clip.data.end - clip.data.t; list(track).push(key); changed(); }),
      btn('Cut/Smooth', () => { if (key) { key.hold = !key.hold; changed(); } }),
      btn('Delete key', () => { const l = list(track), n = l.indexOf(key); if (n >= 0) { l.splice(n, 1); key = null; changed(); } })),
    el('div', { className: 'row' }, el('label', {}, 'Secs ', length), el('label', {}, 'FPS ', fps)), audio.panel), cap);

  const scrub = (e) => { pause(); seek((e.clientX - ruler.getBoundingClientRect().left) / zoom); };
  ruler.onpointerdown = (e) => { ruler.setPointerCapture(e.pointerId); scrub(e); };
  ruler.onpointermove = (e) => { if (ruler.hasPointerCapture(e.pointerId)) scrub(e); };

  function draw() {
    if (!d) return;
    body.style.width = d.duration * zoom + 20 + 'px';
    ruler.style.setProperty('--s', zoom + 'px');
    ruler.replaceChildren(...Array.from({ length: Math.floor(d.duration) + 1 }, (_, s) => el('span', { textContent: zoom > 30 || s % 5 === 0 ? s + 's' : '', style: `left:${s * zoom + 2}px` })));
    lanes.replaceChildren(...tracks().map(([id, name]) => {
      const lane = el('div', { className: 'lane' + (id === track ? ' on' : '') }, el('b', { textContent: name }));
      lane.onclick = () => { track = id; key = null; draw(); };
      for (const k of id === 'say' ? d.say : d.tracks[id] || []) {
        const mark = id === 'say'
          ? el('s', { textContent: k.text, style: `left:${k.t * zoom}px;width:${(k.end - k.t) * zoom}px` })
          : el('i', { style: `left:${k.t * zoom}px` });
        if (k === key) mark.className = 'sel';
        mark.onclick = (e) => { e.stopPropagation(); track = id; key = k; if (k.pose) action.value = k.pose; seek(k.t); draw(); };
        lane.append(mark);
      }
      return lane;
    }));
    length.value = d.duration;
    fps.value = d.fps;
    audio.draw(zoom);
    head.style.left = T * zoom + 'px';
  }

  return {
    open(data) {
      d = { duration: 10, fps: 30, tracks: {}, say: [], ...structuredClone(data || {}) };
      playing = false; play.textContent = '▶ Play'; T = 0; key = null; track = 'cam'; active = false; cap.hidden = true;
      // Older scenes have dialogue without ids; add them once and save.
      const unnamed = d.say.some((l) => !l.id);
      d.say = d.say.map((l) => (l.id ? l : { id: uid(), ...l }));
      audio.open();
      for (const i of items()) delete i.tlPose;
      draw();
      time.value = '0.00s · f0';
      if (data) apply();
      if (data && unnamed) save(structuredClone(d));
    },
    draw,
    // Export clock: pose the scene at exactly t, with no frame snapping, audio or wall clock.
    exportAt(t) { fixed = t; T = t; apply(); },
    snapshot: () => ({ T, active, playing }),
    restore(was) {
      fixed = null; T = was.T;
      if (was.active) apply();
      else { active = false; cap.hidden = true; for (const i of items()) delete i.tlPose; time.value = '0.00s · f0'; head.style.left = T * zoom + 'px'; }
    },
    // Returns the timeline time for posing, or null when the scene has not used the timeline.
    tick(now) {
      if (fixed !== null) return fixed;
      if (playing) {
        // While audio is sounding, its clock leads and the picture follows.
        const heard = audio.time();
        // A stalled audio clock pauses playback from inside time().
        if (!playing) return T;
        if (heard !== null) origin = now - heard * 1000;
        // Frames can stop without a visibility event (system overlays, dialogs): do not skip ahead.
        else if (frame !== null && now - frame > 500) origin += now - frame;
        frame = now;
        T = Math.max(0, Math.min(d.duration, (now - origin) / 1000));
        apply();
        if (T >= d.duration) pause();
      }
      return active ? T : null;
    },
  };
}
