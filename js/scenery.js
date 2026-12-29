// v0.4.7: richer district scenery, custom district generation and placement help.
// scene.html maps locations.js to this file.
import * as THREE from 'three';
import { builtIn, createManager as baseManager, dress as baseDress } from './locations.js?base';
import { makeAsset, release } from './details.js';
export { builtIn };

const rnd = (n) => Math.abs(Math.sin(n * 78.233) * 43758.5453) % 1;
const mats = {};
const M = (color, glow = 0) => (mats[color + glow] ||= new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: glow ? 0.3 : 0.85, flatShading: true }));
function add(g, geo, color, x, y, z, { glow = 0, ry = 0, rz = 0, rx = 0 } = {}) {
  const m = new THREE.Mesh(geo, M(color, glow));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.receiveShadow = true;
  m.userData.owned = true;
  g.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const asset = (g, name, x, z, ry = 0, s = 1) => {
  const item = makeAsset(name);
  if (!item) return;
  item.position.set(x, 0, z);
  item.rotation.y = ry;
  item.scale.setScalar(s);
  item.children.forEach((m) => { m.castShadow = false; });
  g.add(item);
};
// Animates only while on screen, so distant or hidden scenery costs nothing.
const bob = (mesh, height, speed, spin = 0) => {
  const base = mesh.position.y, seed = mesh.position.x;
  mesh.onBeforeRender = () => {
    const t = performance.now() / 1000;
    mesh.position.y = base + Math.sin(t * speed + seed) * height;
    if (spin) mesh.rotation.y = t * spin + seed;
  };
};

function crystal(g, x, y, z, size, color, float) {
  const geo = new THREE.OctahedronGeometry(size, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + rnd(Math.round(p.getX(i) * 9 + p.getZ(i) * 31 + x)) * 0.5;
    p.setXYZ(i, p.getX(i) * 0.55 * k, p.getY(i) * 1.8, p.getZ(i) * 0.55 * k);
  }
  geo.computeVertexNormals();
  const m = add(g, geo, color, x, y, z, { glow: 0.55, ry: x, rz: float ? 0 : (rnd(z) - 0.5) * 0.6 });
  if (float) bob(m, 0.4, 0.8, 0.25);
}
const COLORS = ['#9b5cff', '#3d7bff', '#2ee6e0', '#ffc94d'];
function crystals(g, x, z, seed = 1) {
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996, r = 3 + rnd(i + seed) * 12, size = 0.35 + rnd(i * 3 + seed) * 1.1, float = i % 3 === 0;
    crystal(g, x + Math.sin(a) * r, float ? 3 + rnd(i) * 7 : size * 1.2, z + Math.cos(a) * r, size, COLORS[i % 4], float);
  }
  const points = [];
  for (let i = 0; i < 120; i++) points.push(x + (rnd(i) - 0.5) * 26, 0.5 + rnd(i + 7) * 9, z + (rnd(i + 19) - 0.5) * 26);
  const cloud = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.PointsMaterial({ color: 0xcfe8ff, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false }));
  cloud.userData.owned = true;
  g.add(cloud);
}
function column(g, x, z, h, color = '#a79fbc') {
  add(g, cyl(0.45, 0.55, h), color, x, h / 2, z);
  add(g, box(1.3, 0.3, 1.3), color, x, 0.15, z);
  if (h > 3) add(g, box(1.2, 0.35, 1.2), color, x, h, z);
}
function temple(g, x, z, color = '#b9b29a') {
  for (let i = 0; i < 3; i++) add(g, box(12 - i * 1.4, 0.45, 9 - i * 1.4), color, x, 0.22 + i * 0.45, z);
  for (let i = 0; i < 4; i++) for (const s of [-2.4, 2.4]) if (!(i === 3 && s > 0)) column(g, x - 3.6 + i * 2.4, z + s, i === 1 && s < 0 ? 2.4 : 5.2, color);
  add(g, box(6.5, 0.6, 6), color, x - 1.6, 5.6, z, { rz: 0.04 });
  add(g, new THREE.ConeGeometry(4.6, 2.2, 4), '#7d6f9e', x - 1.6, 7, z, { ry: Math.PI / 4 });
}
function dragon(g, x, z, face) {
  add(g, box(2, 1.2, 2), '#6d6872', x, 0.6, z);
  add(g, new THREE.TorusGeometry(0.8, 0.35, 6, 10, 4.6), '#4f8a63', x, 2, z, { ry: face + Math.PI / 2 });
  add(g, box(0.8, 0.7, 1.3), '#4f8a63', x + Math.sin(face) * 0.7, 3.1, z + Math.cos(face) * 0.7, { ry: face });
  for (const s of [-1, 1]) {
    add(g, new THREE.ConeGeometry(0.14, 0.7, 5), '#d8cfae', x + Math.cos(face) * 0.3 * s, 3.7, z - Math.sin(face) * 0.3 * s);
    add(g, box(1.7, 0.12, 0.9), '#3f7050', x + Math.cos(face) * 1.3 * s, 2.7, z - Math.sin(face) * 1.3 * s, { ry: face, rz: s * 0.5 });
  }
}
function boat(g, x, z, ry, size = 1) {
  const hull = new THREE.Shape([[-1, -2.4], [1, -2.4], [1.2, 0.6], [0, 2.8], [-1.2, 0.6]].map(([a, b]) => new THREE.Vector2(a * size, b * size)));
  const parts = new THREE.Group();
  add(parts, new THREE.ExtrudeGeometry(hull, { depth: 0.8 * size, bevelEnabled: false }).rotateX(Math.PI / 2), '#7a4a2c', 0, 0.9 * size, 0);
  add(parts, cyl(0.08, 0.1, 4.6 * size, 6), '#5b3d28', 0, 3 * size, 0);
  add(parts, box(0.06, 2.6 * size, 1.9 * size), '#efe6d0', 0, 3.4 * size, 0.95 * size);
  parts.position.set(x, 0, z);
  parts.rotation.y = ry;
  g.add(parts);
  // The hull drives the bobbing of the whole boat.
  const m = parts.children[0];
  m.onBeforeRender = () => { parts.rotation.z = Math.sin(performance.now() / 700 + x) * 0.04; };
}
function harbour(g, x, z) {
  const water = add(g, box(26, 0.1, 14), '#2f78ad', x, 0.12, z + 7, { glow: 0.12 });
  bob(water, 0.04, 1.4);
  add(g, box(26, 0.4, 0.8), '#8d857a', x, 0.2, z - 0.2);
  for (const dx of [-7, 3]) {
    add(g, box(2.2, 0.25, 11), '#8b6a44', x + dx, 0.45, z + 5);
    for (let i = 0; i < 4; i++) for (const s of [-1.2, 1.2]) add(g, cyl(0.16, 0.16, 1.4, 6), '#5b3d28', x + dx + s, 0.5, z + 1 + i * 3);
  }
  boat(g, x - 2, z + 9, 0.2, 0.8);
  boat(g, x - 11.5, z + 8, -0.4, 1.1);
  for (let i = 0; i < 16; i++) {
    const px = x - 11 + rnd(i) * 22, pz = z - 1.5 - rnd(i + 5) * 3;
    if (i % 3 === 0) add(g, box(1, 1, 1), '#a57c48', px, 0.5, pz, { ry: i });
    else if (i % 3 === 1) add(g, cyl(0.45, 0.45, 1.1), '#8a5a33', px, 0.55, pz);
    else add(g, new THREE.TorusGeometry(0.4, 0.13, 5, 10), '#c9b285', px, 0.14, pz, { rx: Math.PI / 2 });
  }
  for (let i = 0; i < 22; i++) add(g, new THREE.ConeGeometry(0.18, 1 + rnd(i), 4), '#5f8a3a', x + (i % 2 ? 13.4 : -13.4), 0.5, z + rnd(i + 2) * 13);
  ['cottage', 'shop', 'cottage'].forEach((n, i) => asset(g, i === 1 ? 'market stall' : n, x - 8 + i * 8, z - 9, 0, i === 2 ? 0.8 : 1));
}
function ruins(g, x, z) {
  temple(g, x - 3, z - 4);
  for (let i = 0; i < 9; i++) column(g, x + 6 + rnd(i) * 7, z - 8 + i * 2, 1 + rnd(i + 3) * 3.5);
  for (const s of [-1, 1]) add(g, box(2.4, 0.5, 4), '#8d85a3', x + 3, 1.3, z + 9 + s * 3.4, { rx: s * -0.3 });
  for (const r of [2.5, 3.6]) add(g, new THREE.TorusGeometry(r, 0.07, 4, 48), '#7ee7f0', x + 1, 0.1, z + 5, { glow: 1, rx: Math.PI / 2 });
  for (let i = 0; i < 10; i++) add(g, box(0.25, 0.04, 0.8), '#7ee7f0', x + 1 + Math.sin(i * 0.628) * 3, 0.1, z + 5 + Math.cos(i * 0.628) * 3, { glow: 1, ry: i * 0.628 });
}
function forest(g, x, z) {
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, r = 4 + rnd(i) * 11, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = 1.5 + rnd(i + 4) * 3;
    if (i % 4 === 0) {
      add(g, cyl(0.25, 0.6, h * 1.4, 6), '#4b3560', px, h * 0.7, pz, { rz: (rnd(i) - 0.5) * 0.4 });
      for (let k = 0; k < 3; k++) add(g, new THREE.IcosahedronGeometry(1.5 - k * 0.3, 0), ['#6b3fd1', '#2f9d8f', '#b4479a'][(i + k) % 3], px + (k - 1) * 0.9, h * 1.4 + k * 0.6, pz);
    } else {
      add(g, cyl(0.09, 0.14, h * 0.4, 6), '#e8dcc4', px, h * 0.2, pz);
      add(g, new THREE.SphereGeometry(h * 0.22, 8, 4, 0, 6.3, 0, 1.6), COLORS[i % 4], px, h * 0.4, pz, { glow: 0.6 });
    }
  }
  for (let i = 0; i < 18; i++) bob(add(g, new THREE.IcosahedronGeometry(0.09, 0), '#d7ff9a', x + (rnd(i) - 0.5) * 20, 1 + rnd(i + 8) * 4, z + (rnd(i + 2) - 0.5) * 20, { glow: 1 }), 0.6, 1.2);
}
function island(g, x, z) {
  add(g, new THREE.ConeGeometry(8, 7, 9), '#6a5f7e', x, 4.5, z, { rx: Math.PI });
  add(g, cyl(8.2, 8, 0.8, 9), '#4f9a78', x, 8.3, z);
  temple(new THREE.Group(), 0, 0);
  for (let i = 0; i < 6; i++) column(g, x + Math.sin(i) * 4, z + Math.cos(i) * 4, 0.1);
  for (let i = 0; i < 4; i++) add(g, cyl(0.35, 0.4, 3.5), '#d9d0ee', x - 2 + i * 1.3, 10.4, z - 2);
  add(g, box(5, 0.4, 1.4), '#d9d0ee', x, 12.3, z - 2);
  for (let i = 0; i < 9; i++) crystal(g, x + Math.sin(i * 0.7) * 6.5, 9.6, z + Math.cos(i * 0.7) * 6.5, 0.6, COLORS[i % 4], i % 2);
  for (let i = 0; i < 5; i++) add(g, new THREE.IcosahedronGeometry(1, 0), '#8b5cf6', x + 4 - i, 9.5, z + 2 + (i % 2));
  bob(add(g, box(1.8, 8.4, 0.15), '#7fe3ff', x - 3, 4.2, z + 7.6, { glow: 0.6 }), 0.08, 5);
  add(g, cyl(3.5, 3.5, 0.1, 20), '#5fdcff', x - 3, 0.1, z + 8, { glow: 0.4 });
}
function industry(g, x, z) {
  add(g, box(24, 0.05, 6), '#3d3e44', x, 0.04, z + 3);
  for (let i = 0; i < 12; i++) add(g, box(0.1, 0.02, 2), '#18181c', x - 10 + i * 1.8, 0.08, z + 3 + (rnd(i) - 0.5) * 3, { ry: rnd(i + 1) * 3 });
  [[-7, 5, '#8a5a48'], [2, 7, '#6d6f78'], [9, 4, '#7d6a52']].forEach(([dx, h, c], i) => {
    add(g, box(7, h, 6), c, x + dx, h / 2, z - 6);
    for (let k = 0; k < 3; k++) add(g, new THREE.ConeGeometry(1.6, 1.2, 4), '#4a4c55', x + dx - 2.2 + k * 2.2, h + 0.6, z - 6, { ry: 0.785 });
    for (let k = -2; k <= 2; k++) add(g, box(0.8, 0.9, 0.08), i === 1 ? '#22242a' : '#e8c860', x + dx + k * 1.2, h * 0.6, z - 2.95, { glow: i === 1 ? 0 : 0.25 });
  });
  for (const dx of [-10, -8]) add(g, cyl(0.6, 0.8, 12), '#7b5348', x + dx, 6, z - 9);
  for (let i = 0; i < 9; i++) add(g, cyl(0.6, 0.6, 1.3, 8), i % 2 ? '#3f6f8a' : '#b0662e', x - 6 + i * 1.5, 0.65, z + 8 + rnd(i), { rz: i % 4 === 0 ? 1.57 : 0 });
  add(g, box(0.5, 8, 0.5), '#d6a42c', x + 11, 4, z + 6);
  add(g, box(9, 0.4, 0.4), '#d6a42c', x + 7.5, 8, z + 6);
  add(g, cyl(0.04, 0.04, 3, 4), '#22242a', x + 4, 6.5, z + 6);
}
function temples(g, x, z) {
  temple(g, x, z - 6, '#b59f78');
  for (let i = 0; i < 9; i++) add(g, box(3, 0.08, 1.4), '#8d8374', x + (i % 2) * 0.15, 0.06, z + i * 1.6 - 0.5);
  for (const s of [-1, 1]) {
    dragon(g, x + s * 4, z + 2, 0);
    for (let i = 0; i < 3; i++) asset(g, 'street lamp', x + s * 2.6, z + 4 + i * 3.5);
  }
}
function cemetery(g, x, z) {
  for (let i = 0; i < 30; i++) asset(g, 'tombstone', x - 8 + (i % 6) * 3.2, z - 7 + Math.floor(i / 6) * 3, (rnd(i) - 0.5) * 0.4);
  for (let i = 0; i < 8; i++) asset(g, 'dead tree', x + Math.sin(i * 0.785) * 12, z + Math.cos(i * 0.785) * 12, i);
}
function green(g, x, z) {
  add(g, cyl(13, 13, 0.06, 32), '#5f9a4a', x, 0.03, z);
  add(g, cyl(3, 3.3, 0.6, 16), '#b9b4aa', x, 0.3, z);
  add(g, cyl(2.6, 2.6, 0.1, 16), '#4fb4d8', x, 0.62, z, { glow: 0.3 });
  for (let i = 0; i < 12; i++) asset(g, i % 3 ? 'tree' : 'bench', x + Math.sin(i * 0.524) * 10, z + Math.cos(i * 0.524) * 10, i * 0.524 + Math.PI);
}
function town(g, x, z) {
  add(g, cyl(12, 12, 0.05, 32), '#8d857a', x, 0.03, z);
  ['shop', 'cottage', 'apartment', 'market stall', 'shop', 'cottage'].forEach((n, i) => asset(g, n, x + Math.sin(i * 1.047) * 10, z + Math.cos(i * 1.047) * 10, i * 1.047 + Math.PI, 0.8 + rnd(i) * 0.3));
  add(g, cyl(0.5, 0.9, 7, 8), '#c9c3b4', x, 3.5, z);
  add(g, new THREE.OctahedronGeometry(0.9), '#d8b44a', x, 7.6, z, { glow: 0.3 });
}

