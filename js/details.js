// Detail layer over worlds.js: textures, architecture, roads and vegetation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLDS, readPrompt, makeWorld as baseWorld, makeAsset as baseAsset } from './worlds.js';

const cache = {};
const once = (key, make) => (cache[key] ||= make());
function texture(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}
// Light patterns that the material colour tints.
const PATTERN = {
  brick: [32, 16, 2], tile: [24, 16, 3], paving: [64, 64, 1], wood: [16, 128, 1], noise: [0, 0, 1],
};
const pattern = (kind, repeat = PATTERN[kind][2]) => once(kind + repeat, () => texture(128, 128, (g) => {
  const [bw, bh] = PATTERN[kind];
  g.fillStyle = '#ececec';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(0,0,0,${((i * 7) % 10) / 90})`;
    g.fillRect((i * 53) % 128, (i * 97) % 128, 3, 3);
  }
  if (!bw) return;
  g.strokeStyle = 'rgba(0,0,0,.3)';
  g.lineWidth = 2;
  for (let y = 0, row = 0; y < 128; y += bh, row++)
    for (let x = -(row % 2) * (bw / 2); x < 128; x += bw) g.strokeRect(x, y, bw, bh);
}, repeat));

const mat = (color, extra = {}) => once('m' + color + JSON.stringify(extra), () => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
const textured = (base, kind, repeat) => once(base.uuid + kind + repeat, () => {
  const m = base.clone();
  m.map = pattern(kind, repeat);
  m.flatShading = true;
  return m;
});
const sign = (text, bg) => once('s' + text, () => new THREE.MeshStandardMaterial({ map: texture(256, 64, (g) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff';
  g.font = 'bold 38px system-ui';
  g.textAlign = 'center';
  g.fillText(text, 128, 46);
}) }));

const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), cone: new THREE.ConeGeometry(0.5, 1, 8), ball: new THREE.IcosahedronGeometry(0.5, 1) };
function part(g, shape, material, x, y, z, w, h, d, rz = 0, rx = 0) {
  const m = new THREE.Mesh(GEO[shape], typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.rotation.set(rx, 0, rz);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (g, c, ...a) => part(g, 'box', c, ...a);
const sides = [-1, 1];
const door = (g, z, w = 0.9, c = '#4a2e1c') => {
  box(g, '#e6ddc8', 0, 0.85, z, w + 0.2, 1.75, 0.08);
  box(g, c, 0, 0.8, z + 0.05, w, 1.6, 0.08);
  box(g, '#d9b24c', w * 0.3, 0.8, z + 0.11, 0.08, 0.08, 0.05);
  box(g, '#8d8d90', 0, 0.06, z + 0.3, w + 0.5, 0.12, 0.6);
};

const DETAIL = {
  apartment(g) {
    door(g, 1.55);
    for (let r = 1; r < 5; r++) for (const x of [-1.67, 1.67]) {
      box(g, '#8f8a82', x, 0.65 + r * 1.5, 1.75, 1.3, 0.1, 0.55);
      box(g, '#3a3d44', x, 1.05 + r * 1.5, 2, 1.3, 0.06, 0.05);
      for (const s of [-0.6, -0.2, 0.2, 0.6]) box(g, '#3a3d44', x + s, 0.86 + r * 1.5, 2, 0.04, 0.4, 0.04);
    }
    part(g, 'cyl', '#8a6f58', 1.3, 8.8, 0, 1.2, 1.1, 1.2);
    box(g, '#777b82', -1.2, 8.45, 0, 1.1, 0.5, 0.9);
  },
  shop(g) {
    door(g, 1.55, 0.8, '#24515c');
    box(g, sign('CORNER SHOP', '#23505c'), 0, 2.78, 1.62, 3.4, 0.6, 0.1);
    for (let i = 0; i < 10; i += 2) box(g, '#f3ece0', -1.89 + i * 0.42, 2.34, 1.92, 0.42, 0.17, 0.92);
    for (const s of sides) part(g, 'ball', '#3f8a44', s * 1.6, 0.35, 1.9, 0.6, 0.7, 0.6);
  },
  'office tower'(g) {
    for (let i = -2; i <= 2; i++) box(g, '#c3ccd6', i * 1.12, 6, 1.56, 0.08, 11.8, 0.08);
    box(g, mat('#9fd0ee', { metalness: 0.6, roughness: 0.15 }), 0, 0.9, 1.56, 3.6, 1.7, 0.1);
    box(g, '#2b3038', 0, 1.9, 1.9, 4, 0.15, 0.8);
    part(g, 'cyl', '#9aa0a8', 1, 13.3, 0, 0.1, 2.2, 0.1);
  },
  'school building'(g) {
    door(g, 1.55, 1.8, '#2f4f86');
    box(g, '#efe7d4', 0, 2.3, 2.2, 3.6, 0.25, 1.4);
    for (const s of sides) part(g, 'cyl', '#efe7d4', s * 1.6, 1.1, 2.75, 0.25, 2.2, 0.25);
    box(g, sign('SCHOOL', '#8a2e2a'), 0, 3.05, 1.65, 3, 0.65, 0.1);
    part(g, 'cyl', '#f7f4ea', 0, 5.9, 1.4, 1.1, 0.15, 1.1, 0, Math.PI / 2);
    box(g, '#222222', 0, 6.05, 1.5, 0.06, 0.35, 0.04);
    part(g, 'cyl', '#c9ccd1', 5.2, 3, 1.8, 0.1, 6, 0.1);
    box(g, '#2f66b0', 5.8, 5.6, 1.8, 1.1, 0.7, 0.05);
  },
  cottage(g) {
    door(g, 1.34, 0.7);
    for (const x of [-1.47, 1.47]) box(g, '#4b3324', x, 1.2, 1.31, 0.16, 2.4, 0.12);
    for (const y of [0.12, 2.3]) box(g, '#4b3324', 0, y, 1.32, 3.05, 0.16, 0.12);
    for (const s of sides) box(g, '#4b3324', s * 1, 0.65, 1.33, 0.12, 1.3, 0.06, s * 0.65);
    for (const x of [0.55, 1.35]) box(g, '#6b4a30', x, 1.4, 1.37, 0.16, 0.7, 0.06);
    box(g, '#8b6a58', 0.9, 3.2, -0.4, 0.45, 1.4, 0.45);
    box(g, '#5c463b', 0.9, 3.95, -0.4, 0.6, 0.15, 0.6);
  },
  'castle tower'(g) {
    for (let i = 0; i < 10; i++) box(g, '#9a968e', Math.sin(i * 0.628) * 1.6, 7.05, Math.cos(i * 0.628) * 1.6, 0.45, 0.6, 0.45);
    for (const y of [3.2, 5.2]) box(g, '#1d1a18', 0, y, 1.58, 0.3, 0.9, 0.1);
    box(g, '#8e2028', -0.9, 4, 1.4, 0.7, 2.2, 0.08);
    box(g, '#d4ab48', -0.9, 4.3, 1.45, 0.3, 0.3, 0.04, Math.PI / 4);
  },
  'stone wall'(g) {
    for (const x of [-1, 1]) box(g, '#2a4a85', x, 1.5, 0.4, 0.7, 1.4, 0.05);
  },
  'market stall'(g) {
    for (let i = 0; i < 6; i += 2) box(g, '#f1e6c8', -1.08 + i * 0.43 + 0.22, 2.51, 0, 0.43, 0.22, 1.52);
    for (const x of [-1.6, 1.55]) box(g, '#9b7042', x, 0.35, 0.3, 0.7, 0.7, 0.7);
  },
  temple(g) {
    for (let i = 0; i < 2; i++) box(g, '#a8a18b', 0, 0.08 + i * 0.16, 3.1 - i * 0.35, 5 - i, 0.16, 0.5);
    for (const x of [-3, -1, 1, 3]) part(g, 'ball', mat('#8ff0ff', { emissive: '#4fd1e0', emissiveIntensity: 1 }), x, 5.1, 1.8, 0.45, 0.45, 0.45);
    part(g, 'cone', '#8d7fb0', 0, 5.9, 0, 6, 2.4, 3.5);
  },
  playground(g) {
    box(g, '#d9b25a', 0, 0.04, 0, 5, 0.08, 3.6);
    for (const x of [-0.6, 0.6]) box(g, '#c23b3b', -1.6 + x * 0.6, 0.9, -0.5, 0.1, 1.8, 0.1);
    box(g, '#f0c52e', -1.6, 0.95, 0.45, 0.7, 0.1, 2.2, 0, 0.7);
    box(g, '#2f66b0', -1.6, 1.75, -0.65, 0.9, 0.1, 0.6);
    box(g, '#2f66b0', 1.3, 2.2, 0, 2.4, 0.14, 0.14);
    for (const x of [0.15, 2.45]) for (const s of sides) box(g, '#2f66b0', x, 1.1, s * 0.4, 0.1, 2.3, 0.1, 0, -s * 0.35);
    for (const x of [0.85, 1.75]) {
      box(g, '#2a2a2e', x, 0.7, 0, 0.5, 0.08, 0.3);
      for (const s of sides) box(g, '#777b82', x + s * 0.22, 1.45, 0, 0.03, 1.5, 0.03);
    }
  },
};
DETAIL['haunted house'] = DETAIL.cottage;
const WALLS = { apartment: 'brick', shop: 'brick', 'school building': 'brick', cottage: 'noise', 'haunted house': 'wood', 'castle tower': 'brick', 'stone wall': 'brick', temple: 'brick', well: 'brick', rock: 'noise', fence: 'wood', road: 'noise', classroom: 'wood' };

// Merge meshes that share a material, to keep draw calls low on phones.
function bake(group) {
  const sets = new Map();
  for (const o of [...group.children]) {
    o.updateMatrix();
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (!sets.has(o.material)) sets.set(o.material, []);
    sets.get(o.material).push(geo.applyMatrix4(o.matrix));
    group.remove(o);
  }
  sets.forEach((list, material) => {
    const m = new THREE.Mesh(mergeGeometries(list), material);
    list.forEach((g) => g.dispose());
    m.castShadow = m.receiveShadow = true;
    m.userData.owned = true;
    group.add(m);
  });
  return group;
}

// Free the geometry and shadow maps this layer creates. Materials are cached and reused.
export function release(object) {
  object.traverse((o) => {
    if (o.isLight) o.dispose();
    if (o.userData.owned || o.isLineSegments) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}

export function makeAsset(name) {
  const g = name === 'playground' ? new THREE.Group() : baseAsset(name);
  if (!g) return null;
  const kind = WALLS[name];
  if (kind) for (const m of g.children) {
    if (m.geometry.type === 'ConeGeometry') m.material = textured(m.material, 'tile', 3);
    else if (Math.max(m.scale.x, m.scale.y, m.scale.z) >= 1.4) m.material = textured(m.material, kind);
  }
  DETAIL[name]?.(g);
  return bake(g);
}

const GROUND = { modern: 'paving', school: 'noise', medieval: 'paving', fantasy: 'noise', scifi: 'paving', village: 'noise', horror: 'noise' };

export function makeWorld(type, prompt) {
  const read = readPrompt(prompt);
  const id = type === 'custom' ? read.base : WORLDS[type] ? type : 'village';
  const world = baseWorld(type, prompt);
  const { group } = world;

  // Replace the plain backdrop with detailed buildings of varied height.
  group.children.filter((o) => o.isGroup).forEach((o) => group.remove(o));
  const names = [...WORLDS[id].backdrop, ...(type === 'custom' ? read.extras.filter((n) => n !== 'road') : [])];
  for (let i = 0; i < 22; i++) {
    const item = makeAsset(names[i % names.length]);
    const a = (i / 22) * Math.PI * 2, r = 22 + (i % 3) * 3.5;
    item.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    item.rotation.y = a + Math.PI;
    item.scale.setScalar(0.85 + ((i * 7) % 5) * 0.12);
    item.children.forEach((m) => { m.castShadow = false; });
    group.add(item);
  }

  const ground = group.children.find((o) => o.geometry?.type === 'CircleGeometry');
  ground.material = textured(ground.material, GROUND[id], 24);
  ground.userData.owned = true;

  // Roads and paths belong to the world, so they leave with it.
  const paths = new THREE.Group();
  const strip = (color, z, depth, y = 0.01, kind = 'paving') => box(paths, textured(mat(color), kind, 8), 0, y, z, 40, 0.02, depth);
  if (id === 'modern') {
    strip('#45474d', 8, 4, 0.01, 'noise');
    for (const s of sides) strip('#c4c2bc', 8 + s * 2.8, 1.6, 0.05);
    for (let x = -18; x <= 18; x += 3) box(paths, '#f2d34f', x, 0.04, 8, 1.4, 0.01, 0.12);
  } else if (id === 'school') strip('#b9b4aa', 5, 5);
  else if (id === 'medieval') strip('#9a9286', 6, 3.5);
  else if (id === 'scifi') {
    strip('#1a1e33', 7, 4);
    for (const s of sides) box(paths, mat('#28e0ff', { emissive: '#28e0ff', emissiveIntensity: 1 }), 0, 0.05, 7 + s * 2, 40, 0.04, 0.1);
  } else strip(id === 'fantasy' ? '#b8a8d0' : '#8d7355', 6, 2.2, 0.01, id === 'fantasy' ? 'paving' : 'noise');
  group.add(bake(paths));

  // Grass tufts, flowers or glowing motes, in one instanced draw call.
  const plants = { school: '#4f8a3c', village: '#5f9a3a', fantasy: '#d9a8ff', horror: '#4a4a3c' }[id];
  if (plants) {
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.32, 4), mat(plants, id === 'fantasy' ? { emissive: plants, emissiveIntensity: 0.8 } : {}), 260);
    const o = new THREE.Object3D();
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39996, r = 9 + (i % 17) * 0.8;
      o.position.set(Math.sin(a) * r, id === 'fantasy' && i % 4 === 0 ? 1 + (i % 7) * 0.4 : 0.14, Math.cos(a) * r);
      o.scale.setScalar(0.6 + (i % 5) * 0.2);
      o.updateMatrix();
      tufts.setMatrixAt(i, o.matrix);
    }
    tufts.userData.owned = true;
    group.add(tufts);
  }
  return id === 'school'
    ? { ...world, assets: [...world.assets, 'playground'], starter: [...world.starter, ['playground', 8, 2]] }
    : world;
}
