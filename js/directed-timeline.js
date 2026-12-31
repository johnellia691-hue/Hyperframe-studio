// AI Director: wraps the existing timeline. The built-in planner is rule-based, not an AI model.
import { createTimeline as base, sample } from './timeline.js?base';
import { uid } from './store.js';
import { audioEnd } from './audio-engine.js';
export { sample };

const DUR = { walk: 3, run: 1.6, jump: 1.6, attack: 2, draw: 1, stow: 1, turn: 0.6, sit: 2, cheer: 2, idle: 1 };
const DIST = { wide: 14, medium: 8, close: 4 };
const VERBS = [['walk', 'walks?|approach(?:es)?'], ['run', 'runs?|charges?|rush(?:es)?'], ['jump', 'jumps?|leaps?'], ['draw', 'draws?|unsheathes?|takes? out|pulls? out'], ['stow', 'stows?|sheathes?|puts? away'], ['attack', 'clash(?:es)?|attacks?|swings?|strikes?|slash(?:es)?|fights?'], ['turn', 'turns?|looks?|faces?'], ['sit', 'sits?'], ['cheer', 'cheers?'], ['idle', 'waits?|stands?|stops?']];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const find = (text, names) => names.filter((n) => new RegExp(`\\b${esc(n)}\\b`, 'i').test(text));