const THEMES = [
  [/dragon|temple|shrine|monk|sacred/, temples], [/industr|factory|warehouse|machine|junk/, industry], [/crystal|gem|magic|enchant/, (g, x, z) => { forest(g, x, z); crystals(g, x, z, 9); }],
  [/harbou?r|dock|port|pier|fish|bay|water/, harbour], [/grave|cemet|tomb|haunt|ghost/, cemetery], [/ruin|ancient|lost/, ruins], [/forest|wood|jungle/, forest], [/park|garden|plaza/, green],
];
const themeFor = (d) => THEMES.find(([re]) => re.test((d.name + ' ' + (d.description || '')).toLowerCase()))?.[1] || town;

// A name sign, path and planting so each built-in district is recognisable.
function marker(g, d, i) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3b2a1c';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#f4e8c8';
  ctx.font = 'bold 24px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(d.name, 128, 41, 240);
  const sign = add(g, box(5, 1.25, 0.15), '#ffffff', d.x, 2.6, d.z + 15);
  // Cached by name, so switching worlds does not pile up textures.
  sign.material = mats['sign:' + d.name] ||= new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) });
  for (const s of [-2.2, 2.2]) add(g, box(0.18, 2.4, 0.18), '#5b3d28', d.x + s, 1.2, d.z + 15);
  add(g, box(2.4, 0.05, 6), ['#9a9286', '#8d7355', '#b4aea4'][i % 3], d.x, 0.06, d.z + 12);
  for (let k = 0; k < 14; k++) {
    const a = k * 0.449 + i;
    add(g, new THREE.IcosahedronGeometry(0.45 + rnd(k + i) * 0.4, 0), ['#4f8a3c', '#6a9a3f', '#3f7a52'][k % 3], d.x + Math.sin(a) * 14, 0.35, d.z + Math.cos(a) * 14);
  }
}

