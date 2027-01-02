// Living world layer: NPCs, traffic, weather, time of day and its control panel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld as base, makeAsset, release } from './landmarks.js';
import { createAvatar, cleanLook } from './avatar.js';
import { readPrompt } from './worlds.js';
import { store } from './store.js';
export { makeAsset, release };

const STREETS = [8, -34, 44], AVENUES = [-30, 30], EDGE = 84;
let random = Math.random; // export swaps in a seeded generator
const pick = (a) => a[Math.floor(random() * a.length)];
const L = (outfit, shirt, extra = {}) => ({ outfit, shirt, weapon: 'none', ...extra });
const LOOKS = {
  medieval: [L('tunic', '#7a5230'), L('armor', '#8a2f2f', { weapon: 'spear' }), L('coat', '#2f5d46'), L('armor', '#59636f', { weapon: 'sword' })],
  modern: [L('jacket', '#2f66b0'), L('tunic', '#c2383d'), L('coat', '#4a4a52'), L('jacket', '#d9a441')],
  scifi: [L('jacket', '#28a0c8'), L('armor', '#3c4468', { armorStyle: 'futuristic' }), L('coat', '#d8dcec')],
  school: [L('jacket', '#2f4f86'), L('tunic', '#e8e8e8'), L('coat', '#7a3b32')],
  village: [L('tunic', '#8a7a3a'), L('tunic', '#a0563c'), L('coat', '#5c6e3a')],
  horror: [L('coat', '#2c2a30'), L('robe', '#3a3440')],
  fantasy: [L('robe', '#6a3fb0', { weapon: 'staff' }), L('armor', '#c9a83c', { armorStyle: 'fantasy', weapon: 'spear' }), L('coat', '#2f8f9d')],
};
const HAIR = ['short', 'long', 'ponytail', 'side part', 'bob', 'curly'];

// Vehicle parts: [colour, x, y, z, width, height, length].
const wheels = (w, l, r = 0.6) => [-1, 1].flatMap((x) => [-1, 1].map((z) => ['#17181c', x * w, r / 2, z * l, 0.3, r, r]));
const car = (c) => [[c, 0, 0.7, 0, 1.6, 0.6, 3], ['#9fc4d8', 0, 1.25, -0.2, 1.4, 0.55, 1.5], ...wheels(0.8, 1)];
const bus = (c) => [[c, 0, 1.45, 0, 2, 1.8, 5.5], ['#9fc4d8', 0, 1.8, 0, 2.05, 0.6, 5], ...wheels(1, 1.8, 0.8)];
const bike = [['#c2383d', 0, 0.7, 0, 0.35, 0.4, 1.3], ['#17181c', 0, 0.35, 0.65, 0.18, 0.7, 0.7], ['#17181c', 0, 0.35, -0.65, 0.18, 0.7, 0.7], ['#2b3346', 0, 1.25, -0.1, 0.45, 0.8, 0.35]];
const cart = [['#7a5230', 0, 0.9, -0.6, 1.6, 0.6, 2], ['#c9a86a', 0, 1.4, -0.6, 1.3, 0.45, 1.6], ...wheels(0.9, 0, 1).map((p) => [p[0], p[1], p[2], -0.6, p[4], p[5], p[6]]), ['#5a3a22', 0, 1.1, 1.3, 0.7, 0.8, 1.4], ['#5a3a22', 0, 1.75, 2, 0.4, 0.7, 0.5], ['#3a2616', 0, 0.35, 1.3, 0.55, 0.7, 1]];
const tractor = [['#3f8f45', 0, 1, 0.4, 1.2, 0.8, 2.2], ['#9fc4d8', 0, 1.9, -0.4, 1.1, 0.9, 1], ...wheels(0.85, 0.9, 1)];
const flyer = (c, g) => [[c, 0, 0, 0, 1.6, 0.5, 3], [g, 0, -0.3, 0, 1, 0.12, 2.4], [c, 0, 0.05, -0.6, 3.6, 0.1, 0.8]];
const TRAFFIC = {
  modern: [car('#c2383d'), car('#2f66b0'), bus('#2f7d5a'), bike, car('#e8e8ec')],
  school: [bus('#f2b420'), car('#2f4f86'), car('#d9d9d9')],
  medieval: [cart], village: [tractor, cart], horror: [car('#4a3a34'), car('#3a4040')],
  scifi: [flyer('#8fa0c8', '#28e0ff'), flyer('#3c4468', '#c77dff')],
  fantasy: [flyer('#c77dff', '#7ee7f0'), flyer('#e8c766', '#ffffff')],
};
const paint = {};
function vehicle(parts) {
  const by = {};
  for (const [c, x, y, z, w, h, l] of parts) (by[c] ||= []).push(new THREE.BoxGeometry(w, h, l).translate(x, y, z));
  const g = new THREE.Group();
  for (const [c, list] of Object.entries(by)) {
    const mesh = new THREE.Mesh(mergeGeometries(list), (paint[c] ||= new THREE.MeshStandardMaterial({ color: c })));
    list.forEach((p) => p.dispose());
    mesh.userData.owned = true;
    g.add(mesh);
  }
  return g;
}