export function parse(input, names) {
  const plan = { events: [], camera: [], say: [], skipped: [] };
  const quotes = [];
  const text = input.replace(/["“]([^"”]*)["”]/g, (_, q) => ` §${quotes.push(q) - 1}. `);
  let t = 0, last = [];
  for (const line of text.split(/[.!?;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const quote = line.match(/§(\d+)/);
    if (quote) {
      const who = find(line, names)[0] || last[0];
      const words = quotes[quote[1]];
      if (!who) { plan.skipped.push(words); continue; }
      const d = Math.max(1.5, words.split(' ').length * 0.4);
      plan.say.push({ t, d, who, text: words });
      last = [who]; t += d;
      continue;
    }
    if (/\bcamera\b/i.test(line)) {
      const shot = /clos|zoom(?:s)? in/i.test(line) ? 'close' : /wide|back|zoom(?:s)? out/i.test(line) ? 'wide' : 'medium';
      const fight = plan.events.filter((e) => e.action === 'attack').pop();
      plan.camera.push({ t: /clash|fight|attack/i.test(line) && fight ? fight.t : t, shot });
      continue;
    }
    const re = new RegExp(`\\b(?:${VERBS.map((v) => `(${v[1]})`).join('|')})\\b`, 'gi');
    const hits = [...line.matchAll(re)];
    let done = 0, end = 0;
    hits.forEach((m, n) => {
      let before = line.slice(end, m.index);
      if (n) before = before.split(/\band\b|\bthen\b|,/i).pop();
      end = m.index + m[0].length;
      const named = find(before, names);
      const who = named.length ? named : /\b(they|both)\b/i.test(before) ? [...new Set(plan.events.flatMap((e) => e.who))].slice(-2) : last;
      const action = VERBS[m.slice(1).findIndex(Boolean)][0];
      const after = line.slice(end, hits[n + 1]?.index ?? line.length).split(/\band\b|\bthen\b|,/i)[0];
      const to = /each other/i.test(after) ? 'each' : find(after, names).find((x) => !who.includes(x));
      if (!who.length) return;
      const d = action === 'walk' && /slow/i.test(line) ? 4.5 : DUR[action];
      plan.events.push({ t, d, who, action, to });
      last = who; t += d; done++;
    });
    if (!done) plan.skipped.push(line);
  }
  return plan;
}

// Validates a pasted plan so bad input cannot corrupt a saved timeline.
export function clean(raw, names) {
  const num = (v, d, max = 290) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : d);
  const name = (v) => names.find((n) => n.toLowerCase() === String(v).toLowerCase());
  const list = (v) => (Array.isArray(v) ? v.filter(Boolean).slice(0, 200) : []);
  const skipped = [];
  const events = list(raw.events).flatMap((e) => {
    const who = [].concat(e.who).map(name).filter(Boolean);
    if (!who.length || !Object.hasOwn(DUR, e.action)) { skipped.push(JSON.stringify(e)); return []; }
    return [{ t: num(e.t, 0), d: num(e.d, DUR[e.action], 60) || DUR[e.action], who, action: e.action, to: e.to === 'each' ? 'each' : name(e.to) }];
  });
  const camera = list(raw.camera).map((c) => ({ t: num(c.t, 0), shot: Object.hasOwn(DIST, c.shot) ? c.shot : 'medium' }));
  const say = list(raw.say).filter((l) => name(l.who) && l.text).map((l) => ({ t: num(l.t, 0), d: num(l.d, 2, 60) || 2, who: name(l.who), text: String(l.text).slice(0, 200) }));
  return { events, camera, say, skipped };
}

// cast: { name: { id, x, z, r, s } }. Returns timeline data in the existing format.
export function compile(plan, cast) {
  const state = {}, tracks = {};
  const names = [...new Set([...plan.events.flatMap((e) => e.who), ...plan.events.map((e) => e.to), ...plan.say.map((l) => l.who)])].filter((n) => cast[n]);
  const key = (n, t, pose) => {
    const { x, z, r, s, drawn } = state[n], keys = (tracks[cast[n].id] ||= []);
    const k = { t, x, z, r, s, drawn, pose }, at = keys.findIndex((o) => Math.abs(o.t - t) < 0.02);
    if (at < 0) keys.push(k); else keys[at] = k;
  };
  for (const n of names) {
    state[n] = { ...cast[n], drawn: !plan.events.some((e) => e.action === 'draw' && e.who.includes(n)) };
    key(n, 0, 'idle');
  }
  const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  let end = 3;
  for (const e of [...plan.events].sort((a, b) => a.t - b.t)) {
    const goal = {};
    for (const n of e.who) {
      const me = state[n];
      const otherName = e.to && e.to !== 'each' ? e.to : names.find((o) => o !== n && (e.who.includes(o) || e.action === 'attack'));
      const other = state[otherName];
      if (!other) continue;
      me.r = face(me, other);
      if (!['walk', 'run', 'attack'].includes(e.action)) continue;
      const dx = me.x - other.x, dz = me.z - other.z, len = Math.hypot(dx, dz) || 1;
      const gap = e.action === 'walk' ? 3 : 1.8;
      const mutual = e.to === 'each' || (e.action === 'attack' && e.who.includes(otherName));
      const from = mutual ? { x: (me.x + other.x) / 2, z: (me.z + other.z) / 2 } : other;
      const reach = mutual ? gap / 2 : gap;
      goal[n] = { x: from.x + (dx / len) * reach, z: from.z + (dz / len) * reach };
    }
    for (const n of e.who) {
      key(n, e.t, e.action);
      if (e.action === 'draw' || e.action === 'stow') {
        state[n].drawn = e.action === 'draw';
        key(n, e.t + e.d / 2, e.action);
      }
      Object.assign(state[n], goal[n]);
      key(n, e.t + e.d, 'idle');
    }
    end = Math.max(end, e.t + e.d);
  }
  for (const l of plan.say) end = Math.max(end, l.t + l.d);
  Object.values(tracks).forEach((k) => k.sort((a, b) => a.t - b.t));

  // Camera: side-on, follows the cast, eases between shot sizes.
  const duration = Math.min(300, Math.ceil(end + 1)), cam = [];
  const [a, b] = names.map((n) => cast[n]);
  const side = a && b ? face(a, b) + Math.PI / 2 : 0;
  const cues = [{ t: 0, shot: 'wide' }, ...(plan.camera.length ? plan.camera : [{ t: 1, shot: 'medium' }])].sort((p, q) => p.t - q.t);
  let dist = DIST[cues[0].shot];
  for (let t = 0; t <= duration && names.length; t += 0.5) {
    const at = names.map((n) => { const s = sample(tracks[cast[n].id], t); return [s.a.x + (s.b.x - s.a.x) * s.k, s.a.z + (s.b.z - s.a.z) * s.k]; });
    const x = at.reduce((v, p) => v + p[0], 0) / at.length, z = at.reduce((v, p) => v + p[1], 0) / at.length;
    const spread = Math.max(0, ...at.map((p) => Math.hypot(p[0] - x, p[1] - z)));
    const shot = cues.filter((c) => c.t <= t + 0.5).pop().shot;
    dist += (DIST[shot] - dist) * 0.6;
    const d = Math.max(dist, spread * (shot === 'close' ? 2 : 2.4));
    cam.push({ t, p: [x + Math.sin(side) * d, 1.6 + d * 0.22, z + Math.cos(side) * d], g: [x, 1.7, z], fov: 48 });
  }
  return { duration, fps: 30, tracks: { ...tracks, cam }, say: plan.say.map((l) => ({ t: l.t, end: l.t + l.d, who: l.who, text: l.text })) };
}

export function createTimeline(opts) {
  let data = null, plan = null, previous;
  const inner = base({ ...opts, save: (t) => { data = t; return opts.save(t); } });
  const { items, label, host } = opts;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const big = 'min-height:48px;margin:4px 0;width:100%;font-size:16px';
  const box = el('textarea', { rows: 6, style: 'width:100%;box-sizing:border-box;font:16px system-ui', placeholder: 'Describe the scene in English, or paste a plan from Claude', ariaLabel: 'Scene description' });
  const who = el('div'), out = el('div', { style: 'white-space:pre-wrap;font-size:15px' });
  const button = (text, fn) => el('button', { textContent: text, style: big, onclick: fn });
  const people = () => [...($('person')?.options || [])].filter((o) => o.value).map((o) => ({ ref: o.value.slice(5), name: o.text }));
  const chosen = () => [...who.querySelectorAll('input:checked')].map((i) => i.value);
  const context = () => `World: ${$('world')?.selectedOptions[0]?.text}. Scene: ${$('scene')?.selectedOptions[0]?.text}.`;
  const refresh = () => {
    who.replaceChildren(el('p', { textContent: context() }), ...people().map((p) => el('label', { style: 'display:block;padding:10px 0' }, el('input', { type: 'checkbox', value: p.name, checked: true }), ' ' + p.name)));
  };
  const clear = () => { plan = null; out.textContent = ''; apply.disabled = true; };

  const generate = () => {
    const text = box.value.trim().replace(/^```(?:json)?|```$/g, '').trim();
    clear();
    if (!text) return;
    try {
      plan = text.startsWith('{') ? clean(JSON.parse(text), chosen()) : parse(text, chosen());
    } catch { out.textContent = 'That plan is not valid JSON.'; return; }
    const rows = [
      ...plan.events.map((e) => [e.t, `${e.who.join(' & ')}: ${e.action}${e.to ? ' → ' + (e.to === 'each' ? 'each other' : e.to) : ''}`]),
      ...plan.camera.map((c) => [c.t, `Camera: ${c.shot}`]),
      ...plan.say.map((l) => [l.t, `${l.who} says “${l.text}”`]),
    ].sort((a, b) => a[0] - b[0]);
    out.textContent = [...rows.map((r) => `${r[0].toFixed(1)}s  ${r[1]}`), ...plan.skipped.map((s) => 'Not understood: ' + s)].join('\n');
    apply.disabled = !plan.events.length && !plan.say.length;
  };

  const put = (next) => { data = next; inner.open(next); return opts.save(next); };
  async function applyPlan() {
    if (data && Object.values(data.tracks || {}).some((k) => k.length) && !confirm('Replace the timeline keys for this cast and camera?')) return;
    const used = [...new Set([...plan.events.flatMap((e) => [...e.who, e.to]), ...plan.say.map((l) => l.who)])];
    let added = 0;
    for (const p of people()) {
      if (!used.includes(p.name) || items().some((i) => i.kind === 'char' && i.ref === p.ref)) continue;
      $('person').value = 'char:' + p.ref;
      $('person').dispatchEvent(new Event('change'));
      const item = items().find((i) => i.ref === p.ref);
      if (!item) { out.textContent = 'Choose a world type first.'; return; }
      item.node.position.x += added++ * 9 - 4;
      await new Promise((done) => setTimeout(done, 50));
    }
    const cast = {};
    for (const i of items()) if (i.kind === 'char' && !cast[label(i)]) cast[label(i)] = { id: i.id, x: i.node.position.x, z: i.node.position.z, r: i.node.rotation.y, s: i.node.scale.x };
    const made = compile(plan, cast);
    // Never shorten the scene below its audio, and keep the ids of unchanged lines.
    made.duration = Math.min(300, Math.max(made.duration, Math.ceil(audioEnd(data?.audio))));
    const earlier = [...(data?.say || [])];
    made.say = made.say.map((l) => {
      const n = earlier.findIndex((o) => o.who === l.who && o.text === l.text);
      return { id: (n >= 0 && earlier.splice(n, 1)[0].id) || uid(), ...l };
    });
    previous = data;
    await put({ ...data, ...made, tracks: { ...data?.tracks, ...made.tracks }, say: made.say.length ? made.say : data?.say || [] });
    out.textContent += '\nApplied. Press ▶ Play on the timeline.';
  }
  const apply = button('Apply to Timeline', applyPlan);
  // Undo restores the earlier animation but keeps the audio as it is now.
  const undo = () => {
    if (previous === undefined) return;
    const old = previous || { duration: 10, fps: 30, tracks: {}, say: [] };
    put(data?.audio ? { ...old, audio: data.audio, duration: Math.min(300, Math.max(old.duration || 10, Math.ceil(audioEnd(data.audio)))) } : old);
    previous = undefined;
  };

  const prompt = () => `Reply with JSON only for an animation plan. Format: {"events":[{"t":0,"d":3,"who":["Name"],"action":"walk","to":"OtherName or each"}],"camera":[{"t":0,"shot":"wide"}],"say":[{"t":1,"d":2,"who":"Name","text":"..."}]}. Actions: ${Object.keys(DUR)}. Shots: ${Object.keys(DIST)}. Times are seconds. Characters: ${chosen()}. ${context()} Scene: ${box.value}`;
  host.append(el('details', { style: 'padding:8px', ontoggle: (e) => e.target.open && refresh() },
    el('summary', { textContent: '🎬 AI Director', style: 'font-size:18px;padding:12px 0' }),
    who, box,
    button('Generate Animation Plan', generate),
    button('Copy prompt for Claude', () => navigator.clipboard.writeText(prompt()).then(() => (out.textContent = 'Copied. Paste into Claude, then paste its reply in the box above.'), () => (out.textContent = prompt()))),
    out, apply,
    button('Undo last apply', undo),
    button('Clear', () => { box.value = ''; clear(); })));
  apply.disabled = true;

  // Weapon draw and stow, layered on the existing pose loop through each avatar's effect hook.
  let now = null;
  const hook = (i) => {
    const a = i.avatar, effect = a.effect;
    let shown = true;
    a.directed = true;
    a.effect = (t) => {
      effect(t);
      const keys = now === null ? null : data?.tracks?.[i.id];
      const past = keys?.filter((k) => k.t <= now + 0.001) || [];
      const drawn = past.filter((k) => 'drawn' in k).pop()?.drawn ?? true;
      if (drawn !== shown) a.setDrawn((shown = drawn));
      const pose = past[past.length - 1]?.pose;
      if (pose !== 'draw' && pose !== 'stow') return;
      const start = [...past].reverse().findIndex((k) => k.pose !== pose);
      const from = past[start < 0 ? 0 : past.length - start].t;
      const reach = -2.6 * Math.sin(Math.PI * Math.min(1, now - from));
      a.right.shoulder.rotation.x = reach;
      if (a.dual) a.left.shoulder.rotation.x = reach;
    };
  };

  return {
    ...inner,
    open(next) { data = next ? structuredClone(next) : null; previous = undefined; clear(); inner.open(next); setTimeout(refresh); },
    tick(time) {
      now = inner.tick(time);
      for (const i of items()) if (i.avatar && !i.avatar.directed) hook(i);
      return now;
    },
  };
}