export function dress(group, type, prompt) {
  baseDress(group, type, prompt);
  const extra = new THREE.Group();
  // The village's crop fields would cover the Riverside district.
  if (builtIn(type, prompt)[0].id.startsWith('village'))
    group.traverse((o) => { if (o.isInstancedMesh && ['c9b04a', '7a9a3a', '6e5134'].includes(o.material.color.getHexString())) o.visible = false; });
  builtIn(type, prompt).slice(1).forEach((d, i) => {
    marker(extra, d, i);
    if (d.kit === 'harbour') {
      // Replace the simple pond with a full waterfront.
      for (const o of [...group.children]) if (Math.hypot(o.position.x - d.x, o.position.z - d.z) < 12) { release(o); group.remove(o); }
      harbour(extra, d.x, d.z);
    }
    if (d.id.startsWith('fantasy')) {
      const make = { crystals, ruins, magicwood: forest, island }[d.kit];
      if (!make) return;
      for (const o of [...group.children]) if (o.isGroup && Math.hypot(o.position.x - d.x, o.position.z - d.z) < 15) { release(o); group.remove(o); }
      if (d.kit !== 'island') return make(extra, d.x, d.z);
      // Smaller and set back, so it does not block the view of the district.
      const isle = new THREE.Group();
      island(isle, 0, 0);
      isle.scale.setScalar(0.65);
      isle.position.set(d.x, 0, d.z - 9);
      extra.add(isle);
    }
  });
  group.add(extra);
}