// Road movement. Walkers use the pavement, vehicles the right-hand lane.
function route(i) {
  const vertical = i % 3 === 2;
  return { vertical, at: vertical ? pick(AVENUES) : STREETS[i % 2 ? 0 : i % 3], s: random() * 60 - 30, dir: random() < 0.5 ? 1 : -1 };
}
function advance(r, step) {
  const before = r.s;
  r.s += r.dir * step;
  for (const c of r.vertical ? STREETS : AVENUES) {
    if ((before - c) * (r.s - c) < 0 && random() < 0.3) {
      Object.assign(r, { vertical: !r.vertical, s: r.at, at: c, dir: random() < 0.5 ? 1 : -1 });
      return;
    }
  }
  if (Math.abs(r.s) > EDGE) { r.s = Math.sign(r.s) * EDGE; r.dir *= -1; }
}
const target = new THREE.Vector3();
function place(node, r, off, y, dt) {
  if (r.vertical) target.set(r.at - r.dir * off, y, r.s);
  else target.set(r.s, y, r.at + r.dir * off);
  if (dt) node.position.lerp(target, Math.min(1, dt * 6));
  else node.position.copy(target);
  const yaw = r.vertical ? (r.dir > 0 ? 0 : Math.PI) : (r.dir * Math.PI) / 2;
  const turn = Math.atan2(Math.sin(yaw - node.rotation.y), Math.cos(yaw - node.rotation.y));
  node.rotation.y += dt ? turn * Math.min(1, dt * 8) : turn;
}

const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', heavy: 'Heavy rain', snow: 'Snow', fog: 'Fog', storm: 'Storm' };
const TIMES = { sunrise: ['Sunrise', 0.75, 0.9, '#f0b48a'], day: ['Day', 1, 1, null], sunset: ['Sunset', 0.7, 0.85, '#d9785a'], night: ['Night', 0.4, 0.7, '#1b2340'] };
const DEFAULTS = { people: 4, traffic: 3, weather: 'clear', strength: 0.6, time: 'day', animate: true };
const env = { ...DEFAULTS };
const $ = (id) => document.getElementById(id);
const sceneKey = () => [$('scene')?.value || '', ($('world')?.value || '') + ':' + ($('prompt')?.value || '').trim()];
let loaded = '', version = 0, previous = [];

