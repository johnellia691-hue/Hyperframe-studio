// VFX track: a lane inside the existing timeline, driven by its clock. Wraps directed-timeline.js.
import { createTimeline as base, sample } from './directed-timeline.js';
import { EFFECTS, cleanEvent, createVfx } from './vfx.js';
export { sample };

const MAX = 80;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const title = (s) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function createTimeline(opts) {
  const { items, label, host, controls } = opts;
  const vfx = createVfx();
  let events = [], latest = null, selected = null, T = 0, visible = false, preview = null, pending = null, backup = null, signature = '';
  const inner = base({ ...opts, save: (t) => { latest = t; return opts.save({ ...t, vfx: events }); } });

  const q = (s) => host.querySelector(s);
  const durationInput = () => q('[aria-label="Duration (seconds)"]');
  const duration = () => Number(durationInput()?.value) || 10;
  const zoom = () => parseFloat(q('#ruler')?.style.getPropertyValue('--s')) || 50;
  const chars = () => items().filter((i) => i.kind === 'char');
  const persist = () => { latest ||= { duration: duration(), fps: 30, tracks: {}, say: [] }; return opts.save({ ...latest, duration: duration(), vfx: events }); };
  // Lengthen the timeline through its own Duration field, so there is only one duration.
  const fit = () => {
    const need = Math.min(300, Math.ceil(Math.max(0, ...events.map((e) => e.t + e.d))));
    const input = durationInput();
    if (input && need > duration()) { input.value = need; input.onchange(); }
  };
  const commit = () => { fit(); persist(); draw(); };

  host.append(el('style', { textContent: '#vfxlane{position:relative;border-top:1px solid #333a50;min-height:44px}#vfxlane>b{position:sticky;left:4px;font-size:11px;pointer-events:none}.vfx{position:absolute;height:32px;border-radius:5px;font-size:11px;color:#fff;background:#553b8c;overflow:hidden;white-space:nowrap;touch-action:none;box-sizing:border-box;padding:8px 4px;user-select:none;-webkit-user-select:none}.vfx.sel{outline:2px solid #fff}.vfx>i{position:absolute;right:0;top:0;bottom:0;width:16px;background:#fff8}#vfxpanel{padding:4px 8px}#vfxpanel .row{padding:2px 0;flex-wrap:wrap}#vfxpanel .row>*{flex:1 0 90px}#vfxpanel input,#vfxpanel select{font-size:16px;min-height:44px;width:100%;box-sizing:border-box}' }));
  const lane = el('div', { id: 'vfxlane' });
  const effect = el('select', { ariaLabel: 'Effect' }, ...Object.keys(EFFECTS).map((k) => new Option(title(k), k)));
  const target = el('select', { ariaLabel: 'Effect target' });
  const field = (name, props) => { const i = el('input', { ariaLabel: name, ...props }); return [i, el('label', {}, name, i)]; };
  const [start, startL] = field('Start', { type: 'number', min: 0, max: 299, step: 0.1, value: 0 });
  const [length, lengthL] = field('Length', { type: 'number', min: 0.1, max: 300, step: 0.1, value: 2 });
  const [power, powerL] = field('Intensity', { type: 'range', min: 0.1, max: 3, step: 0.1, value: 1 });
  const [color, colorL] = field('Colour', { type: 'color', value: EFFECTS[effect.value][1] });
  const note = el('p', { role: 'status', style: 'font-size:13px;margin:4px 0' });

  const form = () => cleanEvent({ fx: effect.value, target: target.value, t: Number(start.value), d: Number(length.value), intensity: Number(power.value), color: color.value });
  const fill = (e) => { effect.value = e.fx; options(e.target); start.value = +e.t.toFixed(2); length.value = +e.d.toFixed(2); power.value = e.intensity; color.value = e.color; };
  const current = () => events.find((e) => e.id === selected);
  function options(value = target.value) {
    target.replaceChildren(new Option('Scene / centre', ''), ...chars().map((c) => new Option(label(c), c.id)));
    target.value = value;
    if (target.selectedIndex < 0) target.selectedIndex = 0;
  }
  const edit = () => {
    const e = current();
    if (!e) return;
    Object.assign(e, form(), { id: e.id });
    commit();
  };
  effect.onchange = () => { color.value = EFFECTS[effect.value][1]; edit(); };
  for (const i of [target, start, length, power, color]) i.onchange = edit;

  const add = (data) => {
    if (events.length >= MAX) return void (note.textContent = `Limit of ${MAX} effects per scene.`);
    const e = cleanEvent({ ...data, id: '' });
    if (EFFECTS[e.fx][2] === 'blade' && !items().find((i) => i.id === e.target)?.avatar?.right.hand.children.some((o) => o.isGroup) && !items().find((i) => i.id === e.target)?.avatar?.vfxBlades?.length) return void (note.textContent = 'Sword effects need a target character holding a weapon.');
    events.push(e);
    selected = e.id;
    note.textContent = '';
    commit();
  };
  const button = (text, fn) => el('button', { type: 'button', textContent: text, onclick: fn, style: 'min-height:44px' });
  host.querySelector('#tl').after(el('details', { id: 'vfxpanel', open: true },
    el('summary', { textContent: '✨ VFX track', style: 'font-size:16px;padding:8px 0' }),
    el('div', { className: 'row' }, effect, target),
    el('div', { className: 'row' }, startL, lengthL, powerL, colorL),
    el('div', { className: 'row' },
      button('+ Add', () => add(form())),
      button('At playhead', () => { start.value = +T.toFixed(2); edit(); }),
      button('Duplicate', () => { const e = current(); if (e) add({ ...e, t: Math.min(299, e.t + e.d) }); }),
      button('Preview', () => { const e = current(); if (e) preview = { id: e.id, from: performance.now() }; else note.textContent = 'Tap an effect first.'; }),
      button('Delete', () => { events = events.filter((e) => e.id !== selected); selected = null; preview = null; commit(); })),
    note));

  function draw() {
    const body = q('#ruler')?.parentElement;
    if (!body) return;
    if (lane.parentElement !== body) body.insertBefore(lane, body.lastElementChild);
    options(current()?.target ?? target.value);
    const z = zoom(), ends = [];
    const blocks = [...events].sort((a, b) => a.t - b.t).map((e) => {
      let row = ends.findIndex((end) => end <= e.t);
      if (row < 0) row = ends.length;
      ends[row] = e.t + e.d;
      const grip = el('i');
      const block = el('div', { className: 'vfx' + (e.id === selected ? ' sel' : ''), title: title(e.fx) }, title(e.fx), grip);
      const place = () => Object.assign(block.style, { left: e.t * z + 'px', width: Math.max(28, e.d * z) + 'px', top: row * 36 + 6 + 'px' });
      place();
      block.onpointerdown = (down) => {
        down.preventDefault();
        down.stopPropagation();
        const resize = down.target === grip, from = down.clientX, t = e.t, d = e.d;
        let moved = false;
        selected = e.id;
        fill(e);
        lane.querySelectorAll('.sel').forEach((n) => n.classList.remove('sel'));
        block.classList.add('sel');
        block.setPointerCapture(down.pointerId);
        block.onpointermove = (move) => {
          if (Math.abs(move.clientX - from) < 5 && !moved) return;
          moved = true;
          const delta = Math.round(((move.clientX - from) / z) * 10) / 10;
          if (resize) e.d = Math.max(0.1, Math.min(300 - e.t, d + delta));
          else e.t = Math.max(0, Math.min(299, t + delta));
          fill(e);
          place();
        };
        block.onpointerup = block.onpointercancel = () => {
          block.onpointermove = null;
          if (moved) commit();
        };
      };
      return block;
    });
    lane.style.height = Math.max(1, ends.length) * 36 + 8 + 'px';
    lane.replaceChildren(el('b', { textContent: 'VFX' }), ...blocks);
  }

  // AI Director: same JSON, with an optional "vfx" array.
  const box = q('textarea');
  const director = box.parentElement;
  const out = box.nextElementSibling.nextElementSibling.nextElementSibling;
  const read = () => {
    const text = box.value.trim().replace(/^```(?:json)?|```$/g, '').trim();
    if (!text.startsWith('{')) return null;
    let raw;
    try { raw = JSON.parse(text); } catch { return null; }
    if (!Array.isArray(raw.vfx)) return null;
    const list = [], skipped = [];
    for (const v of raw.vfx.slice(0, MAX)) {
      const names = [].concat(v?.who ?? []).filter(Boolean);
      for (const who of names.length ? names : ['']) {
        const ok = cleanEvent({ ...v, fx: v?.effect, id: '', target: '' });
        if (ok) list.push({ ...ok, who: String(who) });
        else skipped.push(`Unknown effect: ${String(v?.effect)}`);
      }
    }
    return { list: list.slice(0, MAX), skipped };
  };
  const importVfx = (plan) => {
    const missing = [];
    backup = structuredClone(events);
    events = plan.list.flatMap(({ who, ...e }) => {
      const c = who && chars().find((i) => label(i).toLowerCase() === who.toLowerCase());
      if (who && !c) { missing.push(`${who} is not in this scene (${e.fx} skipped)`); return []; }
      return [{ ...e, target: c ? c.id : '' }];
    });
    selected = null;
    commit();
    note.textContent = [`Imported ${events.length} effect(s).`, ...plan.skipped, ...missing].join(' ');
  };
  const onClick = (text, fn, capture) => [...director.querySelectorAll('button')].find((b) => b.textContent === text)?.addEventListener('click', fn, capture);
  onClick('Generate Animation Plan', () => {
    const plan = read();
    if (plan) out.textContent += '\n' + [...plan.list.map((e) => `${e.t.toFixed(1)}s  VFX ${e.fx}${e.who ? ' on ' + e.who : ''} (${e.d}s)`), ...plan.skipped].join('\n');
  });
  onClick('Apply to Timeline', () => { pending = read(); backup = null; });
  new MutationObserver(() => {
    if (pending && out.textContent.includes('Applied.')) { const plan = pending; pending = null; importVfx(plan); }
  }).observe(out, { childList: true, characterData: true, subtree: true });
  onClick('Undo last apply', () => { if (backup) { events = backup; backup = null; commit(); } });
  director.append(
    button('Import only VFX from the box', () => { const plan = read(); if (plan) importVfx(plan); else note.textContent = out.textContent = 'No "vfx" array found in that JSON.'; }),
    button('Copy VFX format for Claude', () => {
      const text = `Also include "vfx":[{"t":0,"d":2,"who":["Name"],"effect":"purple_aura","intensity":1,"color":"#9b4dff"}] in the JSON. color is optional, intensity is 0.1-3, omit who for scene effects. Effects: ${Object.keys(EFFECTS)}.`;
      navigator.clipboard.writeText(text).then(() => (out.textContent = 'VFX format copied.'), () => (out.textContent = text));
    }));

  // Stop hides effects until playback or scrubbing starts again.
  [...host.querySelectorAll('#tl button')].find((b) => b.textContent === '■ Stop')?.addEventListener('click', () => { visible = false; preview = null; });
  [...host.querySelectorAll('#tl button')].find((b) => b.textContent === '▶ Play')?.addEventListener('click', () => { visible = true; preview = null; });
  q('#ruler').addEventListener('pointerdown', () => { visible = true; preview = null; });

  // Runs after characters are posed and just before the frame is drawn.
  const render = () => {
    let shown = null;
    if (preview) {
      const e = events.find((x) => x.id === preview.id), u = (performance.now() - preview.from) / 1000;
      if (e && u <= Math.min(e.d, 6)) shown = { e, u };
      else preview = null;
    }
    vfx.update(shown ? [shown.e] : events, (e) => (shown ? shown.u : visible && T >= e.t && T < e.t + e.d ? T - e.t : null), items(), controls.target);
    window.vfxLive = vfx.count;
  };
  const hook = () => {
    const scene = items()[0]?.node.parent || vfx.layer.parent;
    if (scene && vfx.layer.parent !== scene) { scene.add(vfx.layer); scene.onBeforeRender = render; }
  };
  const load = (data) => {
    events = (Array.isArray(data?.vfx) ? data.vfx : []).slice(0, MAX).map(cleanEvent).filter(Boolean);
  };

  return {
    ...inner,
    draw() { inner.draw(); draw(); },
    open(data) {
      vfx.clear();
      load(data);
      latest = data ? structuredClone(data) : null;
      selected = preview = pending = backup = null;
      signature = '';
      visible = false;
      T = 0;
      note.textContent = '';
      inner.open(data);
      draw();
    },
    tick(now) {
      const time = inner.tick(now);
      T = time ?? 0;
      hook();
      // Redraw when zoom, duration or the cast changes.
      const next = [zoom(), duration(), chars().map((c) => c.id)].join();
      if (next !== signature) { signature = next; draw(); }
      return time;
    },
  };
}