// Keep a dropped item off its neighbours and optionally on a grid. Runs before the studio saves.
function assist(api) {
  const canvas = api.renderer.domElement;
  const setting = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
  const state = { snap: setting('hyperframe.snap', 'off'), space: setting('hyperframe.space', 'on') };
  const row = document.createElement('div');
  row.className = 'row';
  for (const [key, label] of [['snap', 'Grid snap'], ['space', 'Avoid overlap']]) {
    const b = document.createElement('button');
    b.id = 'a-' + key;
    const paint = () => { b.textContent = `${label}: ${state[key]}`; };
    b.onclick = () => {
      state[key] = state[key] === 'on' ? 'off' : 'on';
      try { localStorage.setItem('hyperframe.' + key, state[key]); } catch { /* not remembered */ }
      paint();
    };
    paint();
    row.append(b);
  }
  document.getElementById('hint').before(row);

  const items = () => api.scene.children.filter((o) => o.isGroup && o.children.length === 1 && o.userData.scenery !== true);
  const marked = () => {
    const ring = api.scene.children.find((o) => o.geometry?.type === 'RingGeometry' && o.visible);
    return ring && items().find((o) => Math.hypot(o.position.x - ring.position.x, o.position.z - ring.position.z) < 0.01);
  };
  let start = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.isPrimary) { const node = marked(); start = node && { node, at: node.position.clone() }; } else start = null; }, true);
  canvas.addEventListener('pointerup', () => {
    if (!start || start.node.position.distanceTo(start.at) < 0.05) return;
    const p = start.node.position;
    if (state.snap === 'on') p.set(Math.round(p.x), 0, Math.round(p.z));
    if (state.space === 'on') {
      const radius = (o) => { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return Math.min(4, Math.min(s.x, s.z) * 0.45); };
      const own = radius(start.node);
      for (const o of items()) {
        if (o === start.node) continue;
        const gap = own + radius(o), dx = p.x - o.position.x, dz = p.z - o.position.z, dist = Math.hypot(dx, dz);
        if (dist < gap) p.set(o.position.x + (dist ? dx / dist : 1) * gap, 0, o.position.z + (dist ? dz / dist : 0) * gap);
      }
    }
  }, true);
}