async function load() {
  const [scene, world] = sceneKey(), wanted = scene + '|' + world;
  const data = await store.load();
  const id = new URLSearchParams(location.search).get('id');
  const saved = data.projects.find((p) => p.id === id)?.settings.sceneData?.[scene]?.env?.[world];
  if (wanted !== loaded) return;
  Object.assign(env, DEFAULTS, saved);
  for (const key of Object.keys(DEFAULTS)) {
    const input = $('env-' + key);
    if (input) input[input.type === 'checkbox' ? 'checked' : 'value'] = env[key];
  }
  version++;
}
async function save() {
  const [scene, world] = sceneKey(), values = { ...env };
  if (!scene) return;
  const data = await store.load();
  const id = new URLSearchParams(location.search).get('id');
  const project = data.projects.find((p) => p.id === id);
  if (!project) return;
  const all = (project.settings.sceneData ||= {});
  ((all[scene] ||= {}).env ||= {})[world] = values;
  await store.save(data);
}
function panel() {
  if ($('living') || !$('editor')) return;
  const range = (key, label, max, step) => `<label>${label}<input id="env-${key}" type="range" min="0" max="${max}" step="${step}" value="${env[key]}" style="width:100%;min-height:44px"></label>`;
  const select = (key, label, list) => `<label>${label}<select id="env-${key}">${Object.entries(list).map(([v, n]) => `<option value="${v}">${[].concat(n)[0]}</option>`).join('')}</select></label>`;
  const box = document.createElement('details');
  box.id = 'living';
  box.style.padding = '4px 12px';
  box.innerHTML = '<summary style="min-height:44px;line-height:44px">Environment</summary>' + range('people', 'People', 8, 1) + range('traffic', 'Traffic', 6, 1) + select('weather', 'Weather', WEATHER) + range('strength', 'Weather intensity', 1, 0.1) + select('time', 'Time of day', TIMES) + `<label><input id="env-animate" type="checkbox" checked> World animation</label>`;
  $('editor').insertBefore(box, $('hint'));
  $('env-time').value = env.time;
  box.addEventListener('change', (e) => {
    const key = e.target.id.slice(4);
    env[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    version++;
    save().catch((err) => { $('saved').textContent = 'Not saved: ' + err.message; });
  });
}

function particles(snow) {
  const max = 800, pos = new Float32Array(max * (snow ? 3 : 6));
  for (let i = 0; i < max; i++) {
    const p = [random() * 50 - 25, random() * 20, random() * 50 - 25];
    pos.set(snow ? p : [...p, p[0], p[1] + 0.6, p[2]], i * (snow ? 3 : 6));
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = snow
    ? new THREE.Points(geo, (paint.snow ||= new THREE.PointsMaterial({ color: '#ffffff', size: 0.14 })))
    : new THREE.LineSegments(geo, (paint.rain ||= new THREE.LineBasicMaterial({ color: '#a9c4e0', transparent: true, opacity: 0.6 })));
  mesh.userData.owned = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export function makeWorld(type, prompt) {
  previous.forEach((p) => p.avatar.dispose());
  previous = [];
  const world = base(type, prompt);
  const read = type === 'custom' ? readPrompt(prompt).base : type;
  const id = LOOKS[read] ? read : 'village';
  let people = previous, cars = [];
  const flying = id === 'scifi' || id === 'fantasy', parked = id === 'horror';
  const lights = [];
  world.group.traverse((o) => { if (o.isDirectionalLight || o.isHemisphereLight || o.isAmbientLight) lights.push([o, o.intensity]); });
  const rain = particles(false), snow = particles(true);
  world.group.add(rain, snow);
  const sky = new THREE.Color(world.sky), colour = sky.clone(), grey = new THREE.Color('#77808c');
  let applied = -1, last = 0, frozen = 0, flash = 0;

  function populate() {
    while (people.length > env.people) { const p = people.pop(); world.group.remove(p.avatar.root); p.avatar.dispose(); }
    while (people.length < env.people) {
      const i = people.length;
      const avatar = createAvatar(cleanLook({ ...LOOKS[id][i % LOOKS[id].length], hair: pick(HAIR), height: 0.9 + random() * 0.15 }));
      const p = { avatar, r: route(i), speed: 1.2 + random() * 0.6 };
      place(avatar.root, p.r, 3.2, 0, 0);
      world.group.add(avatar.root);
      people.push(p);
    }
    while (cars.length > env.traffic) { const c = cars.pop(); world.group.remove(c.node); c.node.children.forEach((m) => m.geometry.dispose()); }
    while (cars.length < env.traffic) {
      const i = cars.length, list = TRAFFIC[id];
      const c = { node: vehicle(list[i % list.length]), r: route(i), speed: 4 + random() * 2, y: flying ? 6 + (i % 3) * 1.5 : 0 };
      if (id === 'medieval' || id === 'village') c.speed = 2;
      place(c.node, c.r, parked ? 2.2 : 1.2, c.y, 0);
      world.group.add(c.node);
      cars.push(c);
    }
  }
  const blocked = (c) => cars.some((o) => o !== c && o.r.vertical === c.r.vertical && o.r.at === c.r.at && o.r.dir === c.r.dir && (o.r.s - c.r.s) * c.r.dir > 0 && (o.r.s - c.r.s) * c.r.dir < 7);

  function mood() {
    const w = env.weather, [, sun, ambient, tint] = TIMES[env.time] || TIMES.day;
    const gloom = w === 'clear' || w === 'snow' ? 0 : (w === 'storm' ? 0.8 : 0.5) * env.strength;
    const goal = (light, full) => full * (light.isDirectionalLight ? sun * (1 - gloom * 0.6) : ambient);
    const wanted = (tint ? new THREE.Color(tint) : sky.clone()).lerp(grey, env.time === 'night' ? gloom * 0.3 : gloom);
    return { goal, wanted };
  }

  // Export gets its own NPCs, traffic and weather. Returns a function that puts the preview's back.
  function beginExport(generator) {
    const saved = {
      people, cars, last, frozen, flash, applied, colour: colour.clone(), lights: lights.map(([l]) => l.intensity),
      drops: [rain, snow].map((m) => [m.geometry.attributes.position.array.slice(), m.position.clone(), m.geometry.drawRange.count]),
    };
    people.forEach((p) => world.group.remove(p.avatar.root));
    cars.forEach((c) => world.group.remove(c.node));
    random = generator;
    people = [];
    cars = [];
    applied = -1;
    last = frozen = flash = 0;
    for (const m of [rain, snow]) {
      const fresh = particles(m === snow), at = m.geometry.attributes.position;
      at.array.set(fresh.geometry.attributes.position.array);
      at.needsUpdate = true;
      fresh.geometry.dispose();
      m.position.set(0, 0, 0);
    }
    const { goal, wanted } = mood();
    for (const [light, full] of lights) light.intensity = goal(light, full);
    colour.copy(wanted);

    return () => {
      people.forEach((p) => { world.group.remove(p.avatar.root); p.avatar.dispose(); });
      cars.forEach((c) => { world.group.remove(c.node); c.node.children.forEach((m) => m.geometry.dispose()); });
      random = Math.random;
      ({ people, cars, last, frozen, flash, applied } = saved);
      people.forEach((p) => world.group.add(p.avatar.root));
      cars.forEach((c) => world.group.add(c.node));
      colour.copy(saved.colour);
      lights.forEach(([light], n) => { light.intensity = saved.lights[n]; });
      [rain, snow].forEach((m, n) => {
        const [array, position, count] = saved.drops[n];
        m.geometry.attributes.position.array.set(array);
        m.geometry.attributes.position.needsUpdate = true;
        m.position.copy(position);
        m.geometry.setDrawRange(0, count);
      });
    };
  }

  return {
    ...world,
    beginExport,
    update(t) {
      panel();
      const wanted = sceneKey().join('|');
      if (wanted !== loaded) { loaded = wanted; load().catch(console.error); }
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      if (env.animate) frozen = t;
      world.update(frozen);
      if (applied !== version) { applied = version; populate(); }

      for (const p of people) {
        advance(p.r, p.speed * dt);
        place(p.avatar.root, p.r, 3.2, 0, dt);
        const step = Math.sin(t * p.speed * 3.5), a = p.avatar;
        a.legR.hip.rotation.x = step * 0.55;
        a.legL.hip.rotation.x = -step * 0.55;
        a.right.shoulder.rotation.x = -step * 0.4;
        a.left.shoulder.rotation.x = step * 0.4;
      }
      if (!parked) for (const c of cars) {
        if (!blocked(c)) advance(c.r, c.speed * dt);
        place(c.node, c.r, 1.2, c.y + (flying ? Math.sin(t * 2 + c.speed) * 0.3 : 0), dt);
      }

      const w = env.weather, k = env.strength;
      const wet = w === 'rain' || w === 'heavy' || w === 'storm';
      rain.visible = wet;
      snow.visible = w === 'snow';
      const falling = wet ? rain : snow.visible ? snow : null;
      if (falling) {
        const count = Math.floor((w === 'rain' ? 450 : 800) * k), each = wet ? 2 : 1;
        const at = falling.geometry.attributes.position, drop = (wet ? 18 : 2) * dt;
        for (let i = 0; i < count * each; i += each) {
          let y = at.getY(i) - drop;
          if (y < 0) y += 20;
          at.setY(i, y);
          if (wet) at.setY(i + 1, y + 0.6);
        }
        at.needsUpdate = true;
        falling.geometry.setDrawRange(0, count * each);
        const camera = world.group.parent?.userData.focus;
        if (camera) falling.position.set(camera.x, 0, camera.z);
      }

      const { goal, wanted: sunlit } = mood();
      const blend = Math.min(1, dt * 2);
      flash = w === 'storm' && random() < dt * 0.15 * k ? 1 : Math.max(0, flash - dt * 5);
      for (const [light, full] of lights) {
        light.intensity = THREE.MathUtils.lerp(light.intensity, goal(light, full), blend) + (light.isHemisphereLight ? flash : 0);
      }
      const scene = world.group.parent;
      if (!scene?.fog) return;
      target.set(0, 0, 0);
      colour.lerp(sunlit, blend);
      scene.background.copy(colour);
      scene.fog.color.copy(colour);
      if (w === 'fog') { scene.fog.near *= 1 - 0.8 * k; scene.fog.far *= 1 - 0.55 * k; }
    },
  };
}