export function createManager(api) {
  let scenery = null, built = '';
  // Hide street buildings inside custom districts; they return if the district is deleted.
  const gone = new THREE.Matrix4().makeScale(0, 0, 0), matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  function clearStreets(list) {
    api.scene.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      const original = (mesh.userData.original ||= mesh.instanceMatrix.array.slice());
      mesh.instanceMatrix.array.set(original);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        at.setFromMatrixPosition(matrix);
        // Roads and other world-wide pieces sit at the origin, so leave those.
        if ((at.x || at.z) && list.some((d) => Math.hypot(at.x - d.x, at.z - d.z) < 18)) mesh.setMatrixAt(i, gone);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  // Scenery for the player's own districts, chosen from each name.
  function rebuild(force) {
    const list = api.world().key ? api.custom() : [];
    const signature = api.world().key + JSON.stringify(list);
    if (!force && signature === built) return;
    built = signature;
    if (scenery) { api.scene.remove(scenery); release(scenery); }
    scenery = new THREE.Group();
    scenery.userData.scenery = true;
    for (const d of list) themeFor(d)(scenery, d.x, d.z);
    api.scene.add(scenery);
    clearStreets(list);
  }
  const manager = baseManager({
    ...api,
    saveCustom: async (list) => { await api.saveCustom(list); rebuild(); },
  });
  assist(api);
  return { ...manager, refresh: () => { rebuild(); manager.refresh(); } };
}
